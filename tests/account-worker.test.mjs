import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runCleanup,scopedPaths} from '../supabase/functions/account-cleanup/worker.mjs';
const owner='20000000-0000-4000-8000-000000000001',business='20000000-0000-4000-8000-000000000002';
const path=owner+'/'+business+'/'+owner+'.jpg';
const batch={id:business,lease:owner,business,owner,paths:[path],before:1,total:1};
test('cleanup refuses mixed owners, mixed businesses, directories and path traversal',()=>{
 for(const bad of [path+'/',owner+'/'+owner+'/'+owner+'.jpg',business+'/'+business+'/'+owner+'.jpg',path+'/../x',path+'?x',path.slice(0,-4),path.replace('/','%2f')]){
  assert.throws(()=>scopedPaths({...batch,paths:[path,bad]}));
 }
 assert.throws(()=>scopedPaths({...batch,paths:[path,path]}));
});
test('worker acknowledges only after Storage accepts the exact scoped batch',async()=>{
 const calls=[];
 await runCleanup(async (a,p)=>{calls.push(a);if(a==='take')return batch;assert.equal(p.lease,batch.lease);assert(!p.paths)},
   async names=>{assert.deepEqual(names,[path]);calls.push('remove')});
 assert.deepEqual(calls,['take','remove','ack']);
});
test('storage outage fails the lease, idle or conflicting jobs remove nothing',async()=>{
 for(const job of [batch,{}, {...batch,paths:['untrusted']}]){
  const calls=[];
  await runCleanup(async a=>{calls.push(a);return job},async()=>{calls.push('storage');throw Error('timeout')});
  assert.deepEqual(calls,job===batch?['take','storage','fail']:job.lease?['take','fail']:['take']);
 }
});
test('lost acknowledgements recover through lease expiry, never a second unscoped removal',async()=>{
 const calls=[];
 await assert.rejects(runCleanup(async a=>{calls.push(a);if(a==='take')return batch;throw Error('lost')},async()=>calls.push('remove')),/lost/);
 assert.deepEqual(calls,['take','remove','ack']);
});
