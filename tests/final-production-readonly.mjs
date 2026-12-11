// Bounded, read-only production HTTP release test. No customer actions, writes or credentials.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {setTimeout as sleep} from 'node:timers/promises';
const site='https://brosura.md',backend='https://eyzcrtrnpngixcpdvzlg.supabase.co';
const source=readFileSync(new URL('../api/media.mjs',import.meta.url),'utf8');
const key=source.match(/sb_publishable_[A-Za-z0-9_-]+/)?.[0];assert(key);
const labels={other:'Other Altele',beauty:'Beauty Frumusețe'};
async function rpc(name,body){const r=await fetch(backend+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(12000),redirect:'error'});assert.equal(r.status,200,name+' HTTP '+r.status);return r.json()}
async function page(route,lang='ro'){const url=new URL('/api/public-page',site);url.search=new URLSearchParams({route,mode:'data',lang});const r=await fetch(url,{signal:AbortSignal.timeout(12000),redirect:'error'});assert.equal(r.status,200,'Public page HTTP '+r.status);const d=await r.json();return {data:d,cache:r.headers.get('x-vercel-cache')}}
const d=await rpc('brosura_discovery_page_v2',{p_after:null,p_limit:24,p_category:'all',p_words:[],p_labels:labels});
assert(Array.isArray(d.businesses)&&d.businesses.length>0&&d.businesses.length<=24);
const slugs=d.businesses.slice(0,2).map(b=>b.custom_slug||b.slug);assert(slugs.every(s=>/^[a-z0-9-]{1,63}$/.test(s)));
const expected=new Map();for(const slug of slugs){const s=await rpc('brosura_public_snapshot_v1',{p_slug:slug,p_revision:null});assert.equal(s.status,'full');assert(s.business.published&&s.business.access_status==='active');expected.set(slug,s);await page(slug);}
const missing=await fetch(site+'/api/public-page?mode=data&route=final-gate-missing-brochure-78261',{signal:AbortSignal.timeout(12000),redirect:'error'});assert.equal(missing.status,404);
const checks=[
 async i=>{const slug=slugs[i%slugs.length],{data,cache}=await page(slug,['ro','ru','en'][i%3]);assert(data.businesses.some(b=>b.id===expected.get(slug).business.id));assert(data.businesses.every(b=>b.published&&b.access_status==='active'&&!Object.hasOwn(b,'owner_id')));return cache||'unknown'},
 async i=>{const slug=slugs[i%slugs.length],s=await rpc('brosura_public_snapshot_v1',{p_slug:slug,p_revision:expected.get(slug).revision});assert.equal(s.status,'unchanged');return 'database'},
 async ()=>{const s=await rpc('brosura_discovery_page_v2',{p_after:null,p_limit:24,p_category:'all',p_words:[],p_labels:labels});assert(s.businesses.length<=24&&s.businesses.every(b=>b.published&&b.access_status==='active'));return 'database'}
];
const percentile=(a,p)=>Math.round(a.slice().sort((x,y)=>x-y)[Math.ceil(a.length*p)-1]);
for(const n of [10,30,60,100]){
 const start=performance.now(),results=await Promise.allSettled(Array.from({length:n},async(_,i)=>{const t=performance.now(),cache=await checks[i%3](i);return {ms:performance.now()-t,cache}}));
 const ok=results.filter(x=>x.status==='fulfilled').map(x=>x.value),failed=results.length-ok.length;
 const report={concurrentRequests:n,completed:ok.length,failed,p50Ms:ok.length?percentile(ok.map(x=>x.ms),.5):null,p95Ms:ok.length?percentile(ok.map(x=>x.ms),.95):null,maxMs:ok.length?Math.round(Math.max(...ok.map(x=>x.ms))):null,wallMs:Math.round(performance.now()-start),cacheHits:ok.filter(x=>x.cache==='HIT').length};
 console.log('FINAL_GATE_HTTP '+JSON.stringify(report));
 if(failed)console.log('ERRORS '+JSON.stringify(results.filter(x=>x.status==='rejected').slice(0,3).map(x=>String(x.reason))));
 assert.equal(failed,0,'Stop escalation on error');
 assert(report.p95Ms<=3000,'Stop escalation on p95 > 3s');
 await sleep(1100);
}
console.log('PASS bounded production read-only burst test (small current catalogue; not a sustained or capacity-certification test)');
