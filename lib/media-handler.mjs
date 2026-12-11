import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
const cookieName='__Secure-brosura-media';
const keyPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|gif)$/;
const tokenPattern=/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const types=new Set(['image/jpeg','image/png','image/webp','image/gif']);
function validToken(v){return typeof v==='string'&&v.length<=3500&&tokenPattern.test(v)}
function cookie(req){const v=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1);return validToken(v)?v:''}
function setCookie(res,token){res.setHeader('Set-Cookie',cookieName+'='+token+'; Path=/api/media; Max-Age='+(token?300:0)+'; Secure; HttpOnly; SameSite=Strict')}
export function createMediaHandler({url,key,preview=false,fetcher=fetch}){
 const fetchOptions=(token,extra={})=>({cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000),...extra,headers:{apikey:key,Authorization:'Bearer '+token,'Cache-Control':'no-cache',...extra.headers}});
 async function check(fn,objectKey,token){
  const r=await fetcher(url+'/rest/v1/rpc/'+fn,fetchOptions(token,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({p_key:objectKey})}));
  if([401,403].includes(r.status)&&token!==key)return false;
  if(!r.ok)throw Error('Media authorization unavailable');
  return await r.json()===true;
 }
 return async function handler(req,res){
  res.setHeader('Cache-Control','private, no-store, max-age=0');res.setHeader('Vary','Cookie');res.setHeader('X-Robots-Tag','noindex, nofollow');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Content-Security-Policy',"default-src 'none'; sandbox");
  const parsed=new URL(req.url,'https://brosura.md');
  try{
   if(req.method==='POST'&&parsed.searchParams.get('session')==='1'){
    const host=String(req.headers.host||'').toLowerCase(),allowed=preview?/^[a-z0-9-]+\.vercel\.app$/.test(host):host==='business.brosura.md';
    if(!allowed||req.headers.origin!=='https://'+host||(req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin'))return res.status(403).end();
    const header=req.headers.authorization;
    if(!header){setCookie(res,'');return res.status(204).end()}
    const token=typeof header==='string'&&header.startsWith('Bearer ')?header.slice(7):'';
    if(!validToken(token)){setCookie(res,'');return res.status(401).end()}
    const r=await fetcher(url+'/auth/v1/user',fetchOptions(token));
    if(!r.ok){setCookie(res,'');return res.status(r.status>=500?503:401).end()}
    setCookie(res,token);return res.status(204).end();
   }
   if(!['GET','HEAD'].includes(req.method)){res.setHeader('Allow','GET, HEAD, POST');return res.status(405).end()}
   const objectKey=parsed.searchParams.get('key');
   if(parsed.searchParams.getAll('key').length!==1||!keyPattern.test(objectKey||''))return res.status(404).end();
   let token=key;
   if(!await check('brosura_media_visible',objectKey,key)){
    token=cookie(req);if(!token||!await check('brosura_media_owner_access',objectKey,token))return res.status(404).end();
   }
   const target=url+'/storage/v1/object/authenticated/brochure-images/'+objectKey;
   const upstream=await fetcher(target,fetchOptions(token,{method:req.method}));
   if(!upstream.ok)return res.status(upstream.status>=500?503:404).end();
   const mime=(upstream.headers.get('content-type')||'').split(';')[0].toLowerCase(),size=Number(upstream.headers.get('content-length')||0);
   if(!types.has(mime)||size>5242880)return res.status(404).end();
   res.setHeader('Content-Type',mime);
   if(req.method==='HEAD')return res.status(200).end();
   if(!upstream.body)return res.status(503).end();
   // Stream rather than buffer the file in a serverless function.
   res.status(200);await pipeline(Readable.fromWeb(upstream.body),res);
  }catch{if(res.headersSent){res.destroy();return}return res.status(503).end()}
 };
}
