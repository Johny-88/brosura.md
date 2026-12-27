import {previewConfig} from '../lib/preview-environment.mjs';
import {readClientSource} from '../lib/application-assets.mjs';
import {prelaunchRobots} from '../lib/public-seo-core.mjs';
import {sitemapIndex,sitemapPage,sitemapRoute} from '../lib/sitemaps.mjs';
const preview=previewConfig();
const base=preview?.url||'https://eyzcrtrnpngixcpdvzlg.supabase.co',key=preview?.key||readClientSource().match(/const AUTH_KEY=["'](sb_publishable_[A-Za-z0-9_-]+)["']/)?.[1];
const origin=preview?.origin||'https://brosura.md';
async function rpc(name,body){
 const r=await fetch(base+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(8000),cache:'no-store',redirect:'error'});
 if(!r.ok)throw Error('Sitemap service unavailable');return r.json();
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store, max-age=0');res.setHeader('X-Robots-Tag',prelaunchRobots());res.setHeader('X-Content-Type-Options','nosniff');
 if(!['GET','HEAD'].includes(req.method)){res.setHeader('Allow','GET, HEAD');return res.status(405).end()}
 const raw=req.query?.part??new URL(req.url,origin).searchParams.get('part'),route=sitemapRoute(raw);
 const host=(req.headers.host||'').split(':')[0].toLowerCase();
 const send=(status,body,type='text/plain; charset=utf-8')=>{res.setHeader('Content-Type',type);return req.method==='HEAD'?res.status(status).end():res.status(status).send(body)};
 if(!route)return send(404,'Not found');
 // Never advertise a sitemap before explicit launch approval. Production sitemap
 // publication requires a later reviewed change together with page indexing gates.
 if(route.kind==='robots')return send(200,'User-agent: *\nDisallow: /\n');
 if(!preview||host!==new URL(origin).hostname)return send(404,'Not found');
 try{
  const state=await rpc('homepage_preview_status',{p_token:null});
  if(state?.paused!==false)return send(404,'Not found');
  const body=route.kind==='home'?sitemapPage(origin,['/']):await rpc('brosura_sitemap_v1',{p_kind:route.kind,p_prefix:route.prefix,p_page:route.page});
  if(route.kind!=='home'&&route.kind!=='index'&&(!Array.isArray(body)||!body.length))return send(404,'Not found');
  return send(200,route.kind==='home'?body:route.kind==='index'?sitemapIndex(origin,body):sitemapPage(origin,body),'application/xml; charset=utf-8');
 }catch{return send(503,'Sitemap temporarily unavailable')}
}
