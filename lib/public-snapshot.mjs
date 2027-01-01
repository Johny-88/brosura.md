import {brochureRouteKind,publicBusinessRow} from './public-seo-core.mjs';
import {publicSeoSettings} from './seo-settings.mjs';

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
  return {...data,business:publicBusinessRow(data.seo?{...b,seo:data.seo}:b)};
 };
}

// The share card needs artwork and name fields, never the business's catalogue.
export function createOgBusinessRequest({url,key,fetcher=fetch,managed=false}){
 if(!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url)||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key))throw Error('Invalid public backend');
 return async slug=>{
  if(typeof slug!=='string'||brochureRouteKind('/'+slug)!=='brochure')throw Error('Invalid public slug');
  const query=new URLSearchParams({
   select:'id,slug,custom_slug,name,city,published,access_status,logo_url,cover_url,logo:design->>logo,cover:design->>coverImage,sections:design->sections,gallery:brochure_content->gallery',
   published:'eq.true',access_status:'eq.active',or:'(custom_slug.eq.'+slug+',and(custom_slug.is.null,slug.eq.'+slug+'))',limit:'2'
  });
  const card=managed?await publicSeoSettings({url,key},'card',slug,fetcher):undefined;
  let rows=card===null?[]:[card];
  if(card===undefined){
   const response=await fetcher(url+'/rest/v1/businesses?'+query,{headers:{apikey:key},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(5000)});
   if(!response.ok)throw Error('Public card details unavailable');
   rows=await response.json();
  }
  if(!Array.isArray(rows)||rows.length>1)throw Error('Invalid public card details');
  if(!rows.length)return {data:{status:'missing'}};
  const b=rows[0];
  if(b?.published!==true||b.access_status!=='active'||(b.custom_slug||b.slug)!==slug||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(b.id||''))throw Error('Invalid public card business');
  const {id,name,city,custom_slug,published,access_status,logo_url,cover_url,logo,cover,sections,gallery}=b;
  return {data:{status:'full',business:{id,slug:b.slug,custom_slug,name,city,published,access_status,logo_url,cover_url,
   design:{logo,coverImage:cover,sections},brochure_content:{gallery},...(b.og_nonce?{seo:{business:{ro:{og_nonce:b.og_nonce}}}}:{})}}};
 };
}

 // Redirect lookups are public-only and only run after a missing canonical snapshot.
export function createAliasRequest({url,key,fetcher=fetch}){
 if(!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url)||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key))throw Error('Invalid public backend');
 return async function requestAlias(slug){
  if(!/^[a-z0-9-]{1,63}$/.test(slug))throw Error('Invalid public slug');
  const query=new URLSearchParams({select:'id,slug,custom_slug,slug_aliases,published,access_status',published:'eq.true',access_status:'eq.active',or:'(slug.eq.'+slug+',slug_aliases.cs.{'+slug+'})',limit:'2'});
  const res=await fetcher(url+'/rest/v1/businesses?'+query,{headers:{apikey:key},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});
  if(!res.ok)throw Error('Public alias lookup unavailable');
  const rows=await res.json();
  if(!Array.isArray(rows)||rows.length>1)throw Error('Ambiguous public alias');
  if(!rows.length)return null;
  const b=rows[0],target=b.custom_slug||b.slug;
  if(b.published!==true||b.access_status!=='active'||(b.slug!==slug&&!(Array.isArray(b.slug_aliases)&&b.slug_aliases.includes(slug)))||
   !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(b.id||'')||typeof target!=='string'||brochureRouteKind('/'+target)!=='brochure')throw Error('Invalid public alias');
  return target===slug?null:{id:b.id,slug:target};
 };
}

export async function resolvePublishedAlias(slug,requestAlias,loadSnapshot){
 const target=await requestAlias(slug);
 if(!target||target.slug===slug)return null;
 const {data}=await loadSnapshot(target.slug);
 if(data.status==='oversize')throw Error('Oversized public snapshot');
 if(data.status!=='full'||data.business.id!==target.id||(data.business.custom_slug||data.business.slug)!==target.slug)return null;
 return {slug:target.slug,data};
}
