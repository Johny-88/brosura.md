import {contentTranslationGroups,translatedContentRow} from '../lib/content-translations.mjs';
import {previewConfig} from '../lib/preview-environment.mjs';
import {buildApplication,readClientSource} from '../lib/application-assets.mjs';
import {renderPublicPage,injectPublicPage} from '../lib/public-renderer.mjs';
import {createSnapshotRequest,createAliasRequest} from '../lib/public-snapshot.mjs';
import {publicSeo,injectSeo,publicLocale} from '../lib/public-seo.mjs';
import {createPublicSnapshotCache,publicCdnPolicy} from '../lib/public-snapshot-cache.mjs';
const preview=previewConfig(),shell=buildApplication(preview).html;
const productionKey=preview?null:readClientSource().match(/const AUTH_KEY=["'](sb_publishable_[A-Za-z0-9_-]+)["']/)?.[1];
const backend=preview||{url:'https://eyzcrtrnpngixcpdvzlg.supabase.co',key:productionKey};
const requestSnapshot=createSnapshotRequest(backend),requestAlias=createAliasRequest(backend);
const cache=createPublicSnapshotCache(requestSnapshot);
const reserved=new Set(['admin','login','cabinet','business','privacy','transparency','r','api','assets']);
function errorPage(){return shell.replace('<main id="app"></main>','<main id="app"><h2>Broșura nu poate fi încărcată momentan.</h2><p class="section"><a class="btn secondary" href="/">Înapoi acasă</a></p></main>')}
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store, max-age=0');
 res.setHeader('X-Robots-Tag','noindex, nofollow');res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('Content-Security-Policy',"script-src 'self'; script-src-attr 'none'; object-src 'none'; base-uri 'none'");
 if(!['GET','HEAD'].includes(req.method)){res.setHeader('Allow','GET, HEAD');return res.status(405).end()}
 const u=new URL(req.url,'https://brosura.md'),raw=req.query?.route??u.searchParams.get('route'),mode=req.query?.mode??u.searchParams.get('mode');
 const host=(req.headers.host||'').split(':')[0].toLowerCase();
 const route=typeof raw==='string'?raw.replace(/^\//,'').replace(/\/$/,''):'';
 const path='/'+route,segments=route.split('/'),slug=segments[0],asData=mode==='data',locale=publicLocale(req.query?.lang??u.searchParams.get('lang'));
 const localizedShell=shell.replace('<html lang="ro">','<html lang="'+locale+'">');
 const send=(status,html)=>{res.setHeader('Content-Type','text/html; charset=utf-8');return req.method==='HEAD'?res.status(status).end():res.status(status).send(html)};
 if(host==='business.brosura.md'||reserved.has(slug)){if(asData)return res.status(404).json({error:'Not found'});return send(200,shell)}
 if(!/^[a-z0-9-]{1,63}(?:\/[a-z0-9-]{1,512}){0,2}$/.test(route)||asData&&segments.length!==1){if(asData)return res.status(404).json({error:'Not found'});return send(404,injectPublicPage(localizedShell,renderPublicPage('/not-found',[],[],preview,locale),null))}
 try{
  const {data,cacheStatus}=await cache.load(slug);
  res.setHeader('X-Brosura-Snapshot',cacheStatus);
  if(data.status==='oversize')throw Error('Oversized public snapshot');
  if(data.status==='missing'&&!asData){
   const target=await requestAlias(slug);
   if(target&&!reserved.has(target)){
    const next=await cache.load(target),nextPath='/'+[target,...segments.slice(1)].join('/');
    if(next.data.status==='oversize')throw Error('Oversized public snapshot');
    if(next.data.status==='full'&&renderPublicPage(nextPath,[{...next.data.business,translations:next.data.translations}],next.data.items,preview,locale).found){
     res.setHeader('Location',nextPath+(locale==='ro'?'':'?lang='+locale));return res.status(301).end();
    }
   }
  }
  const businesses=data.status==='full'?[{...data.business,translations:data.translations}]:[],items=data.status==='full'?data.items:[];
  if(asData){if(data.status==='full'){const h=publicCdnPolicy(req,{preview:!!preview,id:data.business.id});if(h)for(const [k,v] of Object.entries(h))res.setHeader(k,v)}return res.status(data.status==='full'?200:404).json({businesses,items})}
  const rendered=renderPublicPage(path,businesses,items,preview,locale);
  // Missing item responses never expose sibling product data in the seed.
  const seed={path,businesses:rendered.found?businesses:[],items:rendered.found?items:[]};
  res.setHeader('X-Brosura-Render','server');
  const document=injectPublicPage(localizedShell,rendered,seed);
  const translations=contentTranslationGroups(data.translations);
  const seoBusiness=businesses[0]?translatedContentRow(businesses[0],translations.get(null),locale).row:null;
  const seoItems=items.map(item=>translatedContentRow(item,translations.get(item.id),locale).row);
  const seo=publicSeo({origin:preview?.origin||'https://brosura.md',path,business:seoBusiness,items:seoItems,rendered,locale});
  if(rendered.found){const h=publicCdnPolicy(req,{preview:!!preview,id:businesses[0]?.id});if(h)for(const [k,v] of Object.entries(h))res.setHeader(k,v)}return send(rendered.found?200:404,injectSeo(document,seo));
 }catch(e){
  console.error('Public page unavailable',e?.name||'Error');
  res.setHeader('Retry-After','30');
  if(asData)return res.status(503).json({error:'Public brochure unavailable'});
  return send(503,errorPage());
 }
}
