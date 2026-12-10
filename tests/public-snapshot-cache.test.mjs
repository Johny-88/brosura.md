import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createPublicSnapshotCache} from '../lib/public-snapshot-cache.mjs';
import {createSnapshotRequest} from '../lib/public-snapshot.mjs';
const v1='00000000-0000-4000-8000-000000000001',v2='00000000-0000-4000-8000-000000000002',id='77000000-0000-4000-8000-000000000011';
const make=(revision=v1,name='Public')=>({status:'full',revision,business:{id,slug:'fixture',name,published:true,access_status:'active'},items:[]});
test('warm cache still checks database revision on every request; changed records refresh',async()=>{
 let current=make(),calls=[];const cache=createPublicSnapshotCache(async(slug,version)=>{calls.push(version);return version===current.revision?{status:'unchanged',revision:version,business_id:id}:current;});
 assert.equal((await cache.load('fixture')).cacheStatus,'miss');
 assert.equal((await cache.load('fixture')).cacheStatus,'validated-hit');
 current=make(v2,'Edited');const changed=await cache.load('fixture');
 assert.equal(changed.cacheStatus,'refreshed');assert.equal(changed.data.business.name,'Edited');
 assert.deepEqual(calls,[null,v1,v1]);assert.equal(cache.stats().entries,1);
});
test('withdrawn or missing content evicts cached snapshot, never serves it',async()=>{
 let current=make();const cache=createPublicSnapshotCache(async()=>current);
 await cache.load('fixture');current={status:'missing'};
 assert.equal((await cache.load('fixture')).data.status,'missing');assert.equal(cache.stats().entries,0);
});
test('upstream failure and invalid conditional response are fail closed',async()=>{
 let mode='full';const cache=createPublicSnapshotCache(async()=>{if(mode==='throw')throw Error('backend');if(mode==='wrong')return {status:'unchanged',revision:v2,business_id:id};return make()});
 await cache.load('fixture');mode='throw';await assert.rejects(()=>cache.load('fixture'),/backend/);assert.equal(cache.stats().entries,0);
 mode='full';await cache.load('fixture');mode='wrong';await assert.rejects(()=>cache.load('fixture'),/Unexpected/);assert.equal(cache.stats().entries,0);
});
test('cache is LRU and size/age bounded; eviction always fetches full data',async()=>{
 let t=0,calls=[];const cache=createPublicSnapshotCache(async(slug,rev)=>{calls.push([slug,rev]);return make()},{maxEntries:2,maxBytes:2048,maxEntryBytes:1024,ttlMs:10,now:()=>t});
 await cache.load('a');await cache.load('b');await cache.load('a');await cache.load('c');assert.equal(cache.stats().entries,2);
 await cache.load('b');assert.deepEqual(calls.at(-1),['b',null]);t=20;await cache.load('b');assert.deepEqual(calls.at(-1),['b',null]);
 const small=createPublicSnapshotCache(async()=>make(),{maxEntryBytes:1});await small.load('fixture');assert.equal(small.stats().entries,0);
});
test('snapshot transport never forwards cookies, user JWT or secret key',async()=>{
 let request;const fetcher=async(url,opts)=>{request={url,opts};return {ok:true,json:async()=>make()}};
 const call=createSnapshotRequest({url:'https://staging.supabase.co',key:'sb_publishable_fixture',fetcher});
 await call('fixture',v1);assert.equal(request.opts.headers.apikey,'sb_publishable_fixture');assert(!('Authorization' in request.opts.headers));assert(!('cookie' in request.opts.headers));assert.equal(request.opts.cache,'no-store');assert.equal(request.opts.redirect,'error');
 assert.deepEqual(JSON.parse(request.opts.body),{p_slug:'fixture',p_revision:v1});
 assert.throws(()=>createSnapshotRequest({url:'https://staging.supabase.co',key:'service_role'}),/Invalid public backend/);
});
