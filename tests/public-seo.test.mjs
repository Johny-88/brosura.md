import {test} from 'node:test';
import assert from 'node:assert/strict';
import {publicSeo,homeSeo,injectSeo} from '../lib/public-seo.mjs';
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
 assert.equal(product.offers.price,80);assert.equal(product.offers.priceCurrency,'MDL');assert.equal(product.aggregateRating,undefined);assert.equal(product.offers.availability,undefined);
 const expired=make(path,{now:Date.parse('2031-01-01')}).graph['@graph'].find(x=>x['@type']==='Product');assert.equal(expired.offers.price,100);
 const service=make(path,{items:[{...item,kind:'service',price:null,offer_price:null}]}).graph['@graph'].find(x=>x['@type']==='Service');assert(service.provider);assert.equal(service.offers,undefined);
});
test('safe HTML metadata, JSON-LD and noindex preserved',()=>{
 const seo=make('/fixture',{business:{...business,name:'</script><script>alert(1)</script>',logo_url:'javascript:alert(1)'}});
 const html=injectSeo('<html><head><title>Original</title><meta name="robots" content="noindex,nofollow"></head></html>',seo);
 assert(html.includes('noindex,nofollow'));assert(!html.includes('<script>alert(1)</script>'));assert(!html.includes('javascript:alert(1)'));assert(html.includes('application/ld+json'));assert(html.includes(origin+'/fixture'));
 assert.equal(homeSeo(origin).canonical,origin+'/');
});
test('sitemap index splits oversized shard, preserves absolute canonical URLs',()=>{
 const index=sitemapIndex(origin,[{kind:'item',prefix:'77',count:20001}]);
 assert(index.includes('/sitemap-item-77-3.xml'));assert(index.includes('/sitemap-home.xml'));assert(!index.includes('/sitemap-item-77-4.xml'));
 const page=sitemapPage(origin,['/fixture','/fixture/'+item.id]);assert(page.includes(origin+'/fixture/'+item.id));
 assert.throws(()=>sitemapPage(origin,['/fixture','/fixture']));assert.throws(()=>sitemapPage(origin,['/evil?x=1']));
 assert.throws(()=>sitemapIndex(origin,[{kind:'item',prefix:'zz',count:1}]));
 assert.equal(sitemapRoute('item-77-3').page,3);assert.equal(sitemapRoute('item-77-0'),null);
});

test('home website and organization graph, truthful item and category breadcrumbs',()=>{
 const home=homeSeo(origin).graph['@graph'];assert(home.some(x=>x['@type']==='WebSite'));assert(home.some(x=>x['@type']==='Organization'));
 const itemSeo=make('/fixture/'+item.id);const crumb=itemSeo.graph['@graph'].find(x=>x['@type']==='BreadcrumbList');
 assert.equal(crumb.itemListElement[2].item,origin+'/fixture/'+item.id);
 const cat=make('/fixture/category/group-test');assert(cat.graph['@graph'].some(x=>x['@type']==='CollectionPage'));
});

test('localized canonical and reciprocal alternates only when real translations exist',()=>{
 const translated={...item,title_ru:'Кофе',description_ru:'Свежий кофе',title_en:'Coffee'};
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
 const local={...business,category_key:'restaurants',contact_details:{addressPublic:true,address:'12 Example Street, Chișinău, Moldova',phones:['+37379123456'],email:'fixture@example.com'},brochure_content:{hours:[{open:true,from:'09:00',to:'18:00'},{open:false},{open:true,from:'bad',to:'18:00'}]}};
 const entity=make('/fixture',{business:local}).graph['@graph'].find(x=>x['@id']===origin+'/fixture#business');
 assert.equal(entity['@type'],'Restaurant');assert.equal(entity.address.streetAddress,local.contact_details.address);assert.equal(entity.telephone,'+37379123456');
 assert.deepEqual(entity.openingHoursSpecification,[{'@type':'OpeningHoursSpecification',dayOfWeek:'https://schema.org/Monday',opens:'09:00',closes:'18:00'}]);
 const hidden=make('/fixture',{business:{...local,contact_details:{...local.contact_details,addressPublic:false}}}).graph['@graph'].find(x=>x['@id']===origin+'/fixture#business');
 assert.equal(hidden['@type'],'Organization');assert.equal(hidden.address,undefined);assert.equal(hidden.openingHoursSpecification,undefined);
});
