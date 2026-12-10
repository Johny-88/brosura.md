import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync(new URL('../app/client/catalogue-data.js',import.meta.url),'utf8');
const start=html.indexOf('async function publicCataloguePages('),end=html.indexOf('async function refreshPublicCatalog(',start);
assert(start>=0&&end>start);
const ctx=vm.createContext({businessColumns:'id,slug,custom_slug,slug_aliases'});
vm.runInContext(html.slice(start,end)+';this.pages=publicCataloguePages;this.groups=catalogueItemsByBusiness;this.fetchCatalogue=fetchPublicCatalogue;',ctx);
const id=n=>'77000000-0000-4000-8000-'+String(n).padStart(12,'0');
const rows=Array.from({length:1205},(_,i)=>({id:id(i+1),business_id:id(i%3+1)}));
test('retrieves beyond 1000 rows even under a lower server cap',async()=>{
 const calls=[];const result=await ctx.pages('items','?select=id,business_id&published=eq.true',async(table,q)=>{calls.push(q);const p=new URLSearchParams(q);assert.equal(table,'items');assert.equal(p.get('order'),'id.asc');assert.equal(p.get('limit'),'250');assert.equal(p.get('published'),'eq.true');return rows.filter(r=>r.id>(p.get('id')?.slice(3)||'')).slice(0,113);});
 assert.equal(result.length,1205);assert.equal(new Set(result.map(r=>r.id)).size,1205);assert.equal(result.at(-1).id,id(1205));assert.equal(calls.length,12);
});
test('empty catalogue returns empty',async()=>assert.equal((await ctx.pages('businesses','?select=id',async()=>[])).length,0));
test('rejects repeated or out-of-order pages instead of publishing partial data',async()=>{await assert.rejects(()=>ctx.pages('items','?select=id',async()=>[rows[0]]),/Invalid catalogue cursor/);await assert.rejects(()=>ctx.pages('items','?select=id',async()=>[rows[1],rows[0]]),/Invalid catalogue cursor/);});
test('propagates a later request failure',async()=>{let n=0;await assert.rejects(()=>ctx.pages('items','?select=id',async()=>{if(n++)throw Error('network');return [rows[0]]}),/network/);});
test('groups items once per business without cross-business leakage',()=>{const g=ctx.groups(rows);assert.equal(g.size,3);assert.equal([...g.values()].reduce((a,b)=>a+b.length,0),rows.length);for(const [key,items] of g)assert(items.every(i=>i.business_id===key));});

test('targeted catalogue resolves one brochure and scopes its item request',async()=>{
 const calls=[];const [bs,items]=await ctx.fetchCatalogue('fixture-alias',async(table,query)=>{calls.push([table,new URLSearchParams(query)]);return table==='businesses'?[{id:id(1),slug:'fixture',custom_slug:'current',slug_aliases:['fixture-alias']}]:[rows[0]];});
 assert.equal(bs.length,1);assert.equal(items.length,1);assert.equal(calls[0][1].get('or'),'(slug.eq.fixture-alias,custom_slug.eq.fixture-alias,slug_aliases.cs.{fixture-alias})');assert.equal(calls[1][1].get('business_id'),'eq.'+id(1));assert.equal(calls[1][1].get('published'),'eq.true');assert.equal(calls[1][1].get('deleted_at'),'is.null');assert.equal(calls[1][1].get('moderation_hidden'),'eq.false');
});
test('missing or ambiguous brochure never downloads other items',async()=>{
 let calls=0;const result=await ctx.fetchCatalogue('missing',async()=>{calls++;return []});assert.equal(result[0].length,0);assert.equal(result[1].length,0);assert.equal(calls,1);
 await assert.rejects(()=>ctx.fetchCatalogue('ambiguous',async()=>[{id:id(1)},{id:id(2)}]),/Ambiguous brochure URL/);
 await assert.rejects(()=>ctx.fetchCatalogue('invalid,slug',async()=>{throw Error('unexpected request')}),/Invalid brochure scope/);
});
