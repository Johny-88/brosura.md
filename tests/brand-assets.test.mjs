import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import {buildApplication} from '../lib/application-assets.mjs';
import {homeSeo,publicSeo} from '../lib/public-seo-core.mjs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url));
test('approved platform artwork and exact-size versioned icon exports are available in the build',()=>{
 const original=read('app/branding/approved-master.webp');
 assert.equal(createHash('sha256').update(original).digest('hex'),'9b13172c004754298da83df86b2eac96d013d192b1bf68a2a7f1faf9d50bc610');
 const {html,assets}=buildApplication(null);
 const png=(name,size)=>{const a=assets['/assets/'+name];assert.equal(a?.contentType,'image/png');assert.equal(a.body.subarray(0,8).toString('hex'),'89504e470d0a1a0a');assert.equal(a.body.readUInt32BE(16),size);assert.equal(a.body.readUInt32BE(20),size);return a.body;};
 for(const size of [16,32,48]){const name='brand-favicon-'+size+'-v1.png';png(name,size);assert(html.includes('href="/assets/'+name+'"'))}
 for(const size of [180,192,512])png('brand-icon-'+size+'-v1.png',size);
 assert(html.includes('rel="apple-touch-icon" sizes="180x180" href="/assets/brand-icon-180-v1.png"'));
 png('brand-maskable-512-v1.png',512);
 const badge=png('brand-badge-96-v1.png',96);assert.equal(badge[25],6,'badge must use alpha');
 const emailLogo=png('brand-email-transparent-v1.png',192);assert.equal(emailLogo[25],6,'email logo must use alpha');
 assert.equal(assets['/assets/brand-lockup-v1.webp'].body.subarray(8,12).toString(),'WEBP');
 assert.equal(assets['/assets/brand-footer-v2.webp'].body.subarray(8,12).toString(),'WEBP');
 for(const name of ['brand-footer-symbol-v3.webp','brand-footer-wordmark-v3.webp'])assert.equal(assets['/assets/'+name].body.subarray(8,12).toString(),'WEBP');
 assert.equal(assets['/assets/brand-share-v1.jpg'].body.subarray(0,2).toString('hex'),'ffd8');
 assert.equal(assets['/assets/brand-share-v2.jpg'].body.subarray(0,2).toString('hex'),'ffd8');
 assert.equal(assets['/assets/brand-favicon-v1.ico'].body.subarray(0,4).toString('hex'),'00000100');
 const config=JSON.parse(read('vercel.json'));assert(config.rewrites.some(r=>r.source==='/favicon.ico'&&r.destination==='/assets/brand-favicon-v1.ico'));
 const total=Object.entries(assets).filter(([name])=>name.startsWith('/assets/brand-')).reduce((n,[,a])=>n+a.body.length,0);
 assert(total<350000,'branding files remain small and separately cached');
 assert(!html.includes('rel="manifest"'),'branding does not activate PWA installation');
});
test('existing push notification delivery and exact destination are preserved with branded icon and badge',async()=>{
 let shown,opened,closed=false;const handlers={};
 const self={navigator:{language:'ro'},location:{origin:'https://example.invalid'},registration:{showNotification:async(title,opts)=>{shown={title,opts}}},addEventListener:(name,fn)=>{handlers[name]=fn},clients:{matchAll:async()=>[],openWindow:async url=>{opened=url}}};
 runInNewContext(read('sw.js').toString(),{self,URL});
 let wait;const campaign='77000000-0000-4000-8000-000000000021';
 handlers.push({data:{json:()=>({title:'Offer',body:'Example',destination:'business/product',campaign})},waitUntil:p=>{wait=p}});
 await wait;assert.equal(shown.title,'Offer');assert.equal(shown.opts.body,'Example');assert.equal(shown.opts.tag,'brosura-'+campaign);
 assert.equal(shown.opts.icon,'/assets/brand-icon-192-v1.png');assert.equal(shown.opts.badge,'/assets/brand-badge-96-v1.png');
 handlers.notificationclick({notification:{close:()=>{closed=true},data:shown.opts.data},waitUntil:p=>{wait=p}});
 await wait;assert(closed);assert.equal(opened,'https://example.invalid/business/product?push_open='+campaign);
});
test('platform share metadata does not replace a business’s personalised image',()=>{
 const origin='https://example.invalid';assert.equal(homeSeo(origin).image,origin+'/assets/brand-share-v2.jpg');
 const b={id:'b',slug:'sample',name:'Example',published:true,access_status:'active',cover_url:'https://example.invalid/cover.png'};
 const seo=publicSeo({origin,path:'/sample',business:b,rendered:{found:true}});
 assert.equal(seo.image,b.cover_url);
});
