import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createAliasRequest} from '../lib/public-snapshot.mjs';
const url='https://fixture.supabase.co',key='sb_publishable_fixture';
const row={slug:'original',custom_slug:'current',slug_aliases:['former'],published:true,access_status:'active'};
const make=rows=>createAliasRequest({url,key,fetcher:async(u,opts)=>{assert.equal(opts.redirect,'error');assert.equal(opts.cache,'no-store');assert.equal(opts.headers.apikey,key);assert(!opts.headers.Authorization);const q=new URL(u).searchParams;assert.equal(q.get('published'),'eq.true');assert.equal(q.get('access_status'),'eq.active');return Response.json(rows)}});
test('previous alias resolves to current published destination without credentials',async()=>{
 assert.equal(await make([row])('former'),'current');assert.equal(await make([row])('original'),'current');assert.equal(await make([])('missing'),null);
});
test('untrusted and ambiguous alias responses fail closed',async()=>{
 await assert.rejects(make([{...row,access_status:'suspended'}])('former'));
 await assert.rejects(make([{...row,published:false}])('former'));
 await assert.rejects(make([{...row,custom_slug:'//external.example'}])('former'));
 await assert.rejects(make([row,row])('former'));
 await assert.rejects(make([row])('../unsafe'));
});
