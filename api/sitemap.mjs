import {loadDirectoryCatalogue} from '../lib/directory-inventory.mjs';
import {previewConfig} from '../lib/preview-environment.mjs';
import {readClientSource} from '../lib/application-assets.mjs';
import {prelaunchRobots,sitemapBrochurePaths} from '../lib/public-seo-core.mjs';
import {indexingSite,robotsText} from '../lib/indexing-site.mjs';
import {createSnapshotRequest} from '../lib/public-snapshot.mjs';
import {createPublicSnapshotCache} from '../lib/public-snapshot-cache.mjs';
import {renderPublicPage} from '../lib/public-renderer.mjs';
import {sitemapIndex,sitemapPage,sitemapRoute,sitemapInventorySlice,sitemapBusinessSlice} from '../lib/sitemaps.mjs';

const preview=previewConfig();
const base=preview?.url||'https://eyzcrtrnpngixcpdvzlg.supabase.co';
const key=preview?.key||readClientSource().match(/const AUTH_KEY=["'](sb_publishable_[A-Za-z0-9_-]+)["']/)?.[1];
const snapshots=createPublicSnapshotCache(createSnapshotRequest({url:base,key,fetcher:(...args)=>fetch(...args)}));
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
async function cataloguePaths(site,route){
 const {inventoryPage,start,end}=sitemapInventorySlice(route.page);
 const candidates=sitemapBusinessSlice(await sitemapInventory('business',route.prefix,inventoryPage),start,end);
 const pages=await Promise.all(candidates.map(async path=>{
  const {data}=await snapshots.load(path.slice(1));
  if(data.status==='missing')return [];
  if(data.status!=='full')throw Error('Public catalogue exceeds the sitemap budget');
  const {business,items}=data;
  if(!renderPublicPage(path,[business],items,preview).found)return [];
  return sitemapBrochurePaths(site.origin,{...business,translations:data.translations},items);
 }));
 return pages.flat();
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
   const advertise=site.released&&(site.kind==='marketing'||await directoryIsOpen());
   return send(200,robotsText(site,{includeSitemap:advertise}));
  }
  if(!site.released&&site.kind!=='preview')return send(404,'Not found');
  if(site.kind==='marketing'){
   if(route.kind==='index')return xml(sitemapIndex(site.origin));
   return route.kind==='home'?xml(sitemapPage(site.origin,['/'])):send(404,'Not found');
  }
  if(route.kind==='marketing')return site.kind==='preview'
   ?xml(sitemapPage(site.origin,['/business'],{marketingPreview:true})):send(404,'Not found');
  if(!await directoryIsOpen())return send(404,'Not found');
  if(route.kind==='home')return xml(sitemapPage(site.origin,['/']));
  if(route.kind==='index'){
   const [counts,landings]=await Promise.all([sitemapInventory('index'),loadDirectoryCatalogue({url:base,key}).catch(()=>null)]);
   return xml(sitemapIndex(site.origin,counts,{directoryLandings:!!landings?.paths.length}));
  }
  if(route.kind==='directories'){
   const {paths}=await loadDirectoryCatalogue({url:base,key});
   return paths.length?xml(sitemapPage(site.origin,paths,{directoryLandings:true})):send(404,'Not found');
  }
  const paths=await cataloguePaths(site,route);
  return paths.length?xml(sitemapPage(site.origin,paths)):send(404,'Not found');
 }catch{return send(503,'Sitemap temporarily unavailable')}
}
