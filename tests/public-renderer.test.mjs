import {test} from 'node:test';
import assert from 'node:assert/strict';
import {renderPublicPage,injectPublicPage,jsonForHtml,discoveryLabels,renderDiscoveryPage,injectHomePage} from '../lib/public-renderer.mjs';
import {buildApplication} from '../lib/application-assets.mjs';
import {publicSeo} from '../lib/public-seo-core.mjs';
const business={id:'77000000-0000-4000-8000-000000000011',slug:'architecture-fixture',name:'Architecture Fixture Shop',category_key:'other',city:'Chișinău',published:true,access_status:'active',design:{},contact_details:{},brochure_content:{},description_ro:'Descriere de test',slug_aliases:[]};
const item={id:'77000000-0000-4000-8000-000000000021',business_id:business.id,kind:'product',category:'',title_ro:'Produs de test',title_en:'Fixture product',price:100,offer_price:80,offer_ends_at:'2099-01-01T00:00:00Z',published:true,moderation_hidden:false,deleted_at:null,sort_position:0,created_at:'2026-01-01T00:00:00Z'};
test('shared template server-renders brochure and item, without browser or network',()=>{
 const r=renderPublicPage('/architecture-fixture',[business],[item]);assert.equal(r.found,true);assert.match(r.html,/Architecture Fixture Shop/);assert.match(r.html,/Produs de test/);
 const i=renderPublicPage('/architecture-fixture/'+item.id,[business],[item]);assert.equal(i.found,true);assert.match(i.html,/<h1>Produs de test<\/h1>/);
});
test('item schema uses the visible catalogue trail and respects withheld profile fields',()=>{
 const b={...business,logo_url:'https://example.com/hidden.png',design:{inside:'editorial',logo:''},
  contact_details:{addressPublic:false,address:'Private address',phones:['12345','079123456']}};
 const row={...item,category:'Cafea',title_ro:'Cafea de origine'};
 const path='/architecture-fixture/'+row.id,origin='https://brosura.md';
 const rendered=renderPublicPage(path,[b],[row]);
 const graph=publicSeo({origin,path,business:b,items:[row],rendered}).graph['@graph'];
 const publisher=graph.find(node=>node['@type']==='Organization');
 assert.equal(publisher.address,undefined);
 assert.equal(publisher.logo,undefined);
 assert.equal(publisher.telephone,'+37379123456');
 const category=graph.find(node=>node['@type']==='BreadcrumbList').itemListElement[2];
 assert.equal(category.name,'Cafea');
 assert.ok(rendered.html.includes('href="'+new URL(category.item['@id']).pathname+'"'));
});

test('business facts in server HTML and structured data agree for storefronts and service-area businesses',()=>{
 const path='/architecture-fixture',origin='https://brosura.md';
 const logo='https://example.invalid/fixture-logo.webp',banner='https://example.invalid/fixture-banner.webp',photo='https://example.invalid/fixture-gallery.webp';
 const social='https://www.instagram.com/fixture-studio';
 const storefront={...business,city:'Bălți',category_key:'beauty',logo_url:logo,
  design:{inside:'editorial',showBanner:true,banner,socialSectionConfigured:true,sections:['profile','social','gallery']},
  contact_details:{addressPublic:true,address:'Strada Independenței 12, Bălți',phones:['079 12 34 56'],email:'corrections@example.invalid',serviceArea:'Bălți și Sîngerei',
   socials:{Instagram:social,YouTube:'https://www.youtube.com/watch?v=fixture',Facebook:'https://example.invalid/not-a-profile'}},
  brochure_content:{gallery:[photo],hours:[{open:true,from:'18:00',to:'02:00'},...Array(6).fill({open:false})]}
 };
 const rendered=renderPublicPage(path,[storefront],[]);
 const entity=b=>publicSeo({origin,path,business:b,rendered:renderPublicPage(path,[b],[])}).graph['@graph'][1];
 const physical=entity(storefront);
 assert.equal(physical['@type'],'BeautySalon');
 assert.equal(physical.name,storefront.name);
 assert.equal(physical.telephone,'+37379123456');
 assert.equal(physical.address.streetAddress,storefront.contact_details.address);
 assert.equal(physical.address.addressLocality,'Bălți');
 assert.equal(physical.keywords,'Frumusețe');
 assert.equal(physical.areaServed,'Bălți și Sîngerei');
 assert.equal(physical.logo,logo);
 assert.deepEqual(physical.image,[banner,photo]);
 assert.deepEqual(physical.sameAs,[social]);
 const [hours]=physical.openingHoursSpecification;
 assert.deepEqual(hours,{'@type':'OpeningHoursSpecification',dayOfWeek:'https://schema.org/Monday',opens:'18:00',closes:'02:00'});
 for(const value of [storefront.name,storefront.contact_details.address,storefront.contact_details.serviceArea,'18:00 – 02:00',social])assert(rendered.html.includes(value),value);
 assert.match(rendered.html,/mailto:corrections@example\.invalid\?subject=[^"]+/);

 const mobile={...storefront,city:'',design:{...storefront.design,logo:'',showBanner:false,sections:['profile']},
  contact_details:{...storefront.contact_details,addressPublic:false,email:''}};
 const mobileHtml=renderPublicPage(path,[mobile],[]).html,remote=entity(mobile);
 assert.equal(remote['@type'],'Organization');
 for(const property of ['address','openingHoursSpecification','logo','image','sameAs'])assert.equal(remote[property],undefined,property);
 assert.equal(remote.areaServed,'Bălți și Sîngerei');
 assert.deepEqual(remote.contactPoint.hoursAvailable[0],hours);
 assert.match(mobileHtml,/href="tel:\+37379123456"/);
 assert.doesNotMatch(mobileHtml,/Chișinău|Strada Independenței|fixture-gallery|fixture-banner|fixture-logo/);
 const placeholder={...mobile,contact_details:{addressPublic:true,address:'Adresă demonstrativă · Chișinău, Moldova',serviceArea:'https://example.invalid'}};
 assert.equal(entity(placeholder).address,undefined);
 assert.equal(entity(placeholder).areaServed,undefined);
 assert.doesNotMatch(renderPublicPage(path,[placeholder],[]).html,/Adresă demonstrativă|Trimite o corectură/);
});

test('customized brochure uses shared signature design',()=>{
 const r=renderPublicPage('/architecture-fixture',[{...business,design:{inside:'editorial',cover:'left-split'}}],[item]);assert(r.found);assert.match(r.html,/Produs de test/);
});
test('missing and old slugs remain unavailable',()=>{
 assert.equal(renderPublicPage('/missing',[],[]).found,false);
 assert.equal(renderPublicPage('/architecture-fixture',[{...business,custom_slug:'new-slug'}],[item]).found,false);
 assert.equal(renderPublicPage('/architecture-fixture/nonexistent',[business],[item]).found,false);
});
test('injected public seed cannot close a script tag',()=>{
 const payload={name:'</script><script>alert(1)</script>&'};
 assert.equal(JSON.parse(jsonForHtml(payload)).name,payload.name);assert(!jsonForHtml(payload).includes('<'));
 const shell=buildApplication(null).html,r=renderPublicPage('/architecture-fixture',[{...business,name:payload.name}],[item]);
 const html=injectPublicPage(shell,r,payload);assert(!html.includes('<script>alert(1)</script>'));assert.match(html,/brosura-public-seed/);
});

test('first discovery page server renders shared cards and valid links with inert seed',()=>{
 const data={businesses:[business],items:[item],categories:['other'],total:1,has_more:false};
 const r=renderDiscoveryPage(data);
 assert.match(r.html,/Architecture Fixture Shop/);assert.match(r.html,/href="\/architecture-fixture"/);assert.match(r.html,/Broșuri de descoperit/);assert.match(r.html,/Catalogul afacerilor și serviciilor din Moldova/);assert.match(r.html,/la serviciile care te interesează/);assert.match(r.html,/directory-intro-v8.css/);
 assert(discoveryLabels().other);const html=injectHomePage(buildApplication(null).html,r,data);
 assert.match(html,/id="brosura-home-seed"/);assert.match(html,/Architecture Fixture Shop/);
});
test('anonymous discovery loader scopes offer and package requests and refuses nonpublic data',async()=>{
 const {loadFirstDiscovery}=await import('../lib/public-discovery.mjs');
 const calls=[];const b={...business},d={businesses:[b],categories:['other'],total:1,has_more:false};
 let n=0;const fetcher=async(url,opts)=>{calls.push([url,opts]);return new Response(JSON.stringify(n++===0?d:n===2?[item,{...item,id:item.id.slice(0,-1)+'2',offer_price:null,packages:{unit:'piece',rows:[{qty:2,total:150}]}},{...item,id:item.id.slice(0,-1)+'3',offer_price:null,packages:{unit:'piece',rows:[{qty:2,total:150}],end:'2020-01-01T00:00:00Z'}}]:[]))};
 const result=await loadFirstDiscovery({url:'https://fixture.supabase.co',key:'sb_publishable_fixture',labels:{other:'Other'},fetcher});
 assert.equal(result.items.length,2);assert.equal(result.businesses.length,1);
 const html=renderDiscoveryPage(result).html;
 assert.match(html,/data-action="business-packages"/);assert.match(html,/data-action="business-offers"/);
 const q=new URL(calls[1][0]);assert.equal(q.searchParams.get('business_id'),'in.('+b.id+')');assert.equal(q.searchParams.get('or'),'(offer_price.not.is.null,packages.not.is.null)');assert.equal(q.searchParams.get('price'),'not.is.null');
 await assert.rejects(loadFirstDiscovery({url:'https://fixture.supabase.co',key:'sb_publishable_fixture',labels:{},fetcher:async()=>new Response(JSON.stringify({...d,businesses:[{...b,published:false}]}))}),/Invalid public business/);
});

test('localized server render emits actual translated item content and language-preserving links',()=>{
 const r=renderPublicPage('/architecture-fixture/'+item.id,[business],[{...item,title_ru:'Кофе для теста'}],null,'ru');
 assert(r.found);assert(r.html.includes('Кофе для теста'));assert(r.html.includes('?lang=ru'));
 const home=renderDiscoveryPage({businesses:[business],items:[item],categories:['other'],total:1,has_more:false},null,'en');
 assert(home.html.includes('Discover brochures'));assert(home.html.includes('href="/architecture-fixture?lang=en"'));
});


test('catalogue previews cap descriptions at 80 characters and item details preserve full text in all languages',()=>{
 const description='Start '+ 'ăЖ🙂abc '.repeat(20)+'FULL DESCRIPTION END';
 const sample={...item,description_ro:description,description_ru:description,description_en:description};
 for(const design of [{},{inside:'editorial',cover:'left-split'},{inside:'nordic-linen'}])for(const locale of ['ro','en','ru']){
  const b={...business,design},list=renderPublicPage('/architecture-fixture',[b],[sample],null,locale),detail=renderPublicPage('/architecture-fixture/'+item.id,[b],[sample],null,locale);
  assert(list.found);assert(list.html.includes('item-details-link'));assert(!list.html.includes('FULL DESCRIPTION END'));assert(list.html.includes('…'));assert(detail.html.includes(description));
 }
});

test('details appear only for information or checkout missing from the card',()=>{
 for(const kind of ['product','service']){
  const row={...item,kind,offer_price:null,offer_ends_at:null,description_ro:'Scurt'};
  const link=(fields={},inside='bloom',lang='ro')=>{
   const r=renderPublicPage('/architecture-fixture',[{...business,design:{inside}}],[{...row,...fields}],null,lang);
   assert(r.found&&r.html.includes(item.id));
   return r.html.includes('item-details-link');
  };
  for(const description_ro of ['', '   ', 'Scurt','🙂'.repeat(80)])assert(!link({description_ro}));
  assert(link({description_ro:'🙂'.repeat(81)}));
  assert(link({description_ru:'Ж'.repeat(81)},'bloom','ru'));
  assert(link({item_note:{label:'Material',text:'In'}}));
  assert(link({item_note:{allergens:'Lapte'}}));
  assert(link({destination_url:'https://shop.example.com/pay'}));
  assert(!link({destination_url:'javascript:void(0)'}));
  assert(link({},'ink-current'));
  assert(!link({description_ro:''},'ink-current'));
  assert(link({image_url:'https://example.com/product.jpg'},'pricelist'));
  assert(link({offer_price:80,offer_ends_at:item.offer_ends_at}));
 }
});


test('brochure search fields follow the shared public section and slogan rules',()=>{
 const group='custom-text-public';
 const hidden='custom-text-hidden';
 const example={
  ...business,category_key:'restaurants',
  description_ro:'Old legacy public description.',
  brochure_content:{about:{ro:'Mâncare de sezon pregătită în fiecare dimineață.'}},
  contact_details:{slogan:{ro:'Gust local în fiecare farfurie.'}},
  design:{sections:['profile','about',group],customTextBlocks:{
   [group]:{text:'Rezervările se fac telefonic.'},[hidden]:{text:'Text scos din broșură.'}
  }}
 };
 const bySections=(b)=>{
  const rendered=renderPublicPage('/architecture-fixture',[b],[]);
  return {rendered,seo:publicSeo({origin:'https://brosura.md',path:'/architecture-fixture',business:b,rendered})};
 };
 const published=bySections(example);
 assert.match(published.rendered.html,/Mâncare de sezon/);
 assert.match(published.seo.description,/Mâncare de sezon/);
 assert.match(published.seo.title,/Restaurante · Chișinău/);
 const filtered=bySections({...example,design:{...example.design,sections:['profile',group]}});
 assert.match(filtered.seo.description,/Rezervările se fac telefonic/);
 assert.doesNotMatch(filtered.seo.description,/Mâncare de sezon|Text scos|Old legacy/);
 const slogan=bySections({...example,design:{...example.design,sections:['profile']}});
 assert.match(slogan.seo.description,/Gust local în fiecare farfurie/);
});
