// Bounded process-local public snapshot cache. Each request validates against a
// fresh database revision; no stale-on-error, negative cache or private/user data.
export function createPublicSnapshotCache(request,{maxEntries=128,maxBytes=16*1024*1024,maxEntryBytes=1024*1024,ttlMs=15*60*1000,now=Date.now}={}){
 const entries=new Map(),inFlight=new Map();let bytes=0;
 function remove(key){const item=entries.get(key);if(item){bytes-=item.bytes;entries.delete(key)}}
 function store(key,data){remove(key);const size=Buffer.byteLength(JSON.stringify(data));if(size>maxEntryBytes||size>maxBytes||maxEntries<1)return;
  while(entries.size>=maxEntries||bytes+size>maxBytes){const first=entries.keys().next().value;if(first===undefined)return;remove(first)}
  entries.set(key,{data,bytes:size,storedAt:now()});bytes+=size;
 }
 async function loadFresh(slug){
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
 function load(slug){const pending=inFlight.get(slug);if(pending)return pending;const task=loadFresh(slug).finally(()=>{if(inFlight.get(slug)===task)inFlight.delete(slug)});if(inFlight.size<256)inFlight.set(slug,task);return task}
 return {load,stats:()=>({entries:entries.size,bytes})};
}

// These documents are looked up only after a fresh publication and revision check.
export function createPublicDocumentCache({maxEntries=64,maxBytes=8*1024*1024,maxEntryBytes=512*1024,ttlMs=300000}={}){
 const entries=new Map();
 let used=0;
 function remove(key){
  const entry=entries.get(key);
  if(entry){entries.delete(key);used-=entry.bytes;}
 }
 function clear(slug){
  for(const [key,entry] of entries)if(entry.slug===slug)remove(key);
 }
 function get(key,revision,now){
  const entry=entries.get(key);
  if(!entry)return null;
  if(entry.revision!==revision||now>=entry.expires){remove(key);return null;}
  entries.delete(key);
  entries.set(key,entry);
  return entry.value;
 }
 function put(key,slug,revision,value,now){
  remove(key);
  const bytes=Buffer.byteLength(value.body);
  const expires=Math.min(value.validUntil,now+ttlMs);
  if(!value.found||expires<=now||bytes>maxEntryBytes||bytes>maxBytes||maxEntries<1)return;
  while(entries.size>=maxEntries||used+bytes>maxBytes)remove(entries.keys().next().value);
  entries.set(key,{slug,revision,expires,bytes,value});
  used+=bytes;
 }
 return {get,put,clear};
}

/** Short CDN lifetime for anonymous, already-authorized media bytes. */
export function publicMediaCdnPolicy(req,{preview=false,id}={}){
 const host=String(req.headers?.host||'').split(':')[0].toLowerCase();
 if(preview||req.method!=='GET'||!['brosura.md','www.brosura.md'].includes(host)||req.headers?.cookie||req.headers?.authorization||req.headers?.range||!/^[a-f0-9-]{36}$/.test(id||''))return null;
 const url=new URL(req.url,'https://brosura.md'),allowed=['key','w'];
 for(const key of url.searchParams.keys())if(!allowed.includes(key)||url.searchParams.getAll(key).length!==1)return null;
 return {'Vercel-CDN-Cache-Control':'public, s-maxage=15, must-revalidate','Vercel-Cache-Tag':'brochure-'+id};
}
