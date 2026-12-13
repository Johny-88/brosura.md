import {timingSafeEqual} from 'node:crypto';
import {projectRef,secretDigest} from './pin.ts';
import {runCleanup} from './worker.mjs';
const env=(k:string)=>Deno.env.get(k)||'';
const base=env('SUPABASE_URL'),service=env('SUPABASE_SERVICE_ROLE_KEY');
const ref=projectRef||env('ACCOUNT_CLEANUP_PROJECT');
const encode=new TextEncoder();
const digest=async (s:string)=>new Uint8Array(await crypto.subtle.digest('SHA-256',encode.encode(s)));
const valid=(s:string)=>/^[a-f0-9]{64}$/.test(s);
async function authorized(key:string){
 if(!valid(key))return false;
 if(secretDigest){
  if(!projectRef||!valid(secretDigest))return false;
  const expected=Uint8Array.from(secretDigest.match(/../g)!,hex=>parseInt(hex,16));
  return timingSafeEqual(await digest(key),expected);
 }
 const secret=env('ACCOUNT_CLEANUP_SECRET');
 return valid(secret)&&timingSafeEqual(encode.encode(secret),encode.encode(key));
}
const headers={apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'};
async function post(path:string,body:unknown,method='POST'){
 const res=await fetch(base+path,{method,headers,body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!res.ok)throw Error('Service unavailable');
 return res;
}
Deno.serve(async (req:Request)=>{
 const key=req.headers.get('x-account-worker')||'';
 if(req.method!=='POST'||!service||!ref||base!=='https://'+ref+'.supabase.co'||
    !await authorized(key))return new Response(null,{status:403});
 try{
  await runCleanup(
   async (p_action:string,p_data:unknown)=>(await post('/rest/v1/rpc/account_cleanup_worker',{p_action,p_data})).json(),
   async (prefixes:string[])=>{const res=await post('/storage/v1/object/brochure-images',{prefixes},'DELETE');await res.body?.cancel()}
  );
  return new Response(null,{status:204});
 }catch{return new Response(null,{status:503})}
});
