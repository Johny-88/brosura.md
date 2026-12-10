import {test} from 'node:test';
import assert from 'node:assert/strict';
import {renderPublicPage,injectPublicPage,jsonForHtml} from '../lib/public-renderer.mjs';
import {buildApplication} from '../lib/application-assets.mjs';
const business={id:'77000000-0000-4000-8000-000000000011',slug:'architecture-fixture',name:'Architecture Fixture Shop',category_key:'other',city:'Chișinău',published:true,access_status:'active',design:{},contact_details:{},brochure_content:{},description_ro:'Descriere de test',slug_aliases:[]};
const item={id:'77000000-0000-4000-8000-000000000021',business_id:business.id,kind:'product',category:'',title_ro:'Produs de test',title_en:'Fixture product',price:100,offer_price:80,offer_ends_at:'2099-01-01T00:00:00Z',published:true,moderation_hidden:false,deleted_at:null,sort_position:0,created_at:'2026-01-01T00:00:00Z'};
test('shared template server-renders brochure and item, without browser or network',()=>{
 const r=renderPublicPage('/architecture-fixture',[business],[item]);assert.equal(r.found,true);assert.match(r.html,/Architecture Fixture Shop/);assert.match(r.html,/Produs de test/);
 const i=renderPublicPage('/architecture-fixture/'+item.id,[business],[item]);assert.equal(i.found,true);assert.match(i.html,/<h1>Produs de test<\/h1>/);
});
test('customized brochure uses shared signature design',()=>{
 const r=renderPublicPage('/architecture-fixture',[{...business,design:{inside:'editorial',cover:'left-split'}}],[item]);assert(r.found);assert.match(r.html,/Produs de test/);
});
test('missing and old slugs remain unavailable',()=>{
 assert.equal(renderPublicPage('/missing',[],[]).found,false);
 assert.equal(renderPublicPage('/architecture-fixture',[{...business,custom_slug:'new-slug'}],[item]).found,false);
 assert.equal(renderPublicPage('/architecture-fixture/nonexistent',[business],[item]).found,false);
});
test('injected public seed cannot close a script tag',()=>{
 const payload={name:'</script><script>alert(1)</script>&'};
 assert.equal(JSON.parse(jsonForHtml(payload)).name,payload.name);assert(!jsonForHtml(payload).includes('<'));
 const shell=buildApplication(null).html,r=renderPublicPage('/architecture-fixture',[{...business,name:payload.name}],[item]);
 const html=injectPublicPage(shell,r,payload);assert(!html.includes('<script>alert(1)</script>'));assert.match(html,/brosura-public-seed/);
});
