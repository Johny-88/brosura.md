import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const js=readFileSync(new URL('../app/client.js',import.meta.url),'utf8');
const ed=readFileSync(new URL('../app/client/business-editor.js',import.meta.url),'utf8');
test('SMS consent requires authentication before opening outside template previews',()=>{assert.ok(js.includes("if(t==='alerts'&&!state.alerts.includes(k)){if(!requireAccount(t,k))return;alertModal(k);return}"));assert.ok(js.includes("function alertModal(key){if(!previewContext&&!session){requireAccount('alerts',key);return}"));});
test('Push activation is unchanged while optimisation and real-device verification are deferred',()=>{assert.ok(js.includes("const key=await pushApi('key');await navigator.serviceWorker.register"));assert.ok(js.includes("devicePushState='on'"));assert.ok(!js.includes("const [key]=await Promise.all([pushApi('key')"));});
test('Deferred social-profile illustrations are not rendered on the landing yet',()=>{assert.ok(js.includes('function landingSocialJourneys(samples)'));assert.ok(!js.includes("landingSocialJourneys(samples)+'<section"));});
test('New business begins with profile and contacts and keeps setup template choices until saved',()=>{assert.ok(js.includes("await createNamedBusiness(name,category);businessTab='details'"));assert.ok(js.includes("if(!await designAction('design-save'))return;setupTemplateChoices"));assert.ok(ed.includes("if(!hasBusiness&&c.canApply)return"));assert.ok(ed.includes('data-cover-directory-screenshot'));});
test('Checkout links are optional, item-scoped, and HTTPS-only',()=>{
 const src=js.split('\n').find(line=>line.startsWith('function paymentDestination('));
 const validate=new Function(src+';return paymentDestination')();
 const valid='https://shop.example.invalid/pay?item=1&currency=MDL';
 assert.equal(validate(valid),valid);
 for(const url of ['',null,'http://shop.example.invalid/pay','https://shop.example.invalid:0/pay','https://shop.example.invalid/pay here'])assert.equal(validate(url),'');
 assert.ok(ed.includes('data-action="biz-payment-toggle" data-key="payments"'));
 assert.ok(ed.includes('destination_url:destination||null'));
});

test('Public homepage retains the directory and original fail-closed pause screen',()=>{const api=readFileSync(new URL('../api/homepage-preview.mjs',import.meta.url),'utf8');assert.ok(js.includes('return homepageHolding()}refreshHomepageGate();'));assert.ok(js.includes("p==='/'&&!host&&(!state||state.paused&&!state.allowed)"));assert.ok(api.includes('if(state.paused&&!state.allowed)return res.status(200).send(holding());'));assert.ok(!api.includes('const businessLanding=state.paused&&!state.allowed'));});
