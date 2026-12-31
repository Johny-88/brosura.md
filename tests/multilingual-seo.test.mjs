import assert from 'node:assert/strict';
import {test} from 'node:test';
import {loadFirstDiscovery} from '../lib/public-discovery.mjs';
import {contentTranslationGroups,translatedContentRow} from '../lib/content-translations.mjs';
import {renderPublicPage} from '../lib/public-renderer.mjs';
import {publicSeo} from '../lib/public-seo-core.mjs';

const origin='https://brosura.md',base='/atelier-fixture';
const id=n=>'77000000-0000-4000-8000-'+String(n).padStart(12,'0');
const about={ro:'Lucrăm cu lemn local și facem mobilier la comandă.',
 ru:'Мы изготавливаем мебель на заказ из местной древесины.',
 en:'We make custom furniture using locally sourced wood.'};
const titles={ro:'Scaun din stejar',ru:'Дубовый стул',en:'Oak chair'};
const descriptions={ro:'Scaun lucrat manual din stejar local, finisat cu ulei natural.',
 ru:'Стул ручной работы из местного дуба с покрытием из натурального масла.',
 en:'A handmade chair made of local oak and finished with natural oil.'};
const business={id:id(1),slug:'atelier-fixture',name:'Atelier No. 4',category_key:'furniture',
 city:'Orhei',published:true,access_status:'active',design:{inside:'editorial',sections:['profile','about','products','services']},
 contact_details:{addressPublic:true,address:'Strada Lalelelor 2, Orhei'},brochure_content:{about:{ro:about.ro}}};
const item={id:id(2),business_id:business.id,kind:'product',title_ro:titles.ro,description_ro:descriptions.ro,
 price:100,image_url:'https://example.invalid/chair.webp',published:true,moderation_hidden:false,category:'Scaune'};
const thin={...item,id:id(3),title_ro:'Produs 2',title_ru:'Товар с локализованным названием',description_ro:'Lorem ipsum',image_url:null,price:null};
const stored=[
 {item:null,path:['brochure_content','about'],values:about},
 {item:item.id,path:['title'],values:titles},
 {item:item.id,path:['description'],values:descriptions},
 {item:thin.id,path:['title'],values:{en:'Product 2'}},
 {item:null,path:['name'],values:{en:'Changed brand'}},
 {item:null,path:['contact_details','address'],values:{en:'Changed postal address'}}
];

function serve(handler,path){
 return new Promise((resolve,reject)=>{
  const headers={},url=new URL(path,origin);let status;
  Promise.resolve(handler({method:'GET',url:path,headers:{host:'brosura.md','accept-language':'de-DE,ru;q=0.4',cookie:'lang=de'},
   query:{route:url.pathname.slice(1),mode:url.searchParams.get('mode')}},{
   setHeader(key,value){headers[key]=value},
   status(code){status=code;return this},
   send(body){resolve({status,body,headers})},
   json(body){resolve({status,body,headers})},
   end(){resolve({status,headers})}
  })).catch(reject);
 });
}
const languagePath=(path,locale)=>path+(locale==='ro'?'':'?lang='+locale);
const canonical=html=>html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
const hreflang=html=>Object.fromEntries(Array.from(html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g),([,locale,url])=>[locale,url]));

test('public snapshot routes expose only genuine, reciprocal translated canonicals and retain original content on fallbacks',async t=>{
 const env={VERCEL_ENV:'production',VERCEL_GIT_COMMIT_REF:'main',BROSURA_PUBLIC_INDEXING:'enabled'};
 const before=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));
 Object.assign(process.env,env);
 t.after(()=>{for(const [k,v] of Object.entries(before))v===undefined?delete process.env[k]:process.env[k]=v});
 let translations=stored,revision=id(90);
 t.mock.method(globalThis,'fetch',async(input,init)=>{
  const url=new URL(input);
  if(url.pathname.endsWith('/brosura_public_snapshot_v1')){
   assert.equal(JSON.parse(init.body).p_slug,business.slug);
   assert.equal(init.headers.Cookie,undefined);
   return Response.json({status:'full',revision,business,items:[item,thin],translations});
  }
  if(url.pathname.endsWith('/businesses'))return Response.json([]);
  assert.fail('Unexpected request from a public brochure view: '+url.pathname);
 });
 const {default:handler}=await import('../api/public-page.mjs?multilingual');
 const catalogueItem=base+'/'+item.id;
 for(const [path,text] of [[base,about],[catalogueItem,descriptions]]){
  const expected={ro:origin+path,ru:origin+path+'?lang=ru',en:origin+path+'?lang=en','x-default':origin+path};
  for(const locale of ['ro','ru','en']){
   const page=await serve(handler,languagePath(path,locale));
   assert.equal(page.status,200);
   assert.equal(page.headers['X-Robots-Tag'],'index, follow');
   assert.match(page.body,new RegExp('<html lang="'+locale+'">'));
   assert.equal(canonical(page.body),expected[locale]);
   assert.deepEqual(hreflang(page.body),expected);
   assert(page.body.match(/<main[\s\S]*?<\/main>/)[0].includes(text[locale]));
   assert(!page.body.match(/<main[\s\S]*?<\/main>/)[0].includes('Changed brand'));
  }
 }
 const alias=await serve(handler,base+'/profile?lang=en');
 assert.equal(canonical(alias.body),origin+base+'?lang=en');
 assert.deepEqual(hreflang(alias.body),{});
 const thinPage=await serve(handler,base+'/'+thin.id+'?lang=en');
 assert.equal(thinPage.headers['X-Robots-Tag'],'noindex, follow');
 assert.equal(canonical(thinPage.body),origin+base+'/'+thin.id);
 assert.deepEqual(hreflang(thinPage.body),{});
 const thinOriginal=await serve(handler,base+'/'+thin.id);
 assert.match(thinOriginal.body,/<h1>Produs 2<\/h1>/);
 const duplicateParam=await serve(handler,base+'?lang=ru&lang=en');
 assert.match(duplicateParam.body,/<html lang="ro">/);
 assert.equal(canonical(duplicateParam.body),origin+base);
 const data=await serve(handler,base+'?mode=data');
 assert.equal(data.body.businesses[0].translations.length,stored.length);
 const projected=translatedContentRow(business,contentTranslationGroups(stored).get(null),'en').row;
 assert.equal(projected.name,business.name);
 assert.equal(projected.contact_details.address,business.contact_details.address);

 translations=stored.filter(row=>row.item!==item.id).map(row=>row.item===null&&row.path[0]==='brochure_content'?
  {...row,values:{ro:about.ro,ru:about.ro,en:'Lorem ipsum'}}:row);
 revision=id(91);
 const fallback=await serve(handler,base+'?lang=en');
 assert.match(fallback.body,/<html lang="en">/);
 assert.equal(canonical(fallback.body),origin+base);
 assert.deepEqual(hreflang(fallback.body),{});
 assert(fallback.body.match(/<main[\s\S]*?<\/main>/)[0].includes(about.ro));
 const original=await serve(handler,catalogueItem+'?lang=ru');
 assert.equal(canonical(original.body),origin+catalogueItem);
 assert(original.body.match(/<main[\s\S]*?<\/main>/)[0].includes(titles.ro));
});

test('a published collection needs translated primary copy and never advertises nonindexable category versions',()=>{
 const b={...business,design:{inside:'editorial',sections:['profile','products']},translations:stored};
 const second={...item,id:id(4),title_ro:'Masă pentru sufragerie',description_ro:'Masă mare din lemn pentru sufragerie și bucătărie.'};
 const result=(path,items)=>publicSeo({origin,path,business:b,items,locale:'en',indexing:true,rendered:renderPublicPage(path,[b],items,null,'en')});
 assert.equal(result(base,[item]).canonical,origin+base+'?lang=en');
 const mixed=result(base,[item,second]);
 assert.equal(mixed.canonical,origin+base);
 assert.deepEqual(mixed.alternates,[]);
 const category=result(base+'/category/group-53-63-61-75-6e-65',[item]);
 assert.equal(category.robots,'noindex, follow');
 assert.deepEqual(category.alternates,[]);
});

test('directory reads existing translations only when the catalogue supports them',async()=>{
 const calls=[];
 let ready=true;
 const fetcher=async(input)=>{
  const path=new URL(input).pathname;calls.push(path);
  if(path.endsWith('/brosura_discovery_page_v2'))return Response.json({businesses:[business],total:1,categories:['furniture'],has_more:false,translation_ready:ready});
  if(path.endsWith('/brosura_content_translations'))return Response.json({[business.id]:stored.filter(row=>row.item===null)});
  assert(path.endsWith('/items'));
  return Response.json([]);
 };
 const load=()=>loadFirstDiscovery({url:'https://fixture.supabase.co',key:'sb_publishable_fixture',labels:{furniture:'Furniture'},fetcher});
 assert.equal((await load()).businesses[0].translations.length,3);
 ready=false;calls.length=0;
 assert.equal((await load()).businesses[0].translations,undefined);
 assert(calls.every(path=>!path.endsWith('/brosura_content_translations')));
});
