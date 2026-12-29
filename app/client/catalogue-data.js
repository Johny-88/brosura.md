function sortedCatalogRows(rows){return rows.filter(i=>!i.deleted_at).slice().sort((a,b)=>(a.sort_position??Number.MAX_SAFE_INTEGER)-(b.sort_position??Number.MAX_SAFE_INTEGER)||String(a.created_at||'').localeCompare(String(b.created_at||''))||String(a.id).localeCompare(String(b.id)))}
function localizeBusiness(r,rows=[],{preview=false}={}){
 const engine=contentTranslationEngine,groups=engine.contentTranslationGroups(r.translations);
 const businessPatches=groups.get(null),projectBusiness=()=>engine.translatedContentRow(r,businessPatches,lang,{preview});
 let cachedLanguage='',cache;
 const localeBusiness=()=>{if(cachedLanguage!==lang){cache=projectBusiness();cachedLanguage=lang}return cache};
 const flat=projectBusiness().row,cat=Object.hasOwn(categories,r.category_key)?r.category_key:'other';
 const items=sortedCatalogRows(rows.filter(i=>i.business_id===r.id&&i.published&&!i.moderation_hidden)).map(raw=>{
  const patches=groups.get(raw.id),project=()=>engine.translatedContentRow(raw,patches,lang,{preview});
  const i=project().row,active=activeOffer(i);
  const item=[i.id,i.title_ro||'',i.title_ru||'',active?Number(i.offer_price):i.price!=null?Number(i.price):null,cat,
   i.title_en||'',safeWeb(i.image_url),active,i.category,{ro:i.description_ro||'',ru:i.description_ru||'',en:i.description_en||''},
   i.price==null?null:Number(i.price),i.published,i.moderation_hidden,i.kind,i.offer_ends_at||null,
   itemCategoryLabel({content:r.brochure_content},i.category),cleanItemNote(i.item_note),paymentDestination(i.destination_url),
   i.packages||null,i.extra_images||null];
  if(groups.size)Object.defineProperties(item,{
   15:{enumerable:true,get(){
    const b=localeBusiness(),category=i.category;
    return b.categories.get(category)||(itemCategoryLabel({content:b.row.brochure_content},category)!==category?
     itemCategoryLabel({content:b.row.brochure_content},category):project().categories.get(category)||category);
   }},
   16:{enumerable:true,get:()=>cleanItemNote(project().row.item_note)}
  });
  return item;
 });
 const localized={
  id:r.id,slug:r.slug,customSlug:r.custom_slug||'',slugAliases:Array.isArray(r.slug_aliases)?r.slug_aliases:[],name:r.name,cat,bg:'#e6e9da',
  fg:'#374d3d',city:r.city,desc:{ro:flat.description_ro||'',ru:flat.description_ru||'',en:flat.description_en||''},
  headline:{ro:flat.headline_ro||'',ru:flat.headline_ru||'',en:flat.headline_en||''},
  contacts:{phones:r.contact_phone?[r.contact_phone]:[],website:r.website,...(localeBusiness().row.contact_details||{})},
  content:displayMediaValues(r.brochure_content||{}),logo:safeWeb(r.logo_url),coverPhoto:safeWeb(r.cover_url),design:displayMediaValues(r.design||{}),
  items,access_status:r.access_status,published:r.published
 };
 if(businessPatches)Object.defineProperties(localized,{
  content:{enumerable:true,get:()=>displayMediaValues(localeBusiness().row.brochure_content||{})},
  design:{enumerable:true,get:()=>displayMediaValues(localeBusiness().row.design||{})},
  translatedCategories:{get:()=>localeBusiness().categories}
 });
 return localized;
}
async function designApi(table,method='GET',query='',body,authed=true,prefer='return=representation',timeout=0){const token=authed?session?.access_token:null,url=AUTH_URL.replace('/auth/v1','/rest/v1')+'/'+table+query,options={method,cache:'no-store',headers:{apikey:AUTH_KEY,Authorization:'Bearer '+(token||AUTH_KEY),'Content-Type':'application/json',Prefer:prefer},...(body?{body:JSON.stringify(canonicalMediaValues(body))}:{})};const result=timeout?await accountRequestJSON(url,options,timeout):null,res=result?result.res:await fetch(url,options);if(!res.ok){const details=(result?result.data:await res.json().catch(()=>({})))||{};const consumerStatus=/^Consumer account (suspended|blocked|deleted)$/.exec(details.message||'')?.[1];if(consumerStatus&&token===session?.access_token)applyConsumerRestriction(consumerStatus);const reason=['BROSURA_EXTERNAL_LINK','BROSURA_PAYMENT_NOT_AVAILABLE','BROSURA_INVALID_CHECKOUT_URL'].includes(details.message)?details.message:'Request failed ('+res.status+')';const err=new Error(reason);err.code=details.code||'';err.status=res.status;throw err}return result?result.data:res.status===204?null:await res.json()}
const businessColumns='id,slug,custom_slug,slug_aliases,name,city,description_ro,description_ru,description_en,category_key,headline_ro,headline_ru,headline_en,logo_url,cover_url,contact_details,contact_phone,website,design,access_status,published,brochure_content';
let publicCatalogReady=false,publicCatalogError=false,publicRefresh=null,publicCatalogUpdatedAt=0,publicCatalogScope='',publicRefreshScope='';
async function publicCatalogueRequest(table,query){const url=AUTH_URL.replace('/auth/v1','/rest/v1')+'/'+table+query;for(let attempt=0;attempt<2;attempt++){const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),9000);try{const res=await fetch(url,{signal:controller.signal,cache:'no-cache',headers:{apikey:AUTH_KEY,Authorization:'Bearer '+AUTH_KEY}});if(!res.ok){const err=new Error('Catalogue request failed');err.status=res.status;throw err}const rows=await res.json();if(!Array.isArray(rows))throw Error('Invalid catalogue response');return rows}catch(err){if(attempt||err.status&&err.status<500&&err.status!==429)throw err}finally{clearTimeout(timer)}}}
// Stage 3: ordered cursor pages; empty response is the only end-of-data signal.
async function publicCataloguePages(table,query,request=publicCatalogueRequest){const rows=[];let cursor='';const pageSize=250;const maxPages=4000;for(let page=0;page<maxPages;page++){const batch=await request(table,query+'&order=id.asc&limit='+pageSize+(cursor?'&id=gt.'+encodeURIComponent(cursor):''));if(!Array.isArray(batch)||batch.length>pageSize)throw Error('Invalid catalogue page');if(!batch.length)return rows;for(const row of batch){const id=row?.id;if(typeof id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)||id<=cursor)throw Error('Invalid catalogue cursor');rows.push(row);cursor=id}}throw Error('Catalogue paging safety limit reached')}
function catalogueItemsByBusiness(rows){const groups=new Map();for(const row of rows){if(!groups.has(row.business_id))groups.set(row.business_id,[]);groups.get(row.business_id).push(row)}return groups}
const publicItemQuery='?select=id,business_id,title_ro,title_ru,title_en,description_ro,description_ru,description_en,item_note,price,offer_price,offer_ends_at,image_url,extra_images,destination_url,packages,category,published,moderation_hidden,kind,deleted_at,sort_position,created_at&published=eq.true&deleted_at=is.null&moderation_hidden=eq.false';
function publicCatalogueScope(p){const slug=p.split('/').filter(Boolean)[0];return typeof slug==='string'&&/^[a-z0-9-]{1,63}$/.test(slug)?'brochure:'+slug:'missing:'}
function savedCatalogueScope(){const slugs=[...new Set([...state.favorites,...state.webFollows,...state.alerts].map(k=>String(k).split('/')[0]).filter(k=>/^[a-z0-9-]{1,63}$/.test(k)))].sort();return 'saved:'+session?.user?.id+':'+slugs.join(',')}
async function fetchSavedCatalogue(scope,pages=publicCataloguePages){
 const slugs=scope.split(':')[2]?.split(',').filter(k=>/^[a-z0-9-]{1,63}$/.test(k))||[],businesses=new Map(),items=new Map();
 for(let n=0;n<slugs.length;n+=20){const batch=slugs.slice(n,n+20),list=batch.join(','),or=['slug.in.('+list+')','custom_slug.in.('+list+')',...batch.map(k=>'slug_aliases.cs.{'+k+'}')].join(',');const rows=await pages('businesses','?select='+businessColumns+'&published=eq.true&access_status=eq.active&or='+encodeURIComponent('('+or+')'));for(const b of rows){if(b.published&&b.access_status==='active'&&/^[0-9a-f-]{36}$/.test(b.id))businesses.set(b.id,b)}}
 const ids=[...businesses.keys()];for(let n=0;n<ids.length;n+=20){const rows=await pages('items',publicItemQuery+'&business_id=in.('+ids.slice(n,n+20).join(',')+')');for(const i of rows){if(businesses.has(i.business_id)&&i.published&&!i.moderation_hidden&&!i.deleted_at)items.set(i.id,i)}}
 return [[...businesses.values()],[...items.values()]];
}
async function attachCatalogueTranslations(businesses,items){
 for(let i=0;i<businesses.length;i+=24){
  const group=businesses.slice(i,i+24),ids=new Set(group.map(b=>b.id));
  const itemIds=items.filter(item=>ids.has(item.business_id)).map(item=>item.id);
  try{
   const requests=[];
   for(let n=0;n<Math.max(1,itemIds.length);n+=2500)requests.push(designApi(
    'rpc/brosura_content_translations','POST','',{p_business_ids:[...ids],p_item_ids:itemIds.slice(n,n+2500)},false,'return=representation',4500));
   const results=await Promise.all(requests);
   for(const b of group)b.translations=results.flatMap((data,n)=>Array.isArray(data?.[b.id])?
    data[b.id].filter(patch=>n===0||patch.item!==null):[]);
  }catch{/* Existing catalogue content remains usable during a translation database outage. */}
 }
}
async function resolvePendingCatalogueTarget(key){const slug=String(key||'').split('/')[0];if(!/^[a-z0-9-]{1,63}$/.test(slug)||slug==='all')return null;try{const [bs,is]=await fetchPublicCatalogue(slug);if(bs.length!==1)return null;await attachCatalogueTranslations(bs,is);return localizeBusiness(bs[0],is)}catch{return null}}
async function fetchPublicCatalogue(scope,pages=publicCataloguePages){const bq='?select='+businessColumns+'&published=eq.true&access_status=eq.active';if(scope==='all')return Promise.all([pages('businesses',bq),pages('items',publicItemQuery)]);if(!/^[a-z0-9-]{1,63}$/.test(scope))throw Error('Invalid brochure scope');const bs=await pages('businesses',bq+'&or='+encodeURIComponent('(slug.eq.'+scope+',custom_slug.eq.'+scope+',slug_aliases.cs.{'+scope+'})'));if(bs.length>1)throw Error('Ambiguous brochure URL');if(!bs.length)return [[],[]];const id=bs[0].id;if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id))throw Error('Invalid business id');return [bs,await pages('items',publicItemQuery+'&business_id=eq.'+id)]}

const discoveryPageSize=24;
let discoveryState={key:'',rows:[],categories:[],total:0,hasMore:false,cursor:null,loading:false,error:false,updatedAt:0},discoveryGeneration=0,discoveryTimer=null,discoveryPromise=null,discoveryRestorePageId=null;
function usePagedDiscovery(){return !businessHost}
function discoveryWords(){return [...new Set(brochureSearchText(search).split(/\s+/).filter(Boolean))]}
function discoveryKey(){return JSON.stringify([filter,discoveryWords()])}
function discoveryIsCurrent(){return discoveryState.key===discoveryKey()}
function updateDiscoveryGallery(){if(path()!=='/'||!usePagedDiscovery())return;const x=scrollX,y=scrollY;if($('#home-filters'))$('#home-filters').innerHTML=homeFilters();if($('#gallery'))$('#gallery').innerHTML=gallery();window.scrollTo({left:x,top:y,behavior:'instant'});if(discoveryRestorePageId&&discoveryRestorePageId===publicPageHistoryId&&discoveryIsCurrent()&&!discoveryState.loading&&discoveryState.updatedAt&&$('#gallery')){discoveryRestorePageId=null;restorePublicPageScroll()}refreshScroll?.schedule()}
async function requestDiscoveryPage(category,words,after){
 const labels=Object.fromEntries(Object.entries(categories).map(([k,v])=>[k,Object.values(v).join(' ')]));
 const response=await designApi('rpc/brosura_discovery_page_v2','POST','',{p_after:after,p_limit:discoveryPageSize,p_category:category,p_words:words,p_labels:labels},false,'return=representation',12000);
 if(!response||!Array.isArray(response.businesses)||!Array.isArray(response.categories)||!Number.isSafeInteger(response.total)||response.total<0||typeof response.has_more!=='boolean'||response.businesses.length>discoveryPageSize)throw Error('Invalid discovery response');
 const ids=response.businesses.map(b=>b.id);let prior=after||'';
 for(const id of ids){if(typeof id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)||id<=prior)throw Error('Invalid discovery cursor');prior=id}
 if(!ids.length&&response.has_more)throw Error('Invalid empty discovery page');
 const items=ids.length?await publicCataloguePages('items',publicItemQuery+'&or=(offer_price.not.is.null,packages.not.is.null)&price=not.is.null&business_id=in.('+ids.join(',')+')'):[];
 if(response.translation_ready===true)await attachCatalogueTranslations(response.businesses,items);
 const groups=catalogueItemsByBusiness(items);
 return {rows:response.businesses.map(b=>localizeBusiness(b,groups.get(b.id)||[])),categories:response.categories.filter(k=>Object.hasOwn(categories,k)),total:response.total,hasMore:response.has_more,cursor:ids.at(-1)||after};
}
function refreshDiscovery(force=false,more=false){
 if(path()!=='/'||!usePagedDiscovery())return Promise.resolve(false);
 const key=discoveryKey();
 if(discoveryState.loading&&discoveryState.key===key)return discoveryPromise||Promise.resolve(false);
 if(more&&(!discoveryIsCurrent()||!discoveryState.hasMore))return Promise.resolve(false);
 if(!more&&!force&&discoveryIsCurrent()&&!discoveryState.error&&Date.now()-discoveryState.updatedAt<30000&&(!refreshScroll?.pending||discoveryState.rows.length>=refreshDiscoveryDepth)){updateDiscoveryGallery();return Promise.resolve(true)}
 const generation=++discoveryGeneration,category=filter,words=discoveryWords(),previous=discoveryState;
 const append=more&&previous.key===key,after=append?previous.cursor:null;
 discoveryState={...(append||previous.key===key?previous:{key,rows:[],categories:previous.categories,total:0,hasMore:false,cursor:null,updatedAt:0}),key,loading:true,error:false};
 updateDiscoveryGallery();
 const promise=(async()=>{try{
  let result=await requestDiscoveryPage(category,words,after);
  if(generation!==discoveryGeneration||key!==discoveryKey())return false;
  // Refresh the already displayed depth, not only page one, to preserve scroll and back navigation.
  if(!append){while(result.hasMore&&result.rows.length<Math.max(previous.key===key?previous.rows.length:0,refreshScroll?.pending?refreshDiscoveryDepth:0)){const page=await requestDiscoveryPage(category,words,result.cursor);if(generation!==discoveryGeneration||key!==discoveryKey())return false;result={...page,rows:[...result.rows,...page.rows]}}}
  const rows=append?[...previous.rows,...result.rows]:result.rows;
  if(new Set(rows.map(r=>r.id)).size!==rows.length)throw Error('Duplicate discovery rows');
  discoveryState={...result,key,rows,loading:false,error:false,updatedAt:Date.now()};refreshDiscoveryDepth=0;
  return true;
 }catch{if(generation===discoveryGeneration&&key===discoveryKey())discoveryState={...discoveryState,loading:false,error:true,failedMore:append};return false}
 finally{if(generation===discoveryGeneration){discoveryPromise=null;updateDiscoveryGallery()}}})();
 discoveryPromise=promise;return promise;
}
function queueDiscoverySearch(){clearTimeout(discoveryTimer);++discoveryGeneration;discoveryPromise=null;discoveryState={...discoveryState,loading:false,error:false};updateDiscoveryGallery();discoveryTimer=setTimeout(()=>{if(path()==='/'&&usePagedDiscovery())void refreshDiscovery(true)},220)}
async function fetchScopedPublicSnapshot(slug){if(!/^[a-z0-9-]{1,63}$/.test(slug))throw Error('Invalid public slug');const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);try{const res=await fetch('/api/public-page?mode=data&route='+encodeURIComponent(slug),{cache:'no-store',credentials:'omit',signal:controller.signal});if(res.status===404)return [[],[]];if(!res.ok)throw Error('Public snapshot unavailable');const d=await res.json();if(!Array.isArray(d.businesses)||d.businesses.length!==1||!Array.isArray(d.items)||d.items.length>5000||d.businesses[0].published!==true||d.businesses[0].access_status!=='active'||(d.businesses[0].custom_slug||d.businesses[0].slug)!==slug||d.items.some(i=>i.business_id!==d.businesses[0].id||i.published!==true||i.moderation_hidden||i.deleted_at))throw Error('Invalid public snapshot');return [d.businesses,d.items]}finally{clearTimeout(timer)}}
async function refreshPublicCatalog(scope='all'){if(publicRefresh){if(publicRefreshScope===scope)return publicRefresh;await publicRefresh;return refreshPublicCatalog(scope)}publicRefreshScope=scope;publicRefresh=(async()=>{try{const [bs,is]=await (scope==='all'?fetchPublicCatalogue(scope):scope.startsWith('saved:')?fetchSavedCatalogue(scope):scope.startsWith('brochure:')?fetchScopedPublicSnapshot(scope.slice(9)):Promise.resolve([[],[]]));if(scope==='all'||scope.startsWith('saved:'))await attachCatalogueTranslations(bs,is);const groups=catalogueItemsByBusiness(is),mapped=bs.map(b=>localizeBusiness(b,groups.get(b.id)||[]));catalog.splice(0,catalog.length,...mapped);publicCatalogScope=scope;publicCatalogError=false;publicCatalogUpdatedAt=Date.now();if(scope==='all'&&filter!=='all'&&!catalog.some(b=>b.cat===filter&&available(b)))filter='all';return true}catch{if(scope!=='all'){catalog.splice(0);publicCatalogScope=scope}publicCatalogError=true;return false}finally{publicCatalogReady=true}})();try{return await publicRefresh}finally{publicRefresh=null;publicRefreshScope=''}}
