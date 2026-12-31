import {azureTranslator,googleTranslator,runTranslationWorker} from './worker.mjs';

const url=Deno.env.get('SUPABASE_URL')||'';
const service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'';
const provider=Deno.env.get('CONTENT_TRANSLATION_PROVIDER')||'azure';
const key=Deno.env.get(provider==='google'?'GOOGLE_TRANSLATOR_KEY':'AZURE_TRANSLATOR_KEY')||'';
const region=Deno.env.get('AZURE_TRANSLATOR_REGION')||'';
const enabled=Deno.env.get('CONTENT_TRANSLATION_ENABLED')==='true';

async function supabaseRPC(name:string,body:object){
 const response=await fetch(url+'/rest/v1/rpc/'+name,{method:'POST',redirect:'error',
  signal:AbortSignal.timeout(8000),headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},
  body:JSON.stringify(body)});
 if(!response.ok)throw Error('Translation database request failed');
 if(response.status!==204)return response.json();
}

Deno.serve(async req=>{
 if(req.method!=='POST')return new Response(null,{status:405,headers:{Allow:'POST'}});
 const ticket=req.headers.get('x-content-translation-ticket')||'';
 if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(ticket))return new Response(null,{status:403});
 if(!enabled)return new Response(null,{status:204});
 if(!service||!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url))return new Response(null,{status:503});
 const report=()=>supabaseRPC('ops_report_issue',{p_code:'translation_error'});
 try{
  if(await supabaseRPC('brosura_translation_authorize',{p_ticket:ticket})!==true)return new Response(null,{status:403});
  if(!key||!['google','azure'].includes(provider)){await supabaseRPC('brosura_translation_worker',{p_action:'cooldown'});await report();return new Response(null,{status:503});}
  const result=await runTranslationWorker({
   rpc:(p_action:string,p_data={})=>supabaseRPC('brosura_translation_worker',{p_action,p_data}),
   translate:provider==='google'?googleTranslator({key}):azureTranslator({key,region}),report
  });
  return Response.json(result,{headers:{'Cache-Control':'no-store'}});
 }catch{
  try{await report();}catch{/* No credentials or source text in diagnostics. */}
  return new Response(null,{status:503});
 }
});
