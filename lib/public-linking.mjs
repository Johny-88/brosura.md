import {brochureRouteKind,publicBusinessText,searchableBusinessName,sitemapBrochurePaths} from './public-seo-core.mjs';

import {directoryCityKey} from './directory-landings.mjs';
import {contentTranslationGroups,translatedContentRow} from './content-translations.mjs';

const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const columns='id,slug,custom_slug,name,category_key,city,published,access_status';
const archiveSize=24;
const label=(value,max)=>typeof value==='string'?Array.from(value.trim().replace(/\s+/g,' ')).slice(0,max).join(''):'';
const fold=value=>label(value,120).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();

function telephoneSet(primary,additional){
 const candidates=[primary,...(Array.isArray(additional)?additional.slice(0,10):[])];
 return new Set(candidates.flatMap(value=>{
  if(typeof value!=='string'||!/^[+\d ()-]{8,24}$/.test(value))return [];
  const digits=value.replace(/\D/g,'').replace(/^00/,'');
  return /^0\d{8}$/.test(digits)?['373'+digits.slice(1)]:/^[1-9]\d{7,14}$/.test(digits)?[digits]:[];
 }));
}

function publicCopyKeys(values){
 return values.map(value=>fold(publicBusinessText(value,250))).filter(value=>value.length>=42&&new Set(value.split(/\s+/)).size>=4);
}

// Match public evidence only. Different storefront addresses can share a brand and phone number.
export async function hasEarlierBrochureDuplicate({url,key,fetcher=fetch},business){
 const contact=business.contact_details||{},phones=telephoneSet(business.contact_phone,contact.phones);
 const address=contact.addressPublic===true?publicBusinessText(contact.address,300):'';
 const authored=publicCopyKeys([business.brochure_content?.about?.ro,business.description_ro]);
 if(!phones.size||!uuid.test(business.id)||!searchableBusinessName(business.name)||!publicBusinessText(business.city,80)||(!address&&!authored.length))return false;
 const query=new URLSearchParams({
  select:'id,slug,custom_slug,published,access_status,contact_phone,phones:contact_details->phones,public_address:contact_details->>addressPublic,description_ro,about_ro:brochure_content->about->>ro,sections:design->sections,demo:design->>demo',
  published:'eq.true',access_status:'eq.active',name:'eq.'+business.name,city:'eq.'+business.city,
  id:'lt.'+business.id,order:'id.asc',limit:'12'
 });
 if(address){
  query.set('contact_details->>addressPublic','eq.true');
  query.set('contact_details->>address','eq.'+contact.address);
 }
 const response=await fetcher(url+'/rest/v1/businesses?'+query,{headers:{apikey:key},signal:AbortSignal.timeout(1800),cache:'no-store',redirect:'error'});
 if(!response.ok)throw Error('Duplicate brochure lookup unavailable');
 const rows=await response.json();
 if(!Array.isArray(rows)||rows.length>12)throw Error('Invalid duplicate brochure result');
 return rows.some(row=>{
  if(!(row?.id<business.id)||!publicListing(row,{name:business.name})||row.demo==='true'||Array.isArray(row.sections)&&!row.sections.includes('about')||
   ![...telephoneSet(row.contact_phone,row.phones)].some(phone=>phones.has(phone)))return false;
  const evidence=publicCopyKeys([row.about_ro||row.description_ro]);
  return address?row.public_address==='true'&&evidence.length>0:row.public_address!=='true'&&evidence.some(value=>authored.includes(value));
 });
}

function publicListing(row,{name:knownName}={}){
 if(row?.published!==true||row.access_status!=='active'||!uuid.test(row.id))return null;
 const path='/'+(row.custom_slug||row.slug||''),name=searchableBusinessName(knownName||row.name);
 if(brochureRouteKind(path)!=='brochure'||!name)return null;
 return {id:row.id,path,name,cityName:label(row.city,70)};
}

async function fetchListings({url,key,fetcher=fetch},filters,limit,timeout){
 const query=new URLSearchParams({select:columns,published:'eq.true',access_status:'eq.active',order:'id.asc',limit:String(limit),...filters});
 const response=await fetcher(url+'/rest/v1/businesses?'+query,{headers:{apikey:key},signal:AbortSignal.timeout(timeout),cache:'no-store',redirect:'error'});
 if(!response.ok)throw Error('Public brochure links unavailable');
 const rows=await response.json();
 if(!Array.isArray(rows)||rows.length>limit||rows.some((row,i)=>!uuid.test(row?.id)||i>0&&rows[i-1].id>=row.id))throw Error('Invalid public brochure links');
 return rows;
}

export const brochureArchivePath='/director/brosuri';

export async function loadBrochureArchive(backend,page){
 const raw=await fetchListings(backend,{offset:String((page-1)*archiveSize)},archiveSize+1,5000);
 const links=new Map();
 for(const row of raw.slice(0,archiveSize)){
  const listing=publicListing(row);
  if(listing&&!links.has(listing.path))links.set(listing.path,listing);
 }
 return {rows:[...links.values()],more:raw.length>archiveSize&&page<99999,found:page===1||raw.length>0};
}

export async function loadRelatedBrochures(backend,business){
 const category=business.category_key;
 if(!/^[a-z][a-z0-9_-]{0,39}$/.test(category||'')||category==='other'||!uuid.test(business.id))return [];
 const candidates=await fetchListings(backend,{category_key:'eq.'+category,id:'neq.'+business.id},24,1500);
 const city=directoryCityKey(business.city),current='/'+(business.custom_slug||business.slug);
 const seenPaths=new Set([current]),seenBrands=new Set([fold(business.name)+'@'+city]),sameCity=[],otherCities=[];
 for(const row of candidates){
  if(row.id===business.id||row.category_key!==category)continue;
  const listing=publicListing(row);
  if(!listing)continue;
  const place=directoryCityKey(row.city),brand=fold(listing.name)+'@'+place;
  if(seenPaths.has(listing.path)||seenBrands.has(brand))continue;
  seenPaths.add(listing.path);seenBrands.add(brand);
  (city&&city===place?sameCity:otherCities).push([listing.path,listing.name]);
 }
 return [...sameCity,...otherCities].slice(0,3);
}

export function brochureDiscoveryLinks(origin,business,items,related,now){
 const paths=new Set(sitemapBrochurePaths(origin,business,items,now).slice(1)),root='/'+(business.custom_slug||business.slug);
 const patches=contentTranslationGroups(business.translations),links=[];
 for(const item of items){
  const path=root+'/'+item.id;
  if(!paths.delete(path))continue;
  const translated=translatedContentRow(item,patches.get(item.id),'ro').row;
  links.push([path,{ro:label(translated.title_ro,120),ru:label(translated.title_ru,120),en:label(translated.title_en,120)}]);
 }
 return [...links,...related];
}
