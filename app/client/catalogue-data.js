function sortedCatalogRows(rows){return rows.filter(i=>!i.deleted_at).slice().sort((a,b)=>(a.sort_position??Number.MAX_SAFE_INTEGER)-(b.sort_position??Number.MAX_SAFE_INTEGER)||String(a.created_at||'').localeCompare(String(b.created_at||''))||String(a.id).localeCompare(String(b.id)))}
function localizeBusiness(r,rows=[]){let cat=Object.hasOwn(categories,r.category_key)?r.category_key:'other';const items=sortedCatalogRows(rows.filter(i=>i.business_id===r.id&&i.published&&!i.moderation_hidden)).map(i=>[i.id,i.title_ro||'',i.title_ru||'',activeOffer(i)?Number(i.offer_price):i.price!=null?Number(i.price):null,cat,i.title_en||'',i.image_url,activeOffer(i),i.category,{ro:i.description_ro||'',ru:i.description_ru||'',en:i.description_en||''},i.price==null?null:Number(i.price),i.published,i.moderation_hidden,i.kind,i.offer_ends_at||null,itemCategoryLabel({content:r.brochure_content},i.category),cleanItemNote(i.item_note)]);return {id:r.id,slug:r.slug,customSlug:r.custom_slug||'',slugAliases:Array.isArray(r.slug_aliases)?r.slug_aliases:[],name:r.name,cat,bg:'#e6e9da',fg:'#374d3d',city:r.city,desc:{ro:r.description_ro||'',ru:r.description_ru||'',en:r.description_en||''},headline:{ro:r.headline_ro||'',ru:r.headline_ru||'',en:r.headline_en||''},contacts:{phones:r.contact_phone?[r.contact_phone]:[],website:r.website,...(r.contact_details||{})},content:r.brochure_content||{},logo:r.logo_url,coverPhoto:r.cover_url,design:r.design||{},items,access_status:r.access_status,published:r.published}}
async function designApi(table,method='GET',query='',body,authed=true,prefer='return=representation',timeout=0){const token=authed?session?.access_token:null,url=AUTH_URL.replace('/auth/v1','/rest/v1')+'/'+table+query,options={method,cache:'no-store',headers:{apikey:AUTH_KEY,Authorization:'Bearer '+(token||AUTH_KEY),'Content-Type':'application/json',Prefer:prefer},...(body?{body:JSON.stringify(body)}:{})};const result=timeout?await accountRequestJSON(url,options,timeout):null,res=result?result.res:await fetch(url,options);if(!res.ok){const details=(result?result.data:await res.json().catch(()=>({})))||{};const err=new Error('Request failed ('+res.status+')');err.code=details.code||'';err.status=res.status;throw err}return result?result.data:res.status===204?null:await res.json()}
const businessColumns='id,slug,custom_slug,slug_aliases,name,city,description_ro,description_ru,description_en,category_key,headline_ro,headline_ru,headline_en,logo_url,cover_url,contact_details,contact_phone,website,design,access_status,published,brochure_content';
let publicCatalogReady=false,publicCatalogError=false,publicRefresh=null,publicCatalogUpdatedAt=0,publicCatalogScope='',publicRefreshScope='';
async function publicCatalogueRequest(table,query){const url=AUTH_URL.replace('/auth/v1','/rest/v1')+'/'+table+query;for(let attempt=0;attempt<2;attempt++){const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),9000);try{const res=await fetch(url,{signal:controller.signal,cache:'no-cache',headers:{apikey:AUTH_KEY,Authorization:'Bearer '+AUTH_KEY}});if(!res.ok){const err=new Error('Catalogue request failed');err.status=res.status;throw err}const rows=await res.json();if(!Array.isArray(rows))throw Error('Invalid catalogue response');return rows}catch(err){if(attempt||err.status&&err.status<500&&err.status!==429)throw err}finally{clearTimeout(timer)}}}
// Stage 3: ordered cursor pages; empty response is the only end-of-data signal.
async function publicCataloguePages(table,query,request=publicCatalogueRequest){const rows=[];let cursor='';const pageSize=250;const maxPages=4000;for(let page=0;page<maxPages;page++){const batch=await request(table,query+'&order=id.asc&limit='+pageSize+(cursor?'&id=gt.'+encodeURIComponent(cursor):''));if(!Array.isArray(batch)||batch.length>pageSize)throw Error('Invalid catalogue page');if(!batch.length)return rows;for(const row of batch){const id=row?.id;if(typeof id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)||id<=cursor)throw Error('Invalid catalogue cursor');rows.push(row);cursor=id}}throw Error('Catalogue paging safety limit reached')}
function catalogueItemsByBusiness(rows){const groups=new Map();for(const row of rows){if(!groups.has(row.business_id))groups.set(row.business_id,[]);groups.get(row.business_id).push(row)}return groups}
const publicItemQuery='?select=id,business_id,title_ro,title_ru,title_en,description_ro,description_ru,description_en,item_note,price,offer_price,offer_ends_at,image_url,category,published,moderation_hidden,kind,deleted_at,sort_position,created_at&published=eq.true&deleted_at=is.null&moderation_hidden=eq.false';
function publicCatalogueScope(p){if(publicCatalogScope==='all'||session||readJSON(localStorage,'brosura-auth-v1')||p==='/')return 'all';const slug=p.split('/').filter(Boolean)[0];return typeof slug==='string'&&/^[a-z0-9-]{1,63}$/.test(slug)?slug:'all'}
async function fetchPublicCatalogue(scope,pages=publicCataloguePages){const bq='?select='+businessColumns+'&published=eq.true&access_status=eq.active';if(scope==='all')return Promise.all([pages('businesses',bq),pages('items',publicItemQuery)]);if(!/^[a-z0-9-]{1,63}$/.test(scope))throw Error('Invalid brochure scope');const bs=await pages('businesses',bq+'&or='+encodeURIComponent('(slug.eq.'+scope+',custom_slug.eq.'+scope+',slug_aliases.cs.{'+scope+'})'));if(bs.length>1)throw Error('Ambiguous brochure URL');if(!bs.length)return [[],[]];const id=bs[0].id;if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id))throw Error('Invalid business id');return [bs,await pages('items',publicItemQuery+'&business_id=eq.'+id)]}

const discoveryPageSize=24;
let discoveryState={key:'',rows:[],categories:[],total:0,hasMore:false,cursor:null,loading:false,error:false,updatedAt:0},discoveryGeneration=0,discoveryTimer=null,discoveryPromise=null,discoveryRestorePageId=null;
function usePagedDiscovery(){return !businessHost&&!session&&!readJSON(localStorage,'brosura-auth-v1')}
function discoveryWords(){return [...new Set(brochureSearchText(search).split(/\s+/).filter(Boolean))]}
function discoveryKey(){return JSON.stringify([filter,discoveryWords()])}
function discoveryIsCurrent(){return discoveryState.key===discoveryKey()}
function updateDiscoveryGallery(){if(path()!=='/'||!usePagedDiscovery())return;const x=scrollX,y=scrollY;if($('#home-filters'))$('#home-filters').innerHTML=homeFilters();if($('#gallery'))$('#gallery').innerHTML=gallery();window.scrollTo({left:x,top:y,behavior:'instant'});if(discoveryRestorePageId&&discoveryRestorePageId===publicPageHistoryId&&discoveryIsCurrent()&&!discoveryState.loading&&discoveryState.updatedAt&&$('#gallery')){discoveryRestorePageId=null;restorePublicPageScroll()}}
async function requestDiscoveryPage(category,words,after){
 const labels=Object.fromEntries(Object.entries(categories).map(([k,v])=>[k,Object.values(v).join(' ')]));
 const response=await designApi('rpc/brosura_discovery_page_v1','POST','',{p_after:after,p_limit:discoveryPageSize,p_category:category,p_words:words,p_labels:labels},false,'return=representation',12000);
 if(!response||!Array.isArray(response.businesses)||!Array.isArray(response.categories)||!Number.isSafeInteger(response.total)||response.total<0||typeof response.has_more!=='boolean'||response.businesses.length>discoveryPageSize)throw Error('Invalid discovery response');
 const ids=response.businesses.map(b=>b.id);let prior=after||'';
 for(const id of ids){if(typeof id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)||id<=prior)throw Error('Invalid discovery cursor');prior=id}
 if(!ids.length&&response.has_more)throw Error('Invalid empty discovery page');
 const items=ids.length?await publicCataloguePages('items',publicItemQuery+'&business_id=in.('+ids.join(',')+')'):[];
 const groups=catalogueItemsByBusiness(items);
 return {rows:response.businesses.map(b=>localizeBusiness(b,groups.get(b.id)||[])),categories:response.categories.filter(k=>Object.hasOwn(categories,k)),total:response.total,hasMore:response.has_more,cursor:ids.at(-1)||after};
}
function refreshDiscovery(force=false,more=false){
 if(path()!=='/'||!usePagedDiscovery())return Promise.resolve(false);
 const key=discoveryKey();
 if(discoveryState.loading&&discoveryState.key===key)return discoveryPromise||Promise.resolve(false);
 if(more&&(!discoveryIsCurrent()||!discoveryState.hasMore))return Promise.resolve(false);
 if(!more&&!force&&discoveryIsCurrent()&&!discoveryState.error&&Date.now()-discoveryState.updatedAt<30000){updateDiscoveryGallery();return Promise.resolve(true)}
 const generation=++discoveryGeneration,category=filter,words=discoveryWords(),previous=discoveryState;
 const append=more&&previous.key===key,after=append?previous.cursor:null;
 discoveryState={...(append||previous.key===key?previous:{key,rows:[],categories:previous.categories,total:0,hasMore:false,cursor:null,updatedAt:0}),key,loading:true,error:false};
 updateDiscoveryGallery();
 const promise=(async()=>{try{
  let result=await requestDiscoveryPage(category,words,after);
  if(generation!==discoveryGeneration||key!==discoveryKey())return false;
  // Refresh the already displayed depth, not only page one, to preserve scroll and back navigation.
  if(!append&&previous.key===key){while(result.hasMore&&result.rows.length<previous.rows.length){const page=await requestDiscoveryPage(category,words,result.cursor);if(generation!==discoveryGeneration||key!==discoveryKey())return false;result={...page,rows:[...result.rows,...page.rows]}}}
  const rows=append?[...previous.rows,...result.rows]:result.rows;
  if(new Set(rows.map(r=>r.id)).size!==rows.length)throw Error('Duplicate discovery rows');
  discoveryState={...result,key,rows,loading:false,error:false,updatedAt:Date.now()};
  return true;
 }catch{if(generation===discoveryGeneration&&key===discoveryKey())discoveryState={...discoveryState,loading:false,error:true,failedMore:append};return false}
 finally{if(generation===discoveryGeneration){discoveryPromise=null;updateDiscoveryGallery()}}})();
 discoveryPromise=promise;return promise;
}
function queueDiscoverySearch(){clearTimeout(discoveryTimer);++discoveryGeneration;discoveryPromise=null;discoveryState={...discoveryState,loading:false,error:false};updateDiscoveryGallery();discoveryTimer=setTimeout(()=>{if(path()==='/'&&usePagedDiscovery())void refreshDiscovery(true)},220)}
async function refreshPublicCatalog(scope='all'){if(publicRefresh){if(publicRefreshScope===scope)return publicRefresh;await publicRefresh;return refreshPublicCatalog(scope)}publicRefreshScope=scope;publicRefresh=(async()=>{try{const [bs,is]=await fetchPublicCatalogue(scope);const groups=catalogueItemsByBusiness(is),mapped=bs.map(b=>localizeBusiness(b,groups.get(b.id)||[]));catalog.splice(0,catalog.length,...mapped);publicCatalogScope=scope;publicCatalogError=false;publicCatalogUpdatedAt=Date.now();if(scope==='all'&&filter!=='all'&&!catalog.some(b=>b.cat===filter&&available(b)))filter='all';return true}catch{publicCatalogError=true;return false}finally{publicCatalogReady=true}})();try{return await publicRefresh}finally{publicRefresh=null;publicRefreshScope=''}}
