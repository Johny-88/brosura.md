import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gzipSync,brotliCompressSync,constants as zlibConstants} from 'node:zlib';
import {buildApplication,readInlineSource} from '../lib/application-assets.mjs';
import {prepareHtml,previewConfig} from '../lib/preview-environment.mjs';
const source=readInlineSource();
const env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'architecture/development',VERCEL_URL:'fixture-preview.vercel.app',BROSURA_TEST_SUPABASE_URL:'https://qynruylnpbfahlswarbe.supabase.co',BROSURA_TEST_SUPABASE_KEY:'sb_publishable_fixture_not_a_real_key'};
const preview=previewConfig(env);
// Engineering guardrail, not a hosting limit. Report early pressure without blocking a healthy build.
const sharedJsBudget=1000000;
const sharedJsWarning=800000;
test('static CSS unchanged and management code split into separately hashed lazy bundles',()=>{
 for(const config of [null,preview]){
  const a=buildApplication(config),prepared=prepareHtml(source,config),core=a.assets[a.corePath].body;
  const cssPath=Object.keys(a.assets).find(p=>p.endsWith('.css'));
  assert.equal(a.assets[cssPath].body,prepared.match(/<style>([\s\S]*?)<\/style>/)[1]);
  assert(a.html.includes(a.corePath));
  for(const [name,path] of Object.entries(a.chunkPaths)){
   assert.match(path,/^\/assets\/app-[a-f0-9]{32}\.js$/);
   assert(!a.html.includes(path));assert(core.includes(path));assert(a.assets[path].body.length>1000);
  }
  assert(!core.includes('function adminDashboard('));assert(!core.includes('function campaignHub('));assert(!core.includes('function optimizeUploadVideo('));assert(a.assets[a.chunkPaths.media].body.includes('function optimizeUploadVideo('));
  assert(a.assets[a.chunkPaths.admin].body.includes('function adminDashboard('));
  assert(!core.includes('function adminSeoPanel('));assert(a.assets[a.chunkPaths.seo].body.includes('function adminSeoPanel('));
  assert(a.assets[a.chunkPaths.business].body.includes('function campaignHub('));
  assert(Buffer.byteLength(core)<=sharedJsBudget);assert(Buffer.byteLength(a.html)<5000);
 }
});
test('preview assets fail closed and isolate production configuration',()=>{
 const a=buildApplication(preview);
 const all=a.html+Object.values(a.assets).map(x=>x.body).join('');
 assert(!all.includes('eyzcrtrnpngixcpdvzlg'));
 assert(!all.includes('https://brosura.md'));
 assert(!all.includes('https://business.brosura.md'));
 assert(all.includes(preview.url));assert(all.includes(preview.key));
 assert(all.includes('function pushSupported(){return false&&'));
 assert.notDeepEqual(Object.keys(a.assets),Object.keys(buildApplication(null).assets));
});
test('identical bytes have identical asset names; a client change invalidates only its URL',()=>{
 const a=buildApplication(preview),b=buildApplication(preview),c=buildApplication(preview,source.replace('</script>','\n// asset revision\n</script>'));
 assert.deepEqual(a,b);
 const cssPath=x=>Object.keys(x.assets).find(p=>p.endsWith('.css'));
 const jsPath=x=>x.corePath;
 assert.equal(cssPath(a),cssPath(c));assert.notEqual(jsPath(a),jsPath(c));
});
test('static assets are immutable and excluded from shell rewrites; HTML remains private',()=>{
 const cfg=JSON.parse(readFileSync(new URL('../vercel.json',import.meta.url),'utf8'));
 const shell=cfg.rewrites.find(route=>route.destination==='/app-shell.html');
 const match=new RegExp('^'+shell.source+'$');
 assert(match.test('/business/cabinet'));
 for(const path of ['/assets/app-123.js','/assets/brand-icon-192-v1.png','/sw.js','/api/media']){
  assert(!match.test(path),path);
 }
 assert(cfg.headers.some(r=>r.source==='/assets/:file'&&r.headers.some(h=>h.key==='Cache-Control'&&h.value.includes('immutable'))));
 assert(cfg.headers.some(r=>r.source.includes('?!assets/')&&r.headers.some(h=>h.key==='Cache-Control'&&h.value.includes('no-store'))));
});

test('delivery size budgets prevent accidental growth of the shared application',()=>{
 // Baseline after Stage 7 and the draft publication/exit-warning changes:
 // ~714 kB client JS and ~419 kB CSS. Limits are deliberately explicit
 // with explicit headroom. The shared JS ceiling is 1 MB; warn at 800 KB.
 // These are size budgets, not Core Web Vitals SLOs. Keep specialised code lazy-loaded.
 const limits={html:5000,js:sharedJsBudget,css:465000,admin:100000,business:110000,media:16000,seo:26000};
 for(const [label,config] of [['production',null],['isolated preview',preview]]){
  const {html,assets,corePath:appCore,chunkPaths}=buildApplication(config);
  const parts=[['html',html],...Object.entries(assets).map(([path,asset])=>[path===appCore?'js':path===chunkPaths.admin?'admin':path===chunkPaths.business?'business':path===chunkPaths.media?'media':path===chunkPaths.seo?'seo':'css',asset.body])];
  for(const [kind,body] of parts){
   const bytes=Buffer.byteLength(body);
   const gzip=gzipSync(body).length;
   const brotli=brotliCompressSync(body,{params:{[zlibConstants.BROTLI_PARAM_QUALITY]:5}}).length;
   console.log('Delivery bytes',label,kind,JSON.stringify({bytes,gzip,brotli,budget:limits[kind]}));
   if(kind==='js'&&bytes>=sharedJsWarning)console.warn(`::warning title=Shared JavaScript budget::${label}: ${bytes} bytes (${(bytes/sharedJsBudget*100).toFixed(1)}% of budget). Review mobile performance and module separation before further growth.`);
   assert(bytes<=limits[kind],label+' '+kind+' exceeds delivery budget: '+bytes+' > '+limits[kind]);
  }
 }
});

test('Lightwell demo photos are local WebP assets within their mobile weight budget',()=>{
 const {assets}=buildApplication(null);
 const files=['bloom','bloom-mono','archive'].map(id=>assets['/assets/lightwell-'+id+'.webp']);
 assert(files.every(x=>x?.contentType==='image/webp'&&Buffer.isBuffer(x.body)&&x.body.subarray(8,12).toString()==='WEBP'));
 assert(files[0].body.length<=90_000);
 assert(files.reduce((n,x)=>n+x.body.length,0)<=225_000);
});

test('Ink Current keeps its three local demo assets inside the WebP weight budget',()=>{
 const {assets}=buildApplication(null);
 const files=['flow','flow-mono','proof'].map(id=>assets['/assets/ink-current-'+id+'.webp']);
 assert(files.every(x=>x?.contentType==='image/webp'&&Buffer.isBuffer(x.body)&&x.body.subarray(8,12).toString()==='WEBP'));
 assert(files[0].body.length<=90_000);
 assert(files.reduce((n,x)=>n+x.body.length,0)<=220_000);
});

test('Vitrine ships three local WebP artwork files within its image budget',()=>{
 const {assets}=buildApplication(null);
 const files=['iris','iris-mono','yoshino'].map(id=>assets['/assets/vitrine-'+id+'.webp']);
 assert(files.every(x=>x?.contentType==='image/webp'&&Buffer.isBuffer(x.body)&&x.body.subarray(8,12).toString()==='WEBP'));
 assert(files[0].body.length<=90_000);
 assert(files.reduce((n,x)=>n+x.body.length,0)<=230_000);
});

test('landing retention uses three locally served WebP screenshots within its mobile weight budget',()=>{
 const {assets}=buildApplication(null);
 const files=['subscribe-v1','campaign-v1','push-v2'].map(id=>assets['/assets/landing-retention-'+id+'.webp']);
 assert(files.every(x=>x?.contentType==='image/webp'&&Buffer.isBuffer(x.body)&&x.body.subarray(8,12).toString()==='WEBP'));
 assert(files.reduce((n,x)=>n+x.body.length,0)<=200_000);
});
