import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const js=readFileSync(new URL('../app/client.js',import.meta.url),'utf8');
const editor=readFileSync(new URL('../app/client/business-editor.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../app/styles.css',import.meta.url),'utf8');
test('Business plan display names preserve underlying billing plan keys',()=>{const source=js.split('\n').find(l=>l.startsWith('function billingPlanName('));const name=new Function(source+';return billingPlanName')();assert.equal(name({effective_plan:'standard'}),'Business');assert.equal(name({effective_plan:'plus'}),'Business Plus');assert.equal(name({effective_plan:'plus',expires_at:'2000-01-01T00:00:00Z'}),'Business');assert.equal(name(null),'—');assert.ok(js.includes("option('standard','Business',x.plan)"));});
test('Compact business heading uses a text plan label instead of a pill',()=>{assert.ok(editor.includes('workspace-title-row'));assert.ok(editor.includes("tr('Plan','Тариф','Plan')"));assert.ok(editor.includes('workspace-publication'));const style=css.slice(css.indexOf('.billing-plan-label{')).split('}')[0];assert.ok(style.includes('inline-flex'));assert.ok(!style.includes('border-radius'));assert.ok(css.includes('flex-wrap:wrap;align-items:baseline'));});
