import {businessOgCard,prelaunchRobots,isReservedBrochureSlug} from './public-seo-core.mjs';
import {resolvePublishedAlias} from './public-snapshot.mjs';
import {renderBusinessOg} from './business-og-renderer.mjs';

export function createBusinessOgHandler({origin,loadSnapshot,requestAlias,readImage,render=renderBusinessOg,now=Date.now}){
 const cache=new Map(),pending=new Map();

 async function imageFor(key,card){
  cache.delete(key);
  if(pending.has(key))return pending.get(key);
  if(pending.size>=12)throw Error('Share image capacity reached');
  const task=render(card,readImage).then(buffer=>{
   if(cache.size>=32)cache.delete(cache.keys().next().value);
   cache.set(key,{buffer,expires:now()+60000});
   return buffer;
  }).finally(()=>pending.delete(key));
  pending.set(key,task);
  return task;
 }

 return async (req,res)=>{
  res.setHeader('Cache-Control','private, no-store, max-age=0');
  res.setHeader('X-Robots-Tag',prelaunchRobots());
  res.setHeader('X-Content-Type-Options','nosniff');
  if(req.method!=='GET'&&req.method!=='HEAD'){
   res.setHeader('Allow','GET, HEAD');
   return res.status(405).end();
  }
  const query=new URL(req.url,origin).searchParams;
  const slug=query.get('slug'),version=query.get('v');
  if(query.size!==2||!(/^[a-z0-9-]{1,63}$/.test(slug||''))||isReservedBrochureSlug(slug)
   ||!(/^[1-9][0-9]{0,2}-[0-9a-f]{16}$/.test(version||'')))return res.status(404).end();

  try{
   let {data}=await loadSnapshot(slug);
   if(data.status==='oversize')throw Error('Oversized public snapshot');
   if(data.status==='missing'&&requestAlias){
    const target=await resolvePublishedAlias(slug,requestAlias,loadSnapshot);
    if(target){
     const current=businessOgCard(origin,target.data.business);
     if(current){res.setHeader('Location',current.url);return res.status(301).end()}
    }
   }
   if(data.status!=='full')return res.status(404).end();
   const business=data.business;
   const card=businessOgCard(origin,business);
   if(!card||(business.custom_slug||business.slug)!==slug)return res.status(404).end();
   if(card.version!==version){
    res.setHeader('Location',card.url);
    return res.status(302).end();
   }

   const key=business.id+':'+card.version;
   const saved=cache.get(key);
   const warm=saved&&saved.expires>now()?saved.buffer:null;
   if(req.method==='HEAD'&&!warm){
    res.setHeader('Content-Type','image/jpeg');
    res.setHeader('X-Brosura-OG','head');
    return res.status(200).end();
   }
   const buffer=warm||await imageFor(key,card);
   res.setHeader('Content-Type','image/jpeg');
   res.setHeader('X-Brosura-OG',warm?'hit':'miss');
   res.setHeader('Content-Length',String(buffer.length));
   return req.method==='HEAD'?res.status(200).end():res.status(200).send(buffer);
  }catch{
   res.setHeader('Retry-After','30');
   return res.status(503).end();
  }
 };
}
