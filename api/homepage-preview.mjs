import {indexingSite} from '../lib/indexing-site.mjs';
import {directoryPageNumber} from '../lib/directory-landings.mjs';
import {attributionParam,directoryQueryVariant,localeUrl,publicLocaleParam} from '../lib/public-seo-core.mjs';
import {previewConfig} from '../lib/preview-environment.mjs';
import {homeSeo,injectSeo,prelaunchRobots} from '../lib/public-seo.mjs';
import {buildApplication} from '../lib/application-assets.mjs';
import {discoveryLabels,renderDiscoveryPage,renderBusinessLanding,injectHomePage,jsonForHtml} from '../lib/public-renderer.mjs';
import {loadFirstDiscovery} from '../lib/public-discovery.mjs';
import {publicSeoSettings} from '../lib/seo-settings.mjs';
const preview=previewConfig();
const BASE=preview?preview.url+'/rest/v1/rpc/':'https://eyzcrtrnpngixcpdvzlg.supabase.co/rest/v1/rpc/';
const KEY=preview?preview.key:"sb_publishable_XTlx-4HSw6j2g2Xtl1GBOw_LH_-aPxN";
const COOKIE='__Host-brosura-preview';
async function rpc(name,body){
 const r=await fetch(BASE+name,{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(8000),cache:'no-store'});
 if(!r.ok)throw Error('Preview service unavailable');
 return r.json();
}
function token(req){
 const value=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(COOKIE+'='))?.slice(COOKIE.length+1);
 return /^[a-f0-9]{64}$/.test(value||'')?value:null;
}
const directoryOrigin=preview?.origin||'https://brosura.md';
const businessOrigin='https://business.brosura.md';
const marketingPages=new Map();
const browseLabels={ro:['Pentru clienți','Pentru afaceri'],ru:['Для клиентов','Для бизнеса'],en:['For customers','For businesses']};
let shell;
function cacheableBusinessLanding(req,url){
 if(req.method!=='GET'||req.headers.cookie||req.headers.authorization)return false;
 const params=url.searchParams;
 return [...params].every(([key,value])=>params.getAll(key).length===1&&
  (key==='lang'&&['ro','ru','en'].includes(value)||key==='mode'&&value==='home'));
}
function holding(){
 return injectSeo('<!doctype html><html lang="ro"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Broșura.md — În curând</title><link rel="icon" type="image/png" sizes="16x16" href="/assets/brand-favicon-16-v2.png"><link rel="icon" type="image/png" sizes="32x32" href="/assets/brand-favicon-32-v2.png"><link rel="icon" type="image/png" sizes="48x48" href="/assets/brand-favicon-48-v2.png"><link rel="apple-touch-icon" sizes="180x180" href="/assets/brand-icon-180-v1.png"><style>*{box-sizing:border-box}body{margin:0;background:#faf8f4;color:#27261f;display:grid;place-items:center;min-height:100vh;font-family:Arial,sans-serif;text-align:center;padding:24px}main{max-width:640px}strong{font: bold 42px Georgia;letter-spacing:-2px}i{color:#8b6a34;font-style:normal}h1{font:normal clamp(42px,8vw,80px) Georgia;margin:45px 0 14px;letter-spacing:-2px}p{color:#77736a;line-height:1.6;font-size:17px}</style></head><body><main><strong>broșura<i>.md</i></strong><h1>În curând</h1><p>Pregătim ceva special pentru tine. Ne vedem în curând!</p></main></body></html>',homeSeo(directoryOrigin,'ro',{kind:'holding'}));
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store, max-age=0');res.setHeader('X-Robots-Tag',prelaunchRobots());res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Content-Type-Options','nosniff');
 if(!['GET','HEAD'].includes(req.method)){res.setHeader('Allow','GET, HEAD');return res.status(405).end();}
 const url=new URL(req.url,'https://brosura.md');const locale=publicLocaleParam(url.search,req.query?.lang)||'ro';const mode=req.query?.mode||url.searchParams.get('mode');const code=req.query?.code||url.searchParams.get('code');
 const {kind,released:indexing}=indexingSite(req.headers.host,{preview});
 const isPreviewBusiness=mode==='marketing'&&kind==='preview';
 const isBusiness=kind==='marketing'||isPreviewBusiness;
 const isHome=mode==='home'||mode==='marketing';
 if(!(preview?kind==='preview':['directory','marketing'].includes(kind)))return res.status(404).end();
 try{
  if(mode==='redeem'){
   if(isBusiness||typeof code!=='string'||!/^[0-9]{16}$/.test(code))return res.status(404).end();
   const t=await rpc('homepage_preview_redeem',{p_code:code});
   if(typeof t!=='string'||!/^[a-f0-9]{64}$/.test(t))return res.status(404).end();
   res.setHeader('Set-Cookie',COOKIE+'='+t+'; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax');
   res.setHeader('Location','/');return res.status(303).end();
  }
  if(mode==='marketing'&&!isBusiness){
   const target=new URL(localeUrl(businessOrigin+'/',locale));
   for(const [name,value] of url.searchParams)if(attributionParam(name))target.searchParams.append(name,value);
   res.setHeader('Location',target.href);
   return res.status(308).end();
  }
  const state=isBusiness?{paused:false,allowed:false}:await rpc('homepage_preview_status',{p_token:token(req)});
  if(typeof state?.paused!=='boolean'||typeof state?.allowed!=='boolean')throw Error('Invalid preview state');
  if(isHome){
   res.setHeader('Content-Type','text/html; charset=utf-8');
   if(state.paused&&!state.allowed)return res.status(200).send(holding());
   if(!isBusiness&&directoryPageNumber(req.query?.page,url.searchParams)!==1){
    return req.method==='HEAD'?res.status(404).end():res.status(404).send('<!doctype html><html lang="ro"><meta charset="utf-8"><title>Pagina indisponibilă | Broșura.md</title><h1>Pagina nu este disponibilă</h1><a href="/director/brosuri">Vezi broșurile</a></html>');
   }
   let html=shell??=buildApplication(preview).html,seo;
   const scope=isBusiness?'marketing':'directory';
   const rulesPromise=preview||indexing?publicSeoSettings({url:new URL(BASE).origin,key:KEY},'platform',scope).catch(()=>({ro:{noindex:true}})):null;
   if(isBusiness){
    seo=homeSeo(isPreviewBusiness?preview.origin:businessOrigin,locale,{kind:'marketing',path:isPreviewBusiness?'/business':'/',indexing,rules:await rulesPromise});
    if(!marketingPages.has(locale))marketingPages.set(locale,renderBusinessLanding(preview,locale));
    html=injectHomePage(html,marketingPages.get(locale));
    res.setHeader('X-Brosura-Render','server-business');
   }else{
    let data=null;
    try{
     data=await loadFirstDiscovery({url:preview?.url||'https://eyzcrtrnpngixcpdvzlg.supabase.co',key:KEY,labels:discoveryLabels(preview)});
    }catch{}
    seo=homeSeo(directoryOrigin,locale,{restricted:state.paused,businesses:data?.businesses||[],pageNoindex:directoryQueryVariant(url.searchParams,['mode','lang','page']),indexing,rules:await rulesPromise});
    html=injectHomePage(html,renderDiscoveryPage(data,preview,locale),data);
    res.setHeader('X-Brosura-Render',data?'server-discovery':'client-fallback');
   }
   const initial=state.paused?'preview':'live';
   res.setHeader('X-Robots-Tag',seo.robots);
   if(req.method==='HEAD')return res.status(200).end();
   html=injectSeo(html,seo);
   const rules=await rulesPromise;
   if(rules&&Object.keys(rules).length)html=html.replace('</head>',()=>'<script type="application/json" id="brosura-home-seo">'+jsonForHtml({scope,rules})+'</script></head>');
   const crossLink=localeUrl(isBusiness?directoryOrigin+'/':preview?preview.origin+'/business':businessOrigin+'/',locale);
   html=html.replace('<footer id="footer"></footer>','<footer id="footer"><a href="'+crossLink+'">'+browseLabels[locale][isBusiness?0:1]+'</a></footer>');
   if(kind==='marketing'&&indexing&&!seo.pageNoindex&&cacheableBusinessLanding(req,url))res.setHeader('Vercel-CDN-Cache-Control','public, s-maxage=300, must-revalidate');
   return res.status(200).send(html.replace('<head>','<head><meta name="brosura-homepage-gate" content="'+initial+'">'));
  }
  if(!isBusiness&&(preview||indexing)){
   const seo=await publicSeoSettings({url:new URL(BASE).origin,key:KEY},'platform','directory').catch(()=>({ro:{noindex:true}}));
   return res.status(200).json({...state,seo:seo||{}});
  }
  return res.status(200).json(state);
 }catch{
  res.setHeader('Retry-After','60');
  if(isHome){
   res.setHeader('Content-Type','text/html; charset=utf-8');
   if(req.method==='HEAD')return res.status(503).end();
   if(isBusiness){
    if(!shell)return res.status(503).end();
    const origin=isPreviewBusiness?preview.origin:businessOrigin;
    const seo=homeSeo(origin,locale,{kind:'marketing',path:isPreviewBusiness?'/business':'/',restricted:true});
    const html=injectSeo(shell,seo);
    return res.status(503).send(html);
   }
   return res.status(503).send(holding());
  }
  return res.status(503).json({error:'Preview service unavailable'});
 }
}
