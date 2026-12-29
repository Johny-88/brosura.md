import {directoryCatalogue,directoryQueryFilters} from './directory-landings.mjs';

const batchSize=500;
const maxRows=5000;
const columns='id,slug,custom_slug,name,category_key,city,description_ro,headline_ro,about_ro:brochure_content->about->>ro,published,access_status';

export async function loadDirectoryCatalogue({url,key,fetcher=fetch}){
 const {categoryKeys,cityNames}=directoryQueryFilters;
 const filters=['category_key.in.('+categoryKeys.join(',')+')',...cityNames.map(name=>'city.ilike."'+name+'"')];
 const query=new URLSearchParams({select:columns,published:'eq.true',access_status:'eq.active',order:'id.asc',or:'('+filters.join(',')+')'});
 const rows=[],deadline=AbortSignal.timeout(8000);
 let cursor=null;
 while(rows.length<=maxRows){
  query.set('limit',String(Math.min(batchSize,maxRows+1-rows.length)));
  if(cursor)query.set('id','gt.'+cursor);
  const result=await fetcher(url+'/rest/v1/businesses?'+query,{headers:{apikey:key},signal:deadline,cache:'no-store',redirect:'error'});
  if(!result.ok)throw Error('Public directory inventory unavailable');
  const batch=await result.json(),limit=Number(query.get('limit'));
  if(!Array.isArray(batch)||batch.length>limit)throw Error('Invalid directory inventory batch');
  for(const business of batch){
   if(typeof business?.id!=='string'||cursor&&business.id<=cursor)throw Error('Invalid directory inventory order');
   cursor=business.id;rows.push(business);
  }
  if(rows.length>maxRows)throw Error('Directory inventory exceeds the response budget');
  if(batch.length<limit)return directoryCatalogue(rows);
 }
 throw Error('Directory inventory exceeds the response budget');
}
