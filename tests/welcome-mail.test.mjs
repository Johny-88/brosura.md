import test from 'node:test';
import assert from 'node:assert/strict';
import {dispatch,send} from '../supabase/functions/welcome-mail/worker.mjs';
const ticket=crypto.randomUUID(),job={job_id:crypto.randomUUID(),lease:crypto.randomUUID(),template_id:'published',email:'fixture@example.invalid'};
test('missing, malformed and replayed tickets never send',async()=>{
 let sent=0;
 for(const value of ['', 'bad', ticket])assert.equal(await dispatch(value,async()=>null,async()=>sent++),false);
 assert.equal(sent,0);
});
test('Resend requests pin recipient, sender and retry key and separate rejection from retry',async()=>{
 const id=crypto.randomUUID(),out=[];
 for(const [status,want] of [[429,'retry'],[503,'retry'],[422,'failed'],[200,id]]){
  const result=await send(job,'fixture',async(url,init)=>{out.push({url,...init});return Response.json({id},{status})});
  assert.equal(result,want);
 }
 assert.equal(new Set(out.map(r=>r.headers['Idempotency-Key'])).size,1);
 assert.deepEqual(JSON.parse(out[0].body),{from:'Broșura.md <no-reply@brosura.md>',to:[job.email],template:{id:'published'}});
 assert.equal(out[0].url,'https://api.resend.com/emails');
});
test('admin catalog check never sends and removes provider content',async()=>{
 const r=await dispatch(ticket,async()=>({inspect:true,key:'fixture'}),async(url,opts)=>{
  assert.equal(opts.method,undefined);
  assert.equal(url,'https://api.resend.com/templates?limit=100');
  return Response.json({data:[{name:'welcome',html:'omit'},{name:'reset'}]});
 });
 assert.equal(r.templates.length,1);assert.equal(r.templates[0].html,undefined);
});
