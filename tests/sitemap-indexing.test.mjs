import {test} from 'node:test';
import assert from 'node:assert/strict';
import {indexingSite,robotsText} from '../lib/indexing-site.mjs';
import {publicSeo,sitemapBrochurePaths} from '../lib/public-seo-core.mjs';
import {sitemapInventorySlice} from '../lib/sitemaps.mjs';

const directory='https://brosura.md',marketing='https://business.brosura.md';
const env={VERCEL_ENV:'production',VERCEL_GIT_COMMIT_REF:'main',BROSURA_PUBLIC_INDEXING:'enabled'};
const id=n=>'77000000-0000-4000-8000-'+String(n).padStart(12,'0');
const business={id:id(1),name:'Fixture Shop',slug:'old',custom_slug:'fixture',published:true,access_status:'active',category_key:'other'};
const item={id:id(21),business_id:business.id,title_ro:'Cafea de specialitate',kind:'product',published:true,category:'Cafea',
 description_ro:'Cafea proaspăt prăjită, direct de la producătorii parteneri.',price:45};
const otherItems=[{...item,id:id(22)}, {...item,id:id(23),kind:'service',title_ro:'Degustare de cafea'},
 {...item,id:id(24),title_ro:'Produs 1',description_ro:''},{...item,id:id(25),published:false},
 {...item,id:id(26),moderation_hidden:true},{...item,id:id(27),deleted_at:'2026-01-01'},{...item,id:id(28),business_id:id(2)}];
const items=[item,...otherItems];

test('only explicitly released canonical production hosts advertise sitemaps',()=>{
 for(const [host,origin] of [['brosura.md',directory],['business.brosura.md',marketing]]){
  const site=indexingSite(host,{env});
  assert.equal(site.released,true);
  assert.equal(site.origin,origin);
  const robots=robotsText(site);
  assert.match(robots,/Allow: \/\n/);
  assert(!robots.includes('Disallow: /\n'));
  assert(robots.includes('Sitemap: '+origin+'/sitemap.xml'));
 }
 for(const host of ['www.brosura.md','affiliates.brosura.md','untrusted.vercel.app'])assert.equal(indexingSite(host,{env}).released,false);
 assert.equal(indexingSite('brosura.md',{env:{...env,VERCEL_GIT_COMMIT_REF:'feature/seo-foundation'}}).released,false);
 assert.equal(indexingSite('brosura.md',{env:{...env,BROSURA_PUBLIC_INDEXING:''}}).released,false);
 assert.equal(indexingSite('fixture.vercel.app',{env,preview:{origin:'https://fixture.vercel.app'}}).released,false);
 assert.deepEqual(sitemapInventorySlice(2500),{inventoryPage:1,start:9996,end:10000});
 assert.deepEqual(sitemapInventorySlice(2501),{inventoryPage:2,start:0,end:4});
});

test('the optional training block leaves search crawlers on the existing public path rules',()=>{
 for(const host of ['brosura.md','business.brosura.md']){
  const site=indexingSite(host,{env});
  const [search,training]=robotsText(site,{blockTraining:true}).trimEnd().split('\n\n');
  assert.equal(search,robotsText(site).trimEnd());
  assert.match(search,/\nDisallow: \/api\/\nAllow: \/api\/media\nAllow: \/api\/business-og\n/);
  assert.equal(training,'User-agent: GPTBot\nUser-agent: ClaudeBot\nDisallow: /');
  const locked=indexingSite(host,{env:{...env,BROSURA_PUBLIC_INDEXING:''}});
  assert.equal(robotsText(locked,{blockTraining:true}),'User-agent: *\nDisallow: /\n');
 }
});

test('sitemap and page policy select the same canonical item URLs',()=>{
 const paths=sitemapBrochurePaths(directory,business,items);
 assert.deepEqual(paths,['/fixture','/fixture/'+id(21),'/fixture/'+id(23)]);
 for(const row of items){
  const path='/fixture/'+row.id;
  const seo=publicSeo({origin:directory,business,items,path,rendered:{found:true},indexing:true});
  assert.equal(!!seo?.sitemapCandidate,paths.includes(path));
 }
 const thin=publicSeo({origin:directory,business,items,path:'/fixture/'+id(24),rendered:{found:true},indexing:true});
 assert.equal(thin.robots,'noindex, follow');
 const cat=publicSeo({origin:directory,business,items,path:'/fixture/category/filter-discount',rendered:{found:true},indexing:true});
 assert.equal(cat.robots,'noindex, follow');
 assert.deepEqual(sitemapBrochurePaths(directory,{...business,published:false},items),[]);
 assert.deepEqual(sitemapBrochurePaths(directory,{...business,access_status:'suspended'},items),[]);
});

function serve(handler,host,part,method='GET',extra={}){
 return new Promise((resolve,reject)=>{
  const headers={};let status;
  Promise.resolve(handler({method,headers:{host},url:'/api/sitemap?part='+part,...extra},{
   setHeader(k,v){headers[k]=v},
   status(s){status=s;return this},
   send(body){resolve({status,body,headers})},
   end(){resolve({status,headers})}
  })).catch(reject);
 });
}

test('live sitemap handlers use public snapshots and reflect publication changes and host boundaries',async t=>{
 const envBefore={...process.env};
 const releaseEnv={...env,BROSURA_AI_TRAINING:'block'};
 Object.assign(process.env,releaseEnv);
 t.after(()=>{for(const key of Object.keys(releaseEnv))envBefore[key]===undefined?delete process.env[key]:process.env[key]=envBefore[key]});
 let paused=false,suspended=false,thinInventory=false;
 const mediaPath=n=>id(99)+'/'+business.id+'/'+id(n)+'.png';
 const storageImage=n=>directory+'/api/media?key='+encodeURIComponent(mediaPath(n));
 const mediaBusiness={...business,logo_url:storageImage(50),cover_url:storageImage(51),brochure_content:{gallery:[storageImage(52)]},
  design:{sections:['profile','gallery','products','services']}};
 const requests=[];
 t.mock.method(globalThis,'fetch',async (url,opts)=>{
  const path=new URL(url).pathname;
  if(path.includes('/storage/')){
   assert.equal(opts.method,'GET');
   assert.equal(opts.headers.Range,'bytes=0-0');
   assert(!path.endsWith(id(52)+'.png'));
   if(path.endsWith(id(51)+'.png'))return new Response(null,{status:404});
   return new Response(Uint8Array.of(137),{status:206,headers:{'content-type':'image/png','content-length':'1','content-range':'bytes 0-0/234'}});
  }
  const fn=path.split('/').at(-1),body=JSON.parse(opts.body);
  requests.push([fn,body]);
  if(fn==='brosura_seo_public')return Response.json(body.p_kind==='landing_exclusions'?[]:{});
  if(fn==='homepage_preview_status')return Response.json({paused,allowed:false});
  if(fn==='brosura_media_visible')return Response.json(body.p_key!==mediaPath(52));
  if(fn==='brosura_sitemap_v1'){
   if(body.p_kind==='index')return Response.json([{kind:'business',prefix:'77',count:1},{kind:'item',prefix:'77',count:8}]);
   assert.equal(body.p_kind,'business');
   return Response.json(['/fixture']);
  }
  assert.equal(fn,'brosura_public_snapshot_v1');
  assert.equal(body.p_slug,'fixture');
  return Response.json(suspended?{status:'missing'}:{status:'full',revision:id(thinInventory?91:90),business:mediaBusiness,
   items:thinInventory?[]:items.filter(row=>row.published&&!row.moderation_hidden&&!row.deleted_at&&row.business_id===business.id)});
 });
 const {default:handler}=await import('../api/sitemap.mjs?release-test');
 const get=(host,part)=>serve(handler,host,part);
 const robots=await get('brosura.md','robots');
 assert.match(robots.body,/Sitemap: https:\/\/brosura.md\/sitemap.xml/);
 assert.match(robots.body,/User-agent: GPTBot\nUser-agent: ClaudeBot\nDisallow: \/\n$/);
 const index=await get('brosura.md','index');
 assert.equal(index.status,200);
 assert.match(index.body,/sitemap-catalogue-77-1.xml/);
 const child=await get('brosura.md','catalogue-77-1');
 assert.equal(child.status,200);
 assert.match(child.body,new RegExp(id(21)));
 assert.match(child.body,new RegExp(id(23)));
 for(const n of [22,24,25,26,27,28])assert(!child.body.includes(id(n)));
 assert(!child.body.includes('<lastmod>'));
 assert.match(child.body,/xmlns:image=/);
 assert(child.body.includes('<image:loc>'+storageImage(50)+'</image:loc>'));
 assert(!child.body.includes(storageImage(51)));
 assert(!child.body.includes(storageImage(52)));
 assert(!child.body.includes('&amp;w='));
 assert.equal(requests.filter(([fn])=>fn==='brosura_public_snapshot_v1').length,2);
 thinInventory=true;
 const emptyIndex=await get('brosura.md','index');
 assert.equal(emptyIndex.status,200);
 assert.doesNotMatch(emptyIndex.body,/sitemap-catalogue-77-1.xml/);
 assert.equal((await get('brosura.md','catalogue-77-1')).status,404);
 const homeSitemap=await get('brosura.md','home');
 assert.match(homeSitemap.body,/<loc>https:\/\/brosura.md\/director\/despre<\/loc>/);
 thinInventory=false;
 const m=await get('business.brosura.md','home');
 assert.equal(m.status,200);
 assert.match(m.body,/<loc>https:\/\/business.brosura.md\/<\/loc>/);
 assert.equal((await get('business.brosura.md','catalogue-77-1')).status,404);
 assert.equal((await get('affiliates.brosura.md','index')).status,404);
 assert.equal((await serve(handler,'brosura.md','index','HEAD')).body,undefined);
 const {default:pageHandler}=await import('../api/public-page.mjs?indexing-test');
 const readPage=path=>serve(pageHandler,'brosura.md','','GET',{url:'/'+path,query:{route:path}});
 const canonicalPage=await readPage('fixture/'+id(21));
 assert.equal(canonicalPage.status,200);
 assert.equal(canonicalPage.headers['X-Robots-Tag'],'index, follow');
 assert.match(canonicalPage.body,/<meta name="robots" content="index, follow"/);
 assert(canonicalPage.body.includes('href="'+directory+'/fixture/'+id(21)+'"'));
 const thinPage=await readPage('fixture/'+id(24));
 assert.equal(thinPage.status,200);
 assert.equal(thinPage.headers['X-Robots-Tag'],'noindex, follow');
 assert.match(thinPage.body,/<meta name="robots" content="noindex, follow"/);
 const duplicatePage=await readPage('fixture/'+id(22));
 assert(duplicatePage.body.includes('href="'+directory+'/fixture/'+id(21)+'"'));
 assert.equal((await readPage('fixture/'+id(27))).status,404);
 const {default:homepageHandler}=await import('../api/homepage-preview.mjs?indexing-test');
 const marketingPage=await serve(homepageHandler,'business.brosura.md','','GET',{url:'/',query:{mode:'home'}});
 assert.equal(marketingPage.status,200);
 assert.equal(marketingPage.headers['X-Robots-Tag'],'index, follow');
 assert.match(marketingPage.body,/<meta name="robots" content="index, follow"/);
 const home=(url,host='brosura.md')=>serve(homepageHandler,host,'','GET',{url,query:{mode:'home'}});
 const tracked=await home('/?lang=ru&utm_source=newsletter&gclid=example');
 assert.equal(tracked.headers['X-Robots-Tag'],'index, follow');
 assert(tracked.body.includes('rel="canonical" href="'+directory+'/?lang=ru"'));
 const filtered=await home('/?sort=price&category=cafes');
 assert.equal(filtered.headers['X-Robots-Tag'],'noindex, follow');
 assert.match(filtered.body,/<meta name="robots" content="noindex, follow"/);
 assert.equal((await home('/?page=7')).status,404);
 assert.equal((await home('/?page=1&page=2')).status,404);
 assert.equal((await home('/?page=1')).status,200);
 const referral=await home('/?ref=partner&subid1=event&subid2=display&utm_source=affiliate','business.brosura.md');
 assert.equal(referral.headers['X-Robots-Tag'],'index, follow');
 assert(referral.body.includes('rel="canonical" href="https://business.brosura.md/"'));
 assert.equal(referral.headers.Location,undefined);
 suspended=true;
 assert.equal((await get('brosura.md','catalogue-77-1')).status,404);
 paused=true;
 assert.equal((await get('brosura.md','index')).status,404);
 const pausedRobots=await get('brosura.md','robots');
 assert(!pausedRobots.body.includes('Sitemap:'));
 assert.equal(pausedRobots.body.split('\n\n')[0]+'\n',robotsText(indexingSite('brosura.md',{env}),{includeSitemap:false}));
 assert.match((await get('business.brosura.md','robots')).body,/Sitemap: https:\/\/business.brosura.md/);
 delete process.env.BROSURA_PUBLIC_INDEXING;
 assert.equal((await get('brosura.md','index')).status,404);
 assert.equal((await get('business.brosura.md','robots')).body,'User-agent: *\nDisallow: /\n');
});
