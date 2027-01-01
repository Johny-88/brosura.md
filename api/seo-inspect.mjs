import {previewConfig} from '../lib/preview-environment.mjs';
import {readClientSource} from '../lib/application-assets.mjs';

const preview=previewConfig();
const supabase='https://eyzcrtrnpngixcpdvzlg.supabase.co';
const key=preview?null:readClientSource().match(/const AUTH_KEY=["'](sb_publishable_[A-Za-z0-9_-]+)["']/)?.[1];
const marketing='https://business.brosura.md';
const resources={page:'/',index:'/sitemap.xml',home:'/sitemap-home.xml'};

async function boundedText(response){
 if(!response.body)return '';
 const reader=response.body.getReader(),decoder=new TextDecoder();
 let bytes=0,body='';
 try{
  while(true){
   const {done,value}=await reader.read();
   if(done)return body+decoder.decode();
   bytes+=value.byteLength;
   if(bytes>600000){await reader.cancel();throw Error('Inspection response exceeds its limit')}
   body+=decoder.decode(value,{stream:true});
  }
 }finally{reader.releaseLock()}
}

export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store');
 res.setHeader('X-Robots-Tag','noindex, nofollow');
 res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).end()}
 if(preview||req.headers.host!=='brosura.md')return res.status(404).end();
 const auth=req.headers.authorization;
 if(typeof auth!=='string'||!/^Bearer [A-Za-z0-9._-]{32,4096}$/.test(auth))return res.status(401).end();
 const query=new URL(req.url,'https://brosura.md').searchParams,resource=query.get('resource'),locale=query.get('lang');
 if(!Object.hasOwn(resources,resource)||!['ro','ru','en'].includes(locale))return res.status(400).end();
 try{
  const permission=await fetch(supabase+'/rest/v1/rpc/admin_seo',{
   method:'POST',headers:{apikey:key,Authorization:auth,'Content-Type':'application/json'},body:'{"p_action":"authorize"}',
   signal:AbortSignal.timeout(4500),cache:'no-store',redirect:'error'
  });
  if(!permission.ok||await permission.json()!==true)return res.status(403).end();
  const url=marketing+resources[resource]+(resource==='page'&&locale!=='ro'?'?lang='+locale:'');
  // Use fixed first-party destinations. The authenticated request stays with Supabase.
  const publicResponse=await fetch(url,{cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(6000)});
  return res.status(200).json({status:publicResponse.status,body:await boundedText(publicResponse)});
 }catch{return res.status(503).end()}
}
