import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import {buildApplication} from '../lib/application-assets.mjs';
import {homeSeo,publicSeo} from '../lib/public-seo-core.mjs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url));
test('approved platform artwork and exact-size versioned icon exports are available in the build',()=>{
 const original=read('app/branding/approved-master.webp');
 assert.equal(createHash('sha256').update(original).digest('hex'),'9b13172c004754298da83df86b2eac96d013d192b1bf68a2a7f1faf9d50bc610');
 const {html,assets}=buildApplication(null);
 const png=(name,size)=>{const a=assets['/assets/'+name];assert.equal(a?.contentType,'image/png');assert.equal(a.body.subarray(0,8).toString('hex'),'89504e470d0a1a0a');assert.equal(a.body.readUInt32BE(16),size);assert.equal(a.body.readUInt32BE(20),size);return a.body;};
 for(const size of [16,32,48]){const name='brand-favicon-'+size+'-v2.png';const icon=png(name,size);assert.equal(icon[25],6,'favicon must use alpha');assert(html.includes('href="/assets/'+name+'"'));assert(!html.includes('href="/assets/brand-favicon-'+size+'-v1.png"'))}
 for(const size of [180,192,512])png('brand-icon-'+size+'-v1.png',size);
 assert(html.includes('rel="apple-touch-icon" sizes="180x180" href="/assets/brand-icon-180-v1.png"'));
 png('brand-maskable-512-v1.png',512);
 const badge=png('brand-badge-96-v1.png',96);assert.equal(badge[25],6,'badge must use alpha');
 const emailLogo=png('brand-email-transparent-v1.png',192);assert.equal(emailLogo[25],6,'email logo must use alpha');
 assert.equal(assets['/assets/brand-lockup-v1.webp'].body.subarray(8,12).toString(),'WEBP');
 assert.equal(assets['/assets/brand-footer-v2.webp'].body.subarray(8,12).toString(),'WEBP');
 for(const name of ['brand-footer-symbol-v3.webp','brand-footer-wordmark-v3.webp'])assert.equal(assets['/assets/'+name].body.subarray(8,12).toString(),'WEBP');
 assert.equal(assets['/assets/brand-share-v1.jpg'].body.subarray(0,2).toString('hex'),'ffd8');
 assert.equal(assets['/assets/brand-share-v2.jpg'].body.subarray(0,2).toString('hex'),'ffd8');
 for(const name of ['share-business-v1.jpg','share-directory-v1.jpg']){const a=assets['/assets/'+name];assert.equal(a?.contentType,'image/jpeg');assert.equal(a.body.subarray(0,2).toString('hex'),'ffd8');assert(a.body.length<200000);assert(!html.includes('/assets/'+name),'share cards are metadata, not page loads');}
 assert.equal(assets['/assets/brand-favicon-v2.ico'].body.subarray(0,4).toString('hex'),'00000100');
 const config=JSON.parse(read('vercel.json'));assert(config.rewrites.some(r=>r.source==='/favicon.ico'&&r.destination==='/assets/brand-favicon-v2.ico'));
 const total=Object.entries(assets).filter(([name])=>name.startsWith('/assets/brand-')).reduce((n,[,a])=>n+a.body.length,0);
 assert(total<350000,'branding files remain small and separately cached');
 assert(!html.includes('rel="manifest"'),'branding does not activate PWA installation');
});
test('existing push notification delivery and exact destination are preserved with branded icon and badge',async()=>{
 let shown,opened,closed=false;const handlers={};
 const self={navigator:{language:'ro'},location:{origin:'https://example.invalid'},registration:{showNotification:async(title,opts)=>{shown={title,opts}}},addEventListener:(name,fn)=>{handlers[name]=fn},clients:{matchAll:async()=>[],openWindow:async url=>{opened=url}}};
 runInNewContext(read('sw.js').toString(),{self,URL});
 let wait;const campaign='77000000-0000-4000-8000-000000000021';
 handlers.push({data:{json:()=>({title:'Offer',body:'Example',destination:'business/product',campaign})},waitUntil:p=>{wait=p}});
 await wait;assert.equal(shown.title,'Offer');assert.equal(shown.opts.body,'Example');assert.equal(shown.opts.tag,'brosura-'+campaign);
 assert.equal(shown.opts.icon,'/assets/brand-icon-192-v1.png');assert.equal(shown.opts.badge,'/assets/brand-badge-96-v1.png');
 handlers.notificationclick({notification:{close:()=>{closed=true},data:shown.opts.data},waitUntil:p=>{wait=p}});
 await wait;assert(closed);assert.equal(opened,'https://example.invalid/business/product?push_open='+campaign);
});
test('platform share metadata does not replace a business’s personalised image',()=>{
 const origin='https://example.invalid';assert.equal(homeSeo(origin).image,origin+'/assets/share-directory-v1.jpg');
 const b={id:'b',slug:'sample',name:'Example',published:true,access_status:'active',cover_url:'https://example.invalid/cover.png'};
 const seo=publicSeo({origin,path:'/sample',business:b,rendered:{found:true}});
 assert.equal(seo.image,b.cover_url);
});
test('homepage responses use separate approved share images without opening the directory',async t=>{
 const prior={VERCEL_ENV:process.env.VERCEL_ENV,VERCEL_GIT_COMMIT_REF:process.env.VERCEL_GIT_COMMIT_REF};
 process.env.VERCEL_ENV='production';process.env.VERCEL_GIT_COMMIT_REF='main';
 t.after(()=>{for(const [k,v] of Object.entries(prior))v===undefined?delete process.env[k]:process.env[k]=v});
 const {default:handler}=await import('../api/homepage-preview.mjs');
 let state={paused:true,allowed:false},requests=0,discoveryAvailable=false;
 t.mock.method(globalThis,'fetch',async input=>{
  const url=String(input);
  requests++;
  if(url.endsWith('/homepage_preview_status'))return Response.json(state);
  if(!discoveryAvailable)return new Response('',{status:503});
  if(url.endsWith('/brosura_discovery_page_v2'))return Response.json({
   businesses:[{id:'77000000-0000-4000-8000-000000000011',slug:'fixture',name:'Fixture shop',published:true,access_status:'active',city:'Chișinău',category_key:'other',design:{}}],
   categories:['other'],total:1,has_more:false
  });
  return Response.json({code:'42703'},{status:400});
 });
 async function response(host,lang='ro',path='/'){
  let status,body;const headers={};
  const res={setHeader:(key,value)=>{headers[key]=value},status(code){status=code;return this},send(value){body=value;return this},json(value){body=value;return this}};
  await handler({method:'GET',url:path+'?mode=home&lang='+lang,headers:{host},query:{mode:'home',lang}},res);
  assert.equal(status,200);assert.equal(headers['X-Robots-Tag'],'noindex, nofollow');
  assert(body.includes('noindex,nofollow')||body.includes('noindex, nofollow'));
  const images=[...body.matchAll(/property="og:image" content="([^"]+)"/g)].map(x=>x[1]);
  const twitter=[...body.matchAll(/name="twitter:image" content="([^"]+)"/g)].map(x=>x[1]);
  assert.equal(images.length,1);assert.deepEqual(twitter,images);
  for(const size of [16,32,48])assert(body.includes('href="/assets/brand-favicon-'+size+'-v2.png"'));
  assert.equal(images[0],'https://'+host+'/assets/share-'+(host.startsWith('business.')?'business':'directory')+'-v1.jpg');
  return body;
 }
 const titles=new Set();
 for(const lang of ['ro','ru','en']){
  const html=await response('business.brosura.md',lang);
  titles.add(html.match(/<title>([^<]+)<\/title>/)[1]);
  const canonical='https://business.brosura.md/'+(lang==='ro'?'':'?lang='+lang);
  assert.ok(html.includes('<html lang="'+lang+'">'));
  assert.ok(html.includes('<link rel="canonical" href="'+canonical+'"'));
  assert.ok(html.includes('<meta name="description" content="'));
  assert.ok(html.includes('<meta property="og:description" content="'));
  assert.ok(html.includes('<meta property="og:url" content="'+canonical+'"'));
  assert.ok(html.includes('<link rel="alternate" hreflang="ro" href="https://business.brosura.md/"'));
  assert.ok(html.includes('<meta property="og:image:type" content="image/jpeg"'));
  assert.ok(html.includes('<meta property="og:image:alt" content="'));
  assert.ok(html.includes('<meta name="twitter:image:alt" content="'));
  assert.equal([...html.matchAll(/property="og:locale:alternate"/g)].length,2);
  assert.ok(html.includes(`<main id="app"><div class="business-landing" data-landing-lang="${lang}">`));
  assert.equal([...html.matchAll(/<h1[ >]/g)].length,1);
  assert.ok(html.includes('href="/business/cabinet"'));
  assert.ok(html.includes('<strong>99 lei</strong>'));
  assert.ok(html.includes('<s>169 lei</s>'));
  assert.ok(html.includes({ro:'40 de zile gratuite',ru:'40 дней бесплатно',en:'40 days free'}[lang]));
  assert.ok(html.includes('class="landing-faq-list"'));
  assert.doesNotMatch(html,/<a[^>]+href="\/template-preview/);
  const schema=JSON.parse(html.match(/<script type="application\/ld\+json" data-brosura-seo>([^<]+)/)[1])['@graph'];
  const entity=schema.find(entry=>entry['@type'].includes('SoftwareApplication'));
  assert.ok(entity['@type'].includes('WebApplication'));
  assert.equal(entity.url,'https://business.brosura.md/');
  assert.equal(entity.offers.price,99);
  assert.equal(entity.offers.priceCurrency,'MDL');
  assert.equal(entity.offers.priceSpecification.billingDuration,'P1M');
  assert.equal(entity.aggregateRating,undefined);
  assert.equal(entity.review,undefined);
 }
 assert.equal(titles.size,3);
 assert.ok(titles.has('Creează o broșură digitală pentru afacerea ta | Broșura.md'));
 assert.equal(requests,0,'business homepage does not require directory state');
 assert((await response('brosura.md')).includes('<h1>În curând</h1>'));
 state={paused:true,allowed:true};
 const privatePreview=await response('brosura.md');
 assert.ok(privatePreview.includes('content="preview"'));
 assert.ok(!privatePreview.includes('rel="canonical"'));
 assert.ok(!privatePreview.includes('hreflang='));
 assert.ok(!privatePreview.includes('application/ld+json'));
 state={paused:false,allowed:false};
 const fallback=await response('brosura.md','ro');
 assert.match(fallback,/<h1>Catalogul afacerilor și serviciilor din Moldova<\/h1>/);
 assert.ok(!fallback.includes('id="brosura-home-seed"'));
 discoveryAvailable=true;
 const locales={ro:'Catalogul afacerilor și serviciilor din Moldova',ru:'Каталог компаний и услуг Молдовы',en:'Moldova’s business and service directory'};
 for(const [lang,heading] of Object.entries(locales)){
  const html=await response('brosura.md',lang,'/index.html');
  const suffix=lang==='ro'?'':'?lang='+lang;
  const canonical='https://brosura.md/'+suffix;
  assert.ok(html.includes('content="live"'));
  assert.ok(html.includes('<h1>'+heading+'</h1>'));
  assert.ok(html.includes('href="/fixture'+suffix+'"'));
  assert.ok(html.includes('href="/assets/brand-favicon-48-v2.png"'));
  assert.ok(html.includes('<link rel="canonical" href="'+canonical+'"'));
  assert.ok(html.includes('<meta property="og:url" content="'+canonical+'"'));
  assert.ok(html.includes('<meta property="og:image:type" content="image/jpeg"'));
  assert.ok(html.includes('<meta property="og:image:alt" content="'));
  assert.ok(html.includes('<meta name="twitter:image:alt" content="'));
  assert.equal([...html.matchAll(/property="og:locale:alternate"/g)].length,2);
  const schema=JSON.parse(html.match(/<script type="application\/ld\+json" data-brosura-seo>([^<]+)/)[1])['@graph'];
  const site=schema.find(entry=>entry['@type']==='WebSite');
  const organization=schema.find(entry=>entry['@type']==='Organization');
  assert.equal(site.url,'https://brosura.md/');
  assert.equal(site.name,'Broșura.md');
  assert.equal(site.publisher['@id'],organization['@id']);
  const collection=schema.find(entry=>entry['@type']==='CollectionPage');
  const list=schema.find(entry=>entry['@type']==='ItemList');
  assert.equal(collection.mainEntity['@id'],list['@id']);
  assert.equal(collection.url,canonical);
  assert.equal(list.itemListElement[0].item.url,'https://brosura.md/fixture');
  assert.equal(list.itemListElement.length,1);
  assert.match(html,/<script type="application\/json" id="brosura-home-seed">/);
 }
});
