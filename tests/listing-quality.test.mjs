import {test} from 'node:test';
import assert from 'node:assert/strict';
import {publicSeo,sitemapBrochurePaths,socialProfile} from '../lib/public-seo-core.mjs';
import {hasEarlierBrochureDuplicate} from '../lib/public-linking.mjs';
import {directoryAbout,directoryAboutPath} from '../lib/directory-about.mjs';
import {renderPublicPage} from '../lib/public-renderer.mjs';

const origin='https://brosura.md';
const id=n=>'77000000-0000-4000-8000-'+String(n).padStart(12,'0');
const business={id:id(10),slug:'atelier-cupru',name:'Atelier Cupru',category_key:'other',city:'Cahul',published:true,access_status:'active',
 description_ro:'Realizăm obiecte de cupru și restaurăm vase lucrate manual în atelierul nostru.'};
const item={id:id(20),business_id:business.id,kind:'product',published:true,title_ro:'Vas din cupru',
 description_ro:'Vas lucrat manual din cupru pentru decor și servire.'};
const rendered={found:true};
const evaluate=(business,items=[],path='/atelier-cupru',page=rendered)=>publicSeo({origin,path,business,items,rendered:page,indexing:true});

test('thin, duplicate, misleading and demo brochures remain public and stay out of search and sitemaps',()=>{
 const cases=[
  {...business,description_ro:''},
  {...business,description_ro:'Descriere de test'},
  {...business,description_ro:'Lorem ipsum dolor sit amet consectetur adipiscing elit.'},
  {...business,description_ro:'cupru veselă cupru vase cupru Cahul cupru cadouri cupru'},
  {...business,description_ro:'Гарантированная прибыль каждому клиенту за очень короткий срок.'},
  {...business,name:'Demo publicație de probă'},
  {...business,searchDuplicate:true},
  {...business,design:{demo:true}}
 ];
 for(const row of cases){
  assert.equal(evaluate(row).robots,'noindex, follow');
  assert.deepEqual(sitemapBrochurePaths(origin,row,[]),[]);
 }
 assert.equal(evaluate(business).robots,'index, follow');
 assert.deepEqual(sitemapBrochurePaths(origin,business,[]),['/atelier-cupru']);
 assert.equal(evaluate({...business,description_ro:''},[item]).robots,'index, follow');
 const hidden={found:true,brochureCopy:{about:null,catalogueKinds:[],customText:[]}};
 assert.equal(evaluate(business,[item],'/atelier-cupru',hidden).robots,'noindex, follow');
 const fake={...item,description_ro:'guaranteed profit for every customer in just two days',image_url:'https://example.org/product.jpg',price:90};
 assert.equal(evaluate(business,[fake],'/atelier-cupru/'+item.id).robots,'noindex, follow');
 assert.equal(sitemapBrochurePaths(origin,business,[fake]).includes('/atelier-cupru/'+item.id),false);
 const graph=JSON.stringify(evaluate({...business,aggregateRating:{ratingValue:5,reviewCount:2000},reviews:[{rating:5}]}).graph);
 assert.doesNotMatch(graph,/aggregateRating|reviewCount|ratingValue/);
});

test('duplicates use bounded public queries and require matching contact evidence',async()=>{
 const contact={...business,contact_phone:'+37369123456'};
 const older={id:id(1),slug:'previous-atelier',published:true,access_status:'active',contact_phone:'069 123 456',description_ro:business.description_ro};
 const check=rows=>hasEarlierBrochureDuplicate({url:'https://fixture.supabase.co',key:'public',fetcher:async(url,opts)=>{
  const query=new URL(url).searchParams;
  assert.equal(query.get('name'),'eq.'+business.name);
  assert.equal(query.get('city'),'eq.'+business.city);
  assert.equal(query.get('published'),'eq.true');
  assert.equal(query.get('id'),'lt.'+business.id);
  assert.equal(query.get('limit'),'12');
  assert.equal(opts.headers.Authorization,undefined);
  return Response.json(rows);
 }},contact);
 assert.equal(await check([older]),true);
 assert.equal(await check([{...older,description_ro:'O altă afacere cu oferte și descrieri diferite.'}]),false);
 assert.equal(await check([{...older,contact_phone:'+37369888888'}]),false);
 assert.equal(await check([{...older,public_address:'true'}]),false);
 assert.equal(await check([{...older,sections:['profile','products']}]),false);
 assert.equal(await check([{...older,demo:'true'}]),false);
 assert.equal(await check([{...older,published:false}]),false);
});

test('public social links are restricted to the selected HTTPS platform and marked as user content',()=>{
 const instagram='https://www.instagram.com/';
 assert.equal(socialProfile(instagram,instagram+'atelier/?utm_source=a&next=https://elsewhere.example/'),instagram+'atelier/');
 assert.equal(socialProfile('https://www.facebook.com/','https://www.facebook.com/profile.php?id=12345&ref=notice'),'https://www.facebook.com/profile.php?id=12345');
 for(const url of ['http://instagram.com/atelier','https://instagram.com.attacker.example/atelier','https://instagram.com@attacker.example/atelier','https://instagram.com:444/atelier','https://instagram.com/%72edirect','https://instagram.com/%2fredirect','https://instagram.com/share','javascript:alert(1)']){
  assert.equal(socialProfile(instagram,url),'',url);
 }
 const row={...business,design:{sections:['profile','social','about']},
  contact_details:{socials:{Instagram:instagram+'atelier/',Facebook:'https://example.invalid/fake'}}};
 const page=renderPublicPage('/atelier-cupru',[row],[]);
 assert.match(page.html,/href="https:\/\/www.instagram.com\/atelier\/" target="_blank" rel="noopener noreferrer ugc nofollow"/);
 assert.doesNotMatch(page.html,/example.invalid\/fake/);
});

test('About content is localized and only uses a configured reporting inbox',()=>{
 const site={origin,released:true};
 const page=directoryAbout(site,'en','lang=en',null);
 assert.equal(page.seo.canonical,origin+directoryAboutPath+'?lang=en');
 assert.equal(page.seo.graph['@type'],'AboutPage');
 assert.equal(page.seo.alternates.length,4);
 assert(page.sections.some(([,text])=>text.includes('public contact details')));
 assert.equal(page.reportLink,'');
 assert.equal(directoryAbout(site,'ro','', 'no-reply@brosura.md').reportLink,'');
 assert.match(directoryAbout(site,'ru','lang=ru','moderation@example.invalid').reportLink,/^mailto:moderation@example.invalid\?subject=/);
});

test('the About route serves public initial HTML with the release gate and a safe reporting section',async t=>{
 const env={VERCEL_ENV:'production',VERCEL_GIT_COMMIT_REF:'main',BROSURA_PUBLIC_INDEXING:'enabled'};
 for(const [name,value] of Object.entries(env)){
  const before=process.env[name];
  process.env[name]=value;
  t.after(()=>before===undefined?delete process.env[name]:process.env[name]=before);
 }
 const {default:handler}=await import('../api/directory.mjs');
 async function load(host,lang,method='GET'){
  const result={headers:{}};
  await handler({method,headers:{host},url:'/api/directory?route=despre&lang='+lang},{
   setHeader(k,v){result.headers[k]=v},
   status(code){result.status=code;return this},
   send(body){result.body=body},
   end(){return this}
  });
  return result;
 }
 const en=await load('brosura.md','en');
 assert.equal(en.status,200);
 assert.equal(en.headers['X-Robots-Tag'],'index, follow');
 assert.match(en.body,/<html lang="en">/);
 assert.match(en.body,/<h1>About Broșura.md<\/h1>/);
 assert(en.body.includes('href="'+origin+directoryAboutPath+'?lang=en"'));
 assert.match(en.body,/id="semnaleaza"/);
 assert.equal((await load('brosura.md','ru','HEAD')).body,undefined);
 assert.equal((await load('business.brosura.md','en')).status,404);
 delete process.env.BROSURA_PUBLIC_INDEXING;
 assert.equal((await load('brosura.md','ro')).headers['X-Robots-Tag'],'noindex, nofollow');
});
