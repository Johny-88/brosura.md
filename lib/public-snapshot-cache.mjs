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

/** Anonymous, already-published content only. No stale serving beyond the bounded CDN TTL. */
export function publicCdnPolicy(req,{preview=false,id,kind='brochure',validUntil=Infinity,now=Date.now()}={}){
 const host=String(req.headers?.host||'').split(':')[0].toLowerCase();
 if(preview||req.method!=='GET'||!['brosura.md','www.brosura.md'].includes(host)||req.headers?.cookie||req.headers?.authorization||req.headers?.range||!/^[a-f0-9-]{36}$/.test(id||''))return null;
 const url=new URL(req.url,'https://brosura.md'),allowed=kind==='media'?['key','w']:kind==='og'?['slug','v']:['route','mode','lang'];
 for(const key of url.searchParams.keys())if(!allowed.includes(key)||url.searchParams.getAll(key).length!==1)return null;
 if(kind==='brochure'&&((url.searchParams.has('mode')&&url.searchParams.get('mode')!=='data')||(url.searchParams.has('lang')&&!['ro','ru','en'].includes(url.searchParams.get('lang')))))return null;
 // Leave a second for transmission and freshness rounding at the edge.
 const ttl=Math.min(15,Math.floor((validUntil-now-1000)/1000));
 if(ttl<=0)return null;
 return {'Vercel-CDN-Cache-Control':'public, s-maxage='+ttl+', must-revalidate','Vercel-Cache-Tag':'brochure-'+id};
}
