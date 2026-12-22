import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const js=readFileSync(new URL('../app/client.js',import.meta.url),'utf8');
const editor=readFileSync(new URL('../app/client/business-editor.js',import.meta.url),'utf8');
test('Business plan display names preserve underlying billing plan keys',()=>{const source=js.split('\n').find(l=>l.startsWith('function billingPlanName('));const name=new Function(source+';return billingPlanName')();assert.equal(name({effective_plan:'standard'}),'Business');assert.equal(name({effective_plan:'plus'}),'Business Plus');assert.equal(name({effective_plan:'plus',expires_at:'2000-01-01T00:00:00Z'}),'Business');assert.equal(name(null),'—');assert.ok(js.includes("option('standard','Business',x.plan)"));});
test('Business header displays the actual plan and only links to a published brochure',()=>{
 const source=editor.slice(editor.indexOf('function workspaceHeader(b){'),editor.indexOf('function businessWorkspace(){'));
 const header=new Function('tr','esc','workspaceIcon','billingPlanName','businessPreview',source+';return workspaceHeader')((ro)=>ro,String,()=>'',()=> 'Business Plus',false);
 const business={name:'Atelier',billing:{effective_plan:'plus'},access_status:'active',slug:'draft-name',publishedSlug:'public-name'};
 const published=header({...business,published:true}),draft=header({...business,published:false});
 assert.match(published,/<h1[^>]*>Atelier<\/h1>/);
 assert.match(published,/Planul tău<\/span><strong>Business Plus/);
 assert.match(published,/Broșură publicată/);
 assert.ok(published.includes('href="https://brosura.md/public-name"'));
 assert.match(draft,/Broșură nepublicată/);
 assert.doesNotMatch(draft,/data-brochure-public-link/);
 assert.match(draft,/data-action="logout"/);
});

test('new business plan copy separates push from coming-soon Plus and payment remains item-scoped',()=>{assert.ok(js.includes("<strong>99 lei</strong>"));assert.ok(js.includes("<s>169 lei</s>"));assert.ok(!js.includes("89 lei"));assert.ok(js.includes("40 de zile gratuite"));assert.ok(js.includes("one every 72 hours"));assert.ok(js.includes("can_push===true"));assert.ok(js.includes("billingUpgradeModal('sms')"));assert.ok(editor.includes('data-key="payments"'));assert.ok(!js.includes('workspace-payments'));assert.ok(!js.includes('Sending requires an SMS provider and payment activation.'));});
