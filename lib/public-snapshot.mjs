// Public-only REST transport. Never forward cookie, user JWT or privileged API key.
export function createSnapshotRequest({url,key,fetcher=fetch}){
 if(!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url)||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key))throw Error('Invalid public backend');
 return async function requestSnapshot(slug,revision=null){
  if(!/^[a-z0-9-]{1,63}$/.test(slug))throw Error('Invalid public slug');
  const res=await fetcher(url+'/rest/v1/rpc/brosura_public_snapshot_v1',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({p_slug:slug,p_revision:revision}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});
  if(!res.ok)throw Error('Public snapshot unavailable');
  const data=await res.json();
  if(data?.status==='missing'||data?.status==='oversize')return data;
  if(!/^[a-f0-9-]{36}$/.test(data?.revision||''))throw Error('Invalid snapshot revision');
  if(data.status==='unchanged'&&/^[a-f0-9-]{36}$/.test(data.business_id||''))return data;
  const b=data.business;
  if(data.status!=='full'||!b||b.published!==true||b.access_status!=='active'||(b.custom_slug||b.slug)!==slug||!Array.isArray(data.items)||data.items.length>5000||data.items.some(i=>i.business_id!==b.id||i.published!==true||i.moderation_hidden||i.deleted_at))throw Error('Invalid public snapshot');
  return data;
 };
}
