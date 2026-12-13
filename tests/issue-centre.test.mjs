import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('issue centre is admin only, bounded and does not poll or collect sensitive payloads',()=>{
 const sql=read('sql/20261213230000_issue_centre.sql'),client=read('app/client.js'),panel=read('app/client/account-management.js');
 assert.match(sql,/perform private\.account_admin\(\)/);
 assert.match(sql,/grant execute on function public\.ops_report_issue\(text\) to service_role/);
 assert.match(sql,/auth\.role\(\) is distinct from 'service_role'/);
 assert.match(sql,/code text primary key check/);
 assert.match(sql,/limit 501/);
 assert.match(sql,/interval '30 days'/);
 assert.doesNotMatch(sql,/cron\.schedule|net\.http_post/);
 assert.match(client,/adminArea==='issues'\)content=issuePanel/);
 assert.match(panel,/rpc\/admin_issue_centre/);
 assert.doesNotMatch(panel.slice(panel.indexOf('// Admin chunk only. One bounded snapshot')),/\bsetInterval\b/);
 assert.match(panel,/s===issueState&&session\?\.user\?\.id===s\.uid/);
});

test('failure transitions are narrowly scoped and privilege wrappers are invokers',()=>{
 const s=read('sql/20261213230100_issue_centre_hardening.sql');
 assert.match(s,/alter function public\.admin_issue_centre\(\) set schema private/);
 assert.match(s,/language sql security invoker/);
 assert.match(s,/revoke all on function private\.ops_record_category\(text\) from public,anon,authenticated,service_role/);
 assert.match(s,/after update of last_error/);
 assert.match(s,/after update of state/);
 assert.match(s,/after update of status/);
 assert.match(s,/exception when others then null/);
 assert.match(s,/first_seen<now\(\)-interval '30 days'/);
 assert.doesNotMatch(s,/cron\.schedule|net\.http_post/);
});
