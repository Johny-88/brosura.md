import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createAliasRequest,resolvePublishedAlias} from '../lib/public-snapshot.mjs';
const url='https://fixture.supabase.co',key='sb_publishable_fixture';
const id='77000000-0000-4000-8000-000000000001';
const row={id,slug:'original',custom_slug:'current',slug_aliases:['former'],published:true,access_status:'active'};
const make=rows=>createAliasRequest({url,key,fetcher:async(u,opts)=>{assert.equal(opts.redirect,'error');assert.equal(opts.cache,'no-store');assert.equal(opts.headers.apikey,key);assert(!opts.headers.Authorization);const q=new URL(u).searchParams;assert.equal(q.get('published'),'eq.true');assert.equal(q.get('access_status'),'eq.active');return Response.json(rows)}});
test('previous alias resolves to current published destination without credentials',async()=>{
 assert.deepEqual(await make([row])('former'),{id,slug:'current'});assert.deepEqual(await make([row])('original'),{id,slug:'current'});assert.equal(await make([])('missing'),null);
});
test('untrusted and ambiguous alias responses fail closed',async()=>{
 await assert.rejects(make([{...row,access_status:'suspended'}])('former'));
 await assert.rejects(make([{...row,published:false}])('former'));
 await assert.rejects(make([{...row,custom_slug:'//external.example'}])('former'));
 await assert.rejects(make([row,row])('former'));
 await assert.rejects(make([row])('../unsafe'));
});
test('a resolved alias must still belong to the published business at the current address',async()=>{
 const data={status:'full',business:row,items:[]};
 const use=snapshot=>async()=>({data:snapshot});
 assert.deepEqual(await resolvePublishedAlias('former',make([row]),use(data)),{slug:'current',data});
 assert.equal(await resolvePublishedAlias('former',make([row]),use({...data,business:{...row,id:'77000000-0000-4000-8000-000000000002'}})),null);
 assert.equal(await resolvePublishedAlias('former',make([row]),use({status:'missing'})),null);
 await assert.rejects(resolvePublishedAlias('former',make([row]),use({status:'oversize'})));
 assert.equal(await resolvePublishedAlias('current',async()=>({id,slug:'current'}),use(data)),null);
});
