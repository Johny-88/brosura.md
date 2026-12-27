import {previewConfig} from '../lib/preview-environment.mjs';
import {homeSeo,injectSeo,publicLocale} from '../lib/public-seo.mjs';
import {buildApplication} from '../lib/application-assets.mjs';
import {discoveryLabels,renderDiscoveryPage,injectDiscoveryPage} from '../lib/public-renderer.mjs';
import {loadFirstDiscovery} from '../lib/public-discovery.mjs';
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
const directoryShare='https://brosura.md/assets/share-directory-v1.jpg';
const businessShare='https://business.brosura.md/assets/share-business-v1.jpg';
function shareImageTags(img){return '<meta property="og:image" content="'+img+'"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="'+img+'">'}
function holding(){return '<!doctype html><html lang="ro"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><link rel="canonical" href="https://brosura.md/"><title>Broșura.md — În curând</title><meta property="og:title" content="Broșura.md — În curând"><meta property="og:type" content="website"><meta property="og:url" content="https://brosura.md/">'+shareImageTags(directoryShare)+'<link rel="icon" type="image/png" sizes="16x16" href="/assets/brand-favicon-16-v1.png"><link rel="icon" type="image/png" sizes="32x32" href="/assets/brand-favicon-32-v1.png"><link rel="icon" type="image/png" sizes="48x48" href="/assets/brand-favicon-48-v1.png"><link rel="apple-touch-icon" sizes="180x180" href="/assets/brand-icon-180-v1.png"><style>*{box-sizing:border-box}body{margin:0;background:#faf8f4;color:#27261f;display:grid;place-items:center;min-height:100vh;font-family:Arial,sans-serif;text-align:center;padding:24px}main{max-width:640px}strong{font: bold 42px Georgia;letter-spacing:-2px}i{color:#8b6a34;font-style:normal}h1{font:normal clamp(42px,8vw,80px) Georgia;margin:45px 0 14px;letter-spacing:-2px}p{color:#77736a;line-height:1.6;font-size:17px}</style><main><strong>broșura<i>.md</i></strong><h1>În curând</h1><p>Pregătim ceva special pentru tine. Ne vedem în curând!</p></main></html>'}
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store, max-age=0');res.setHeader('X-Robots-Tag','noindex, nofollow');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Content-Type-Options','nosniff');
 if(!['GET','HEAD'].includes(req.method)){res.setHeader('Allow','GET, HEAD');return res.status(405).end();}
 const url=new URL(req.url,'https://brosura.md');const locale=publicLocale(req.query?.lang??url.searchParams.get('lang'));const mode=req.query?.mode||url.searchParams.get('mode');const code=req.query?.code||url.searchParams.get('code');
 const host=(req.headers.host||'').split(':')[0].toLowerCase();
 try{
  if(mode==='redeem'){
   if(host==='business.brosura.md'||typeof code!=='string'||!/^[0-9]{16}$/.test(code))return res.status(404).end();
   const t=await rpc('homepage_preview_redeem',{p_code:code});
   if(typeof t!=='string'||!/^[a-f0-9]{64}$/.test(t))return res.status(404).end();
   res.setHeader('Set-Cookie',COOKIE+'='+t+'; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax');
   res.setHeader('Location','/');return res.status(303).end();
  }
  const state=host==='business.brosura.md'?{paused:false,allowed:false}:await rpc('homepage_preview_status',{p_token:token(req)});
  if(typeof state?.paused!=='boolean'||typeof state?.allowed!=='boolean')throw Error('Invalid preview state');
  if(mode==='home'){
   res.setHeader('Content-Type','text/html; charset=utf-8');
   if(state.paused&&!state.allowed)return res.status(200).send(holding());
   let html=state.paused||host==='business.brosura.md'?buildApplication(preview).html:injectSeo(buildApplication(preview).html,homeSeo(preview?.origin||'https://brosura.md',locale));
   if(host==='business.brosura.md'||state.paused){
    const img=host==='business.brosura.md'?businessShare:directoryShare;
    html=html.replace('</head>',()=>shareImageTags(img)+'</head>');
   }
   if(host!=='business.brosura.md')try{
    const data=await loadFirstDiscovery({url:preview?.url||'https://eyzcrtrnpngixcpdvzlg.supabase.co',key:KEY,labels:discoveryLabels(preview)});
    html=injectDiscoveryPage(html,renderDiscoveryPage(data,preview,locale),data);
    res.setHeader('X-Brosura-Render','server-discovery');
   }catch{res.setHeader('X-Brosura-Render','client-fallback')}
   const initial=state.paused?'preview':'live';
   return res.status(200).send(html.replace('<html lang="ro">','<html lang="'+locale+'">').replace('<head>','<head><meta name="brosura-homepage-gate" content="'+initial+'">'));
  }
  return res.status(200).json(state);
 }catch{
  res.setHeader('Retry-After','60');
  if(mode==='home'){res.setHeader('Content-Type','text/html; charset=utf-8');return res.status(503).send(holding());}
  return res.status(503).json({error:'Preview service unavailable'});
 }
}
