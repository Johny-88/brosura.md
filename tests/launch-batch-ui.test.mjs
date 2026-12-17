import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const js=readFileSync(new URL('../app/client.js',import.meta.url),'utf8');
const ed=readFileSync(new URL('../app/client/business-editor.js',import.meta.url),'utf8');
test('SMS consent requires authentication before opening outside template previews',()=>{assert.ok(js.includes("if(t==='alerts'&&!state.alerts.includes(k)){if(!requireAccount(t,k))return;alertModal(k);return}"));assert.ok(js.includes("function alertModal(key){if(!previewContext&&!session){requireAccount('alerts',key);return}"));});
test('Push keeps confirmed subscription state and shows processing feedback',()=>{assert.ok(js.includes("devicePushBusy?tr('Se actualizează…'"));assert.ok(js.includes("const [key]=await Promise.all([pushApi('key'),navigator.serviceWorker.register"));assert.ok(js.includes("devicePushState='on'"));assert.ok(js.includes("btn.setAttribute('aria-busy',String(devicePushBusy||devicePushChecking))"));});
test('New business begins with profile and contacts and keeps setup template choices until saved',()=>{assert.ok(js.includes("await createNamedBusiness(name,category);businessTab='details'"));assert.ok(js.includes("if(!await designAction('design-save'))return;setupTemplateChoices"));assert.ok(ed.includes("if(!hasBusiness&&c.canApply)return"));assert.ok(ed.includes('data-cover-directory-screenshot'));});
test('Payment Button remains an unavailable, non-submitting plan upsell',()=>{assert.ok(js.includes("tr('Buton de plată','Кнопка оплаты','Payment Button')"));assert.ok(!js.includes("tr('Linkuri de plată','Платёжные ссылки','Payment links')"));assert.ok(ed.includes('aria-checked="false" data-action="biz-billing-upgrade" data-key="payments"'));});
