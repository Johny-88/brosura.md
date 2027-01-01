import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {indexingSite,robotsText} from '../lib/indexing-site.mjs';
import {previewConfig} from '../lib/preview-environment.mjs';

const config=JSON.parse(readFileSync(new URL('../vercel.json',import.meta.url)));
const branch='brosura-git-feature-seo-foundation-example.vercel.app';
const deployment='brosura-fixture-example.vercel.app';
const previewEnv={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'feature/seo-foundation',VERCEL_URL:deployment,VERCEL_BRANCH_URL:branch,
 BROSURA_TEST_SUPABASE_URL:'https://qynruylnpbfahlswarbe.supabase.co',BROSURA_TEST_SUPABASE_KEY:'sb_publishable_fixture'};
const liveEnv={VERCEL_ENV:'production',VERCEL_GIT_COMMIT_REF:'main',BROSURA_PUBLIC_INDEXING:'enabled'};

test('permanent host and path rules preserve the directory and business roles',()=>{
 assert.equal(config.trailingSlash,false);
 const matching=(source,host)=>config.redirects.find(rule=>rule.source===source&&
  (rule.has||[]).every(condition=>condition.type==='host'&&new RegExp('^(?:'+condition.value+')$').test(host)));
 for(const name of ['www.brosura.md','brosuramd.vercel.app']){
  assert.equal(matching('/:path*',name).destination,'https://brosura.md/:path*');
  assert.equal(matching('/index.html',name).destination,'https://brosura.md/');
 }
 for(const name of ['brosura.md','www.brosura.md','business.brosura.md','brosuramd.vercel.app']){
  assert.equal(matching('/business',name).destination,'https://business.brosura.md/');
 }
 assert.equal(matching('/business/cabinet','brosura.md').destination,'https://business.brosura.md/business/cabinet');
 assert.equal(matching('/index.html','business.brosura.md').destination,'/');
 assert.equal(matching('/:path*','business.brosura.md'),undefined);
 for(const name of [branch,deployment,'other.vercel.app','affiliates.brosura.md','brosuramdXvercel.app']){
  assert.equal(matching('/:path*',name),undefined);
  assert.equal(matching('/business',name),undefined);
 }
 assert(config.redirects.every(rule=>rule.permanent===true));
 const shell=config.rewrites.find(rule=>rule.destination==='/app-shell.html');
 const grammar=new RegExp('^'+shell.source+'$');
 for(const path of ['/business/cabinet','/login','/admin','/cabinet/notifications','/r/4b7ceaa7-e588-4f6d-87e2-3e70538c4cff']){
  assert(grammar.test(path),path);
 }
 for(const path of ['/business/missing','/business/cabinet/missing','/missing','/login/missing']){
  assert(!grammar.test(path),path);
 }
});

test('only canonical production hosts are eligible to index, and protected aliases share a single preview origin',()=>{
 const preview=previewConfig(previewEnv);
 assert.equal(preview.branchHost,branch);
 for(const host of [deployment,branch]){
  const site=indexingSite(host,{env:liveEnv,preview});
  assert.deepEqual(site,{kind:'preview',origin:'https://'+deployment,released:false});
  assert.match(robotsText(site),/Disallow: \/\n/);
 }
 for(const host of ['brosuramd.vercel.app','affiliates.brosura.md','www.brosura.md',deployment,branch]){
  assert.equal(indexingSite(host,{env:liveEnv}).released,false);
 }
 for(const host of ['brosura.md','business.brosura.md']){
  assert.equal(indexingSite(host,{env:liveEnv}).released,true);
  assert.notEqual(indexingSite(host,{env:liveEnv,preview}).kind,'preview');
 }
 assert.equal(previewConfig({...previewEnv,VERCEL_BRANCH_URL:'brosuramd.vercel.app'}).branchHost,undefined);
});

test('production-mode handlers preserve marketing attribution and reject foreign brochure hosts',async t=>{
 for(const [name,value] of Object.entries(liveEnv)){
  const before=process.env[name];
  process.env[name]=value;
  t.after(()=>before===undefined?delete process.env[name]:process.env[name]=before);
 }
 let platformRules={};
 t.mock.method(globalThis,'fetch',async url=>{
  assert(String(url).endsWith('/brosura_seo_public'));
  return Response.json(platformRules);
 });
 const {default:homepage}=await import('../api/homepage-preview.mjs');
 const {default:brochure}=await import('../api/public-page.mjs');
 const serve=async (handler,host,url,headers={})=>{
  const result={headers:{}};
  await handler({method:'GET',headers:{...headers,host},url},{
   setHeader(key,value){result.headers[key]=value},
   status(code){result.status=code;return this},
   send(body){result.body=body;return this},
   end(){return this}
  });
  return result;
 };
 const moved=await serve(homepage,'brosura.md','/api/homepage-preview?mode=marketing&lang=ru&ref=affiliate&utm_source=card');
 assert.equal(moved.status,308);
 assert.equal(moved.headers.Location,'https://business.brosura.md/?lang=ru&ref=affiliate&utm_source=card');
 for(const host of ['affiliates.brosura.md','brosuramd.vercel.app',deployment]){
  assert.equal((await serve(homepage,host,'/?mode=home')).status,404);
  assert.equal((await serve(brochure,host,'/api/public-page?route=fixture')).status,404);
 }
 const unknown=await serve(brochure,'business.brosura.md','/api/public-page?route=business/missing&lang=en');
 assert.equal(unknown.status,404);
 assert(!unknown.headers.Location);
 const page=await serve(homepage,'business.brosura.md','/?mode=home&lang=en');
 assert.equal(page.status,200);
 assert.equal(page.headers['X-Robots-Tag'],'index, follow');
 assert.match(page.headers['Vercel-CDN-Cache-Control'],/s-maxage=300/);
 const referral=await serve(homepage,'business.brosura.md','/?mode=home&lang=en&ref=campaign');
 assert.equal(referral.headers['Vercel-CDN-Cache-Control'],undefined);
 assert.match(page.body,/<link rel="canonical" href="https:\/\/business.brosura.md\/\?lang=en"/);
 assert.match(page.body,/<footer id="footer"><a href="https:\/\/brosura.md\/\?lang=en">For customers<\/a>/);
 const signedIn=await serve(homepage,'business.brosura.md','/?mode=home',{cookie:'visitor=fixture'});
 assert.equal(signedIn.headers['Vercel-CDN-Cache-Control'],undefined);
 platformRules={ro:{noindex:true},en:{title:'Verified business landing',description:'A locally authorised search description.'}};
 const excluded=await serve(homepage,'business.brosura.md','/?mode=home&lang=en');
 assert.match(excluded.headers['X-Robots-Tag'],/noindex/);
 assert.equal(excluded.headers['Vercel-CDN-Cache-Control'],undefined);
 assert.match(excluded.body,/<title>Verified business landing<\/title>/);
 assert.match(excluded.body,/<meta property="og:description" content="A locally authorised search description\."/);
 assert.match(excluded.body,/id="brosura-home-seo"/);
 delete process.env.BROSURA_PUBLIC_INDEXING;
 const prelaunch=await serve(homepage,'business.brosura.md','/?mode=home');
 assert.equal(prelaunch.status,200);
 assert.match(prelaunch.headers['X-Robots-Tag'],/noindex/);
 assert.equal(prelaunch.headers['Vercel-CDN-Cache-Control'],undefined);
});
