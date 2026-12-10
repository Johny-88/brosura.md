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
