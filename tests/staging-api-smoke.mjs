// Live staging-only, anonymous/negative Auth smoke. No account creation or notifications.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const base='https://qynruylnpbfahlswarbe.supabase.co';
// Public browser API key; not an admin, secret or service-role credential.
const key="sb_publishable_vkD14UmqW9wg_CduDqr5_g_vcpvPDWZ";
assert.equal(new URL(base).hostname,'qynruylnpbfahlswarbe.supabase.co');
async function request(path,opts={}){
 const start=performance.now();
 const res=await fetch(base+path,{...opts,redirect:'error',headers:{apikey:key,'Content-Type':'application/json',...opts.headers},signal:AbortSignal.timeout(15000)});
 const body=await res.json();
 return {status:res.status,body,ms:Math.round(performance.now()-start)};
}
const settings=await request('/auth/v1/settings');
assert.equal(settings.status,200);
assert.equal(typeof settings.body.external,'object');
console.log('PASS staging Auth settings endpoint',settings.ms+'ms');
const catalogue=await request('/rest/v1/businesses?select=id&limit=1');
assert.equal(catalogue.status,200);
assert(Array.isArray(catalogue.body));
console.log('PASS staging anonymous catalogue endpoint',catalogue.ms+'ms');
const invalid=await request('/auth/v1/token?grant_type=password',{method:'POST',body:JSON.stringify({email:'architecture-'+randomUUID()+'@example.invalid',password:randomUUID()+randomUUID()})});
assert([400,401].includes(invalid.status),'Expected invalid login rejection; status '+invalid.status);
assert.equal(invalid.body.error_code??invalid.body.code??invalid.body.error,'invalid_credentials');
assert(!invalid.body.access_token);
console.log('PASS live invalid-login rejection; no session issued',invalid.ms+'ms');

const missingSlug='architecture-missing-'+randomUUID();
const target=await request('/rest/v1/businesses?select=id,slug,custom_slug,slug_aliases&published=eq.true&access_status=eq.active&order=id.asc&limit=250&or='+encodeURIComponent('(slug.eq.'+missingSlug+',custom_slug.eq.'+missingSlug+',slug_aliases.cs.{'+missingSlug+'})'));
assert.equal(target.status,200);assert.deepEqual(target.body,[]);
console.log('PASS live staged route-filter syntax and missing brochure',target.ms+'ms');
const scoped=await request('/rest/v1/items?select=id,business_id&published=eq.true&deleted_at=is.null&moderation_hidden=eq.false&order=id.asc&limit=250&business_id=eq.'+randomUUID());
assert.equal(scoped.status,200);assert.deepEqual(scoped.body,[]);
console.log('PASS live staged business-scoped item request',scoped.ms+'ms');

const discovery=await request('/rest/v1/rpc/brosura_discovery_page_v2',{method:'POST',body:JSON.stringify({p_after:null,p_limit:24,p_category:'all',p_words:['architecture-missing-'+randomUUID()],p_labels:{other:'Other'}})});
assert.equal(discovery.status,200);assert.equal(discovery.body.total,0);assert.deepEqual(discovery.body.businesses,[]);assert.equal(discovery.body.has_more,false);
console.log('PASS live staged discovery RPC and search',discovery.ms+'ms');

const snapshot=await request('/rest/v1/rpc/brosura_public_snapshot_v1',{method:'POST',body:JSON.stringify({p_slug:'architecture-missing-'+randomUUID(),p_revision:null})});
assert.equal(snapshot.status,200);assert.deepEqual(snapshot.body,{status:'missing'});
console.log('PASS live staged public snapshot RPC and invisible route',snapshot.ms+'ms');

const sitemap=await request('/rest/v1/rpc/brosura_sitemap_v1',{method:'POST',body:JSON.stringify({p_kind:'index',p_prefix:null,p_page:1})});
assert.equal(sitemap.status,200);assert(Array.isArray(sitemap.body));console.log('PASS live staging sitemap inventory',sitemap.ms+'ms');

// Publication-aware media authorization and real Storage API access (staging only).
const mediaFields=await request('/rest/v1/businesses?select=id,logo_url,cover_url,design,brochure_content&published=eq.true&access_status=eq.active&limit=10');
assert.equal(mediaFields.status,200);
const mediaItems=await request('/rest/v1/items?select=image_url&published=eq.true&moderation_hidden=eq.false&deleted_at=is.null&limit=10');
assert.equal(mediaItems.status,200);
const prefix=base+'/storage/v1/object/public/brochure-images/';
function strings(v){return typeof v==='string'?[v]:v&&typeof v==='object'?Object.values(v).flatMap(strings):[]}
const mediaKeys=[...new Set(strings([mediaFields.body,mediaItems.body]).filter(v=>v.startsWith(prefix)).map(v=>v.slice(prefix.length)))].slice(0,4);
assert(mediaKeys.length>0,'Staging needs a published media fixture for a live storage regression');
for(const objectKey of mediaKeys){
 const visible=await request('/rest/v1/rpc/brosura_media_visible',{method:'POST',body:JSON.stringify({p_key:objectKey})});
 assert.equal(visible.status,200);assert.equal(visible.body,true,'Published media reference denied');
 const download=await fetch(base+'/storage/v1/object/authenticated/brochure-images/'+objectKey,{headers:{apikey:key,Authorization:'Bearer '+key},redirect:'error',signal:AbortSignal.timeout(15000),cache:'no-store'});
 assert.equal(download.status,200,'Published media authenticated-route download failed');
 assert.match(download.headers.get('content-type')||'',/^image\/(jpeg|png|webp|gif)/);
 const bytes=await download.arrayBuffer();assert(bytes.byteLength>0&&bytes.byteLength<=5242880);
}
const invalidMedia=await request('/rest/v1/rpc/brosura_media_visible',{method:'POST',body:JSON.stringify({p_key:'../not-an-object'})});
assert.equal(invalidMedia.status,200);assert.equal(invalidMedia.body,false);
console.log('PASS live staging published media RPC and Storage download ('+mediaKeys.length+' assets); invalid key denied');
console.log('Staging Auth mailer autoconfirm:',settings.body.mailer_autoconfirm===true?'enabled':settings.body.mailer_autoconfirm===false?'disabled':'unknown');
