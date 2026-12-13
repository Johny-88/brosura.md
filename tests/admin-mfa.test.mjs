import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('admin MFA uses verified TOTP, signed AAL2 and active session; preserves other checks',()=>{
 const sql=read('sql/20261213231000_admin_mfa.sql');
 assert.match(sql,/auth\.jwt\(\)->>'aal'='aal2'/);
 assert.match(sql,/s\.aal='aal2'/);assert.match(sql,/f\.status='verified' and f\.factor_type='totp'/);
 assert.match(sql,/a\.mfa_required or exists/);assert.match(sql,/set mfa_required=true/);
 assert.match(sql,/perform private\.admin_mfa_assert\(\)/);
 assert.match(sql,/Account unavailable/);assert.match(sql,/Affiliate suspended/);
 assert.match(sql,/revoke all on function private\.admin_mfa_status\(\),public\.admin_mfa_status\(\)/);
 assert.match(read('app/client/account-management.js'),/\/challenge/);assert.match(read('app/client/account-management.js'),/\/verify/);
 assert.match(read('api/affiliate-portal.mjs'),/admin_mfa_status/);
});
