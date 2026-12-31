import {indexingSite} from '../lib/indexing-site.mjs';
import {previewConfig} from '../lib/preview-environment.mjs';
import {buildApplication,readClientSource} from '../lib/application-assets.mjs';
import {renderPublicPage,injectPublicPage} from '../lib/public-renderer.mjs';
import {createSnapshotRequest,createAliasRequest} from '../lib/public-snapshot.mjs';
import {publicSeo,injectSeo,brochureRouteKind,isReservedBrochureSlug,seoRoutePolicy,prelaunchRobots} from '../lib/public-seo.mjs';
import {createPublicSnapshotCache,publicCdnPolicy} from '../lib/public-snapshot-cache.mjs';
import {nextPublicOfferExpiry,publicLocaleParam} from '../lib/public-seo-core.mjs';
import {brochureDiscoveryLinks,loadRelatedBrochures} from '../lib/public-linking.mjs';
const preview=previewConfig(),shell=buildApplication(preview).html;
const productionKey=preview?null:readClientSource().match(/const AUTH_KEY=["'](sb_publishable_[A-Za-z0-9_-]+)["']/)?.[1];
const backend=preview||{url:'https://eyzcrtrnpngixcpdvzlg.supabase.co',key:productionKey};
const requestSnapshot=createSnapshotRequest(backend),requestAlias=createAliasRequest(backend);
const cache=createPublicSnapshotCache(requestSnapshot);
const missingStatus=seoRoutePolicy({kind:'missing'}).status,unavailableStatus=seoRoutePolicy({kind:'unavailable'}).status;
function errorPage(){return shell.replace('<main id="app"></main>','<main id="app"><h2>Broșura nu poate fi încărcată momentan.</h2><p class="section"><a class="btn secondary" href="/">Înapoi acasă</a></p></main>')}
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store, max-age=0');
 res.setHeader('X-Robots-Tag',prelaunchRobots());res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('Content-Security-Policy',"script-src 'self'; script-src-attr 'none'; object-src 'none'; base-uri 'none'");
 if(!['GET','HEAD'].includes(req.method)){res.setHeader('Allow','GET, HEAD');return res.status(405).end()}
 const u=new URL(req.url,'https://brosura.md'),raw=req.query?.route??u.searchParams.get('route'),mode=req.query?.mode??u.searchParams.get('mode');
 const host=(req.headers.host||'').split(':')[0].toLowerCase();
 const indexing=indexingSite(host,{preview}).released&&host==='brosura.md';
 const route=typeof raw==='string'?raw.replace(/^\//,'').replace(/\/$/,''):'';
 const path='/'+route,segments=route.split('/'),slug=segments[0],asData=mode==='data',locale=publicLocaleParam(u.search,req.query?.lang)||'ro';
 const localizedShell=shell.replace('<html lang="ro">','<html lang="'+locale+'">');
 const send=(status,html)=>{res.setHeader('Content-Type','text/html; charset=utf-8');return req.method==='HEAD'?res.status(status).end():res.status(status).send(html)};
 if(host==='business.brosura.md'||isReservedBrochureSlug(slug)){if(asData)return res.status(missingStatus).json({error:'Not found'});return send(200,shell)}
 if(!brochureRouteKind(path)||asData&&segments.length!==1){if(asData)return res.status(missingStatus).json({error:'Not found'});return send(missingStatus,injectPublicPage(localizedShell,renderPublicPage('/not-found',[],[],preview,locale),null))}
 try{
  const {data,cacheStatus}=await cache.load(slug);
  res.setHeader('X-Brosura-Snapshot',cacheStatus);
  if(data.status==='oversize')throw Error('Oversized public snapshot');
  if(data.status==='missing'&&!asData){
   const target=await requestAlias(slug);
   if(target&&!isReservedBrochureSlug(target)){
    const next=await cache.load(target),nextPath='/'+[target,...segments.slice(1)].join('/');
    if(next.data.status==='oversize')throw Error('Oversized public snapshot');
    if(next.data.status==='full'&&renderPublicPage(nextPath,[{...next.data.business,translations:next.data.translations}],next.data.items,preview,locale).found){
     res.setHeader('Location',nextPath+(locale==='ro'?'':'?lang='+locale));return res.status(301).end();
    }
   }
  }
  const items=data.status==='full'?data.items:[],origin=preview?.origin||'https://brosura.md';
  const linkBrochure=data.status==='full'&&segments.length===1;
  const related=linkBrochure?await loadRelatedBrochures(backend,data.business).catch(()=>[]):[];
  const business=data.status==='full'?{...data.business,translations:data.translations}:null;
  const businessesFor=now=>business?[{...business,links:linkBrochure?brochureDiscoveryLinks(origin,business,items,related,now):null}]:[];
  if(asData){
   const now=Date.now();
   if(data.status==='full'){
    const h=publicCdnPolicy(req,{preview:!!preview,id:data.business.id,validUntil:nextPublicOfferExpiry(items,now),now});
    if(h)for(const [k,v] of Object.entries(h))res.setHeader(k,v);
   }
   return res.status(data.status==='full'?200:missingStatus).json({businesses:businessesFor(now),items});
  }
  const renderDocument=now=>{
   const businesses=businessesFor(now);
   const rendered=renderPublicPage(path,businesses,items,preview,locale,now);
   // Missing item responses never expose sibling product data in the seed.
   const seed={path,businesses:rendered.found?businesses:[],items:rendered.found?items:[]};
   const document=injectPublicPage(localizedShell,rendered,seed);
   const seo=publicSeo({origin,path,business:businesses[0],items,rendered,locale,now,indexing});
   return {found:rendered.found,body:injectSeo(document,seo),robots:seo?.robots,validUntil:rendered.found?nextPublicOfferExpiry(items,now):Infinity};
  };
  let page=renderDocument(Date.now());
  const afterRender=Date.now();
  if(afterRender>=page.validUntil)page=renderDocument(afterRender);
  if(Date.now()>=page.validUntil)throw Error('Offer expired during render');
  res.setHeader('X-Brosura-Render','server');
  if(page.found){
   if(page.robots)res.setHeader('X-Robots-Tag',page.robots);
   const h=publicCdnPolicy(req,{preview:!!preview,id:data.business?.id,validUntil:page.validUntil});
   if(h)for(const [k,v] of Object.entries(h))res.setHeader(k,v);
  }
  return send(page.found?200:missingStatus,page.body);
 }catch(e){
  console.error('Public page unavailable',e?.name||'Error');
  res.setHeader('Retry-After','30');
  if(asData)return res.status(unavailableStatus).json({error:'Public brochure unavailable'});
  return send(unavailableStatus,errorPage());
 }
}
