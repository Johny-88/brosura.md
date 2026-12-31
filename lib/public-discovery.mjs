import {publicBusinessRow} from './public-seo-core.mjs';

// Read-only anonymous first-page discovery. No cookies, JWTs or privileged keys.
// The SSR budget is bounded; if a page exceeds it the handler falls back to the normal client discovery.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const slug=/^[a-z0-9-]{1,63}$/;
const maxItems=2500,maxBytes=1024*1024;
export const offerColumns='id,business_id,title_ro,title_ru,title_en,description_ro,description_ru,description_en,item_note,price,offer_price,packages,offer_ends_at,image_url,category,published,moderation_hidden,kind,deleted_at,sort_position,created_at';
async function loadFirstOffers(read,ids){
 const items=[];let cursor='';
 for(let page=0;page<=10;page++){
  const q=new URLSearchParams({select:offerColumns,business_id:'in.('+[...ids].join(',')+')',published:'eq.true',deleted_at:'is.null',moderation_hidden:'eq.false',or:'(offer_price.not.is.null,packages.not.is.null)',price:'not.is.null',order:'id.asc',limit:'250'});
  if(cursor)q.set('id','gt.'+cursor);
  const batch=await read('items?'+q);
  if(!Array.isArray(batch)||batch.length>250)throw Error('Invalid offer page');
  if(!batch.length)break;
  for(const i of batch){
   if(!UUID.test(i.id)||i.id<=cursor||!ids.has(i.business_id)||i.published!==true||i.deleted_at||i.moderation_hidden||(i.offer_price==null&&!i.packages)||i.price==null)throw Error('Invalid public offer');
   cursor=i.id;
   const sale=i.offer_price!=null&&Number(i.offer_price)<Number(i.price)&&(!i.offer_ends_at||Date.parse(i.offer_ends_at)>Date.now());
   const packs=i.packages?.rows?.length&&(!i.packages.end||Date.parse(i.packages.end)>Date.now());
   if(sale||packs)items.push(i);
  }
  if(items.length>maxItems||page===10)throw Error('Discovery offers exceed SSR budget');
 }
 return items;
}

export async function loadFirstDiscovery({url,key,labels,fetcher=fetch}){
 if(!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url)||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key))throw Error('Invalid discovery backend');
 const headers={apikey:key,'Content-Type':'application/json'},deadline=AbortSignal.timeout(6500);
 async function read(path,options={}){
  const response=await fetcher(url+'/rest/v1/'+path,{...options,headers,signal:deadline,cache:'no-store',redirect:'error'});
  if(!response.ok)throw Error('Discovery unavailable');
  const raw=await response.text();
  if(Buffer.byteLength(raw)>maxBytes)throw Error('Discovery response exceeds SSR budget');
  return JSON.parse(raw);
 }
 const d=await read('rpc/brosura_discovery_page_v2',{method:'POST',body:JSON.stringify({p_after:null,p_limit:24,p_category:'all',p_words:[],p_labels:labels})});
 if(!Array.isArray(d.businesses)||d.businesses.length>24||!Array.isArray(d.categories)||!Number.isSafeInteger(d.total)||d.total<d.businesses.length||typeof d.has_more!=='boolean'||(!d.businesses.length&&d.has_more))throw Error('Invalid discovery page');
 let previous='';const ids=new Set();
 for(const b of d.businesses){
  if(!UUID.test(b.id)||b.id<=previous||b.published!==true||b.access_status!=='active'||!slug.test(b.custom_slug||b.slug)||Object.hasOwn(b,'owner_id'))throw Error('Invalid public business');
  previous=b.id;ids.add(b.id);
 }
 // The listing is useful even when the optional offer query is unavailable.
 const items=ids.size?await loadFirstOffers(read,ids).catch(()=>[]):[];
 const businesses=d.businesses.map(publicBusinessRow);
 const result={businesses,items,categories:d.categories,total:d.total,has_more:d.has_more};
 if(d.translation_ready===true&&ids.size)try{
  const translated=await read('rpc/brosura_content_translations',{method:'POST',
   body:JSON.stringify({p_business_ids:[...ids],p_item_ids:items.map(i=>i.id)})});
  for(const b of businesses)if(Array.isArray(translated?.[b.id]))b.translations=translated[b.id];
  if(Buffer.byteLength(JSON.stringify(result))>maxBytes)for(const b of businesses)delete b.translations;
 }catch{/* Keep published originals available during a read outage. */}
 if(Buffer.byteLength(JSON.stringify(result))<=maxBytes)return result;
 result.items=[];
 if(Buffer.byteLength(JSON.stringify(result))>maxBytes)throw Error('Discovery seed exceeds SSR budget');
 return result;
}
