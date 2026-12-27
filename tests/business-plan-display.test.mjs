import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderBusinessLanding} from '../lib/public-renderer.mjs';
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

test('new business plan copy separates push from coming-soon Plus and payment remains item-scoped',()=>{
 const {html}=renderBusinessLanding();
 assert.ok(html.includes('<strong>99 lei</strong>'));
 assert.ok(html.includes('<s>169 lei</s>'));
 assert.ok(!html.includes('89 lei'));
 assert.ok(html.includes('40 de zile gratuite'));
 assert.match(html,/Business Plus<\/h3>[\s\S]*campanii SMS și linkuri de plată/);
 assert.ok(js.includes('can_push===true'));
 assert.ok(js.includes("billingUpgradeModal('sms')"));
 assert.ok(editor.includes('data-key="payments"'));
 assert.ok(!js.includes('workspace-payments'));
 assert.ok(!js.includes('Sending requires an SMS provider and payment activation.'));
});

test('Business benefits and campaign copy keep internal sending intervals out of customer text',()=>{
 const landing=js.slice(js.indexOf('function business(){'),js.indexOf('function fitLandingPhones'));
 assert.match(landing,/Ce primești în planul Business/);
 const benefits=landing.split('const included=[')[1].split('];')[0];
 const first=benefits.trim().split('\n')[0];
 for(const label of ['broșură digitală','mini-site','цифровая брошюра','мини-сайта','digital brochure','mini website'])assert.ok(first.includes(label));
 assert.doesNotMatch(benefits,/Alegi un șablon|Выберите шаблон|Choose a template/i);
 assert.doesNotMatch(landing,/linkul rămâne același|ссылка оста[её]тся прежней|ссылка останется прежней|link stays the same/i);
 for(const label of ['30 de secunde','30 секунд','30 seconds','Statisticile','directorul public'])assert.ok(benefits.includes(label));
 for(const name of ['campaignFrequencyPanel','billingCampaignBanner','businessNoticeConfirm','business']){
  const start=js.indexOf('function '+name+'(');
  assert.ok(start>=0);
  assert.doesNotMatch(name==='business'?landing:js.slice(start,js.indexOf('\n',start)),/72 (de ore|hours|час)/i);
 }
});
