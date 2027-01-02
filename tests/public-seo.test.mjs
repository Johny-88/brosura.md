import {test} from 'node:test';
import assert from 'node:assert/strict';
import {publicSeo,homeSeo,injectSeo,seoRoutePolicy,seoHead} from '../lib/public-seo.mjs';
import {sitemapIndex,sitemapPage,sitemapRoute} from '../lib/sitemaps.mjs';
const origin='https://fixture-preview.vercel.app',business={id:'b',slug:'old',custom_slug:'fixture',name:'Café & Co',published:true,access_status:'active',description_ro:'Descriere',logo_url:'https://example.com/logo.png'},item={id:'77000000-0000-4000-8000-000000000021',business_id:'b',kind:'product',title_ro:'Cafea',price:100,offer_price:80,offer_ends_at:'2030-01-01T00:00:00Z',published:true,moderation_hidden:false,image_url:'https://example.com/cafea.png'};
const make=(path,extra={})=>publicSeo({origin,path,business,items:[item],rendered:{found:true,title:'Categorie · Broșura.md'},now:Date.parse('2029-01-01'),...extra});
test('canonical public URL, profile duplicate and category metadata',()=>{
 assert.equal(make('/fixture').canonical,origin+'/fixture');
 assert.equal(make('/fixture/profile').canonical,origin+'/fixture');
 assert.equal(make('/fixture/category/group-test').canonical,origin+'/fixture/category/group-test');
 assert.equal(make('/old'),null);assert.equal(make('/fixture',{rendered:{found:false}}),null);
 assert.equal(make('/fixture',{business:{...business,access_status:'suspended'}}),null);
});
test('product structured data matches active and expired prices without invented ratings',()=>{
 const path='/fixture/'+item.id,seo=make(path),product=seo.graph['@graph'].find(x=>x['@type']==='Product');
 assert.equal(product.offers.price,80);
 assert.equal(product.offers.priceCurrency,'MDL');
 assert.equal(product.offers.priceSpecification.price,100);
 assert.equal(product.offers.priceSpecification.priceType,'https://schema.org/StrikethroughPrice');
 assert.equal(product.offers.validThrough,'2030-01-01T00:00:00.000Z');
 assert.equal(product.aggregateRating,undefined);
 assert.equal(product.offers.availability,undefined);
 const expired=make(path,{now:Date.parse(item.offer_ends_at)}).graph['@graph'].find(x=>x['@type']==='Product');
 assert.equal(expired.offers.price,100);
 assert.equal(expired.offers.priceSpecification,undefined);
 assert.equal(expired.offers.validThrough,undefined);
 const service=make(path,{items:[{...item,kind:'service',price:null,offer_price:null}]}).graph['@graph'].find(x=>x['@type']==='Service');assert(service.provider);assert.equal(service.offers,undefined);
});
test('package prices are totals for explicit quantities on their owning product or service',()=>{
 const end='2030-01-01T00:00:00.000Z';
 const pack={unit:'session',end,rows:[{qty:2,total:149.99},{qty:4,total:269.99}]};
 const service={...item,kind:'service',offer_price:null,offer_ends_at:null,packages:pack};
 const path='/fixture/'+service.id;
 const read=(row,extra={})=>make(path,{items:[row],...extra}).graph['@graph'].find(n=>n['@type']===(row.kind==='service'?'Service':'Product'));
 for(const kind of ['service','product']){
  const entity=read({...service,kind});
  const [regular,...packages]=entity.offers;
  assert.equal(regular.price,100);
  assert.equal(regular.validThrough,undefined);
  assert.equal(regular.availability,undefined);
  assert.deepEqual(packages.map(x=>[x.price,x.priceSpecification.price,x.includesObject.amountOfThisGood]),[[149.99,200,2],[269.99,400,4]]);
  for(const pack of packages){
   assert.equal(pack.url,origin+path);
   assert.equal(pack.priceCurrency,'MDL');
   assert.equal(pack.validThrough,end);
   assert.equal(pack.availability,undefined);
   assert.deepEqual(pack.itemOffered,{'@id':entity['@id']});
   assert.equal(pack.includesObject.unitText,'ședințe');
   assert.deepEqual(pack.includesObject.typeOfGood,pack.itemOffered);
  }
 }
 assert.equal(read(service,{now:Date.parse(end)}).offers.price,100);
 assert.equal(read({...service,packages:{...pack,rows:[{qty:2,total:220}]}}).offers.price,100);
 assert.equal(read({...service,packages:{...pack,rows:[{qty:2,total:149.99},{qty:2,total:139.99}]}}).offers.price,100);
 assert.equal(read({...service,offer_price:90}).offers.price,90);
 assert.equal(read({...service,price:null}).offers,undefined);
});

test('promotion filters stay shareable without becoming independent indexed pages',()=>{
 for(const key of ['discount','packages']){
  const path='/fixture/category/filter-'+key;
  const seo=make(path);
  assert.equal(seo.canonical,origin+path);
  assert.equal(seo.sitemapCandidate,false);
  assert.ok(seoHead(seo).some(entry=>entry.attrs.name==='robots'&&entry.attrs.content==='noindex'));
 }
 const active=make('/fixture/category/filter-discount',{rendered:{found:true,pageName:'Reduceri',categoryItemIds:[item.id]}});
 assert.equal(active.offerExpiresAt,Date.parse(item.offer_ends_at));
 assert.equal(make('/fixture/category/group-cafea').pageNoindex,false);
});

test('safe HTML metadata, JSON-LD and noindex preserved',()=>{
 const seo=make('/fixture',{business:{...business,name:'</script><script>alert(1)</script>',logo_url:'javascript:alert(1)'}});
 const html=injectSeo('<html><head><title>Original</title><meta name="robots" content="noindex,nofollow"></head></html>',seo);
 assert(html.includes('noindex,nofollow'));assert(!html.includes('<script>alert(1)</script>'));assert(!html.includes('javascript:alert(1)'));assert(html.includes('application/ld+json'));assert(html.includes(origin+'/fixture'));
 assert.equal(homeSeo(origin).canonical,origin+'/');
});
test('sitemap index splits brochure inventory, preserving only canonical paths',()=>{
 const index=sitemapIndex(origin,[{kind:'business',prefix:'77',count:9},{kind:'item',prefix:'41',count:20001}]);
 assert(index.includes('/sitemap-catalogue-77-3.xml'));
 assert(index.includes('/sitemap-home.xml'));
 assert(!index.includes('/sitemap-catalogue-77-4.xml'));
 assert(!index.includes('/sitemap-catalogue-41-'));
 const page=sitemapPage(origin,['/fixture','/fixture/'+item.id]);assert(page.includes(origin+'/fixture/'+item.id));
 assert.throws(()=>sitemapPage(origin,['/fixture','/fixture']));
 assert.throws(()=>sitemapPage(origin,['/evil?x=1']));
 assert.throws(()=>sitemapIndex(origin,[{kind:'item',prefix:'zz',count:1}]));
 assert.equal(sitemapRoute('catalogue-77-3').page,3);assert.equal(sitemapRoute('catalogue-77-0'),null);
});

test('home website and organization graph, truthful item and category breadcrumbs',()=>{
 const home=homeSeo(origin).graph['@graph'];assert(home.some(x=>x['@type']==='WebSite'));assert(home.some(x=>x['@type']==='Organization'));
 const itemSeo=make('/fixture/'+item.id);const crumb=itemSeo.graph['@graph'].find(x=>x['@type']==='BreadcrumbList');
 assert.equal(crumb.itemListElement[2].item['@id'],origin+'/fixture/'+item.id);
 const cat=make('/fixture/category/group-test');assert(cat.graph['@graph'].some(x=>x['@type']==='CollectionPage'));
});

test('localized canonical and reciprocal alternates only when real translations exist',()=>{
 const translated={...item,description_ro:'Cafea proaspăt prăjită în loturi mici.',title_ru:'Кофе',description_ru:'Свежий кофе, обжаренный небольшими партиями.',title_en:'Coffee',description_en:'Coffee freshly roasted in small batches.'};
 const input={items:[translated],rendered:{found:true,title:'Coffee',pageName:'Coffee'}};
 const ro=make('/fixture/'+item.id,{...input,locale:'ro',rendered:{found:true,title:'Cafea',pageName:'Cafea'}});
 const en=make('/fixture/'+item.id,{...input,locale:'en'});
 assert.equal(ro.canonical,origin+'/fixture/'+item.id);assert.equal(en.canonical,ro.canonical+'?lang=en');
 assert.deepEqual(ro.alternates,en.alternates);assert.deepEqual(en.alternates.map(x=>x.lang),['ro','ru','en','x-default']);
 const missing=make('/fixture/'+item.id,{locale:'en'});assert.equal(missing.canonical,ro.canonical);assert.deepEqual(missing.alternates,[]);
 const home=injectSeo('<html lang="ro"><head><title>Home</title></head></html>',homeSeo(origin,'ru'));
 assert(home.includes('lang="ru"'));assert(home.includes('hreflang="x-default"'));assert(home.includes(origin+'/?lang=ru'));
});
test('category list uses only actual visible category members',()=>{
 const hidden={...item,id:'hidden',moderation_hidden:true};
 const seo=make('/fixture/category/group-test',{items:[item,hidden],rendered:{found:true,title:'Cafea',pageName:'Cafea',categoryItemIds:[item.id,hidden.id]}});
 const list=seo.graph['@graph'].find(x=>x['@type']==='ItemList');
 assert.equal(list.itemListElement.length,1);assert.equal(list.itemListElement[0].url,origin+'/fixture/'+item.id);
});

test('public contact and opening hours schema honors address visibility',()=>{
 const local={...business,category_key:'restaurants',contact_details:{addressPublic:true,address:'12 Example Street, Chișinău, Moldova',phones:['+37379123456'],email:'fixture@example.com'},brochure_content:{hours:[{open:true,from:'09:00',to:'18:00'},{open:false},{open:true,from:'bad',to:'18:00'},null,{open:true,from:'18:00',to:'02:30'},{open:true,from:'00:00',to:'00:00'},null]}};
 const entity=make('/fixture',{business:local}).graph['@graph'].find(x=>x['@id']===origin+'/fixture#business');
 assert.equal(entity['@type'],'Restaurant');assert.equal(entity.address.streetAddress,local.contact_details.address);assert.equal(entity.telephone,'+37379123456');
 assert.deepEqual(entity.openingHoursSpecification,[
  {'@type':'OpeningHoursSpecification',dayOfWeek:'https://schema.org/Monday',opens:'09:00',closes:'18:00'},
  {'@type':'OpeningHoursSpecification',dayOfWeek:'https://schema.org/Tuesday',opens:'00:00',closes:'00:00'},
  {'@type':'OpeningHoursSpecification',dayOfWeek:'https://schema.org/Friday',opens:'18:00',closes:'02:30'}
 ]);
 const hidden=make('/fixture',{business:{...local,contact_details:{...local.contact_details,addressPublic:false}}}).graph['@graph'].find(x=>x['@id']===origin+'/fixture#business');
 assert.equal(hidden['@type'],'Organization');assert.equal(hidden.address,undefined);assert.equal(hidden.openingHoursSpecification,undefined);
 assert.deepEqual(hidden.contactPoint.hoursAvailable,entity.openingHoursSpecification);
 const incomplete={...local,brochure_content:{hours:local.brochure_content.hours.slice(0,3)}};
 assert.equal(make('/fixture',{business:incomplete}).graph['@graph'].find(x=>x['@type']==='Restaurant').openingHoursSpecification,undefined);
});


test('directory and acquisition sites reference the same platform organization',()=>{
 const directory='https://brosura.md',marketing='https://business.brosura.md';
 const home=homeSeo(directory);
 const site=homeSeo(marketing,'en',{kind:'marketing'});
 const [website,publisher,page,app]=site.graph['@graph'];
 assert.equal(home.graph['@graph'].find(node=>node['@type']==='Organization')['@id'],publisher['@id']);
 assert.equal(website.publisher['@id'],publisher['@id']);
 assert.equal(page.isPartOf['@id'],website['@id']);
 assert.equal(page.mainEntity['@id'],app['@id']);
 assert.equal(app['@id'],homeSeo(marketing,'ro',{kind:'marketing'}).graph['@graph'][3]['@id']);
 assert.equal(app.offers.price,99);
 assert.equal(app.aggregateRating,undefined);
 assert.equal(app.review,undefined);
});

test('collections refer to the same public entities after a slug or language change',()=>{
 const local={...business,id:'77000000-0000-4000-8000-000000000001',category_key:'cafes',city:'Chișinău',
  contact_details:{addressPublic:true,address:'12 Example Street'}};
 const row={...item,business_id:local.id,title_en:'Coffee beans',category:'Băuturi'};
 const privateBusiness={...local,id:row.id,name:'Private business',slug:'private',custom_slug:null,published:false};
 const home=homeSeo(origin,'ro',{businesses:[privateBusiness,local,local]});
 const list=home.graph['@graph'].find(node=>node['@type']==='ItemList');
 const directoryEntry=list.itemListElement[0].item;
 assert.equal(list.itemListElement.length,1);
 assert.equal(directoryEntry.name,local.name);
 assert.equal(directoryEntry.url,origin+'/fixture');
 assert.equal(directoryEntry.address,undefined);
 assert(!homeSeo(origin,'ro',{businesses:[local],restricted:true}).graph);
 const category='/fixture/category/group-drinks';
 const current=make(category,{business:local,items:[row],rendered:{found:true,categoryItemIds:[row.id],categoryItemNames:{[row.id]:row.title_ro}}});
 const listedItem=current.graph['@graph'].find(node=>node['@type']==='ItemList').itemListElement[0].item;
 const renamed=make('/new-fixture/'+row.id,{business:{...local,custom_slug:'new-fixture'},items:[row],locale:'en',
  rendered:{found:true,itemCategory:{id:'group-drinks',name:'Drinks'}}});
 const owner=renamed.graph['@graph'].find(node=>node['@type']==='CafeOrCoffeeShop');
 const product=renamed.graph['@graph'].find(node=>node['@type']==='Product');
 assert.equal(owner['@id'],directoryEntry['@id']);
 assert.equal(owner.url,origin+'/new-fixture');
 assert.equal(owner.address.addressLocality,'Chișinău');
 assert.equal(product['@id'],listedItem['@id']);
 assert.equal(product.url,origin+'/new-fixture/'+row.id+'?lang=en');
 assert.equal(product.offers.itemOffered['@id'],product['@id']);
 assert.equal(product.offers.seller['@id'],owner['@id']);
 assert.equal(renamed.graph['@graph'].find(node=>node['@type']==='BreadcrumbList').itemListElement[2].item['@id'],origin+'/new-fixture/category/group-drinks?lang=en');
 const separate=make('/fixture/'+row.id,{business:local,items:[{...row,kind:'unclassified'}]});
 assert(separate.graph['@graph'].some(node=>node['@type']==='Thing'&&!node.offers));
});

test('route metadata and sitemap eligibility distinguish canonical, private and missing pages',()=>{
 const root=seoRoutePolicy({kind:'brochure',origin,path:'/fixture'});
 assert.equal(root.status,200);
 assert.equal(root.canonical,origin+'/fixture');
 assert.equal(root.robots,'noindex, nofollow');
 assert.equal(root.sitemapCandidate,true);
 assert.equal(seoRoutePolicy({kind:'missing',origin,path:'/fixture'}).status,404);
 assert.equal(seoRoutePolicy({kind:'unavailable',origin,path:'/fixture'}).status,503);
 assert.equal(seoRoutePolicy({kind:'private',origin,path:'/cabinet'}).canonical,null);
 const alias=seoRoutePolicy({kind:'profile',origin,path:'/fixture/profile',canonicalPath:'/fixture'});
 assert.equal(alias.canonical,root.canonical);
 assert.equal(alias.sitemapCandidate,false);
 for(const path of ['/admin','/cabinet','/fixture/profile','/fixture/category/cafea','/fixture/ffffffff-ffff-ffff-fffffff-ffffffff']){
  assert.throws(()=>sitemapPage(origin,[path]),/Invalid sitemap URL/);
 }
});

test('blank or malformed fields fall back to published text and media',()=>{
 const malformed={...business,description_ru:'  ',description_ro:null,city:'Chișinău',cover_url:'http://example.com/unsafe.jpg'};
 const brochure=make('/fixture',{business:malformed,locale:'ru'});
 assert.match(brochure.description,/Café & Co · Chișinău/);
 assert.equal(brochure.image,business.logo_url);
 const blankItem={...item,description_ru:' ',description_ro:{invalid:true},image_url:'https://user:pass@example.com/image.jpg'};
 const product=make('/fixture/'+item.id,{business:malformed,items:[blankItem],locale:'ru',rendered:{found:true,pageName:'Cafea'}});
 assert.equal(product.description,'Cafea — Café & Co · 80 MDL');
 assert.equal(product.image,business.logo_url);
 assert.equal(product.graph['@graph'].find(e=>e['@type']==='Product').image,undefined);
 assert.equal(make('/fixture/'+item.id,{items:[{...item,moderation_hidden:true}]}),null);
});

test('item metadata uses public text and photos, with a business card fallback',()=>{
 const publicBusiness={...business,id:'77000000-0000-4000-8000-000000000001'};
 const description='Cafea de origine unică, prăjită săptămânal în loturi mici.';
 const second='https://example.com/coffee-bag.png';
 const base={...item,business_id:publicBusiness.id,description_ro:description,extra_images:[second]};
 const path='/fixture/'+item.id;
 const product=(seo)=>seo.graph['@graph'].find(entity=>entity['@type']==='Product');
 const show=row=>make(path,{business:publicBusiness,items:[row]});
 const full=show(base);
 assert.equal(full.title,'Cafea · Café & Co | Broșura.md');
 assert.equal(full.description,description);
 assert.equal(full.sitemapCandidate,true);
 assert.equal(full.image,item.image_url);
 assert.equal(full.imageAlt,'Cafea');
 assert.deepEqual(product(full).image,[item.image_url,second]);
 const spare=show({...base,image_url:'http://example.com/cafea.png'});
 assert.equal(spare.image,second);
 assert.deepEqual(product(spare).image,[second]);
 const notes=show({...base,description_ro:'Lorem ipsum',image_url:null,extra_images:null,item_note:{text:'Boabele sunt măcinate la cerere.'}});
 assert.equal(notes.description,'Cafea — Café & Co · Boabele sunt măcinate la cerere. · 80 MDL');
 assert.equal(notes.sitemapCandidate,true);
 const businessCard=make('/fixture',{business:publicBusiness,items:[base]});
 assert.equal(notes.image,businessCard.image);
 assert.equal(notes.imageHeight,630);
 assert.equal(product(notes).image,undefined);
 assert.equal(seoHead(notes).find(entry=>entry.attrs.name==='twitter:image').attrs.content,businessCard.image);
 const service=show({...base,kind:'service',title_ro:'Consultație cafea',description_ro:null,item_note:null,price:' ',offer_price:null});
 const serviceEntity=service.graph['@graph'].find(entity=>entity['@type']==='Service');
 assert.equal(service.description,'Consultație cafea — Café & Co');
 assert.equal(serviceEntity.offers,undefined);
});

test('sparse items stay shareable and only exact repeats share a canonical URL',()=>{
 const regular={...item,description_ro:'Cafea de origine unică prăjită săptămânal în loturi mici'};
 const id='77000000-0000-4000-8000-000000000020',older={...regular,id};
 const path='/fixture/'+item.id;
 const duplicate=make(path,{items:[regular,older]});
 assert.equal(duplicate.canonical,origin+'/fixture/'+id);
 assert.equal(duplicate.pageNoindex,false);
 assert.equal(duplicate.sitemapCandidate,false);
 assert.equal(make('/fixture/'+id,{items:[regular,older]}).sitemapCandidate,true);
 for(const variant of [{price:107},{category:'Cadouri'},{kind:'service'},{description_ro:'Cutie pentru cadou'},{moderation_hidden:true},{business_id:'foreign'},{destination_url:'https://shop.example.com/'},{extra_images:['https://example.com/alt.jpg']}]){
  const distinct=make(path,{items:[{...older,...variant},regular]});
  assert.equal(distinct.canonical,origin+path);
  assert.equal(distinct.sitemapCandidate,true);
 }
 const thin=make(path,{items:[{...item,description_ro:'Test',image_url:null}]});
 assert.equal(thin.canonical,origin+path);
 assert.equal(thin.sitemapCandidate,false);
 assert.equal(thin.robots,'noindex, nofollow');
 assert.ok(seoHead(thin).some(entry=>entry.attrs.name==='robots'&&entry.attrs.content==='noindex'));
 assert.ok(!seoHead(duplicate).some(entry=>entry.attrs.name==='robots'));
});

test('brochure metadata uses public local context and deduplicates nearby wording',()=>{
 const profile={category:{ro:'Cafenele',ru:'Кафе',en:'Coffee shops'},about:{ro:'Prăjim cafea de origine și pregătim deserturi de casă.',en:'We roast single-origin coffee and make desserts in house.'},customText:[],motto:{}};
 const named={...business,name:'Café & Co Chișinău',city:'Chișinău'};
 const render={found:true,brochureCopy:profile};
 const ro=make('/fixture',{business:named,rendered:render});
 assert.equal(ro.title,'Café & Co Chișinău · Cafenele | Broșura.md');
 assert.equal(ro.description,'Café & Co Chișinău — Prăjim cafea de origine și pregătim deserturi de casă.');
 const en=make('/fixture',{business:named,rendered:render,locale:'en'});
 assert.equal(en.canonical,origin+'/fixture?lang=en');
 assert.equal(en.title,'Café & Co Chișinău · Coffee shops | Broșura.md');
 assert.match(en.description,/We roast single-origin coffee/);
 assert.deepEqual(en.alternates,ro.alternates);
 assert.deepEqual(ro.alternates.map(x=>x.lang),['ro','en','x-default']);
 const another=make('/another',{business:{...business,custom_slug:'another',city:'Cahul'},rendered:render});
 assert.notEqual(another.canonical,ro.canonical);
 assert.notEqual(another.title,ro.title);
 assert.notEqual(another.description,ro.description);
 const profileUrl=make('/fixture/profile',{business:named,rendered:render});
 assert.equal(profileUrl.canonical,ro.canonical);
 assert.equal(profileUrl.title,ro.title);
 assert.equal(profileUrl.description,ro.description);
});

test('brochure descriptions skip filler, hidden entries and malformed text',()=>{
 const render={found:true,brochureCopy:{about:{ro:'Cafea test cafea test cafea test cafea test',ru:'тест'},customText:['lorem ipsum','În atelierul nostru prăjim cafea în loturi mici.'],motto:{ro:'Cafea bună, prăjită cu grijă.'}}};
 const ignored={...item,id:'77000000-0000-4000-8000-000000000020',moderation_hidden:true,title_ro:'Private item',description_ro:'Unpublished offer'};
 const published={...item,title_ro:'Cafea de specialitate',description_ro:'Cafea proaspăt prăjită în loturi mici.'};
 const seo=(changes,locale='ro',items=[ignored,published])=>make('/fixture',{items,locale,rendered:{...render,brochureCopy:{...render.brochureCopy,...changes}}});
 assert.match(seo({}).description,/În atelierul nostru/);
 assert.match(seo({customText:[]}).description,/Cafea bună, prăjită cu grijă/);
 let d=seo({customText:[],motto:{},about:{ro:'asjkhfdjkshfKHFfhJKHFDSKJAHFfhKDJFDSKJ'}}).description;
 assert.match(d,/Cafea de specialitate — Cafea proaspăt prăjită/);
 assert.doesNotMatch(d,/Private item|asjkhf/);
 d=seo({customText:[],motto:{},about:{ro:'<div>HTML</div>'}},'ro',[ignored,{...published,title_ro:'Produs 1',description_ro:'Descriere de test'}]).description;
 assert.equal(d,'Café & Co — Vezi informațiile publicate în broșură.');
 const ru=seo({},'ru');
 assert.equal(ru.canonical,origin+'/fixture');
 assert.deepEqual(ru.alternates,[]);
});

test('raw brochure metadata shares the public snapshot and is withdrawn when visibility changes',async t=>{
 const environment={VERCEL_ENV:process.env.VERCEL_ENV,VERCEL_GIT_COMMIT_REF:process.env.VERCEL_GIT_COMMIT_REF};
 process.env.VERCEL_ENV='production';
 process.env.VERCEL_GIT_COMMIT_REF='main';
 t.after(()=>{for(const [key,value] of Object.entries(environment))value===undefined?delete process.env[key]:process.env[key]=value});
 const businessId='77000000-0000-4000-8000-000000000001';
 const revision1='77000000-0000-4000-8000-000000000002',revision2='77000000-0000-4000-8000-000000000003';
 let snapshot={status:'full',revision:revision1,business:{
  ...business,id:businessId,category_key:'restaurants',city:'Chișinău',design:{sections:['profile','catalog','about']},
  brochure_content:{about:{ro:'Servim preparate de sezon, cu ingrediente locale.'}}
 },items:[{...item,business_id:businessId}]};
 const requestedRevisions=[];
 let fail=false;
 t.mock.method(globalThis,'fetch',async (input,init)=>{
  const url=new URL(input);
  if(url.pathname.endsWith('/brosura_seo_public')){
   const {p_kind,p_target}=JSON.parse(init.body);
   return Response.json(p_kind==='redirect'&&p_target==='managed-old'?{id:businessId,slug:'fixture'}:null);
  }
  if(url.pathname==='/rest/v1/businesses'){
   const matchesOld=/slug\.eq\.(?:old|former),/.test(url.searchParams.get('or')||'');
   return Response.json(matchesOld&&snapshot.status==='full'?[snapshot.business]:[]);
  }
  assert.equal(url.pathname,'/rest/v1/rpc/brosura_public_snapshot_v1');
  const query=JSON.parse(init.body);
  if(query.p_slug==='unrelated'){
   return Response.json({status:'full',revision:revision1,business:{...business,id:'77000000-0000-4000-8000-000000000004',slug:'unrelated',custom_slug:null,name:'Other public business'},items:[]});
  }
  if(['old','former','managed-old','draft','suspended','blocked','deleted'].includes(query.p_slug))return Response.json({status:'missing'});
  assert.equal(query.p_slug,'fixture');
  requestedRevisions.push(query.p_revision);
  if(fail)return new Response(null,{status:503});
  if(snapshot.status==='full'&&query.p_revision===snapshot.revision){
   return Response.json({status:'unchanged',revision:snapshot.revision,business_id:businessId});
  }
  return Response.json(snapshot);
 });
 const {default:handler}=await import('../api/public-page.mjs');
 async function getRoute(route,{method='GET',host='brosura.md',...params}={}){
  const result={headers:{}};
  await handler({method,url:'/api/public-page?'+new URLSearchParams({route,...params}),headers:{host}},{
   setHeader(name,value){result.headers[name]=value},
   status(code){result.status=code;return this},
   send(body){result.body=body},
   json(body){result.body=body},
   end(){return this}
  });
  assert.equal(result.headers['X-Robots-Tag'],'noindex, nofollow');
  return result;
 }
 const first=await getRoute('fixture');
 assert.equal(first.status,200);
 assert.match(first.body,/<title>Café &amp; Co · Restaurante · Chișinău \| Broșura.md<\/title>/);
 assert.match(first.body,/<meta name="description" content="Café &amp; Co · Chișinău — Servim preparate de sezon, cu ingrediente locale\./);
 assert.match(first.body,/<link rel="canonical" href="https:\/\/brosura.md\/fixture"/);
 const detail=await getRoute('fixture/'+item.id);
 assert.equal(detail.status,200);
 assert.match(detail.body,/<title>Cafea · Café &amp; Co \| Broșura.md<\/title>/);
 assert.match(detail.body,/<h1>Cafea<\/h1>/);
 assert.match(detail.body,/<meta property="og:image" content="https:\/\/example.com\/cafea.png"/);
 assert.match(detail.body,/<meta name="description" content="Cafea — Café &amp; Co · 80 MDL"/);
 assert.match(detail.body,/<script type="application\/ld\+json" data-brosura-seo>/);
 const malformed=await getRoute('fixture/invalid-path');
 assert.equal(malformed.status,404);
 const alias=await getRoute('old/profile');
 assert.equal(alias.status,301);
 assert.equal(alias.headers.Location,'/fixture/profile');
 assert.deepEqual(requestedRevisions,[null,revision1,revision1]);
 snapshot={...snapshot,business:{...snapshot.business,slug_aliases:['former']},revision:revision2};
 const saved=await getRoute('former/'+item.id,{method:'HEAD',lang:'ru',utm_source:'card',extra:'discard'});
 assert.equal(saved.status,301);
 assert.equal(saved.headers.Location,'/fixture/'+item.id+'?lang=ru&utm_source=card');
 assert.equal(saved.body,undefined);
 const result=await getRoute('former',{mode:'data'});
 assert.equal(result.status,200);
 assert.equal(result.body.businesses[0].custom_slug,'fixture');
 const deletedItem=await getRoute('former/77000000-0000-4000-8000-000000000088',{lang:'en'});
 assert.equal(deletedItem.status,404);
 assert.equal(deletedItem.headers.Location,undefined);
 assert.match(deletedItem.body,/"businesses":\[\],"items":\[\]/);
 assert.doesNotMatch(deletedItem.body,/application\/ld\+json/);
 for(const slug of ['draft','suspended','blocked','deleted']){
  const missing=await getRoute(slug,{method:'HEAD',mode:'data'});
  assert.equal(missing.status,404);
  assert.equal(missing.body,undefined);
  assert.match(missing.headers['Cache-Control'],/no-store/);
 }
 assert.equal((await getRoute('fixture',{host:'business.brosura.md'})).status,404);
 fail=true;
 const outage=await getRoute('fixture',{lang:'en'});
 assert.equal(outage.status,503);
 assert.equal(outage.headers['Retry-After'],'30');
 assert.match(outage.body,/This brochure is temporarily unavailable/);
 assert.doesNotMatch(outage.body,/brosura-public-seed/);
 assert.match(outage.headers['Cache-Control'],/no-store/);
 fail=false;
 snapshot={...snapshot,revision:revision2,business:{...snapshot.business,name:'Café actualizat',city:'Cahul',brochure_content:{about:{ro:'Cuptor artizanal și pâine cu maia.'}}}};
 const edited=await getRoute('fixture');
 assert.match(edited.body,/<title>Café actualizat · Restaurante · Cahul \| Broșura.md<\/title>/);
 assert.match(edited.body,/<meta name="description" content="Café actualizat · Cahul — Cuptor artizanal și pâine cu maia\./);
 snapshot={status:'missing'};
 const removed=await getRoute('fixture');
 assert.equal(removed.status,404);
 assert.ok(!removed.body.includes('Café actualizat'));
 assert.ok(!removed.body.includes('data-brosura-seo'));
 const unrelated=await getRoute('unrelated');
 assert.equal(unrelated.status,200);
 assert.match(unrelated.body,/<title>Other public business/);
 assert.deepEqual(requestedRevisions.slice(-2),[null,revision2]);
 snapshot={status:'full',revision:revision1,business:{...business,id:businessId},items:[{...item,business_id:businessId}],
  seo:{business:{ro:{title:'Custom brochure title'}},items:{[item.id]:{ro:{title:'Custom catalogue title',noindex:true}}}}};
 const managed=await getRoute('managed-old/'+item.id,{lang:'en',utm_source:'card'});
 assert.equal(managed.status,301);
 assert.equal(managed.headers.Location,'/fixture/'+item.id+'?lang=en&utm_source=card');
 assert.match((await getRoute('fixture')).body,/<title>Custom brochure title<\/title>/);
 assert.match((await getRoute('fixture/'+item.id)).body,/<title>Custom catalogue title<\/title>/);
 snapshot={status:'missing'};
 assert.equal((await getRoute('managed-old')).status,404);
 const expires=Date.parse(item.offer_ends_at);
 let clock=expires-9000;
 t.mock.method(Date,'now',()=>clock);
 const packageId='77000000-0000-4000-8000-000000000024';
 snapshot={status:'full',revision:revision1,business:{...business,id:businessId},items:[
  {...item,business_id:businessId},
  {...item,id:packageId,business_id:businessId,kind:'service',offer_price:null,offer_ends_at:null,packages:{unit:'session',rows:[{qty:2,total:155}],end:item.offer_ends_at}}
 ]};
 const parse=(page,type)=>JSON.parse(page.body.match(/<script type="application\/ld\+json" data-brosura-seo>(.*?)<\/script>/s)[1])['@graph'].find(node=>node['@type']===type);
 const saleBefore=await getRoute('fixture/'+item.id),packageBefore=await getRoute('fixture/'+packageId);
 assert.match(saleBefore.body,/<del class="old-price">100 lei<\/del> 80 lei/);
 assert.ok(saleBefore.body.includes('<time class="offer-end-date" datetime="'+new Date(expires).toISOString()+'">'));
 assert.match(saleBefore.body,/name="description" content="Cafea — Café &amp; Co · 80 MDL"/);
 assert.equal(parse(saleBefore,'Product').offers.price,80);
 assert.match(packageBefore.body,/class="pkg-current-price">155 lei/);
 assert.equal(parse(packageBefore,'Service').offers[1].price,155);
 for(const page of [saleBefore,packageBefore])assert.equal(page.headers['Cache-Control'],'private, no-store, max-age=0');
 clock=expires-500;
 const cached=await getRoute('fixture/'+item.id);
 assert.equal(cached.headers['Vercel-CDN-Cache-Control'],undefined);
 assert.equal(cached.headers['X-Brosura-Document'],'hit');
 assert.equal(cached.headers['X-Brosura-Snapshot'],'validated-hit');
 clock=expires;
 const saleAfter=await getRoute('fixture/'+item.id),packageAfter=await getRoute('fixture/'+packageId);
 assert.doesNotMatch(saleAfter.body,/<del class="old-price">|data-offer-timing=|class="offer-end-date"/);
 assert.match(saleAfter.body,/name="description" content="Cafea — Café &amp; Co · 100 MDL"/);
 assert.equal(parse(saleAfter,'Product').offers.price,100);
 assert.equal(parse(saleAfter,'Product').offers.validThrough,undefined);
 assert.doesNotMatch(packageAfter.body,/class="pkg-current-price">155 lei/);
 assert.equal(parse(packageAfter,'Service').offers.price,100);
 for(const page of [saleAfter,packageAfter]){
  assert.equal(page.headers['X-Brosura-Snapshot'],'validated-hit');
  assert.equal(page.headers['X-Brosura-Document'],'miss');
  assert.equal(page.headers['Vercel-CDN-Cache-Control'],undefined);
 }
});
