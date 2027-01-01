import assert from 'node:assert/strict';
import {test} from 'node:test';
import {directoryCatalogue,directoryLandingSeo,directoryPageModel,directoryRoute} from '../lib/directory-landings.mjs';
import {loadDirectoryCatalogue} from '../lib/directory-inventory.mjs';

const host='brosura.md',origin='https://'+host;
const row=(id,name,category_key,city,description_ro,extra={})=>({
 id:'77000000-0000-4000-8000-'+String(id).padStart(12,'0'),slug:'sample-'+id,name,category_key,city,
 description_ro,published:true,access_status:'active',...extra
});
const descriptions=[
 'Cafea prăjită în loturi mici și deserturi făcute în laboratorul propriu.',
 'Servim espresso de origine și o selecție de ceaiuri vrac pentru degustare.',
 'Pregătim cafea de specialitate, ciocolată caldă și mic dejun proaspăt zilnic.'
];
const rows=[
 row(1,'Prăjitoria de pe Colț','cafes','Chișinău',descriptions[0],{custom_slug:'prajitoria'}),
 row(2,'Cafea de Cartier','cafes','Chişinău',descriptions[1]),
 row(3,'Ceașca și cartea','cafes','Кишинёв',descriptions[2]),
 row(4,'Loc de Cafea','cafes','Bălți',descriptions[1]),
 row(5,'Bucătăria de cartier','restaurants','Chisinau','Bucate gătite după rețete de familie și un meniu cald de prânz.'),
 row(6,'Locație suspendată','cafes','Chișinău',descriptions[1],{access_status:'suspended'}),
 row(7,'Schiță privată','cafes','Chișinău',descriptions[0],{published:false}),
 row(8,'Ceașca și cartea','cafes','Chișinău',descriptions[2]),
 row(9,'Frizeria Mestecenilor','hair','Cahul',descriptions[0]),
 row(10,'Salon Delia','hair','Cahul',descriptions[1]),
 row(11,'Frizeria Nordului','hair','Cahul',descriptions[2])
];
const cafes='/director/categorii/cafenele',combined=cafes+'/chisinau';
const byCity='/director/localitati/chisinau';

test('the directory uses a finite taxonomy and canonical spelling for city and category aliases',()=>{
 assert.equal(directoryRoute('/director/categorii/Cafenele-si-ceainarii/Chi%C8%99in%C4%83u').path,combined);
 assert.equal(directoryRoute('/director/localitati/%D0%9A%D0%B8%D1%88%D0%B8%D0%BD%D1%91%D0%B2').path,byCity);
 assert.equal(directoryRoute('/director/localitati/B%C4%83l%C8%9Bi').path,'/director/localitati/balti');
 for(const invalid of ['/cafenele','/director/localitati/new-city','/director/categorii/cafenele/chisinau/extra','/director/categorii/cafenele/%'])assert.equal(directoryRoute(invalid),null);
});

test('qualification counts distinct active businesses and descriptions, suppressing repeated and sparse combinations',()=>{
 const catalogue=directoryCatalogue(rows),model=directoryPageModel(directoryRoute(combined),catalogue);
 assert.equal(model.rows.length,3);
 assert.deepEqual(model.rows.map(x=>x.path),['/prajitoria','/sample-2','/sample-3']);
 assert.equal(model.breadcrumbs.at(-2).path,cafes);
 assert(catalogue.paths.includes(byCity));
 assert(catalogue.paths.includes('/director/categorii/coafura-si-frizerie'));
 assert(catalogue.paths.includes('/director/localitati/cahul'));
 assert(!catalogue.paths.includes('/director/categorii/coafura-si-frizerie/cahul'));
 assert(!catalogue.paths.includes('/director/localitati/balti'));
 assert.equal(directoryPageModel(directoryRoute(cafes+'/balti'),catalogue),null);
 assert.equal(directoryPageModel(directoryRoute('/director/localitati'),directoryCatalogue([])).eligible,false);
 const repeated=rows.slice(0,3).map(row=>({...row,description_ro:descriptions[0]}));
 assert.equal(directoryCatalogue(repeated).paths.length,0);
 const seo=directoryLandingSeo(origin,model,true);
 assert.equal(seo.canonical,origin+combined);
 assert.match(seo.title,/Cafenele și ceainării în Chișinău/);
 assert.equal(seo.robots,'index, follow');
 assert.equal(seo.graph['@graph'].at(-1).itemListElement.length,3);
});

test('public inventory requests select only publication fields and paginates with a bounded cursor',async()=>{
 const batches=[Array.from({length:500},(_,i)=>row(i+1,'Cafenea '+i,'cafes','Chisinau',descriptions[i%3])),[]];
 const requests=[];
 const result=await loadDirectoryCatalogue({url:'https://fixture.supabase.co',key:'sb_publishable_fixture',fetcher:async(href,{headers})=>{
  const q=new URL(href);
  assert.equal(headers.apikey,'sb_publishable_fixture');
  assert.equal(q.searchParams.get('published'),'eq.true');
  assert.match(q.searchParams.get('or'),/Bălți/);
  assert.doesNotMatch(q.searchParams.get('select'),/email|phone|contact|user_id/);
  requests.push(q);
  return Response.json(batches.shift());
 }});
 assert.equal(result.groups.get(cafes).length,500);
 assert.equal(requests[1].searchParams.get('id'),'gt.'+row(500,'x','cafes','x','').id);
});

function serve(handler,host,url,query={},method='GET'){
 return new Promise((resolve,reject)=>{
  const headers={};let status;
  Promise.resolve(handler({method,headers:{host},url,query},{
   setHeader(k,v){headers[k]=v},
   status(s){status=s;return this},
   send(body){resolve({status,body,headers})},
   end(){resolve({status,headers})}
  })).catch(reject);
 });
}

test('HTTP routes and XML use the same publication policy and isolate the acquisition host',async t=>{
 const env={VERCEL_ENV:'production',VERCEL_GIT_COMMIT_REF:'main',BROSURA_PUBLIC_INDEXING:'enabled'};
 const before=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));
 Object.assign(process.env,env);
 t.after(()=>{for(const [k,v] of Object.entries(before))v===undefined?delete process.env[k]:process.env[k]=v});
 let inventory=rows,paused=false,excludeCombined=false;
 t.mock.method(globalThis,'fetch',async (url,options)=>{
  const p=new URL(url).pathname;
  if(p.endsWith('/businesses'))return Response.json(inventory);
  if(p.endsWith('/brosura_seo_public')){
   const {p_kind,p_target}=JSON.parse(options.body);
   return Response.json(p_kind==='landing_exclusions'?(excludeCombined?[combined]:[]):
    excludeCombined&&p_target===combined?{ro:{title:'Cafenele locale selectate',noindex:true}}:null);
  }
  if(p.endsWith('/homepage_preview_status'))return Response.json({paused,allowed:false});
  if(p.endsWith('/brosura_sitemap_v1'))return Response.json([]);
  throw Error('Unexpected public request');
 });
 const {default:landing}=await import('../api/directory.mjs?directory-test');
 const {default:sitemap}=await import('../api/sitemap.mjs?directory-test');
 const page=(p,h=host)=>serve(landing,h,p);
 const xml=(part,h=host)=>serve(sitemap,h,'/sitemap.xml',{part});
 const direct=await page(combined);
 assert.equal(direct.status,200);
 assert.equal(direct.headers['X-Robots-Tag'],'index, follow');
 assert.match(direct.body,/<h1>Cafenele și ceainării în Chișinău<\/h1>/);
 assert.match(direct.body,/<a href="\/prajitoria">Prăjitoria de pe Colț<\/a>/);
 assert.doesNotMatch(direct.body,/Locație suspendată|Schiță privată|Loc de Cafea/);
 const alias=await page('/director/categorii/cafenele/Chi%C8%99in%C4%83u');
 assert.equal(alias.status,308);assert.equal(alias.headers.Location,origin+combined);
 assert.equal((await page(cafes+'/balti')).status,404);
 assert.equal((await page(combined,'business.brosura.md')).status,404);
 assert.match((await xml('index')).body,/sitemap-directories\.xml/);
 const feed=await xml('directories');
 assert.equal(feed.status,200);
 for(const [,href] of feed.body.matchAll(/<loc>([^<]+)<\/loc>/g)){
  const listed=await page(new URL(href).pathname);
  assert.equal(listed.status,200,href);
  assert.ok(listed.body.includes('rel="canonical" href="'+href+'"'),href);
 }
 assert.equal((await xml('directories','business.brosura.md')).status,404);
 excludeCombined=true;
 const held=await page(combined);
 assert.equal(held.headers['X-Robots-Tag'],'noindex, follow');
 assert.match(held.body,/<title>Cafenele locale selectate<\/title>/);
 assert.match(held.body,/<h1>Cafenele și ceainării în Chișinău<\/h1>/);
 assert(!((await xml('directories')).body.includes(origin+combined)));
 excludeCombined=false;
 inventory=inventory.filter(row=>row.id!==rows[0].id);
 assert.equal((await page(combined)).status,404);
 assert(!((await xml('directories')).body.includes(origin+combined)));
 paused=true;
 assert.equal((await page('/director/categorii')).status,404);
 assert.equal((await xml('directories')).status,404);
 paused=false;inventory=[];
 const empty=await page('/director/categorii');
 assert.equal(empty.status,200);
 assert.equal(empty.headers['X-Robots-Tag'],'noindex, follow');
 assert.equal((await xml('directories')).status,404);
 inventory=[...rows,row(12,'Pâine de Casă','restaurants','Chișinău',descriptions[1]),...Array.from({length:52},(_,i)=>row(i+30,'Cafeneaua '+i,'cafes','Chișinău',descriptions[i%3]))];
 for(const first of [cafes,byCity,combined]){
  const second=first+'?page=2',one=await page(first),two=await page(second);
  assert.equal(one.status,200,first);
  assert.match(one.body,/<h2>Broșuri publicate<\/h2>/);
  assert(one.body.includes('href="'+second+'"'));
  assert.doesNotMatch(one.body,/href="\/sample-81"/);
  assert.equal(two.status,200,second);
  assert.match(two.body,/href="\/sample-81"/);
  assert.doesNotMatch(two.body,/href="\/prajitoria"/);
  assert(two.body.includes('rel="canonical" href="'+origin+second+'"'));
  assert(two.body.includes('href="'+first+'">Pagina anterioară'));
  assert(!two.body.includes('Pagina următoare'));
  assert.equal((await page(first+'?page=3')).status,404);
  assert.equal((await page(first+'?page=0')).status,404);
  assert.equal((await page(first+'?page=2&page=2')).status,404);
 }
 const pagedAlias=await page('/director/categorii/Cafenele-si-ceainarii/Chi%C8%99in%C4%83u?page=2&utm_source=mailer&ref=partner&subid2=event&sort=price');
 assert.equal(pagedAlias.status,308);
 assert.equal(pagedAlias.headers.Location,origin+combined+'?page=2&utm_source=mailer&ref=partner&subid2=event');
 assert.equal((await page('/director/localitati?page=2')).status,404);
 assert.equal((await page('/director/categorii/cafenele/unknown?page=2')).status,404);
});
