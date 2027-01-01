import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createPublicSnapshotCache,publicMediaCdnPolicy} from '../lib/public-snapshot-cache.mjs';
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

test('mixed parallel cache workload preserves visibility, per-brochure identity and bounded storage',async()=>{
 // Synthetic concurrent promises only: no real database/network traffic.
 const catalogue=new Map(Array.from({length:1000},(_,i)=>['load-'+i,{
  status:'full',revision:v1,business:{id:'fixture-id-'+i,slug:'load-'+i,name:'Fixture '+i,published:true,access_status:'active'},items:Array.from({length:30},(_,j)=>({id:'fixture-item-'+i+'-'+j,business_id:'fixture-id-'+i,published:true,price:100}))
 }]));
 let calls=0;
 const cache=createPublicSnapshotCache(async(slug,rev)=>{
  calls++;
  await Promise.resolve();
  const row=catalogue.get(slug);
  if(!row)return {status:'missing'};
  return rev===row.revision?{status:'unchanged',revision:rev,business_id:row.business.id}:row;
 },{maxEntries:128,maxBytes:1024*1024,maxEntryBytes:65536});
 for(const batchSize of [10,50,100,250]){
  const slugs=Array.from({length:batchSize},(_,i)=>'load-'+(i%5===0?1:(i*17)%1000));
  const results=await Promise.all(slugs.map(slug=>cache.load(slug)));
  for(let i=0;i<results.length;i++){
   assert.equal(results[i].data.business.slug,slugs[i]);
   assert.equal(results[i].data.items.length,30);
   assert(results[i].data.items.every(item=>item.business_id===results[i].data.business.id));
  }
  assert(cache.stats().entries<=128);assert(cache.stats().bytes<=1024*1024);
 }
 assert.equal(calls,[10,50,100,250].reduce((n,size)=>n+new Set(Array.from({length:size},(_,i)=>'load-'+(i%5===0?1:(i*17)%1000))).size,0));
 await cache.load('load-1');
 catalogue.delete('load-1');
 const withdrawn=await Promise.all(Array.from({length:50},()=>cache.load('load-1')));
 assert(withdrawn.every(x=>x.data.status==='missing'));
 catalogue.set('load-1',{...make(v2,'Republished'),business:{...make(v2,'Republished').business,slug:'load-1',id:'fixture-id-1'}});
 const republished=await Promise.all(Array.from({length:50},()=>cache.load('load-1')));
 assert(republished.every(x=>x.data.revision===v2&&x.data.business.name==='Republished'));
});
test('parallel backend failures fail closed while unrelated published brochures remain readable',async()=>{
 let blocked=false;
 const cache=createPublicSnapshotCache(async(slug,rev)=>{
  await Promise.resolve();
  if(blocked&&slug==='bad')throw Error('Upstream failure');
  const data={...make(),business:{...make().business,slug}};
  return rev===v1?{status:'unchanged',revision:v1,business_id:id}:data;
 });
 await cache.load('bad');await cache.load('good');
 blocked=true;
 const results=await Promise.allSettled(Array.from({length:100},(_,i)=>cache.load(i%2?'good':'bad')));
 for(let i=0;i<results.length;i++){
  assert.equal(results[i].status,i%2?'fulfilled':'rejected');
  if(i%2)assert.equal(results[i].value.data.business.slug,'good');
 }
 assert.equal(cache.stats().entries,1);
});

test('public CDN policy is strictly limited to anonymous published successful routes by callers',()=>{const req={method:'GET',url:'/api/media?key=fixture',headers:{host:'brosura.md'}};const h=publicMediaCdnPolicy(req,{id});assert.match(h['Vercel-CDN-Cache-Control'],/s-maxage=15/);assert.equal(h['Vercel-Cache-Tag'],'brochure-'+id);for(const headers of [{host:'business.brosura.md'},{host:'brosura.md',cookie:'session=1'},{host:'brosura.md',authorization:'Bearer x'},{host:'brosura.md',range:'bytes=0-1'}])assert.equal(publicMediaCdnPolicy({...req,headers},{id}),null);assert.equal(publicMediaCdnPolicy(req,{id,preview:true}),null);assert.equal(publicMediaCdnPolicy({...req,url:'/api/media?key=fixture&secret=1'},{id}),null);assert.equal(publicMediaCdnPolicy({...req,url:'/api/media?key=fixture&key=other'},{id}),null);assert.equal(publicMediaCdnPolicy({...req,method:'HEAD'},{id}),null)});
test('same-slug concurrent requests share a single validation and errors do not persist',async()=>{let calls=0,fail=false;const cache=createPublicSnapshotCache(async()=>{calls++;await Promise.resolve();if(fail)throw Error('backend');return make()});await Promise.all(Array.from({length:100},()=>cache.load('fixture')));assert.equal(calls,1);fail=true;const bad=await Promise.allSettled(Array.from({length:50},()=>cache.load('fixture')));assert(bad.every(x=>x.status==='rejected'));assert.equal(calls,2);fail=false;await cache.load('fixture');assert.equal(calls,3)});
