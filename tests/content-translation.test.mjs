import {test} from 'node:test';
import assert from 'node:assert/strict';
import {azureTranslator,googleTranslator,protectCopy,restoreCopy,runTranslationWorker} from '../supabase/functions/content-translation/worker.mjs';
import {contentTranslationGroups,translatedContentRow} from '../lib/content-translations.mjs';
import {publicSeo} from '../lib/public-seo-core.mjs';

test('provider payload protects preserved business terms, contacts, URLs, prices and counts',()=>{
 const original='La BodyLab cu Kérastase și HydraFacial: 2 sesiuni, 450 lei. +373 22 123456\ninfo@example.net https://example.net/2';
 const masked=protectCopy(original,['BodyLab','Kérastase']);
 for(const value of ['BodyLab','Kérastase','HydraFacial','450 lei','info@example.net','https://example.net/2'])assert(!masked.html.includes(value));
 assert(masked.hasWords);
 assert.equal(restoreCopy(masked.html,original,masked.protectedValues),original);
 assert.equal(restoreCopy(masked.html.replace('BRS_TOKEN_0_X','lost'),original,masked.protectedValues),null);
 assert.equal(restoreCopy(masked.html.replace('La','La 99'),original,masked.protectedValues),null);
 assert.equal(restoreCopy(masked.html.replace('La','<img src=x> La'),original,masked.protectedValues),null);
 assert.equal(protectCopy('BodyLab 200 MDL',['BodyLab']).hasWords,false);
});

test('server integration sends ordered batches, pins the endpoint and classifies provider failures',async()=>{
 const calls=[];
 const azure=azureTranslator({key:'fixture-key',region:'westeurope',fetcher:async(url,options)=>{
  calls.push({url,options});
  return new Response(null,{status:429});
 }});
 assert.deepEqual(await azure({from:'ru',targets:['ro','en'],html:['<div>Шампунь</div>','<div>Окрашивание</div>']}),{outcome:'temporary'});
 const {url,options}=calls[0];
 assert.equal(url.origin,'https://api.cognitive.microsofttranslator.com');
 assert.equal(url.searchParams.get('from'),'ru');
 assert.deepEqual(url.searchParams.getAll('to'),['ro','en']);
 assert.equal(options.redirect,'error');
 assert.equal(options.headers['Ocp-Apim-Subscription-Key'],'fixture-key');
 assert.equal(options.headers['Ocp-Apim-Subscription-Region'],'westeurope');
 assert.equal(JSON.parse(options.body).length,2);
});

test('Google NMT uses server key header and batches each target into the existing contract',async()=>{
 const calls=[];
 const google=googleTranslator({key:'fixture-key',fetcher:async(url,options)=>{
  const body=JSON.parse(options.body);
  calls.push({url,options,body});
  return Response.json({data:{translations:body.q.map(q=>({translatedText:q.replace('Original',body.target),detectedSourceLanguage:'ro'}))}});
 }});
 const result=await google({from:null,targets:['ro','ru','en'],html:['<div>Original</div>','<div>Original 2</div>']});
 assert.equal(calls.length,3);
 for(const {url,options,body} of calls){
  assert.equal(url,'https://translation.googleapis.com/language/translate/v2');
  assert.equal(options.headers['x-goog-api-key'],'fixture-key');
  assert.equal(options.redirect,'error');
  assert.equal(body.format,'html');assert.equal(body.model,'nmt');
  assert.equal(body.source,undefined);assert.equal(body.q.length,2);
 }
 assert.deepEqual(result.rows[1],{detectedLanguage:{language:'ro'},translations:[{to:'ro',text:'<div>ro 2</div>'},{to:'ru',text:'<div>ru 2</div>'},{to:'en',text:'<div>en 2</div>'}]});
 calls.length=0;
 const original='<div>Original</div>';
 const explicit=await google({from:'ro',targets:['ro','en'],html:[original]});
 assert.equal(calls.length,1);assert.equal(calls[0].body.source,'ro');
 assert.equal(explicit.rows[0].translations[0].text,original);
});

test('Google rejects oversized, malformed and failed responses without leaking text or keys',async()=>{
 let attempts=0;
 const fail=googleTranslator({key:'fixture-key',fetcher:async()=>{attempts++;return new Response(null,{status:403});}});
 assert.deepEqual(await fail({from:'ro',targets:['en'],html:['ă'.repeat(49000)]}),{outcome:'invalid'});
 assert.equal(attempts,0);
 assert.deepEqual(await fail({from:'ro',targets:['en'],html:['<div>Bună</div>']}),{outcome:'configuration'});
 assert.equal(attempts,1);
 const malformed=googleTranslator({key:'fixture-key',fetcher:async()=>Response.json({data:{translations:[]}})});
 assert.deepEqual(await malformed({from:'ru',targets:['en'],html:['<div>Привет</div>']}),{outcome:'temporary'});
});

test('Google worker reserves all target characters before calling NMT and preserves tokens',async()=>{
 const original='Baie cu ghimbir 450 lei';
 const masked=protectCopy(original);
 const calls=[];
 const google=googleTranslator({key:'fixture-key',fetcher:async(_,options)=>{
  const body=JSON.parse(options.body);calls.push(body);
  return Response.json({data:{translations:[{translatedText:body.q[0].replace('Baie cu ghimbir',body.target==='en'?'Ginger bath':'Имбирная ванна')}]}});
 }});
 const job={id:'1',lease:'lease-1',text:original,from:'ro',targets:['ru','en'],brand:'Fixture',terms:[]};
 let result;
 await runTranslationWorker({rpc:async(action,data)=>{
  if(action==='claim')return [job];
  if(action==='reserve'){assert.equal(calls.length,0);assert.equal(data.jobs[0].units,masked.html.length*2);return ['1'];}
  if(action==='finish_many')result=data.jobs[0];return true;
 },translate:google,report:async()=>assert.fail('Unexpected diagnostic')});
 assert.equal(calls.length,2);assert.deepEqual(result.values,{ru:'Имбирная ванна 450 lei',en:'Ginger bath 450 lei'});
});

test('the worker calls the provider only for budget-reserved rows and records language and failures',async()=>{
 const job=(id,text)=>({id,lease:'lease-'+id,text,from:null,targets:['ro','ru','en'],brand:'BodyLab',terms:[]});
 const jobs=[job('1','Ginger bath'),job('2','Herbal bath'),job('3','BodyLab 200 MDL')];
 const calls=[],provider=[];
 const result=await runTranslationWorker({
  rpc:async(action,data)=>{calls.push([action,data]);return action==='claim'?jobs:action==='reserve'?['1']:true;},
  translate:async request=>{provider.push(request);return {rows:[{detectedLanguage:{language:'en'},translations:[
   {to:'ru',text:'<div>Имбирная ванна</div>'},{to:'ro',text:'<div>Baie cu ghimbir</div>'}]}]};},
  report:async()=>assert.fail('Expected a successful provider request')
 });
 assert.deepEqual(result,{claimed:3,providerRequests:1,finished:2});
 assert.equal(calls[1][1].jobs.length,2);
 assert.equal(provider[0].html.length,1);
 const settled=calls.find(([action])=>action==='finish_many')[1].jobs;
 assert.deepEqual(settled.find(x=>x.id==='1'),{id:'1',lease:'lease-1',outcome:'translated',language:'en',values:{ro:'Baie cu ghimbir',ru:'Имбирная ванна'}});
 assert.equal(settled.find(x=>x.id==='3').outcome,'protected');

 const events=[];
 await runTranslationWorker({
  rpc:async(action,data)=>{events.push([action,data]);return action==='claim'?[jobs[0]]:action==='reserve'?['1']:true;},
  translate:async()=>({outcome:'configuration'}),
  report:async()=>events.push(['reported'])
 });
 assert.deepEqual(events.map(e=>e[0]),['claim','reserve','cooldown','finish_many','reported']);
});

test('public and draft overlays preserve originals, use stable category keys and reject stale draft patches',()=>{
 const raw={description_ru:'Русский оригинал',item_note:{label:'Nota',text:'Cu 100 ml'},price:89,category:'same-key'};
 const entries=[
  {item:'one',path:['description'],original:{ru:'Русский оригинал'},values:{ru:'Русский оригинал',ro:'Original românesc',en:'Original in Russian'}},
  {item:'one',path:['item_note','text'],original:'Cu 100 ml',values:{en:'With 100 ml'}},
  {item:'one',path:['@category','same-key'],original:'same-key',values:{en:'Hair care'}},
  {item:'other',path:['description'],original:{ru:'Altul'},values:{en:'A different business'}},
  {item:'one',path:['contact_details','__proto__'],values:{en:'bad'}}
 ];
 const group=contentTranslationGroups(entries).get('one');
 const preview=translatedContentRow({...raw,item_note:{...raw.item_note,text:'Unsaved copy'}},group,'en',{preview:true});
 assert.equal(preview.row.item_note.text,'Unsaved copy');
 assert.equal(preview.row.description_en,'Original in Russian');
 assert.equal(preview.categories.get('same-key'),'Hair care');
 const publicCopy=translatedContentRow(raw,group,'en').row;
 assert.equal(publicCopy.item_note.text,'With 100 ml');
 assert.equal(publicCopy.price,89);
 assert.equal(publicCopy.category,'same-key');
 assert.equal(raw.item_note.text,'Cu 100 ml');
});

test('SEO uses stored copy and falls back to a Russian-only source without changing canonical policy',()=>{
 const business={id:'b',slug:'fixture',name:'Fixture',published:true,access_status:'active'};
 const item={id:'i',business_id:'b',kind:'service',published:true,title_ru:'Русское имя',description_ru:'Русское описание'};
 const rendered={found:true,title:'Fixture',pageName:'Русское имя'};
 const params={origin:'https://brosura.md',path:'/fixture/i',business,rendered,locale:'en'};
 const fallback=publicSeo({...params,items:[item]});
 assert.equal(fallback.description,'Русское описание');
 assert.equal(fallback.canonical,'https://brosura.md/fixture/i');
 const translated=publicSeo({...params,items:[{...item,title_en:'Translated name',description_en:'Translated description'}]});
 assert.equal(translated.description,'Translated description');
 assert.equal(translated.canonical,'https://brosura.md/fixture/i?lang=en');
});
