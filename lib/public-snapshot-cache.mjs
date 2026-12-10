// Bounded process-local public snapshot cache. Each request validates against a
// fresh database revision; no stale-on-error, negative cache or private/user data.
export function createPublicSnapshotCache(request,{maxEntries=128,maxBytes=16*1024*1024,maxEntryBytes=1024*1024,ttlMs=15*60*1000,now=Date.now}={}){
 const entries=new Map();let bytes=0;
 function remove(key){const item=entries.get(key);if(item){bytes-=item.bytes;entries.delete(key)}}
 function store(key,data){remove(key);const size=Buffer.byteLength(JSON.stringify(data));if(size>maxEntryBytes||size>maxBytes||maxEntries<1)return;
  while(entries.size>=maxEntries||bytes+size>maxBytes){const first=entries.keys().next().value;if(first===undefined)return;remove(first)}
  entries.set(key,{data,bytes:size,storedAt:now()});bytes+=size;
 }
 async function load(slug){
  let prior=entries.get(slug);
  if(prior&&now()-prior.storedAt>=ttlMs){remove(slug);prior=undefined}
  try{
   const result=await request(slug,prior?.data.revision??null);
   if(result.status==='missing'||result.status==='oversize'){remove(slug);return {data:result,cacheStatus:result.status}}
   if(result.status==='unchanged'){
    if(!prior||result.revision!==prior.data.revision||result.business_id!==prior.data.business.id)throw Error('Unexpected unchanged snapshot');
    if(entries.get(slug)===prior){entries.delete(slug);entries.set(slug,prior)}
    return {data:prior.data,cacheStatus:'validated-hit'};
   }
   if(result.status!=='full')throw Error('Unexpected snapshot status');
   store(slug,result);return {data:result,cacheStatus:prior?'refreshed':'miss'};
  }catch(e){remove(slug);throw e}
 }
 return {load,stats:()=>({entries:entries.size,bytes})};
}
