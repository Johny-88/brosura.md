const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
export async function send(job,key,request=fetch){
 try{
  const response=await request('https://api.resend.com/emails',{
   method:'POST',redirect:'error',signal:AbortSignal.timeout(5500),
   headers:{'Content-Type':'application/json',Authorization:'Bearer '+key,
    'Idempotency-Key':'welcome/'+job.job_id,'User-Agent':'brosura-welcome/1'},
   body:JSON.stringify({from:'Broșura.md <no-reply@brosura.md>',to:[job.email],template:{id:job.template_id}})
  });
  if(response.ok){
   const {id}=await response.json();
   return typeof id==='string'&&uuid.test(id)?id:'retry';
  }
  return response.status>=500||[408,409,429].includes(response.status)?'retry':'failed';
 }catch{return 'retry'}
}
export async function dispatch(ticket,rpc,request=fetch){
 if(!uuid.test(ticket))return false;
 const batch=await rpc(ticket,'claim');
 if(!batch)return false;
 if(batch.inspect)return inspect(batch.key,request);
 for(const [index,job] of batch.jobs.entries()){
  if(index)await new Promise(resolve=>setTimeout(resolve,650));
  const outcome=await send(job,batch.key,request);
  await rpc(job.lease,outcome);
 }
 return true;
}

// A database-owner-issued inspection ticket never sends. Never return raw provider responses.
export async function inspect(key,request=fetch){
 const r=await request('https://api.resend.com/templates?limit=100',{
  headers:{Authorization:'Bearer '+key,'User-Agent':'brosura-welcome/1'},
  redirect:'error',signal:AbortSignal.timeout(6000)
 });
 if(!r.ok){
  const {name}=await r.json().catch(()=>({}));
  return {status:r.status,reason:['restricted_api_key','invalid_api_key','missing_api_key','validation_error','unauthorized','invalid_access'].includes(name)?name:'denied'};
 }
 const {data}=await r.json();
 return {status:r.status,templates:data.filter(t=>/welcome/i.test(t.name+' '+t.alias))
  .map(({id,alias,name,status})=>({id,alias,name,status}))};
}
