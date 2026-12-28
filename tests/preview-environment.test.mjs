import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readInlineSource} from '../lib/application-assets.mjs';
import {previewConfig,prepareHtml} from '../lib/preview-environment.mjs';
const html=readInlineSource();
const env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'architecture/development',VERCEL_URL:'fixture-preview.vercel.app',BROSURA_TEST_SUPABASE_URL:'https://qynruylnpbfahlswarbe.supabase.co',BROSURA_TEST_SUPABASE_KEY:'sb_publishable_fixture_not_a_real_key'};
test('main production is byte-for-byte unchanged',()=>assert.equal(prepareHtml(html,previewConfig({VERCEL_ENV:'production',VERCEL_GIT_COMMIT_REF:'main'})),html));
test('preview fails closed for absent, production or invalid backend',()=>{for(const delta of [{BROSURA_TEST_SUPABASE_URL:undefined},{BROSURA_TEST_SUPABASE_URL:'https://eyzcrtrnpngixcpdvzlg.supabase.co'},{BROSURA_TEST_SUPABASE_KEY:'secret'},{VERCEL_URL:'evil.example'},{VERCEL_GIT_COMMIT_REF:'other'},{VERCEL_ENV:'production'}])assert.throws(()=>previewConfig({...env,...delta}));assert.throws(()=>previewConfig({}));});
test('preview HTML uses isolated backend, preview links and disabled device delivery',()=>{const result=prepareHtml(html,previewConfig(env));assert(!result.includes('eyzcrtrnpngixcpdvzlg'));assert(!result.includes('https://brosura.md'));assert(!result.includes('https://business.brosura.md'));assert(!result.includes('https://brosuramd.vercel.app'));assert(result.includes(env.BROSURA_TEST_SUPABASE_URL));assert(result.includes(env.BROSURA_TEST_SUPABASE_KEY));assert(result.includes('connect-src'));assert(result.includes('function pushSupported(){return false&&'));assert(result.includes("location.hostname.endsWith('.vercel.app')"));});

test('affiliate feature preview is restricted to the approved non-production database',()=>{const feature={...env,VERCEL_GIT_COMMIT_REF:'feature/affiliate-foundation'};assert.equal(previewConfig(feature).url,env.BROSURA_TEST_SUPABASE_URL);assert.throws(()=>previewConfig({...feature,BROSURA_TEST_SUPABASE_URL:'https://eyzcrtrnpngixcpdvzlg.supabase.co'}));assert.throws(()=>previewConfig({...feature,VERCEL_ENV:'production'}));assert.throws(()=>previewConfig({...feature,VERCEL_GIT_COMMIT_REF:'feature/unapproved'}));});

test('launch batch preview is approved only against the isolated backend',()=>{const feature={...env,VERCEL_GIT_COMMIT_REF:'feature/launch-improvements-batch'};assert.equal(previewConfig(feature).url,env.BROSURA_TEST_SUPABASE_URL);assert.throws(()=>previewConfig({...feature,BROSURA_TEST_SUPABASE_URL:'https://eyzcrtrnpngixcpdvzlg.supabase.co'}));assert.throws(()=>previewConfig({...feature,VERCEL_ENV:'production'}));});

test('admin consolidation preview can only build against its isolated Supabase branch',()=>{
 for(const branch of ['feature/admin-account-consolidation','feature/admin-account-checkpoints']){
  const feature={...env,VERCEL_GIT_COMMIT_REF:branch};
  assert.equal(previewConfig(feature).url,env.BROSURA_TEST_SUPABASE_URL);
  assert.throws(()=>previewConfig({...feature,BROSURA_TEST_SUPABASE_URL:'https://eyzcrtrnpngixcpdvzlg.supabase.co'}));
  assert.throws(()=>previewConfig({...feature,VERCEL_ENV:'production'}));
 }
});
