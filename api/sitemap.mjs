import {loadDirectoryCatalogue} from '../lib/directory-inventory.mjs';
import {previewConfig} from '../lib/preview-environment.mjs';
import {readClientSource} from '../lib/application-assets.mjs';
import {mediaKey,prelaunchRobots,sitemapBrochurePaths} from '../lib/public-seo-core.mjs';
import {indexingSite,robotsText} from '../lib/indexing-site.mjs';
import {createSnapshotRequest} from '../lib/public-snapshot.mjs';
import {createPublicSnapshotCache} from '../lib/public-snapshot-cache.mjs';
import {renderPublicPage} from '../lib/public-renderer.mjs';
import {BROCHURES_PER_SITEMAP,sitemapIndex,sitemapPage,sitemapRoute,sitemapInventorySlice,sitemapBusinessSlice} from '../lib/sitemaps.mjs';
import {createPublicImageProbe} from '../lib/media-handler.mjs';
import {hasEarlierBrochureDuplicate} from '../lib/public-linking.mjs';
import {directoryAboutPath} from '../lib/directory-about.mjs';
import {publicSeoSettings} from '../lib/seo-settings.mjs';

const preview=previewConfig();
const base=preview?.url||'https://eyzcrtrnpngixcpdvzlg.supabase.co';
const key=preview?.key||readClientSource().match(/const AUTH_KEY=["'](sb_publishable_[A-Za-z0-9_-]+)["']/)?.[1];
const rules=(kind,target)=>publicSeoSettings({url:base,key},kind,target);
const snapshots=createPublicSnapshotCache(createSnapshotRequest({url:base,key,fetcher:(...args)=>fetch(...args)}));
const publicImageExists=createPublicImageProbe({url:base,key,fetcher:(...args)=>fetch(...args)});
async function rpc(name,body){
 const r=await fetch(base+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(8000),cache:'no-store',redirect:'error'});
 if(!r.ok)throw Error('Sitemap service unavailable');
 return r.json();
}
const sitemapInventory=(kind,prefix=null,page=1)=>rpc('brosura_sitemap_v1',{p_kind:kind,p_prefix:prefix,p_page:page});
async function directoryIsOpen(){
 const state=await rpc('homepage_preview_status',{p_token:null});
 if(typeof state?.paused!=='boolean')throw Error('Invalid homepage status');
 return !state.paused;
}
async function cataloguePaths(site,route,{includeImages=true}={}){
 const {inventoryPage,start,end}=sitemapInventorySlice(route.page);
 const candidates=sitemapBusinessSlice(await sitemapInventory('business',route.prefix,inventoryPage),start,end);
 const entries=await Promise.all(candidates.map(async path=>{
  const {data}=await snapshots.load(path.slice(1));
  if(data.status==='missing')return null;
  if(data.status!=='full')throw Error('Public catalogue exceeds the sitemap budget');
  const {business,items}=data;
  const rendered=renderPublicPage(path,[business],items,preview);
  if(!rendered.found)return null;
  const paths=sitemapBrochurePaths(site.origin,{...business,translations:data.translations},items,Date.now(),rendered.brochureCopy);
  if(paths.length&&await hasEarlierBrochureDuplicate({url:base,key},business))return null;
  if(!includeImages||!paths.includes(path))return {path,paths,images:[]};
  const keys=new Set();
  for(const [,src] of rendered.html.matchAll(/<img\b[^>]*?\ssrc="([^"]+)"/g)){
   const key=mediaKey(src,site.origin,base);
   if(key.split('/')[1]===business.id&&/\.(jpg|png|webp|gif)$/.test(key))keys.add(key);
   if(keys.size===4)break;
  }
  const signal=AbortSignal.timeout(2500);
  const verified=await Promise.all([...keys].map(async key=>await publicImageExists(key,signal).catch(()=>false)?key:null));
  const images=verified.filter(Boolean).map(key=>site.origin+'/api/media?key='+encodeURIComponent(key));
  return {path,paths,images};
 }));
 const pages=entries.filter(Boolean);
 return {paths:pages.flatMap(page=>page.paths),imagesByPath:new Map(pages.map(page=>[page.path,page.images]))};
}
async function emptyCatalogueParts(site,counts){
 if(!Array.isArray(counts)||counts.length>512)return new Set();
 const business=counts.filter(row=>row?.kind==='business');
 if(business.some(row=>!/^[a-f0-9]{2}$/.test(row.prefix)||!Number.isSafeInteger(row.count)||row.count<1)||
  business.reduce((total,row)=>total+row.count,0)>16)return new Set();
 const parts=business.flatMap(row=>Array.from({length:Math.ceil(row.count/BROCHURES_PER_SITEMAP)},(_,i)=>'catalogue-'+row.prefix+'-'+(i+1)));
 const empty=await Promise.all(parts.map(async part=>{
  const {paths}=await cataloguePaths(site,sitemapRoute(part),{includeImages:false});
  return paths.length?null:part;
 }));
 return new Set(empty.filter(Boolean));
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store, max-age=0');
 res.setHeader('X-Robots-Tag',prelaunchRobots());
 res.setHeader('X-Content-Type-Options','nosniff');
 if(!['GET','HEAD'].includes(req.method)){res.setHeader('Allow','GET, HEAD');return res.status(405).end()}
 const site=indexingSite(req.headers.host,{preview});
 const raw=req.query?.part??new URL(req.url,site.origin).searchParams.get('part'),route=sitemapRoute(raw);
 const send=(status,body,type='text/plain; charset=utf-8')=>{res.setHeader('Content-Type',type);return req.method==='HEAD'?res.status(status).end():res.status(status).send(body)};
 const xml=body=>{
  if(site.released)res.setHeader('X-Robots-Tag','noindex, follow');
  return send(200,body,'application/xml; charset=utf-8');
 };
 if(!route)return send(404,'Not found');
 try{
  if(route.kind==='robots'){
   const advertise=site.released&&(site.kind==='marketing'?!(await rules('platform','marketing'))?.ro?.noindex:await directoryIsOpen());
   return send(200,robotsText(site,{includeSitemap:advertise,blockTraining:process.env.BROSURA_AI_TRAINING==='block'}));
  }
  if(!site.released&&site.kind!=='preview')return send(404,'Not found');
  if(site.kind==='marketing'){
   if((await rules('platform','marketing'))?.ro?.noindex)return send(404,'Not found');
   if(route.kind==='index')return xml(sitemapIndex(site.origin));
   return route.kind==='home'?xml(sitemapPage(site.origin,['/'])):send(404,'Not found');
  }
  if(route.kind==='marketing')return site.kind==='preview'&&!(await rules('platform','marketing'))?.ro?.noindex
   ?xml(sitemapPage(site.origin,['/business'],{marketingPreview:true})):send(404,'Not found');
  if(!await directoryIsOpen())return send(404,'Not found');
  if(route.kind==='home'){
   const homeRules=await rules('platform','directory');
   const paths=homeRules?.ro?.noindex?[directoryAboutPath]:['/',directoryAboutPath];
   return xml(sitemapPage(site.origin,paths,{includeAbout:true}));
  }
  if(route.kind==='index'){
   const [counts,landings,exclusions]=await Promise.all([sitemapInventory('index'),loadDirectoryCatalogue({url:base,key}).catch(()=>null),rules('landing_exclusions','')]);
   const emptyParts=await emptyCatalogueParts(site,counts);
   return xml(sitemapIndex(site.origin,counts,{directoryLandings:landings?.paths.some(path=>!exclusions?.includes(path)),emptyParts}));
  }
  if(route.kind==='directories'){
   const [{paths:known},exclusions]=await Promise.all([loadDirectoryCatalogue({url:base,key}),rules('landing_exclusions','')]);
   const paths=known.filter(path=>!exclusions?.includes(path));
   return paths.length?xml(sitemapPage(site.origin,paths,{directoryLandings:true})):send(404,'Not found');
  }
  const {paths,imagesByPath}=await cataloguePaths(site,route);
  return paths.length?xml(sitemapPage(site.origin,paths,{imagesByPath})):send(404,'Not found');
 }catch{return send(503,'Sitemap temporarily unavailable')}
}
