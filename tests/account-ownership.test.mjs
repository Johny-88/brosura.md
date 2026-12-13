import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync,readFileSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
const read=f=>readFileSync(join(root,f),'utf8');
const groups=JSON.parse(read('documentation/account-ownership.json'));
const policies=new Map();
for(const g of groups)for(const t of g.tables){
 assert(g.owner&&g.policy.trim().length>25);
 assert(!policies.has(t),'Duplicated table policy '+t);policies.set(t,g.owner);
}
function inventory(sql){
 const source=sql.toLowerCase().replace(/"/g,'').replace(/\/\*[\s\S]*?\*\//g,' ').replace(/--[^\n]*/g,'');
 return [...source.matchAll(/\b(?:create\s+(?:unlogged\s+)?table\s+(?:if\s+not\s+exists\s+)?|alter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?)([a-z_][\w.]+)/g)]
  .filter(m=>!m[1].endsWith('.')).map(m=>m[1].includes('.')?m[1]:'public.'+m[1]);
}
test('new application tables must declare an owner and deletion policy',()=>{
 for(const dir of ['sql','supabase/migrations']){
  if(!existsSync(join(root,dir)))continue;
  for(const path of readdirSync(join(root,dir),{recursive:true}).filter(x=>x.endsWith('.sql'))){
   for(const table of inventory(read(join(dir,path)))){
    assert(policies.has(table),path+' must declare '+table+' in documentation/account-ownership.json');
   }
  }
 }
});
test('all modeled application tables have ownership rules',()=>{
 for(const t of inventory(read('tests/lifecycle/fixture.sql'))){
  if(!/^(auth|storage)\./.test(t))assert(policies.has(t),t);
 }
 assert.deepEqual(inventory('create table if not exists "private"."future_ads" (id uuid);'),['private.future_ads']);
});
