import assert from 'node:assert/strict';
import {test} from 'node:test';
import {renderDiscoveryPage} from '../lib/public-renderer.mjs';

const origin='https://brosura.md';
const id=n=>'77000000-0000-4000-8000-'+String(n).padStart(12,'0');
const business=(n,changes={})=>({
 id:id(n),slug:'shop-'+n,name:'Afacerea de cartier '+n,category_key:'other',city:'Orhei',
 published:true,access_status:'active',brochure_content:{},design:{},...changes
});
const cafe=business(1,{name:'Cafeaua de Cartier',custom_slug:'cafeaua',category_key:'cafes',city:'Chișinău',
 description_ro:'Prăjim cafea în loturi mici și servim deserturi pregătite zilnic.',
 contact_details:{addressPublic:false,address:'PRIVATE FIXTURE STREET',serviceArea:'Chișinău și împrejurimi'}});
const nearby=business(4,{name:'Cuptor și Cafea',category_key:'cafes',city:'Кишинёв',
 description_ro:'Dimineața servim pâine coaptă pe vatră și cafea de origine.'});
const otherCity=business(3,{name:'Cafeneaua de Nord',category_key:'cafes',city:'Bălți',
 description_ro:'Oaspeții găsesc espresso de specialitate și ceaiuri de sezon.'});
const last=business(27,{custom_slug:'atelierul-local',city:'Soroca'});
const baseItem={business_id:cafe.id,kind:'product',published:true,moderation_hidden:false,deleted_at:null};
const coffee={...baseItem,id:id(101),title_ro:'Cafea de origine',title_en:'Single origin coffee',
 description_ro:'Cafea din boabe cultivate în Brazilia.'};
const service={...baseItem,id:id(103),kind:'service',title_ro:'Degustare de cafea',
 description_ro:'Degustare ghidată de cafea cu un barista.'};
const thin={...baseItem,id:id(104),title_ro:'Produs 1'};
const hidden={...coffee,id:id(105),moderation_hidden:true};
const duplicate={...coffee,id:id(102)};
const catalogue=[cafe,business(2,{category_key:'cafes',published:false,slug:'private-shop'}),otherCity,nearby,
 business(5,{category_key:'cafes',access_status:'suspended',slug:'suspended-shop'}),
 business(6,{city:'Chisinau',description_ro:'Atelier de cartier pentru obiecte lucrate manual și mici reparații.'}),
 ...Array.from({length:19},(_,i)=>business(i+7)),business(26),last];
const publicRows=rows=>rows.filter(row=>row.published&&row.access_status==='active');
const hrefs=body=>Array.from(body.matchAll(/<a [^>]*href="([^"]+)"/g),m=>m[1]);

function serve(handler,path,query){
 return new Promise((resolve,reject)=>{
  const headers={};let status;
  Promise.resolve(handler({method:'GET',url:path,headers:{host:'brosura.md'},query},{
   setHeader(k,v){headers[k]=v},
   status(s){status=s;return this},
   send(body){resolve({status,body,headers})},
   json(body){resolve({status,body,headers})},
   end(){resolve({status,headers})}
  })).catch(reject);
 });
}

test('public HTML links cover the browse, location, category, brochure, item and related-business journeys without a sitemap',async t=>{
 const env={VERCEL_ENV:'production',VERCEL_GIT_COMMIT_REF:'main',BROSURA_PUBLIC_INDEXING:'enabled'};
 const oldEnv=Object.fromEntries(Object.keys(env).map(key=>[key,process.env[key]]));
 Object.assign(process.env,env);
 t.after(()=>{for(const [key,value] of Object.entries(oldEnv))value===undefined?delete process.env[key]:process.env[key]=value});
 let source=catalogue,relatedAvailable=true;
 const requests=[];
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  const u=new URL(url),q=u.searchParams,resource=u.pathname.split('/').at(-1);
  requests.push(u);
  assert.match(options.headers.apikey,/^sb_publishable_/);
  assert.equal(options.headers.Authorization,undefined);
  if(resource==='brosura_seo_public')return Response.json(JSON.parse(options.body).p_kind==='landing_exclusions'?[]:null);
  if(resource==='homepage_preview_status')return Response.json({paused:false,allowed:false});
  if(resource==='brosura_public_snapshot_v1'){
   const {p_slug}=JSON.parse(options.body),b=publicRows(source).find(row=>(row.custom_slug||row.slug)===p_slug);
   return Response.json(!b?{status:'missing'}:{status:'full',revision:id(200),business:b,items:b.id===cafe.id?[coffee,duplicate,service,thin]:[]});
  }
  assert.equal(resource,'businesses');
  assert.equal(q.get('published'),'eq.true');
  assert.equal(q.get('access_status'),'eq.active');
  assert.doesNotMatch(q.get('select'),/owner|email|contact|phone/);
  const rows=publicRows(source);
  if(q.has('category_key')){
   if(!relatedAvailable)return new Response('',{status:503});
   assert.equal(q.get('limit'),'24');
   // Also exercise rejection of unpublished, suspended and wrong-category data.
   return Response.json(source.slice(0,6));
  }
  if(q.has('offset')){
   const offset=Number(q.get('offset'));
   return Response.json(rows.slice(offset,offset+Number(q.get('limit'))));
  }
  if(q.get('select').includes('slug_aliases'))return Response.json([]);
  return Response.json(rows);
 });
 const {default:directory}=await import('../api/directory.mjs?public-linking');
 const {default:publicPage}=await import('../api/public-page.mjs?public-linking');
 const page=(path,mode)=>{const u=new URL(path,origin);return serve(publicPage,path,{route:u.pathname.slice(1),mode,lang:u.searchParams.get('lang')});};
 const cataloguePage=path=>serve(directory,path);
 const home=renderDiscoveryPage({businesses:publicRows(source).slice(0,24),items:[],categories:['cafes','other'],total:25,has_more:true});
 const homeLinks=hrefs(home.html);
 assert(homeLinks.includes('/director/brosuri'));
 assert(!homeLinks.includes('/atelierul-local'));
 assert.match(home.html,/<a href="\/director\/brosuri\?page=2"[^>]+data-action="discovery-more"/);
 const archive=await cataloguePage('/director/brosuri');
 assert.equal(archive.status,200);
 assert(archive.body.includes('rel="canonical" href="'+origin+'/"'));
 const next=hrefs(archive.body).find(link=>link.startsWith('/director/brosuri?'));
 assert.equal(next,'/director/brosuri?page=2');
 const archiveNext=await cataloguePage(next);
 assert.equal(archiveNext.status,200);
 assert.equal(archiveNext.headers['X-Robots-Tag'],'index, follow');
 assert(archiveNext.body.includes('rel="canonical" href="'+origin+next+'"'));
 assert(hrefs(archiveNext.body).includes('/atelierul-local'));
 assert(hrefs(archiveNext.body).includes('/director/brosuri'));
 assert.equal((await page('/atelierul-local')).status,200);
 assert.equal((await cataloguePage('/director/brosuri?page=3')).status,404);
 assert.equal((await cataloguePage('/director/brosuri?page=-1')).status,404);
 assert.equal((await cataloguePage('/director/brosuri?page=1&page=2')).status,404);
 const tracked=await cataloguePage(next+'&utm_source=campaign&gclid=synthetic');
 assert.equal(tracked.headers['X-Robots-Tag'],'index, follow');
 assert(tracked.body.includes('rel="canonical" href="'+origin+next+'"'));
 const sorted=await cataloguePage(next+'&sort=price');
 assert.equal(sorted.headers['X-Robots-Tag'],'noindex, follow');
 assert.match(sorted.body,/<meta name="robots" content="noindex, follow"/);
 assert(hrefs(sorted.body).every(link=>!link.includes('sort=')));
 for(const [hub,group] of [['/director/categorii','/director/categorii/cafenele'],['/director/localitati','/director/localitati/chisinau']]){
  assert(homeLinks.includes(hub));
  assert(hrefs((await cataloguePage(hub)).body).includes(group));
  assert(hrefs((await cataloguePage(group)).body).includes('/cafeaua'));
 }
 const brochure=await page('/cafeaua');
 assert.equal(brochure.status,200);
 assert.doesNotMatch(brochure.body,/PRIVATE FIXTURE STREET/);
 assert.match(brochure.body,/"areaServed":"Chișinău și împrejurimi"/);
 const links=hrefs(brochure.body);
 assert(links.includes('/cafeaua/'+coffee.id));
 assert(links.includes('/cafeaua/'+service.id));
 for(const missing of [duplicate,thin,hidden])assert(!links.includes('/cafeaua/'+missing.id));
 assert.match(brochure.body,/<a [^>]+href="\/cafeaua\/[^"]+"[^>]*>Cafea de origine<\/a>/);
 assert(links.includes('/shop-4'));
 assert(links.includes('/shop-3'));
 assert(links.indexOf('/shop-4')<links.indexOf('/shop-3'));
 assert(!links.some(link=>link.includes('private-shop')||link.includes('suspended-shop')));
 const coffeePage=await page('/cafeaua/'+coffee.id);
 assert.equal(coffeePage.status,200);
 assert.match(coffeePage.body,/<nav class="breadcrumb" aria-label="Localizarea paginii">/);
 assert(hrefs(coffeePage.body).includes('/cafeaua'));
 assert.equal((await page('/cafeaua/'+service.id)).status,200);
 const data=await page('/cafeaua','data');
 assert.equal(data.body.businesses[0].links.length,4);
 assert.equal(data.body.businesses[0].contact_details.address,undefined);
 relatedAvailable=false;
 const failedRelated=await page('/cafeaua');
 assert.equal(failedRelated.status,200);
 assert(hrefs(failedRelated.body).includes('/cafeaua/'+coffee.id));
 assert(!hrefs(failedRelated.body).includes('/shop-4'));
 relatedAvailable=true;
 source=source.map(row=>row.id===nearby.id?{...row,access_status:'suspended'}:row);
 assert(!hrefs((await page('/cafeaua')).body).includes('/shop-4'));
 assert.equal((await page('/shop-4')).status,404);
 assert(!requests.some(u=>u.pathname.includes('sitemap')));
});
