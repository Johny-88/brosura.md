import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {prepareHtml,previewConfig} from '../lib/preview-environment.mjs';
const env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'architecture/development',VERCEL_URL:'fixture-preview.vercel.app',BROSURA_TEST_SUPABASE_URL:'https://qynruylnpbfahlswarbe.supabase.co',BROSURA_TEST_SUPABASE_KEY:'sb_publishable_fixture_not_a_real_key'};
const origin='https://'+env.VERCEL_URL, backend=env.BROSURA_TEST_SUPABASE_URL;
const html=prepareHtml(readFileSync(new URL('../index.html',import.meta.url),'utf8'),previewConfig(env));
const business={id:'77000000-0000-4000-8000-000000000011',slug:'architecture-fixture',name:'Architecture Fixture Shop',category_key:'other',city:'Chișinău',published:true,access_status:'active',design:{},contact_details:{},brochure_content:{},description_ro:'Descriere de test',description_en:'Fixture description',slug_aliases:[]};
const item={id:'77000000-0000-4000-8000-000000000021',business_id:business.id,kind:'product',category:'',title_ro:'Produs de test',title_en:'Fixture product',title_ru:'Тестовый товар',price:100,offer_price:80,offer_ends_at:'2099-01-01T00:00:00Z',published:true,moderation_hidden:false,deleted_at:null,sort_position:0,created_at:'2026-01-01T00:00:00Z'};
async function setup(page,{paused=false}={}){
 const productionRequests=[];const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.context().route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(['brosura.md','business.brosura.md','brosuramd.vercel.app','eyzcrtrnpngixcpdvzlg.supabase.co'].includes(url.hostname)){productionRequests.push(url.hostname);return route.abort();}
  if(url.origin===origin){
   if(url.pathname==='/api/homepage-preview')return route.fulfill({json:{paused,allowed:false}});
   if(req.isNavigationRequest())return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
   return route.abort();
  }
  if(url.origin===backend){
   const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET, POST, PATCH, DELETE, OPTIONS'};
   if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
   let data=url.pathname.endsWith('/businesses')?[business]:url.pathname.endsWith('/items')?[item]:url.pathname.endsWith('/settings')?{external:{google:false,facebook:false}}:[];
   return route.fulfill({status:200,headers,json:data});
  }
  return route.abort();
 });
 return ()=>{expect(productionRequests).toEqual([]);expect(errors).toEqual([]);};
}
test.use({viewport:{width:390,height:844},serviceWorkers:'block',locale:'ro-RO'});
test('public catalogue, language and theme (mobile)',async({page})=>{
 const verify=await setup(page);
 await page.goto(origin+'/');
 await expect(page.locator('#gallery')).toContainText(business.name);
 await page.locator('#language').click();
 await page.locator('[data-language="en"]').click();
 await expect(page.locator('html')).toHaveAttribute('lang','en');
 await expect(page.locator('#gallery')).toContainText(business.name);
 const previous=await page.locator('html').getAttribute('data-theme');
 await page.locator('#theme').click();
 await expect(page.locator('html')).not.toHaveAttribute('data-theme',previous);
 verify();
});
test('paused homepage hides navigation and footer',async({page})=>{
 const verify=await setup(page,{paused:true});
 await page.goto(origin+'/');
 await expect(page.locator('#app')).toContainText('În curând');
 await expect(page.locator('#nav')).toBeEmpty();
 await expect(page.locator('#footer')).toBeEmpty();
 verify();
});
test('brochure and item deep links, mobile browser back',async({page})=>{
 const verify=await setup(page);
 await page.goto(origin+'/');
 await page.locator('#gallery a[href="/architecture-fixture"]').first().click();
 await expect(page).toHaveURL(origin+'/architecture-fixture');
 await expect(page.locator('#app')).toContainText('Produs de test');
 const itemLink=page.locator('a[href="/architecture-fixture/'+item.id+'"]').first();
 await itemLink.click();
 await expect(page).toHaveURL(origin+'/architecture-fixture/'+item.id);
 await expect(page.locator('#app')).toContainText('Produs de test');
 await page.evaluate(()=>history.back());
 await expect(page).toHaveURL(origin+'/architecture-fixture');
 await expect(page.locator('#app')).toContainText(business.name);
 verify();
});
test('business registration form and consumer sign-in are separated',async({page})=>{
 const verify=await setup(page);
 await page.goto(origin+'/business/cabinet');
 await expect(page.locator('#auth-form input[name="email"]')).toBeVisible();
 await page.locator('[data-action="auth-switch"]').click();
 await expect(page.locator('#auth-form input[name="business_name"]')).toBeVisible();
 await page.goto(origin+'/cabinet');
 await expect(page.locator('#auth-form input[name="email"]')).toBeVisible();
 await expect(page.locator('#auth-form input[name="business_name"]')).toHaveCount(0);
 verify();
});
test('missing brochure renders unavailable state',async({page})=>{
 const verify=await setup(page);
 await page.goto(origin+'/missing-fixture');
 await expect(page.locator('#app')).toContainText('Broșura nu este disponibilă.');
 verify();
});
