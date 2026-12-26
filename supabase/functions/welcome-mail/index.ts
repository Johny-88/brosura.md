import {dispatch} from './worker.mjs';
const origin=Deno.env.get('SUPABASE_URL');
const service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'';
async function rpc(p_ticket:string,p_outcome:string){
 const r=await fetch(origin+'/rest/v1/rpc/welcome_dispatch',{
  method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},
  body:JSON.stringify({p_ticket,p_outcome}),redirect:'error',signal:AbortSignal.timeout(3500)
 });
 if(!r.ok)throw Error('Worker unavailable');
 const body=await r.text();
 return body?JSON.parse(body):null;
}
Deno.serve(async req=>{
 if(req.method!=='POST'||origin!=='https://eyzcrtrnpngixcpdvzlg.supabase.co'||!service)return new Response(null,{status:403});
 try{
  const ok=await dispatch(req.headers.get('x-welcome-ticket')||'',rpc);
  if(typeof ok==="object")return Response.json(ok);
  return new Response(null,{status:ok?204:403});
 }catch{return new Response(null,{status:503})}
});
