import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const js=readFileSync(new URL('../app/client.js',import.meta.url),'utf8');
const editor=readFileSync(new URL('../app/client/business-editor.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../app/styles.css',import.meta.url),'utf8');
test('Business plan display names preserve underlying billing plan keys',()=>{const source=js.split('\n').find(l=>l.startsWith('function billingPlanName('));const name=new Function(source+';return billingPlanName')();assert.equal(name({effective_plan:'standard'}),'Business');assert.equal(name({effective_plan:'plus'}),'Business Plus');assert.equal(name({effective_plan:'plus',expires_at:'2000-01-01T00:00:00Z'}),'Business');assert.equal(name(null),'—');assert.ok(js.includes("option('standard','Business',x.plan)"));});
test('Business header keeps plan separate from business identity, with full width actions',()=>{assert.ok(editor.includes("tr('Planul tău','Ваш тариф','Your plan')"));assert.ok(editor.includes("Brochure unpublished'))+'</p></div>'+(b.billing?'<div class=\"billing-plan-label\">"));const style=css.slice(css.indexOf('.billing-plan-label{')).split('}')[0];assert.ok(style.includes('align-items:flex-end'));assert.ok(!style.includes('border-radius'));assert.ok(css.includes('grid-template-columns:minmax(0,1fr) auto'));assert.ok(css.includes('grid-column:2;grid-row:1;justify-self:end'));assert.ok(css.includes('grid-column:1/-1;justify-content:space-between'));});

test('new business plan copy separates push from coming-soon Plus',()=>{assert.ok(js.includes("99 lei"));assert.ok(js.includes("169 lei"));assert.ok(js.includes("One campaign every 72 hours"));assert.ok(js.includes("can_push===true"));assert.ok(js.includes("billingUpgradeModal('sms')"));assert.ok(js.includes('data-key="payments"'));assert.ok(!js.includes('Sending requires an SMS provider and payment activation.'));});
