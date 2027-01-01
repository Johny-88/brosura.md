// Public requests use the site's publishable credentials and their explicit, bounded projection.
export async function publicSeoSettings({url,key},kind,target,fetcher=fetch){
 const response=await fetcher(url+'/rest/v1/rpc/brosura_seo_public',{
  method:'POST',
  headers:{apikey:key,'Content-Type':'application/json'},
  body:JSON.stringify({p_kind:kind,p_target:target}),
  signal:AbortSignal.timeout(2500),cache:'no-store',redirect:'error'
 });
 // Allows rolling deployment on a backend that has not yet loaded the migration.
 if(response.status===404)return undefined;
 if(!response.ok)throw Error('SEO settings unavailable');
 return response.json();
}

export function createManagedAliasRequest(backend,legacy,fetcher=fetch){
 return async slug=>{
  const existing=await legacy(slug);
  if(existing)return existing;
  const target=await publicSeoSettings(backend,'redirect',slug,fetcher);
  if(!target)return null;
  if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(target.id||'')||!/^[a-z0-9-]{1,63}$/.test(target.slug||''))throw Error('Invalid managed redirect');
  return target;
 };
}
