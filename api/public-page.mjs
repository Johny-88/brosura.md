import {indexingSite} from '../lib/indexing-site.mjs';
import {previewConfig} from '../lib/preview-environment.mjs';
import {buildApplication,readClientSource} from '../lib/application-assets.mjs';
import {renderPublicPage,injectPublicPage} from '../lib/public-renderer.mjs';
import {createSnapshotRequest,createAliasRequest,resolvePublishedAlias} from '../lib/public-snapshot.mjs';
import {publicSeo,injectSeo,brochureRouteKind,isReservedBrochureSlug,seoRoutePolicy,prelaunchRobots} from '../lib/public-seo.mjs';
import {createPublicDocumentCache,createPublicSnapshotCache} from '../lib/public-snapshot-cache.mjs';
import {attributionParam,nextPublicOfferExpiry,publicLocaleParam} from '../lib/public-seo-core.mjs';
import {brochureDiscoveryLinks,hasEarlierBrochureDuplicate,loadRelatedBrochures} from '../lib/public-linking.mjs';
import {createManagedAliasRequest} from '../lib/seo-settings.mjs';
const preview=previewConfig(),shell=buildApplication(preview).html;
const productionKey=preview?null:readClientSource().match(/const AUTH_KEY=["'](sb_publishable_[A-Za-z0-9_-]+)["']/)?.[1];
const backend=preview||{url:'https://eyzcrtrnpngixcpdvzlg.supabase.co',key:productionKey};
const requestSnapshot=createSnapshotRequest(backend),requestAlias=createManagedAliasRequest(backend,createAliasRequest(backend));
const cache=createPublicSnapshotCache(requestSnapshot);
const documents=createPublicDocumentCache();
const missingStatus=seoRoutePolicy({kind:'missing'}).status,unavailableStatus=seoRoutePolicy({kind:'unavailable'}).status;
function errorPage(frame,locale){
 const message={ro:'Broșura nu poate fi încărcată momentan.',ru:'Брошюра временно недоступна.',en:'This brochure is temporarily unavailable.'};
 const back={ro:'Înapoi acasă',ru:'На главную',en:'Back to homepage'};
 return frame.replace('<main id="app"></main>','<main id="app"><h1>'+message[locale]+'</h1><p class="section"><a class="btn secondary" href="/">'+back[locale]+'</a></p></main>');
}
function movedUrl(path,locale,params){
 const next=new URLSearchParams();
 if(locale!=='ro')next.set('lang',locale);
 for(const [key,value] of params){
  if(value.length<=256&&(attributionParam(key)||key==='push_open'&&/^[0-9a-f-]{36}$/i.test(value))&&!next.has(key))next.set(key,value);
 }
 return path+(next.size?'?'+next:'');
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store, max-age=0');
 res.setHeader('X-Robots-Tag',prelaunchRobots());res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('Content-Security-Policy',"script-src 'self'; script-src-attr 'none'; object-src 'none'; base-uri 'none'");
 if(!['GET','HEAD'].includes(req.method)){res.setHeader('Allow','GET, HEAD');return res.status(405).end()}
 const u=new URL(req.url,'https://brosura.md'),raw=req.query?.route??u.searchParams.get('route'),mode=req.query?.mode??u.searchParams.get('mode');
 const site=indexingSite(req.headers.host,{preview});
 const indexing=site.kind==='directory'&&site.released;
 const route=typeof raw==='string'?raw.replace(/^\//,'').replace(/\/$/,''):'';
 const path='/'+route,segments=route.split('/'),slug=segments[0],asData=mode==='data',locale=publicLocaleParam(u.search,req.query?.lang)||'ro';
 const localizedShell=shell.replace('<html lang="ro">','<html lang="'+locale+'">');
 const send=(status,html)=>{res.setHeader('Content-Type','text/html; charset=utf-8');return req.method==='HEAD'?res.status(status).end():res.status(status).send(html)};
 if(!(preview?site.kind==='preview':site.kind==='directory')||isReservedBrochureSlug(slug)||!brochureRouteKind(path)||asData&&segments.length!==1){
  if(asData)return req.method==='HEAD'?res.status(missingStatus).end():res.status(missingStatus).json({error:'Not found'});
  return send(missingStatus,injectPublicPage(localizedShell,renderPublicPage('/not-found',[],[],preview,locale),null));
 }
 try{
  let {data,cacheStatus}=await cache.load(slug);
  res.setHeader('X-Brosura-Snapshot',cacheStatus);
  if(data.status==='oversize')throw Error('Oversized public snapshot');
  if(data.status==='missing'){
   documents.clear(slug);
   const target=await resolvePublishedAlias(slug,requestAlias,cache.load);
   if(target){
    data=target.data;
    if(!asData){
     const nextPath='/'+[target.slug,...segments.slice(1)].join('/');
     if(renderPublicPage(nextPath,[{...data.business,translations:data.translations}],data.items,preview,locale).found){
      res.setHeader('Location',movedUrl(nextPath,locale,u.searchParams));return res.status(301).end();
     }
     data={status:'missing'};
    }
   }
  }
  const items=data.status==='full'?data.items:[],origin=preview?.origin||'https://brosura.md';
  const linkBrochure=data.status==='full'&&segments.length===1;
  const [related,searchDuplicate]=await Promise.all([
   linkBrochure?loadRelatedBrochures(backend,data.business).catch(()=>[]):[],
   data.status==='full'?hasEarlierBrochureDuplicate(backend,data.business):false
  ]);
  const business=data.status==='full'?{...data.business,translations:data.translations,searchDuplicate}:null;
  const businessesFor=now=>business?[{...business,links:linkBrochure?brochureDiscoveryLinks(origin,business,items,related,now):null}]:[];
  if(asData){
   const status=data.status==='full'?200:missingStatus;
   return req.method==='HEAD'?res.status(status).end():res.status(status).json({businesses:businessesFor(Date.now()),items});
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
  const key=JSON.stringify([path,business?.id,locale,indexing,searchDuplicate,related]);
  const now=Date.now();
  let page=business?documents.get(key,data.revision,now):null;
  const hit=!!page;
  page??=renderDocument(now);
  const afterRender=Date.now();
  const expired=afterRender>=page.validUntil;
  if(expired)page=renderDocument(afterRender);
  const ready=Date.now();
  if(ready>=page.validUntil)throw Error('Offer expired during render');
  if(business&&(!hit||expired))documents.put(key,slug,data.revision,page,ready);
  res.setHeader('X-Brosura-Render','server');
  res.setHeader('X-Brosura-Document',hit&&!expired?'hit':'miss');
  if(page.found){
   if(page.robots)res.setHeader('X-Robots-Tag',page.robots);
  }
  return send(page.found?200:missingStatus,page.body);
 }catch(e){
  documents.clear(slug);
  console.error('Public page unavailable',e?.name||'Error');
  res.setHeader('Retry-After','30');
  if(asData)return req.method==='HEAD'?res.status(unavailableStatus).end():res.status(unavailableStatus).json({error:'Public brochure unavailable'});
  return send(unavailableStatus,errorPage(localizedShell,locale));
 }
}
