import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {publicCdnPolicy} from './public-snapshot-cache.mjs';
const cookieName='__Secure-brosura-media';
const keyPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|gif|mp4|webm)$/;
const tokenPattern=/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const types={jpg:'image/jpeg',png:'image/png',webp:'image/webp',gif:'image/gif',mp4:'video/mp4',webm:'video/webm'};
const previewWidths=new Set(['320','640','960']);
const imageLimit=5242880;
function validToken(v){return typeof v==='string'&&v.length<=3500&&tokenPattern.test(v)}
function cookie(req){const v=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1);return validToken(v)?v:''}
function setCookie(res,token){res.setHeader('Set-Cookie',cookieName+'='+token+'; Path=/api/media; Max-Age='+(token?300:0)+'; Secure; HttpOnly; SameSite=Strict')}
function mediaRequests(url,key,fetcher){
 const fetchOptions=(token,extra={})=>({cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000),...extra,headers:{apikey:key,Authorization:'Bearer '+token,'Cache-Control':'no-cache',...extra.headers}});
 async function check(fn,objectKey,token,signal){
  const r=await fetcher(url+'/rest/v1/rpc/'+fn,fetchOptions(token,{...(signal?{signal}:{}),method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({p_key:objectKey})}));
  if([401,403].includes(r.status)&&token!==key)return false;
  if(!r.ok)throw Error('Media authorization unavailable');
  return await r.json()===true;
 }
 return {fetchOptions,check};
}

function storageObject(url,objectKey){return url+'/storage/v1/object/authenticated/brochure-images/'+objectKey}

function imageType(objectKey){return types[objectKey.split('.').at(-1)]}
function validImage(objectKey,r){
 const size=Number(r.headers.get('content-length'));
 return r.status===200&&(r.headers.get('content-type')||'').split(';')[0].toLowerCase()===imageType(objectKey)&&size>=0&&size<=imageLimit;
}
async function imageBytes(body){
 if(!body)return null;
 let size=0;
 const chunks=[];
 for await(const chunk of body){
  size+=chunk.length;
  if(size>imageLimit)return null;
  chunks.push(chunk);
 }
 return size?Buffer.concat(chunks,size):null;
}

export function createPublicImageProbe({url,key,fetcher=fetch}){
 const {check,fetchOptions}=mediaRequests(url,key,fetcher);
 return async (objectKey,signal)=>{
  if(!keyPattern.test(objectKey)||!imageType(objectKey).startsWith('image/'))return false;
  if(!await check('brosura_media_visible',objectKey,key,signal))return false;
  // Use the same authorized download operation as the public image reader.
  const r=await fetcher(storageObject(url,objectKey),fetchOptions(key,{signal,method:'GET',headers:{Range:'bytes=0-0'}}));
  await r.body?.cancel();
  const mime=(r.headers.get('content-type')||'').split(';')[0].toLowerCase();
  if(mime!==imageType(objectKey))return false;
  const range=r.headers.get('content-range')?.match(/^bytes 0-0\/([1-9][0-9]*)$/);
  return r.status===206?Number(range?.[1])<=imageLimit:validImage(objectKey,r)&&Number(r.headers.get('content-length'))>0;
 };
}

export function createPublicImageSource({url,key,fetcher=fetch}){
 const {check,fetchOptions}=mediaRequests(url,key,fetcher);
 return async (objectKey,signal)=>{
  if(!keyPattern.test(objectKey)||!/\.(jpg|png|webp|gif)$/.test(objectKey))return null;
  if(!await check('brosura_media_visible',objectKey,key,signal))return null;
  const r=await fetcher(storageObject(url,objectKey),fetchOptions(key,{signal,method:'GET'}));
  if(!validImage(objectKey,r)){
   await r.body?.cancel();
   return null;
  }
  return imageBytes(r.body);
 };
}

export function createMediaHandler({url,key,preview=false,indexable=()=>false,fetcher=fetch}){
 const {check,fetchOptions}=mediaRequests(url,key,fetcher);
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
   const widths=parsed.searchParams.getAll('w'),width=widths[0];
   if(width!==undefined&&(widths.length!==1||!previewWidths.has(width)||!/\.(jpg|png|webp)$/.test(objectKey)||parsed.searchParams.size!==2))return res.status(404).end();
   let token=key;
   const publiclyVisible=await check('brosura_media_visible',objectKey,key);
   if(!publiclyVisible){
    token=cookie(req);if(!token||!await check('brosura_media_owner_access',objectKey,token))return res.status(404).end();
   }
   const target=storageObject(url,objectKey);
   const ext=objectKey.split('.').at(-1),video=ext==='mp4'||ext==='webm',limit=video?20971520:5242880;
   const range=req.headers.range;
   if(range!==undefined&&(!video||typeof range!=='string'||!/^bytes=(?:[0-9]{1,9}-[0-9]{0,9}|-[0-9]{1,9})$/.test(range)))return res.status(416).end();
   const upstream=await fetcher(target,fetchOptions(token,{method:width?'GET':req.method,headers:range?{Range:range}:{}}));
   if(upstream.status===416)return res.status(416).end();
   if(!upstream.ok)return res.status(upstream.status>=500?503:404).end();
   const mime=(upstream.headers.get('content-type')||'').split(';')[0].toLowerCase(),size=Number(upstream.headers.get('content-length')||0);
   if(mime!==types[ext]||!Number.isFinite(size)||size<0||size>limit)return res.status(404).end();
   if(upstream.status===206){
    const cr=upstream.headers.get('content-range')||'',m=cr.match(/^bytes ([0-9]+)-([0-9]+)\/([0-9]+)$/);
    if(!range||!m||Number(m[1])>Number(m[2])||Number(m[2])>=Number(m[3])||Number(m[3])>limit||size!==Number(m[2])-Number(m[1])+1)return res.status(502).end();
    res.setHeader('Content-Range',cr);
   }else if(upstream.status!==200)return res.status(502).end();
   const cacheImage=()=>{
    if(!publiclyVisible||video)return;
    const h=publicCdnPolicy(req,{preview,id:objectKey.split('/')[1],kind:'media'});
    if(h)for(const [k,v] of Object.entries(h))res.setHeader(k,v);
   };
   if(width){
    let body=await imageBytes(upstream.body),type=mime;
    if(!body)return res.status(404).end();
    try{
     const {default:sharp}=await import('sharp');
     const input=sharp(body,{limitInputPixels:24000000,pages:1});
     const metadata=await input.metadata();
     if((metadata.pages||1)===1){
      const result=await input.rotate().resize({width:Number(width),withoutEnlargement:true}).webp({quality:76}).toBuffer();
      if(result.length<body.length){body=result;type='image/webp'}
     }
    }catch{/* An unsupported source still works at its original encoding. */}
    res.setHeader('Content-Type',type);res.setHeader('Content-Length',String(body.length));
    cacheImage();
    return req.method==='HEAD'?res.status(200).end():res.status(200).end(body);
   }
   if(req.method==='GET'&&!upstream.body)return res.status(503).end();
   res.setHeader('Content-Type',mime);
   if(video)res.setHeader('Accept-Ranges','bytes');
   if(size>0)res.setHeader('Content-Length',String(size));
   if(publiclyVisible&&!video&&size>0&&parsed.searchParams.size===1&&indexable(req))res.removeHeader('X-Robots-Tag');
   if(req.method==='HEAD')return res.status(upstream.status).end();
   if(size>0)cacheImage();
   res.status(upstream.status);await pipeline(Readable.fromWeb(upstream.body),res);
  }catch{if(res.headersSent){res.destroy();return}return res.status(503).end()}
 };
}
