import {test,expect} from '@playwright/test';
import {buildApplication} from '../lib/application-assets.mjs';
import {renderPublicPage,injectPublicPage,renderBusinessLanding,renderDiscoveryPage,injectHomePage} from '../lib/public-renderer.mjs';
import {previewConfig} from '../lib/preview-environment.mjs';
const env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'architecture/development',VERCEL_URL:'fixture-preview.vercel.app',BROSURA_TEST_SUPABASE_URL:'https://qynruylnpbfahlswarbe.supabase.co',BROSURA_TEST_SUPABASE_KEY:'sb_publishable_fixture_not_a_real_key'};
const origin='https://'+env.VERCEL_URL, backend=env.BROSURA_TEST_SUPABASE_URL;
const {html,assets}=buildApplication(previewConfig(env));
const business={id:'77000000-0000-4000-8000-000000000011',slug:'architecture-fixture',name:'Architecture Fixture Shop',category_key:'other',city:'Chișinău',published:true,access_status:'active',design:{},contact_details:{},brochure_content:{},description_ro:'Descriere de test',description_en:'Fixture description',slug_aliases:[]};
const item={id:'77000000-0000-4000-8000-000000000021',business_id:business.id,kind:'product',category:'',title_ro:'Produs de test',title_en:'Fixture product',title_ru:'Тестовый товар',price:100,offer_price:80,offer_ends_at:'2099-01-01T00:00:00Z',published:true,moderation_hidden:false,deleted_at:null,sort_position:0,created_at:'2026-01-01T00:00:00Z'};
async function setup(page,{paused=false,homepageAllowed=false,oauth=false,authRequests=[],catalogueRequests=[],discoveryBusinesses=[business],discoveryItems=[item],authenticatedRole=null,authMetadata={},signupAccepted=false,signupBodies=[],interests=['accessories','accounting','agriculture'],interestWrites=[],savedSelections=[],sessionRequests=[],ownerWorkspace=null,adminCatalogue=null}={}){
 const productionRequests=[];const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.context().route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(['brosura.md','business.brosura.md','brosuramd.vercel.app','eyzcrtrnpngixcpdvzlg.supabase.co'].includes(url.hostname)){productionRequests.push(url.hostname);return route.abort();}
  if(url.origin===origin){
   if(ownerWorkspace&&url.pathname==='/api/media'&&url.search==='?session=1')return route.fulfill({json:{ok:true}});
   if(assets[url.pathname])return route.fulfill({contentType:assets[url.pathname].contentType,body:assets[url.pathname].body});
   if(url.pathname==='/api/homepage-preview')return route.fulfill({json:{paused,allowed:homepageAllowed}});
   if(url.pathname==='/api/public-page'&&url.searchParams.get('mode')==='data'){catalogueRequests.push(url.href);const slug=url.searchParams.get('route'),b=discoveryBusinesses.find(x=>((x.custom_slug||x.slug)===slug||x.slug===slug||x.slug_aliases?.includes(slug))&&x.published&&x.access_status==='active');return route.fulfill({status:b?200:404,json:{businesses:b?[b]:[],items:b?discoveryItems.filter(i=>i.business_id===b.id&&i.published&&!i.moderation_hidden&&!i.deleted_at):[]}})}
   if(req.isNavigationRequest())return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
   return route.abort();
  }
  if(url.origin===backend){
   const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET, POST, PATCH, DELETE, OPTIONS'};
   if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
   if(ownerWorkspace&&url.pathname.includes('/storage/v1/object/brochure-images/')&&req.method()==='POST')return route.fulfill({headers,json:{}});
   if(url.pathname.endsWith('/recover')){authRequests.push(url.href);return route.fulfill({headers,json:{}})}
   if(url.pathname.endsWith('/auth/v1/user')&&req.method()==='PUT'){sessionRequests.push('password-update:'+req.headers()['authorization']);return route.fulfill({headers,json:{id:'77000000-0000-4000-8000-000000000099',email:'fixture@example.invalid'}})}
   if(url.pathname.endsWith('/authorize')){authRequests.push(url.href);return route.fulfill({status:200,headers,contentType:'text/plain',body:'Mocked OAuth endpoint'});}
   if(url.pathname.endsWith('/signup')&&signupAccepted){authRequests.push(url.href);signupBodies.push(req.postDataJSON());return route.fulfill({headers,json:{user:{id:'77000000-0000-4000-8000-000000000098'}}})}
   if(url.pathname.endsWith('/token')){authRequests.push(url.href);if(authenticatedRole){const user={id:'77000000-0000-4000-8000-000000000099',email:'fixture@example.invalid',user_metadata:authMetadata};return route.fulfill({status:200,headers,json:{access_token:'mock-fixture-session-not-a-real-token',refresh_token:'mock-fixture-refresh',expires_in:3600,user}})}return route.fulfill({status:400,headers,json:{error_code:'invalid_credentials',msg:'Invalid login credentials'}});}
   if(authenticatedRole&&url.pathname.endsWith('/auth/v1/user'))return route.fulfill({headers,json:{id:'77000000-0000-4000-8000-000000000099',email:'fixture@example.invalid',user_metadata:authMetadata}});
   if(authenticatedRole&&url.pathname.endsWith('/logout')){sessionRequests.push('logout');return route.fulfill({status:204,headers,body:''})}
   if(url.pathname.endsWith('/rpc/admin_mfa_status'))return route.fulfill({headers,json:{is_admin:authenticatedRole==='admin',required:false,elevated:false,activated:false,factors:[]}});
   if(url.pathname.endsWith('/rpc/is_brochure_admin')){sessionRequests.push('admin-role');return route.fulfill({headers,json:authenticatedRole==='admin'})}
   if(url.pathname.endsWith('/rpc/get_visitor_interests'))return route.fulfill({headers,json:interests});
   if(url.pathname.endsWith('/rpc/save_visitor_interests')){const {p_keys}=req.postDataJSON();interestWrites.push(p_keys);return route.fulfill({headers,json:p_keys})}
   if(url.pathname.endsWith('/saved_selections')){sessionRequests.push('selections:'+req.method());return route.fulfill({headers,json:savedSelections})}
   if(ownerWorkspace&&url.pathname.endsWith('/rpc/brosura_quick_packages_v1')){
    const {p_business_id,p_item_id,p_packages}=req.postDataJSON();
    const row=ownerWorkspace.items.find(i=>i.business_id===p_business_id&&i.id===p_item_id);
    ownerWorkspace.actions.push('quick-packages');
    row.packages=p_packages;
    return route.fulfill({headers,json:{id:row.id,live:true}});
   }
   if(ownerWorkspace&&url.pathname.endsWith('/rpc/brosura_workspace_v1')){
    const {p_action,p_data}=req.postDataJSON();ownerWorkspace.actions.push(p_action);
    if(p_action==='get'&&ownerWorkspace.readGate)await ownerWorkspace.readGate;
    if(p_action==='get')return route.fulfill({headers,json:{business:{...ownerWorkspace.business,...ownerWorkspace.pending},items:ownerWorkspace.items.map(row=>({...row,...ownerWorkspace.itemPatches?.[row.id]})),published_slug:ownerWorkspace.business.slug,pending:Object.keys(ownerWorkspace.pending).length>0||Object.keys(ownerWorkspace.itemPatches||{}).length>0}});
    if(p_action==='business'){Object.assign(ownerWorkspace.pending,p_data);return route.fulfill({headers,json:{...ownerWorkspace.business,...ownerWorkspace.pending}})}
    if(p_action==='new_item'){
     if(ownerWorkspace.failCreate)return route.fulfill({status:403,headers,json:{code:'42501'}});
     const row={...item,...p_data.patch,id:'77000000-0000-4000-8000-'+String(100+ownerWorkspace.items.length).padStart(12,'0')};
     ownerWorkspace.items.push(row);
     return route.fulfill({headers,json:row});
    }
    if(p_action==='item'){
     const row=ownerWorkspace.items.find(x=>x.id===p_data.id);
     if(!row)return route.fulfill({status:404,headers,json:{code:'42501'}});
     ownerWorkspace.itemPatches??={};ownerWorkspace.itemPatches[row.id]={...ownerWorkspace.itemPatches[row.id],...p_data.patch};
     return route.fulfill({headers,json:{...row,...ownerWorkspace.itemPatches[row.id]}});
    }
    if(p_action==='publish'){if(ownerWorkspace.failPublish)return route.fulfill({status:403,headers,json:{code:'42501'}});Object.assign(ownerWorkspace.business,ownerWorkspace.pending,{published:true,design:p_data.design});for(const row of ownerWorkspace.items)Object.assign(row,ownerWorkspace.itemPatches?.[row.id]);ownerWorkspace.pending={};ownerWorkspace.itemPatches={};return route.fulfill({headers,json:{published:true,slug:ownerWorkspace.business.slug,skipped:0}})}
    return route.fulfill({status:400,headers,json:{message:'Unexpected workspace action'}});
   }
   if(ownerWorkspace&&url.pathname.endsWith('/brosura_workspace_drafts'))return route.fulfill({headers,json:[{business_patch:ownerWorkspace.pending,item_patches:ownerWorkspace.itemPatches||{}}]});
   if(ownerWorkspace&&url.pathname.endsWith('/brochure_design_drafts')){
    if(req.method()==='POST'){ownerWorkspace.design=req.postDataJSON().design;ownerWorkspace.actions.push('design-save')}
    return route.fulfill({headers,json:ownerWorkspace.design?[{design:ownerWorkspace.design}]:[]});
   }
   if(ownerWorkspace&&url.pathname.endsWith('/rpc/business_billing'))return route.fulfill({headers,json:{effective_plan:ownerWorkspace.plan||'standard',can_campaign:ownerWorkspace.plan==='plus',can_push:true,access_status:'active'}});
   if(ownerWorkspace&&url.pathname.endsWith('/rpc/business_notice'))return route.fulfill({headers,json:{enabled:true,brochure_published:true,business_campaigns_enabled:true,testing_mode:false,next_available_by_channel:{push:null,web:null,sms:null},web_subscribers:3,push_subscribers:2,campaigns:[]}});
   if(adminCatalogue&&url.pathname.endsWith('/rpc/admin_dashboard'))return route.fulfill({headers,json:{accounts:{},businesses:{},items:{},traffic:{},campaign_totals:{},recent_audit:[],business_rank:[]}});
   if(adminCatalogue&&url.pathname.endsWith('/rpc/brosura_admin_catalog'))return route.fulfill({headers,json:{businesses:adminCatalogue,total:adminCatalogue.length,totals:{businesses:adminCatalogue.length},sms_price_bani:0}});
   if(url.pathname.endsWith('/rpc/admin_dashboard'))return route.fulfill({status:503,headers,json:{message:'Synthetic admin data unavailable'}});
   if(url.pathname.endsWith('/rpc/brosura_discovery_page_v2')){
    const body=req.postDataJSON(),all=discoveryBusinesses.filter(b=>body.p_category==='all'||body.p_category===b.category_key);
    const filtered=all.filter(b=>body.p_words.every(w=>[b.name,b.description_ro,b.description_en,...discoveryItems.filter(i=>i.business_id===b.id).flatMap(i=>[i.title_ro,i.title_en])].join(' ').toLowerCase().includes(w))).sort((a,b)=>a.id.localeCompare(b.id));
    const remaining=filtered.filter(b=>!body.p_after||b.id>body.p_after),data=remaining.slice(0,body.p_limit);
    catalogueRequests.push(url.href);return route.fulfill({status:200,headers,json:{total:filtered.length,categories:[...new Set(discoveryBusinesses.map(b=>b.category_key))],businesses:data,has_more:remaining.length>data.length}});
   }
   let data=url.pathname.endsWith('/businesses')?discoveryBusinesses:url.pathname.endsWith('/items')?discoveryItems:url.pathname.endsWith('/settings')?{external:{google:oauth,facebook:oauth}}:[];
   if(url.pathname.endsWith('/businesses')||url.pathname.endsWith('/items'))catalogueRequests.push(url.href);
   if(url.pathname.endsWith('/businesses')&&url.searchParams.has('or'))data=data.filter(row=>{const filter=url.searchParams.get('or'),single=filter.match(/slug\.eq\.([a-z0-9-]+)/)?.[1],many=filter.match(/slug\.in\.\(([^)]+)\)/)?.[1].split(',')||[],slugs=new Set(single?[single]:many);return slugs.has(row.slug)||slugs.has(row.custom_slug)||row.slug_aliases?.some(s=>slugs.has(s))});
   if(url.pathname.endsWith('/items')&&url.searchParams.has('business_id')){const v=url.searchParams.get('business_id');data=data.filter(row=>v.startsWith('eq.')?row.business_id===v.slice(3):v.startsWith('in.(')&&v.slice(4,-1).split(',').includes(row.business_id));}
   if(Array.isArray(data)&&url.searchParams.get('id')?.startsWith('gt.'))data=data.filter(row=>row.id>url.searchParams.get('id').slice(3));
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
test('directory introduction uses the approved visual guide and responsive localized layout without changing discovery',async({page},testInfo)=>{
 const verify=await setup(page,{discoveryBusinesses:[business,{...business,id:'77000000-0000-4000-8000-000000000012',slug:'beauty-fixture',name:'Beauty Fixture',category_key:'beauty'}]});
 for(const width of [320,390,768,1440]){
  await page.setViewportSize({width,height:844});
  for(const locale of ['ro','ru','en']){
   await page.goto(origin+'/?lang='+locale);
   const intro=page.locator('.directory-intro');await expect(intro.locator('h1')).toHaveText({ro:'Catalogul afacerilor și serviciilor din Moldova',ru:'Каталог компаний и услуг Молдовы',en:'Moldova’s business and service directory'}[locale]);
   await expect(intro.locator('.directory-intro-step strong')).toHaveText({ro:['Găsește','Salvează','Activează'],ru:['Найдите','Сохраните','Включите'],en:['Find','Save','Enable']}[locale]);
   await expect(intro.locator('.directory-intro-label')).toHaveText({ro:['Produse și servicii','La favorite','Alerte promoționale'],ru:['Товары и услуги','В избранное','Уведомления об акциях'],en:['Products and services','To favourites','Promotional alerts']}[locale]);
   await expect(intro.locator('.directory-intro-caption')).toHaveText({ro:'Vezi prețuri și oferte. Activează notificările și primește alerte gratuite cu reduceri, pachete și promoții la serviciile care te interesează.',ru:'Смотрите цены и предложения. Включите уведомления и бесплатно узнавайте о скидках, пакетах услуг и акциях на интересующие вас услуги.',en:'See prices and offers. Enable notifications and receive free alerts about discounts, packages and promotions on the services that interest you.'}[locale]);
   await expect(intro.locator('.directory-intro-guide')).toHaveCSS('display','grid');
   await expect(intro.locator('.directory-intro-guide')).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
   const boxes=await intro.locator('.directory-intro-step').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect(),i=n.querySelector('.directory-intro-icon').getBoundingClientRect();return {width:r.width,top:r.top,iconY:i.y,iconWidth:i.width,iconHeight:i.height,overflow:n.scrollWidth>n.clientWidth+1}}));
   expect(boxes).toHaveLength(3);expect(boxes.every(b=>Math.abs(b.width-boxes[0].width)<1&&b.top===boxes[0].top&&b.iconY===boxes[0].iconY&&b.iconWidth===21&&b.iconHeight===21&&!b.overflow)).toBe(true);
   await expect(intro.locator('.directory-intro-icon svg.search-glyph')).toHaveCount(1);
   await expect(intro.locator('.directory-intro-icon svg.heart')).toHaveCount(1);
   const notificationIcon=intro.locator('.directory-intro-bell');
   await expect(notificationIcon.locator('svg.bell')).toHaveCount(1);
   const badge=await notificationIcon.evaluate(el=>{const s=getComputedStyle(el,'::after');return {color:s.backgroundColor,width:s.width,height:s.height,position:s.position,content:s.content}});
   expect(badge).toEqual({color:'rgb(197, 46, 56)',width:'7px',height:'7px',position:'absolute',content:'""'});
   await expect(page.locator('#gallery')).toContainText(business.name);
   await expect(page.locator('#home-filters [data-filter="beauty"]')).toBeVisible();
   expect(await intro.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
   const searchBar=intro.locator('.home-search');await expect(searchBar).toHaveCSS('border-top-color','rgb(178, 150, 101)');
   await expect(intro.locator('.directory-intro-caption')).toHaveCSS('color','rgb(85, 70, 59)');
   if(locale==='ro'&&width===390){await page.evaluate(()=>document.documentElement.dataset.theme='dark');await expect(searchBar).toHaveCSS('border-top-color','rgb(155, 128, 86)');await expect(intro.locator('.directory-intro-caption')).toHaveCSS('color','rgb(221, 209, 192)');await testInfo.attach('directory-dark',{body:await intro.screenshot(),contentType:'image/png'});await page.evaluate(()=>document.documentElement.removeAttribute('data-theme'))}
   if(locale==='ro'&&width===390)await testInfo.attach('directory-mobile',{body:await intro.screenshot(),contentType:'image/png'});
   if(locale==='ro'&&width===1440)await testInfo.attach('directory-desktop',{body:await intro.screenshot(),contentType:'image/png'});
  }
 }
 await page.locator('#home-filters [data-filter="beauty"]').click();await expect(page.locator('#gallery')).toContainText('Beauty Fixture');await expect(page.locator('#gallery')).not.toContainText(business.name);
 await page.locator('#home-filters [data-filter="all"]').click();await expect(page.locator('#gallery')).toContainText(business.name);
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
test.describe('server-rendered business offer',()=>{
 test.use({javaScriptEnabled:false,viewport:{width:390,height:844}});
 test('pricing, FAQ and signup link work in the initial page',async({page})=>{
  const verify=await setup(page);
  const serverPage=injectHomePage(html,renderBusinessLanding(previewConfig(env),'ro'));
  await page.route(origin+'/business',route=>route.fulfill({contentType:'text/html; charset=utf-8',body:serverPage}));
  await page.goto(origin+'/business');
  await expect(page.getByRole('heading',{level:1})).toHaveText('Prezintă-ți afacerea în propriul stil.');
  await expect(page.locator('.landing-plan-price strong')).toHaveText('99 lei');
  await expect(page.locator('.landing-plan-summary')).toContainText('40 de zile gratuite');
  await expect(page.getByRole('link',{name:'Creează broșura ta'}).first()).toHaveAttribute('href','/business/cabinet');
  await expect(page.locator('.landing-phone-window a[href]')).toHaveCount(0);
  const faq=page.locator('.landing-faq details').filter({hasText:'Ce se întâmplă după cele 40 de zile gratuite?'});
  await faq.locator('summary').click();
  await expect(faq.locator('p')).toContainText('prețul valabil în momentul în care ai activat perioada de probă');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390);
  verify();
 });
});


test('paused directory is accessible only in the permitted preview; business landing stays separate',async({page})=>{
 const verify=await setup(page,{paused:true,homepageAllowed:true});await page.goto(origin+'/');await expect(page.locator('#gallery')).toBeVisible();await expect(page.locator('.business-landing')).toHaveCount(0);
 await page.goto(origin+'/business');await expect(page.locator('.business-landing')).toBeVisible();await expect(page.locator('#gallery')).toHaveCount(0);verify();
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
 await expect(page.locator('#auth-form input[name="business_name"]')).toBeVisible();
 await page.locator('[data-action="auth-switch"]').click();
 await expect(page.locator('#auth-form input[name="business_name"]')).toHaveCount(0);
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

test('mocked sign-in failure remains on isolated backend',async({page})=>{
 const authRequests=[];const verify=await setup(page,{authRequests});
 await page.goto(origin+'/cabinet');
 await page.locator('[data-action="auth-switch"]').click();
 await page.locator('#auth-form input[name="email"]').fill('fixture@example.invalid');
 await page.locator('#auth-form input[name="password"]').fill('SyntheticTestOnly123!');
 await page.locator('#auth-form button').click();
 await expect(page.getByRole('alertdialog')).toContainText('Email sau parolă incorectă');
 expect(authRequests).toEqual([backend+'/auth/v1/token?grant_type=password']);
 verify();
});
for(const [route,callback] of [['/cabinet','/login'],['/business/cabinet','/business/cabinet'],['/admin','/admin']]){
 test('OAuth callback remains in preview: '+route,async({page})=>{
  const authRequests=[];const verify=await setup(page,{oauth:true,authRequests});
  await page.goto(origin+route);
  const button=page.locator('[data-action="oauth"][data-key="google"]');
  await expect(button).toBeEnabled();
  await button.click();
  await expect.poll(()=>authRequests.length).toBe(1);
  const requested=new URL(authRequests[0]);
  expect(requested.origin).toBe(backend);
  expect(requested.searchParams.get('redirect_to')).toBe(origin+callback);
  verify();
 });
}
for(const [name,width,height] of [['mobile',390,844],['desktop',1440,900]]){
 test('responsive visual baseline '+name,async({page},testInfo)=>{
  await page.setViewportSize({width,height});
  const verify=await setup(page);
  for(const [label,route] of [['catalogue','/'],['brochure','/architecture-fixture'],['item','/architecture-fixture/'+item.id],['consumer-login','/cabinet'],['business-login','/business/cabinet']]){
   await page.goto(origin+route);
   await expect(page.locator('#app')).toBeVisible();
   if(label==='catalogue')await expect(page.locator('#gallery')).toContainText(business.name);
   else if(label==='brochure')await expect(page.locator('#app')).toContainText(business.name);
   else if(label==='item')await expect(page.locator('#app')).toContainText('Produs de test');
   else await expect(page.locator('#auth-form')).toBeVisible();
   await page.evaluate(()=>document.fonts.ready);
   const dimensions=await page.evaluate(()=>({viewport:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));
   expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.viewport+2);
   await testInfo.attach(name+'-'+label,{body:await page.screenshot({animations:'disabled',fullPage:true}),contentType:'image/png'});
  }
  verify();
 });
}
test('mocked mobile CPU laboratory baseline (not field Core Web Vitals)',async({page},testInfo)=>{
 const verify=await setup(page);
 const cdp=await page.context().newCDPSession(page);
 await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
 await page.addInitScript(()=>{
  window.lab={lcp:null,cls:0};
  try{new PerformanceObserver(l=>{for(const e of l.getEntries())window.lab.lcp=e.startTime}).observe({type:'largest-contentful-paint',buffered:true})}catch{}
  try{new PerformanceObserver(l=>{for(const e of l.getEntries())if(!e.hadRecentInput)window.lab.cls+=e.value}).observe({type:'layout-shift',buffered:true})}catch{}
 });
 await page.goto(origin+'/');
 await expect(page.locator('#gallery')).toContainText(business.name);
 await page.waitForTimeout(1000);
 const metrics=await page.evaluate(()=>({ ...window.lab,domContentLoaded:performance.getEntriesByType('navigation')[0]?.domContentLoadedEventEnd,viewport:innerWidth}));
 expect(metrics.viewport).toBe(390);
 expect(metrics.domContentLoaded).toBeGreaterThan(0);
 console.log('MOCKED_MOBILE_LAB',JSON.stringify(metrics));
 await testInfo.attach('mocked-mobile-lab.json',{body:JSON.stringify(metrics,null,2),contentType:'application/json'});
 verify();
});

test('direct brochure loads only its own products, then discovery loads a server page',async({page})=>{
 const catalogueRequests=[];const verify=await setup(page,{catalogueRequests});
 await page.goto(origin+'/architecture-fixture');
 await expect(page.locator('#app')).toContainText('Produs de test');
 const first=catalogueRequests.map(s=>new URL(s));
 expect(first.some(u=>u.pathname==='/api/public-page'&&u.searchParams.get('route')===business.slug&&u.searchParams.get('mode')==='data')).toBe(true);
 expect(first.some(u=>u.pathname.endsWith('/businesses')||u.pathname.endsWith('/items'))).toBe(false);
 await page.evaluate(()=>go('/'));
 await expect(page.locator('#gallery')).toContainText(business.name);
 await expect.poll(()=>catalogueRequests.some(s=>new URL(s).pathname.endsWith('/rpc/brosura_discovery_page_v2'))).toBe(true);
 verify();
});
test('unknown direct brochure does not request unrelated products',async({page})=>{
 const catalogueRequests=[];const verify=await setup(page,{catalogueRequests});
 await page.goto(origin+'/unknown-fixture');
 await expect(page.locator('#app')).toContainText('Broșura nu este disponibilă.');
 expect(catalogueRequests.some(s=>new URL(s).pathname.endsWith('/items'))).toBe(false);
 verify();
});

test('discovery search is server scoped and clears without losing brochure card',async({page})=>{
 const catalogueRequests=[];const verify=await setup(page,{catalogueRequests});
 await page.goto(origin+'/');
 await expect(page.locator('#gallery')).toContainText(business.name);
 const listing=()=>page.locator('head script[type="application/ld+json"]').evaluateAll(nodes=>nodes.flatMap(el=>{
  const list=JSON.parse(el.textContent)['@graph'].find(node=>node['@type']==='ItemList');
  return (list?.itemListElement||[]).map(entry=>entry.item['@id']);
 }));
 const businessId=origin+'/#business-'+business.id;
 await expect.poll(listing).toEqual([businessId]);
 const initial=catalogueRequests.length;
 await page.locator('#search').fill('missingterm');
 await expect(page.locator('#gallery')).toContainText('Nu am găsit broșuri.');
 await expect.poll(listing).toEqual([]);
 await page.locator('[data-action="home-search-clear"]').click();
 await expect(page.locator('#gallery')).toContainText(business.name);
 await expect.poll(listing).toEqual([businessId]);
 expect(catalogueRequests.length).toBeGreaterThan(initial);
 expect(catalogueRequests.filter(s=>new URL(s).pathname.endsWith('/items')).every(s=>new URL(s).searchParams.get('business_id')?.startsWith('in.('))).toBe(true);
 verify();
});

test('discovery loads additional pages and keeps loaded depth on back navigation',async({page})=>{
 const catalogueRequests=[];const moreBusinesses=Array.from({length:26},(_,i)=>({...business,id:'77000000-0000-4000-8000-'+String(i+100).padStart(12,'0'),slug:'page-fixture-'+i,name:'Page fixture '+i,category_key:i===25?'beauty':'other'}));
 const moreItems=moreBusinesses.map((b,i)=>({...item,id:'77000000-0000-4000-8001-'+String(i+100).padStart(12,'0'),business_id:b.id}));
 const verify=await setup(page,{catalogueRequests,discoveryBusinesses:moreBusinesses,discoveryItems:moreItems});
 await page.goto(origin+'/');
 await expect(page.locator('.brochure-discovery-grid .brochure-card')).toHaveCount(24);
 await expect(page.locator('.gallery-title .count')).toContainText('26');
 await expect(page.getByRole('link',{name:'Mai multe broșuri'})).toHaveAttribute('href','/director/brosuri?page=2');
 await page.locator('[data-action="discovery-more"]').click();
 await expect(page).toHaveURL(origin+'/');
 await expect(page.locator('.brochure-discovery-grid .brochure-card')).toHaveCount(26);
 await expect(page.locator('[data-action="discovery-more"]')).toHaveCount(0);
 await page.locator('.brochure-card').last().locator('a').first().click();
 await expect(page.locator('#app')).toContainText('Page fixture 25');
 await page.evaluate(()=>history.back());
 await expect(page.locator('.brochure-discovery-grid .brochure-card')).toHaveCount(26);
 await page.locator('[data-filter="beauty"]').click();
 await expect(page.locator('.brochure-discovery-grid .brochure-card')).toHaveCount(1);
 await expect(page.locator('.brochure-discovery-grid')).toContainText('Page fixture 25');
 verify();
});

test('SSR brochure content is present before any JavaScript or API request',async({browser})=>{
 const context=await browser.newContext({javaScriptEnabled:false,viewport:{width:390,height:844}});
 try{
  const page=await context.newPage();
  const path='/architecture-fixture',rendered=renderPublicPage(path,[business],[item],previewConfig(env));
  await context.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin===origin&&assets[u.pathname])return route.fulfill({contentType:assets[u.pathname].contentType,body:assets[u.pathname].body});if(u.origin===origin&&u.pathname===path)return route.fulfill({body:injectPublicPage(html,rendered,{path,businesses:[business],items:[item]}),contentType:'text/html; charset=utf-8'});return route.abort()});
  await page.goto(origin+path);
  await expect(page.locator('#app')).toContainText(business.name);
  await expect(page.locator('#app')).toContainText(item.title_ro);
 }finally{await context.close()}
});
test('server rendered public seed hydrates without a duplicate initial catalogue fetch',async({page})=>{
 const catalogueRequests=[];const verify=await setup(page,{catalogueRequests});
 const seeded={...business,links:[['/related-fixture','Related Fixture Shop']]};
 const path='/architecture-fixture',rendered=renderPublicPage(path,[seeded],[item],previewConfig(env));
 await page.route(origin+path,route=>route.fulfill({contentType:'text/html; charset=utf-8',body:injectPublicPage(html,rendered,{path,businesses:[seeded],items:[item]})}));
 await page.goto(origin+path);
 await expect(page.locator('#app')).toContainText(item.title_ro);
 await expect(page.locator('#language')).toBeVisible();
 await expect(page.getByRole('link',{name:'Related Fixture Shop'})).toHaveAttribute('href','/related-fixture');
 await expect(page.locator('#brosura-public-seed')).toHaveCount(0);
 expect(catalogueRequests).toEqual([]);
 await page.locator('#language').click();await page.locator('[data-language="en"]').click();
 await expect(page.locator('#app')).toContainText(item.title_en);
 await expect(page.getByRole('link',{name:'Related Fixture Shop'})).toHaveAttribute('href','/related-fixture?lang=en');
 verify();
});

test('scoped public revalidation removes a suspended brochure, not stale content',async({page})=>{
 const mutable=[{...business}],verify=await setup(page,{discoveryBusinesses:mutable});
 await page.goto(origin+'/architecture-fixture');
 await expect(page.locator('#app')).toContainText(item.title_ro);
 mutable[0].access_status='suspended';
 await page.evaluate(()=>refreshPublicView(true));
 await expect(page.locator('#app')).toContainText('Broșura nu este disponibilă.');
 await expect(page.locator('#app')).not.toContainText(item.title_ro);
 verify();
});

async function mockSignIn(page,route){
 await page.goto(origin+route);
 await expect(page.locator('#auth-form')).toBeVisible();
 if(await page.locator('#auth-form input[name="name"]').count())await page.locator('[data-action="auth-switch"]').click();
 await page.locator('#auth-form input[name="email"]').fill('fixture@example.invalid');
 await page.locator('#auth-form input[name="password"]').fill('SyntheticTestOnly123!');
 await page.locator('#auth-form button').click();
}
test('mocked successful consumer sign-in restores saved favourites',async({page})=>{
 const requests=[],verify=await setup(page,{authenticatedRole:'consumer',savedSelections:[{target_key:business.slug,kind:'favorite'}],sessionRequests:requests});
 await mockSignIn(page,'/cabinet');
 await expect(page.locator('.visitor-cabinet')).toBeVisible();
 await page.locator('.visitor-cabinet-nav a[href="/cabinet/favorites"]').click();
 await expect(page.locator('.cabinet-selection-card')).toContainText(business.name);
 expect(requests).toContain('admin-role');expect(requests).toContain('selections:GET');
 verify();
});
test('mocked ordinary account cannot access administrator workspace',async({page})=>{
 const requests=[],verify=await setup(page,{authenticatedRole:'consumer',sessionRequests:requests});
 await mockSignIn(page,'/admin');
 await expect(page.locator('#app')).toContainText('Acces restricționat');
 await expect(page.locator('.admin-dashboard')).toHaveCount(0);
 expect(requests).toContain('admin-role');
 verify();
});
test('mocked administrator membership opens admin shell even if data service is unavailable',async({page})=>{
 const requests=[],verify=await setup(page,{authenticatedRole:'admin',sessionRequests:requests});
 await mockSignIn(page,'/admin');
 await expect(page.locator('.admin-dashboard')).toBeVisible();
 expect(requests).toContain('admin-role');
 verify();
});

test('owner brochure tabs and explicit publish keep saves private; failed publish never confirms',async({page})=>{
 const ownerWorkspace={business:{...business,published:false},pending:{},items:[item],actions:[],design:null,failPublish:true};
 const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace,discoveryBusinesses:[ownerWorkspace.business],discoveryItems:ownerWorkspace.items});
 await mockSignIn(page,'/business/cabinet');
 await expect(page.locator('#biz-details')).toBeVisible();
 await expect(page.locator('.workspace-main-nav button')).toHaveText(['Broșura mea','Statistici','Audiență','Campanii promoționale']);await expect(page.locator('.workspace-main-nav [data-key="payments"]')).toHaveCount(0);
 await page.locator('#biz-details input[name="name"]').fill('Draft business name');
 await page.locator('#biz-details').getByRole('button',{name:'Salvează',exact:true}).click();
 await expect(page.locator('#biz-details input[name="name"]')).toHaveValue('Draft business name');
 await expect.poll(()=>ownerWorkspace.actions.includes('business')).toBe(true);
 expect(ownerWorkspace.business.name).toBe(business.name);
 expect(ownerWorkspace.business.published).toBe(false);
 for(const tab of ['images','products','sections','social','design','details']){
   await page.locator('.workspace-sub-nav [data-key="'+tab+'"]').click();
   await expect(page.locator('.workspace-action-bar button')).toHaveText(['Previzualizare','Publică']);
 }
 await page.locator('.workspace-action-bar [data-action="biz-publish-workspace"]').click();
 await expect.poll(()=>ownerWorkspace.actions.filter(a=>a==='publish').length).toBe(1);
 await expect(page.locator('#brochure-published-title')).toHaveCount(0);
 expect(ownerWorkspace.business.published).toBe(false);
 ownerWorkspace.failPublish=false;
 await page.locator('.workspace-action-bar [data-action="biz-publish-workspace"]').click();
 await expect(page.locator('#brochure-published-title')).toHaveText('Broșura ta a fost publicată!');
 expect(ownerWorkspace.business.published).toBe(true);
 expect(ownerWorkspace.business.name).toBe('Draft business name');
 await page.locator('#modal-root button[data-action="close"]').click();
 await expect(page.locator('#brochure-published-title')).toHaveCount(0);
 verify();
});
test('business navigation is static and payment entry remains only in products and services',async({page})=>{
 const ownerWorkspace={business:{...business},pending:{},items:[item],actions:[],design:null};const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace,discoveryBusinesses:[ownerWorkspace.business],discoveryItems:ownerWorkspace.items});
 await mockSignIn(page,'/business/cabinet');const main=page.locator('.workspace-main-nav'),sub=page.locator('.workspace-sub-nav');await expect(main.locator('button')).toHaveCount(4);await expect(main.locator('[data-key="payments"]')).toHaveCount(0);await expect(sub.locator('button')).toHaveText(['Profil și contacte','Imagini și logo','Catalog','Editare secțiuni','Rețele sociale','Design']);
 for(const width of [320,390,760,761,1440]){
  await page.setViewportSize({width,height:844});
  const layout=await sub.evaluate(el=>{
   const box=el.getBoundingClientRect(),elements=[...el.querySelectorAll('button')],buttons=elements.map(x=>x.getBoundingClientRect()),rows=[];
   for(const rect of buttons){const row=rows.find(x=>Math.abs(x.top-rect.top)<1);if(row)row.count++;else rows.push({top:rect.top,count:1})}
   return {
    rows:rows.map(x=>x.count),
    overflow:el.scrollWidth>el.clientWidth+1,
    contained:buttons.every(x=>x.left>=box.left-1&&x.right<=box.right+1),
    visible:buttons.every(x=>x.width>0&&x.height>0),
    minFont:Math.min(...elements.map(x=>parseFloat(getComputedStyle(x.querySelector('span')).fontSize)))
   };
  });
  expect(layout.rows,`brochure section rows at ${width}px`).toEqual(width<=760?[3,3]:[6]);
  expect(layout).toMatchObject({overflow:false,contained:true,visible:true});
  expect(layout.minFont).toBeGreaterThanOrEqual(12);
 }
 await sub.locator('[data-key="products"]').click();await expect(page.locator('.catalog-editor-row').first()).toBeVisible();await expect(page.locator('.catalog-editor-row [data-key="payments"]')).toHaveCount(0);verify();
});

test('social links have their own tab and stay private until publish',async({page})=>{
 const previous='https://www.instagram.com/architecturefixture/',next='https://www.instagram.com/newarchitecturefixture/',youtube='https://www.youtube.com/@architecturefixture';
 const ownerWorkspace={business:{...business,contact_details:{socials:{Instagram:previous,YouTube:youtube}},design:{sections:['profile','products','services','social']}},pending:{},items:[item],actions:[],design:null};
 const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace,discoveryBusinesses:[ownerWorkspace.business],discoveryItems:ownerWorkspace.items});
 await mockSignIn(page,'/business/cabinet');
 const sub=page.locator('.workspace-sub-nav'),form=page.locator('#biz-social'),instagram=form.locator('[name="social_Instagram"]');
 await sub.locator('[data-key="sections"]').click();
 await expect(page.getByRole('heading',{name:'Editare secțiuni'})).toBeVisible();
 await expect(form).toHaveCount(0);
 await page.locator('[data-action="biz-section-edit"][data-key="social"]').click();
 await expect(sub.locator('[data-key="social"]')).toHaveAttribute('aria-current','page');
 await expect(page.locator('.workspace-main-nav [data-key="details"]')).toHaveAttribute('aria-current','page');
 await expect(instagram).toHaveValue(previous);
 await instagram.fill(next);
 await form.getByRole('button',{name:'Salvează',exact:true}).click();
 await expect.poll(()=>ownerWorkspace.pending.contact_details?.socials?.Instagram).toBe(next);
 expect(ownerWorkspace.business.contact_details.socials.Instagram).toBe(previous);
 await expect(page.locator('.biz-status')).toContainText('salvate în schiță');
 await sub.locator('[data-key="details"]').click();
 await sub.locator('[data-key="social"]').click();
 await expect(instagram).toHaveValue(next);
 await expect(form.locator('[name="social_YouTube"]')).toHaveValue(youtube);
 await page.locator('.workspace-action-bar [data-action="biz-publish-workspace"]').click();
 await expect(page.locator('#brochure-published-title')).toBeVisible();
 expect(ownerWorkspace.business.contact_details.socials).toMatchObject({Instagram:next,YouTube:youtube});
 verify();
});

for(const published of [true,false])test('business dashboard header groups identity, plan and actions: '+published,async({page})=>{
 const name='Atelier de Ceramică și Design Contemporan din Chișinău',ws={business:{...business,name,published},pending:{},items:[item],actions:[],design:null,plan:'plus'};
 const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace:ws});
 await mockSignIn(page,'/business/cabinet');const card=page.locator('.workspace-heading');
 await expect(card.getByRole('heading',{name,exact:true})).toBeVisible();
 await expect(card.locator('.workspace-publication')).toHaveText(published?'Broșură publicată':'Broșură nepublicată');
 await expect(card.locator('.billing-plan-label strong')).toHaveText('Business Plus');
 const view=card.getByRole('link',{name:'Vezi broșura'});await expect(view).toHaveCount(published?1:0);
 if(published){await expect(view).toHaveAttribute('target','_blank');await expect(view).toHaveAttribute('href',origin+'/architecture-fixture')}
 await expect(card.getByRole('button',{name:'Ieșire'})).toBeVisible();
 for(const width of [320,390,1440]){
  await page.setViewportSize({width,height:850});
  const shape=await card.evaluate(el=>{
   const r=el.getBoundingClientRect(),name=el.querySelector('h1').getBoundingClientRect(),plan=el.querySelector('.billing-plan-label').getBoundingClientRect(),actions=el.querySelector('.biz-head-actions').getBoundingClientRect(),buttons=[...el.querySelector('.biz-head-actions').children].map(n=>n.getBoundingClientRect());
   return {fits:[name,plan,actions,...buttons].every(b=>b.left>=r.left&&b.right<=r.right+1),overlap:name.right>plan.left,stacked:actions.top>=plan.bottom,aligned:buttons.every(b=>Math.abs(b.top-buttons[0].top)<2&&b.height>=40),surface:getComputedStyle(el).borderTopWidth};
  });
  expect(shape).toEqual({fits:true,overlap:false,stacked:width<761,aligned:true,surface:'1px'});
 }
 verify();
});

test('owner template Apply is draft-only, Design sticky preview uses business details',async({page})=>{
 const ownerWorkspace={business:{...business},pending:{},items:[item],actions:[],design:null};
 const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace,discoveryBusinesses:[ownerWorkspace.business],discoveryItems:ownerWorkspace.items});
 await mockSignIn(page,'/business/cabinet');
 await expect(page.locator('#biz-details')).toBeVisible();
 await page.locator('.workspace-sub-nav [data-key="design"]').click();
 await page.locator('.workspace-action-bar [data-action="biz-preview-workspace"]').click();
 await expect(page.locator('.brochure-preview-overlay')).toBeVisible();
 await expect(page.locator('[data-action="template-preview-mode"][data-key="business"]')).toHaveAttribute('aria-pressed','true');
 await page.locator('.preview-close').click();
 await expect(page.locator('.brochure-preview-overlay')).toHaveCount(0);
 await page.locator('.preset-grid [data-action="template-inspect"]').first().click();
 await page.locator('[data-action="template-preview-apply"]').click();
 await expect.poll(()=>ownerWorkspace.actions.includes('design-save')).toBe(true);
 expect(ownerWorkspace.actions).not.toContain('publish');
 expect(ownerWorkspace.business.design).toEqual(business.design);
 verify();
});


test('preview uses unsaved profile and catalogue data without saving, including across tabs',async({page})=>{
 const ownerWorkspace={business:{...business},pending:{},items:[{...item}],actions:[],design:null};
 const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace,discoveryBusinesses:[ownerWorkspace.business],discoveryItems:ownerWorkspace.items});
 await page.setViewportSize({width:320,height:780});
 await mockSignIn(page,'/business/cabinet');
 await page.locator('#biz-details [name="name"]').fill('Unsaved studio');
 await page.locator('.workspace-sub-nav [data-key="products"]').click();
 await page.locator('[data-action="biz-item-edit"]').first().click();
 await page.locator('#biz-item [name="title_ro"]').fill('Unsaved product');
 await page.locator('.workspace-action-bar [data-action="biz-preview-workspace"]').click();
 const preview=page.locator('.brochure-preview-overlay');
 await expect(preview.locator('.brochure-preview-interior')).toContainText('Unsaved studio');
 await expect(preview.locator('.brochure-preview-interior')).toContainText('Unsaved product');
 const top=preview.locator('.brochure-preview-top'),controls=preview.locator('[data-template-preview-controls]');
 await expect(top.locator('button')).toHaveCount(1);
 await expect(top.getByRole('button',{name:'Închide'})).toBeVisible();
 await expect(controls.locator('p')).toHaveCount(0);
 const layout=await controls.locator('button').evaluateAll(els=>els.map(e=>{const r=e.getBoundingClientRect();return {y:Math.round(r.y),x:r.x,right:r.right,h:r.height}}));
 expect(layout).toHaveLength(3);expect(new Set(layout.map(r=>r.y)).size).toBe(1);
 const topBox=await top.boundingBox();expect(layout[0].y).toBeGreaterThanOrEqual(topBox.y+topBox.height);
 expect(layout.every(r=>r.x>=0&&r.right<=320&&r.h>=32&&r.h<=36)).toBe(true);
 await preview.locator('[data-action="template-preview-mode"][data-key="template"]').click();
 await expect(preview.locator('.brochure-preview-interior')).not.toContainText('Unsaved studio');
 await preview.locator('[data-action="template-preview-mode"][data-key="business"]').click();
 await expect(preview.locator('.brochure-preview-interior')).toContainText('Unsaved product');
 await page.goBack();await expect(preview.locator('[data-action="template-preview-mode"][data-key="template"]')).toHaveAttribute('aria-pressed','true');
 await preview.locator('.preview-close').click();
 await expect(page.locator('#biz-item [name="title_ro"]')).toHaveValue('Unsaved product');
 await page.locator('.workspace-sub-nav [data-key="details"]').click();
 await expect(page.locator('#biz-details [name="name"]')).toHaveValue('Unsaved studio');
 expect(ownerWorkspace.pending).toEqual({});expect(ownerWorkspace.business.name).toBe(business.name);
 expect(ownerWorkspace.actions.filter(a=>['business','item','item_create','publish','design-save'].includes(a))).toEqual([]);
 await page.locator('.workspace-signout').click();
 await expect(page.locator('[data-workspace-exit-unsaved]')).toContainText('Unsaved product');
 await page.locator('[data-workspace-exit="leave"]').click();
 await expect(page).toHaveURL(origin+'/business');
 expect(ownerWorkspace.business.name).toBe(business.name);expect(ownerWorkspace.items[0].title_ro).toBe(item.title_ro);
 verify();
});

for(const width of [320,1440])test('publishing from template preview uses the dashboard success popup at '+width+'px',async({page})=>{
 const ownerWorkspace={business:{...business},pending:{},items:[{...item}],actions:[],design:null};
 const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace,discoveryBusinesses:[ownerWorkspace.business],discoveryItems:ownerWorkspace.items});
 await page.setViewportSize({width,height:900});await mockSignIn(page,'/business/cabinet');
 await page.locator('#biz-details [name="name"]').fill('Studio published from preview');
 await page.locator('.workspace-sub-nav [data-key="products"]').click();
 await page.locator('[data-action="biz-item-edit"]').first().click();
 await page.locator('#biz-item [name="title_ro"]').fill('Product published from preview');
 await page.locator('.workspace-sub-nav [data-key="design"]').click();
 await page.locator('[data-action="design-side"][data-key="inside"]').click();
 await page.locator('[data-action="template-inspect"][data-key="inside:lightwell"]').last().click();
 const preview=page.locator('.brochure-preview-overlay');
 await expect(preview.locator('[data-action="template-preview-mode"][data-key="template"]')).toHaveAttribute('aria-pressed','true');
 expect(ownerWorkspace.pending).toEqual({});
 await preview.locator('[data-action="template-preview-mode"][data-key="business"]').click();
 await preview.locator('[data-action="template-preview-mode"][data-key="template"]').click();
 await preview.getByRole('button',{name:'Publică',exact:true}).click();
 const confirmation=page.getByRole('dialog',{name:'Broșura ta a fost publicată!'});
 await expect(confirmation).toBeVisible();
 expect(await page.evaluate(()=>Boolean(history.state?.brosuraPreview))).toBe(false);
 const previewPopup=await confirmation.evaluate(el=>el.outerHTML);
 await expect(preview).toHaveCount(0);
 expect(ownerWorkspace.actions.filter(a=>a==='publish')).toHaveLength(1);
 expect(ownerWorkspace.business).toMatchObject({name:'Studio published from preview',design:{inside:'lightwell'}});
 expect(ownerWorkspace.items[0].title_ro).toBe('Product published from preview');
 await confirmation.getByRole('button',{name:'OK'}).click();await expect(page.locator('.workspace-heading h1')).toContainText('Studio published from preview');
 await page.locator('.workspace-action-bar').getByRole('button',{name:'Publică',exact:true}).click();
 await expect(confirmation).toBeVisible();
 expect(await confirmation.evaluate(el=>el.outerHTML)).toBe(previewPopup);
 verify();
});

for(const inside of ['lightwell','poster','kinetic-studio','categoryindex'])test('checkout appears only after opening product or service details: '+inside,async({page})=>{
 const fixture={...business,design:{inside}},link='https://shop.example.invalid/checkout',rows=[{...item,destination_url:link},{...item,id:'77000000-0000-4000-8000-000000000022',kind:'service',destination_url:link}];
 const verify=await setup(page,{discoveryBusinesses:[fixture],discoveryItems:rows});
 await page.setViewportSize({width:320,height:780});await page.goto(origin+'/architecture-fixture');
 const checkout=page.locator('a.item-payment-button');
 for(const [index,row] of rows.entries()){
  await expect(checkout).toHaveCount(0);
  await expect(page.locator('.item-details-link')).toHaveCount(2);
  await page.locator('.item-details-link').nth(index).click();
  await expect(page).toHaveURL(origin+'/architecture-fixture/'+row.id);
  await expect(checkout).toHaveAttribute('href',link);
  await expect(checkout).toHaveText(row.kind==='service'?/Plătește/:/Cumpără/);
  await page.goBack();await expect(page).toHaveURL(origin+'/architecture-fixture');
 }
 verify();
});

test('exit warning distinguishes unsaved and saved drafts; failed publication stays in workspace',async({page})=>{
 const ownerWorkspace={business:{...business},pending:{},items:[item],actions:[],design:null,failPublish:true};
 const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace,discoveryBusinesses:[ownerWorkspace.business],discoveryItems:ownerWorkspace.items});
 await mockSignIn(page,'/business/cabinet');
 await expect(page.locator('#biz-details')).toBeVisible();
 await page.locator('#biz-details input[name="name"]').fill('Unpublished exit test');
 await page.locator('.workspace-signout').click();
 await expect(page.locator('#workspace-exit-title')).toBeVisible();
 await expect(page.locator('#modal-root')).toContainText('Ai modificări nesalvate');
 await page.locator('[data-workspace-exit="stay"]').click();
 await expect(page.locator('#biz-details input[name="name"]')).toHaveValue('Unpublished exit test');
 await page.locator('#biz-details').getByRole('button',{name:'Salvează',exact:true}).click();
 await expect.poll(()=>ownerWorkspace.pending.name).toBe('Unpublished exit test');
 await page.locator('.workspace-signout').click();
 await expect(page.locator('#modal-root')).toContainText('Salvate în schiță');
 await page.locator('[data-workspace-exit="publish"]').click();
 await expect.poll(()=>ownerWorkspace.actions.filter(a=>a==='publish').length).toBe(1);
 await expect(page.locator('#brochure-published-title')).toHaveCount(0);
 await expect(page).toHaveURL(origin+'/business/cabinet');
 ownerWorkspace.failPublish=false;
 await page.locator('.workspace-signout').click();
 await page.locator('[data-workspace-exit="publish"]').click();
 await expect(page.locator('#brochure-published-title')).toBeVisible();
 expect(ownerWorkspace.business.name).toBe('Unpublished exit test');
 await page.locator('#modal-root [data-action="close"]').click();
 await expect(page).toHaveURL(origin+'/business');
 verify();
});
test('leaving without publishing keeps the saved draft and does not publish',async({page})=>{
 const ownerWorkspace={business:{...business},pending:{name:'Saved pending name'},items:[item],actions:[],design:null};
 const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace,discoveryBusinesses:[ownerWorkspace.business],discoveryItems:ownerWorkspace.items});
 await mockSignIn(page,'/business/cabinet');
 await expect(page.locator('#biz-details input[name="name"]')).toHaveValue('Saved pending name');
 await page.locator('.workspace-signout').click();
 await expect(page.locator('[data-workspace-exit-changes]')).toContainText('Saved pending name');
 await expect(page.locator('[data-workspace-exit="leave"]')).toHaveText('Ieși oricum');
 const buttons=await page.locator('.workspace-exit-actions button').evaluateAll(els=>els.map(e=>({top:e.getBoundingClientRect().top,height:e.getBoundingClientRect().height})));expect(new Set(buttons.map(b=>b.top)).size).toBe(1);expect(new Set(buttons.map(b=>b.height)).size).toBe(1);
 await page.locator('[data-workspace-exit="leave"]').click();
 await expect(page).toHaveURL(origin+'/business');
 expect(ownerWorkspace.business.name).toBe(business.name);
 expect(ownerWorkspace.pending.name).toBe('Saved pending name');
 expect(ownerWorkspace.actions).not.toContain('publish');
 verify();
});
test('homepage card opens the current personalised brochure URL',async({page})=>{
 const renamed={...business,custom_slug:'architecture-renamed'};
 const requests=[];
 const verify=await setup(page,{discoveryBusinesses:[renamed],catalogueRequests:requests});
 await page.goto(origin+'/');
 const cover=page.locator('#gallery .brochure-card-cover a').first();
 await expect(cover).toHaveAttribute('href','/architecture-renamed');
 await expect(cover).toHaveAttribute('data-route','/architecture-renamed');
 await cover.click();
 await expect(page).toHaveURL(origin+'/architecture-renamed');
 await expect(page.locator('#app')).toContainText('Produs de test');
 expect(requests.some(u=>u.includes('mode=data&route=architecture-renamed'))).toBe(true);
 verify();
});

test('all matched brochure templates render published products and services at mobile and desktop widths',async({page},testInfo)=>{
 test.setTimeout(120000);
 const verify=await setup(page);
 await page.goto(origin+'/architecture-fixture');
 await expect(page.locator('#app')).toContainText(item.title_ro);
 const pairs=await page.evaluate(()=>Object.entries(interiorCoverPairs));
 expect(pairs.length).toBeGreaterThan(20);
 const longDescription='Short introduction to this item. '+ 'A detailed explanation of the materials and benefits. '.repeat(4)+'FULL DESCRIPTION END';
 const product={...item,description_ro:longDescription};
 const service={...product,id:'77000000-0000-4000-8000-000000000022',kind:'service',title_ro:'Serviciu de test',title_en:'Fixture service',price:50,offer_price:null,offer_ends_at:null};
 const reports=[];
 for(const [inside,cover] of pairs){
  const b={...business,contact_details:{addressPublic:true,address:'12 Example Street, Chișinău, Moldova'},design:{inside,cover,sections:['profile','products','services']}};
  const r=renderPublicPage('/architecture-fixture',[b],[product,service],previewConfig(env));
  expect(r.found,inside).toBe(true);
  expect(r.html,inside).toContain(item.title_ro);
  expect(r.html,inside).toContain(service.title_ro);
  expect(r.html,inside).not.toContain('FULL DESCRIPTION END');
  expect(r.html,inside).toContain('item-details-link');
  reports.push({inside,cover,htmlBytes:Buffer.byteLength(r.html)});
 }
 // Exercise actual template markup in a browser; no real accounts or network.
 // Visual dimensions only; not a pixel-by-pixel comparison or interactive E2E test.
 for(const width of [320,390,1440]){
  await page.setViewportSize({width,height:844});
  for(const [inside,cover] of pairs){
   const b={...business,contact_details:{addressPublic:true,address:'12 Example Street, Chișinău, Moldova'},design:{inside,cover,sections:['profile','products','services']}};
   const r=renderPublicPage('/architecture-fixture',[b],[product,service],previewConfig(env));
   const dimensions=await page.evaluate(({markup,inside})=>{
    ensureResidenceIndexStyles(inside);
    const app=document.querySelector('#app');app.classList.add('public-brochure-page');app.innerHTML=markup;
    const details=[...app.querySelectorAll('a.item-details-link')].map(a=>({path:a.getAttribute('data-route'),visible:a.getBoundingClientRect().width>0&&a.getBoundingClientRect().height>0&&getComputedStyle(a).visibility==='visible'}));
    if(details.length!==2||details.some(x=>!x.visible))throw Error('Details links missing or hidden: '+inside+' '+JSON.stringify(details));
    const shortcuts=[...app.querySelectorAll('.profile-popup-btn')];const headers=[...app.querySelectorAll('header.sig-hero')];
    const gap=headers.flatMap(h=>{const buttons=[...h.querySelectorAll('.brochure-header-tools button')];return buttons.length&&parseFloat(getComputedStyle(h).borderBottomWidth)>0?[h.getBoundingClientRect().bottom-Math.max(...buttons.map(b=>b.getBoundingClientRect().bottom))]:[]});
    const toolbar=app.querySelector('.brochure-header-tools');const toolButtons=[...toolbar.querySelectorAll('button')],rects=toolButtons.map(b=>b.getBoundingClientRect()),divider=toolbar.querySelector('.brochure-tools-divider').getBoundingClientRect();return {toolbarCount:app.querySelectorAll('.brochure-header-tools').length,actions:toolButtons.map(b=>b.dataset.kind||b.dataset.action),sameRow:rects.every(r=>Math.abs(r.top-rects[0].top)<1),toolWidths:rects.map(r=>r.width),glyphs:toolButtons.map(b=>{const svg=b.querySelector(':scope > .icon'),r=svg.getBoundingClientRect(),p=b.getBoundingClientRect();return {width:r.width,height:r.height,dx:Math.abs(r.left+r.width/2-p.left-p.width/2),dy:Math.abs(r.top+r.height/2-p.top-p.height/2)}}),centerError:(()=>{const r=toolbar.getBoundingClientRect(),p=toolbar.parentElement.getBoundingClientRect(),s=getComputedStyle(toolbar.parentElement);return Math.abs(r.left+r.width/2-(p.left+p.width/2+(parseFloat(s.paddingLeft)-parseFloat(s.paddingRight))/2+(parseFloat(s.borderLeftWidth)-parseFloat(s.borderRightWidth))/2))})(),divider:{width:divider.width,height:divider.height,between:divider.left>=rects[2].right&&divider.right<=rects[3].left,leftGap:divider.left-rects[2].right,rightGap:rects[3].left-divider.right},toolHeight:rects[0].height,viewport:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,shortcuts:shortcuts.map(b=>({kind:b.dataset.kind,label:b.getAttribute('aria-label'),text:b.textContent.trim(),width:b.getBoundingClientRect().width,height:b.getBoundingClientRect().height,radius:parseFloat(getComputedStyle(b).borderTopLeftRadius)})),gap};
   },{markup:r.html,inside});
   if(inside==='the-residence'){
    const geometry=await page.locator('.residence-layout').evaluate(root=>{const a=root.querySelector('.residence-aside').getBoundingClientRect(),b=root.querySelector('.residence-main').getBoundingClientRect();return {sideBySide:b.left>=a.right&&Math.abs(a.top-b.top)<2,stacked:b.top>=a.bottom&&Math.abs(a.left-b.left)<2}});
    expect(width===1440?geometry.sideBySide:geometry.stacked,'Residence reflow '+width).toBe(true);
   }
   if(inside==='the-index')await expect(page.locator('.premium-item-numbered-index .index-number')).toHaveCount(2);
   expect(dimensions.scroll,inside+' at '+width).toBeLessThanOrEqual(dimensions.viewport+2);
   expect(dimensions.shortcuts.map(b=>b.kind),inside).toEqual(['contacts','hours','address']);
   if(["orbit-atelier","the-fold","the-dossier","marquee-studio","quadrant-house","the-letter","capsule-studio"].includes(inside)){
    expect(dimensions.toolbarCount,inside).toBe(1);
    expect(dimensions.actions,inside).toEqual(['contacts','hours','address','favorites','webFollows','alerts','share']);
    const header=page.locator('.premium-hero-'+inside);
    await expect(header).toHaveCount(1);
    const composition={'the-letter':'.letter-envelope .letter-paper','capsule-studio':'.capsule-frame .capsule-lens','quadrant-house':'.quadrant-board .quadrant-seal','orbit-atelier':'.orbit-scene .orbit-disc','the-fold':'.fold-spread .fold-type','the-dossier':'.dossier-file .dossier-identity','marquee-studio':'.marquee-stage .marquee-dock'}[inside];
    await expect(header.locator(composition)).toBeVisible();
    const controls=await header.locator('.brochure-header-tools button').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect(),s=getComputedStyle(n);return {label:n.getAttribute('aria-label')||n.title,w:r.width,h:r.height,visible:s.visibility==='visible',enabled:!n.disabled}}));
    expect(controls.length,inside).toBe(7);
    for(const c of controls){expect(c.label,inside).toBeTruthy();expect(c.enabled,inside).toBe(true);expect(c.visible,inside).toBe(true);expect(c.w,inside).toBeGreaterThanOrEqual(23);expect(c.h,inside).toBeGreaterThanOrEqual(23)}
    if(inside==='the-dossier'){await expect(header.locator('.bespoke-tool-label')).toHaveCount(7);expect(dimensions.sameRow,inside).toBe(false)}
    if(inside==='orbit-atelier'||inside==='marquee-studio')expect(dimensions.sameRow,inside).toBe(false);
    await expect(page.locator('.premium-item-'+inside)).toHaveCount(2);
    continue;
   }
   const bespoke=['atelier-magazine','heritage-arch','nouveau-bento','alabaster-glass'].includes(inside)||(inside==='the-residence'&&width===1440);
   if(bespoke){
    expect(dimensions.toolbarCount,inside).toBe(1);
    expect(dimensions.actions,inside).toEqual(['contacts','hours','address','favorites','webFollows','alerts','share']);
    expect(dimensions.sameRow,inside).toBe(false);
    for(const b of dimensions.shortcuts){expect(b.label,inside).toBeTruthy();expect(b.text,inside).toBe('');expect(b.width,inside).toBeGreaterThanOrEqual(20);expect(b.width,inside).toBeLessThanOrEqual(76);expect(Math.abs(b.height-b.width),inside).toBeLessThan(1)}
    for(const glyph of dimensions.glyphs){expect(glyph.width,inside).toBeCloseTo(18,0);expect(glyph.height,inside).toBeCloseTo(18,0);expect(glyph.dx,inside).toBeLessThan(1);expect(glyph.dy,inside).toBeLessThan(1)}
    const controls=await page.locator('header.sig-hero .brochure-header-tools button').evaluateAll(buttons=>buttons.map(b=>{const r=b.getBoundingClientRect(),p=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {label:b.getAttribute('aria-label')||b.title,enabled:!b.disabled,width:r.width,height:r.height,visible:getComputedStyle(b).visibility==='visible',hit:!!p&&b.contains(p),x:r.x,y:r.y}}));
    expect(controls.length,inside).toBe(7);
    for(const b of controls){expect(b.label,inside).toBeTruthy();expect(b.enabled,inside).toBe(true);expect(b.visible,inside).toBe(true);expect(b.width,inside).toBeGreaterThanOrEqual(20);expect(Math.abs(b.width-b.height),inside).toBeLessThan(1)}
    continue;
   }
   for(const b of dimensions.shortcuts){expect(b.label,inside).toBeTruthy();expect(b.text,inside).toBe('');expect(b.width,inside).toBeGreaterThanOrEqual(20);expect(b.width,inside).toBeLessThanOrEqual(33);expect(Math.abs(b.height-b.width),inside).toBeLessThan(1);expect(b.radius,inside).toBeLessThan(16)}
   expect(dimensions.toolbarCount,inside).toBe(1);expect(dimensions.actions,inside).toEqual(['contacts','hours','address','favorites','webFollows','alerts','share']);expect(dimensions.sameRow,inside).toBe(true);expect(dimensions.divider.between,inside).toBe(true);expect(dimensions.divider.width,inside).toBe(1);expect(Math.abs(dimensions.divider.height-dimensions.toolHeight),inside).toBeLessThan(1);expect(Math.max(...dimensions.toolWidths)-Math.min(...dimensions.toolWidths),inside).toBeLessThan(1);expect(dimensions.centerError,inside+' toolbar centre at '+width).toBeLessThan(2);expect(dimensions.divider.leftGap,inside).toBeGreaterThanOrEqual(7);expect(dimensions.divider.rightGap,inside).toBeGreaterThanOrEqual(7);for(const glyph of dimensions.glyphs){expect(glyph.width,inside).toBeCloseTo(18,0);expect(glyph.height,inside).toBeCloseTo(18,0);expect(glyph.dx,inside).toBeLessThan(1);expect(glyph.dy,inside).toBeLessThan(1)}
   for(const g of dimensions.gap)expect(g,inside+' divider at '+width).toBeGreaterThanOrEqual(10);
  }
 }
 console.log('STAGE11_TEMPLATE_MATRIX',JSON.stringify({pairs:pairs.length,widths:[320,390,1440],reports}));
 await testInfo.attach('stage11-template-matrix.json',{body:JSON.stringify(reports,null,2),contentType:'application/json'});
 verify();
});

test('server rendered discovery hydrates without duplicate first page request and retains links',async({page})=>{
 const {renderDiscoveryPage,injectHomePage}=await import('../lib/public-renderer.mjs');
 const catalogueRequests=[];const verify=await setup(page,{catalogueRequests});
 const data={businesses:[business],items:[item],categories:['other'],total:1,has_more:false};
 const rendered=renderDiscoveryPage(data,previewConfig(env));
 const document=injectHomePage(html,rendered,data).replace('<head>','<head><meta name="brosura-homepage-gate" content="live">');
 await page.route(origin+'/',route=>route.fulfill({body:document,contentType:'text/html; charset=utf-8'}));
 await page.goto(origin+'/');
 await expect(page.locator('#gallery')).toContainText(business.name);
 await expect(page.locator('#brosura-home-seed')).toHaveCount(0);
 expect(catalogueRequests).toEqual([]);
 await page.locator('#gallery a[href="/architecture-fixture"]').first().click();
 await expect(page).toHaveURL(origin+'/architecture-fixture');
 await expect(page.locator('#app')).toContainText(item.title_ro);
 verify();
});

test('anonymous discovery and brochure do not load management bundles',async({page})=>{
 const a=buildApplication(previewConfig(env)),requests=[];
 page.on('request',r=>requests.push(new URL(r.url()).pathname));
 const verify=await setup(page);
 await page.goto(origin+'/');await expect(page.locator('#gallery')).toContainText(business.name);
 await page.locator('#gallery a[href="/architecture-fixture"]').first().click();
 await expect(page.locator('#app')).toContainText(item.title_ro);
 expect(requests).not.toContain(a.chunkPaths.admin);expect(requests).not.toContain(a.chunkPaths.business);
 verify();
});

test('directory search and brochure links stay usable when offer enrichment fails',async({page})=>{
 const verify=await setup(page);
 let failures=0;
 await page.route('**/rest/v1/items?**',async route=>{
  const url=new URL(route.request().url());
  if(url.origin!==backend||!url.searchParams.get('or')?.includes('packages'))return route.fallback();
  failures++;
  await route.fulfill({status:400,headers:{'Access-Control-Allow-Origin':origin},json:{code:'42703'}});
 });
 await page.setViewportSize({width:390,height:844});
 await page.goto(origin+'/?lang=ro');
 await expect(page.getByRole('heading',{level:1})).toHaveText('Catalogul afacerilor și serviciilor din Moldova');
 const browse=page.getByRole('navigation',{name:'Explorează directorul'});
 await expect(browse.getByRole('link',{name:'Toate broșurile'})).toHaveAttribute('href','/director/brosuri');
 await expect(browse.getByRole('link',{name:'Categorii'})).toHaveAttribute('href','/director/categorii');
 await expect(browse.getByRole('link',{name:'Localități'})).toHaveAttribute('href','/director/localitati');
 await expect(page.locator('#gallery a[href="/architecture-fixture"]').first()).toBeVisible();
 const initial=failures;
 await page.getByRole('searchbox',{name:'Caută'}).fill('Architecture');
 await expect.poll(()=>failures).toBeGreaterThan(initial);
 await expect(page.locator('#gallery a[href="/architecture-fixture"]').first()).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390);
 verify();
});


test('localized public navigation synchronizes canonical and clears SEO on private routes',async({page})=>{
 const verify=await setup(page);
 await page.goto(origin+'/');
 await expect(page.locator('#gallery')).toContainText(business.name);
 await page.locator('#language').click();await page.locator('[data-language="en"]').click();
 await expect(page).toHaveURL(origin+'/?lang=en');
 await expect(page.locator('html')).toHaveAttribute('lang','en');
 await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute('href',origin+'/?lang=en');
 await expect(page.locator('head link[hreflang="ru"]')).toHaveAttribute('href',origin+'/?lang=ru');
 await page.locator('#gallery a[href="/architecture-fixture?lang=en"]').first().click();
 await expect(page).toHaveURL(origin+'/architecture-fixture?lang=en');
 await expect(page.locator('#app')).toContainText(business.name);
 await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute('href',/architecture-fixture/);
 await page.locator('a[data-route="/cabinet"]').first().click();
 await expect(page).toHaveURL(origin+'/cabinet');
 await expect(page.locator('head [data-brosura-seo]')).toHaveCount(0);
 verify();
});


test('business landing metadata follows explicit locales and is cleared in the cabinet',async({page})=>{
 const verify=await setup(page);
 await page.goto(origin+'/business?lang=en');
 await expect(page.locator('html')).toHaveAttribute('lang','en');
 await expect(page).toHaveTitle('Create a digital brochure for your business | Broșura.md');
 await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute('href',origin+'/business?lang=en');
 await page.locator('#language').click();
 await page.locator('[data-language="ru"]').click();
 await expect(page).toHaveURL(origin+'/business?lang=ru');
 await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute('href',origin+'/business?lang=ru');
 await expect(page.locator('head meta[property="og:image"]')).toHaveAttribute('content',origin+'/assets/share-business-v1.jpg');
 await page.evaluate(()=>go('/business/cabinet'));
 await expect(page.locator('head [data-brosura-seo]')).toHaveCount(0);
 verify();
});


test('signed-in discovery and cabinet do not download the entire public catalogue',async({page})=>{
 const catalogueRequests=[];const extra=Array.from({length:29},(_,n)=>({...business,id:'77000000-0000-4000-8000-'+String(100+n).padStart(12,'0'),slug:'other-fixture-'+n,name:'Other fixture '+n}));
 const saved=extra[28];const verify=await setup(page,{authenticatedRole:'consumer',savedSelections:[{target_key:saved.slug,kind:'favorite'}],catalogueRequests,discoveryBusinesses:[business,...extra]});
 await mockSignIn(page,'/cabinet');await expect(page.locator('.visitor-cabinet')).toBeVisible();
 await page.locator('.visitor-cabinet-nav a[href="/cabinet/favorites"]').click();await expect(page.locator('.cabinet-selection-card')).toContainText(saved.name);
 expect(catalogueRequests.some(s=>new URL(s).searchParams.get('or')?.includes(saved.slug))).toBe(true);
 await page.evaluate(()=>go('/'));await expect(page.locator('#gallery')).toContainText(business.name);await expect(page.locator('#gallery')).not.toContainText(saved.name);
 await page.locator('#gallery a[href="/architecture-fixture"]').first().click();await expect(page.locator('#app')).toContainText('Produs de test');
 expect(catalogueRequests.some(s=>new URL(s).pathname.endsWith('/rpc/brosura_discovery_page_v2'))).toBe(true);
 expect(catalogueRequests.some(s=>new URL(s).pathname==='/api/public-page')).toBe(true);
 for(const raw of catalogueRequests){const u=new URL(raw);if(u.pathname.endsWith('/businesses'))expect(u.searchParams.has('or')).toBe(true);if(u.pathname.endsWith('/items'))expect(u.searchParams.has('business_id')).toBe(true)}
 verify();
});

test('client retains localized business metadata and truthful LocalBusiness structured data after hydration',async({page})=>{
 const local={
  ...business,category_key:'restaurants',city:'Chișinău',design:{sections:['profile','about','products']},
  contact_details:{addressPublic:true,address:'12 Example Street, Chișinău, Moldova',serviceArea:'Chișinău și suburbii',email:'corrections@example.invalid'},
  brochure_content:{about:{ro:'Servim preparate de sezon, cu ingrediente locale.',en:'We serve seasonal dishes made with local ingredients.'},hours:[{open:true,from:'09:00',to:'18:00'},...Array(6).fill({open:false})]}
 };
 const verify=await setup(page,{discoveryBusinesses:[local]});
 await page.goto(origin+'/architecture-fixture?lang=ro');
 await expect(page.locator('#app')).toContainText(business.name);
 await expect(page).toHaveTitle('Architecture Fixture Shop · Restaurante · Chișinău | Broșura.md');
 await expect(page.locator('head meta[name="description"]')).toHaveAttribute('content',/Servim preparate de sezon/);
 await page.getByText('Informații despre afacere',{exact:true}).click();
 await expect(page.getByText('Chișinău și suburbii',{exact:false})).toBeVisible();
 await expect(page.getByRole('link',{name:'Trimite o corectură afacerii'})).toHaveAttribute('href',/^mailto:corrections@example\.invalid\?subject=/);
 await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute('href',origin+'/architecture-fixture');
 await expect.poll(async()=>page.locator('script[type="application/ld+json"][data-brosura-seo]').evaluateAll((nodes,address)=>nodes.some(n=>JSON.parse(n.textContent)['@graph'].some(e=>e['@type']==='Restaurant'&&e.address?.streetAddress===address&&e.openingHoursSpecification?.some(day=>day.dayOfWeek.endsWith('/Monday')&&day.opens==='09:00'&&day.closes==='18:00'))),local.contact_details.address)).toBe(true);
 await page.locator('#language').click();
 await page.locator('[data-language="en"]').click();
 await expect(page).toHaveTitle('Architecture Fixture Shop · Restaurants · Chișinău | Broșura.md');
 await expect(page.locator('head meta[property="og:description"]')).toHaveAttribute('content',/We serve seasonal dishes/);
 await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute('href',origin+'/architecture-fixture?lang=en');
 const restaurant=await page.locator('head script[type="application/ld+json"]').evaluate(el=>JSON.parse(el.textContent)['@graph'].find(e=>e['@type']==='Restaurant'));
 expect(restaurant.areaServed).toBe('Chișinău și suburbii');
 expect(restaurant['@id']).toBe(origin+'/#business-'+local.id);
 expect(restaurant.openingHoursSpecification[0].opens).toBe('09:00');
 verify();
});


test('public language URLs override saved preferences and update localized metadata after hydration',async({page})=>{
 const names={ro:'Cafea de origine locală',ru:'Кофе местной обжарки',en:'Locally roasted coffee'};
 const descriptions={ro:'Prăjim boabele de cafea în loturi mici.',
  ru:'Мы обжариваем кофейные зёрна небольшими партиями.',
  en:'We roast our coffee beans in small batches.'};
 const brew={...item,title_ro:names.ro,description_ro:descriptions.ro};
 const local={...business,design:{inside:'editorial',sections:['profile','about','products']},brochure_content:{about:{ro:descriptions.ro}},
  translations:[{item:null,path:['brochure_content','about'],values:descriptions},{item:brew.id,path:['title'],values:names},
   {item:brew.id,path:['description'],values:descriptions}]};
 const path=origin+'/architecture-fixture';
 const verify=await setup(page,{discoveryBusinesses:[local],discoveryItems:[brew]});
 await page.addInitScript(()=>{localStorage.setItem('brosura-lang','ru')});
 await page.goto(path);
 await expect(page.locator('html')).toHaveAttribute('lang','ro');
 await expect(page.locator('#app')).toContainText(descriptions.ro);
 await expect(page).toHaveURL(path);
 await page.goto(path+'?lang=en');
 await expect(page.locator('html')).toHaveAttribute('lang','en');
 await expect(page.locator('#app')).toContainText(descriptions.en);
 await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute('href',path+'?lang=en');
 await expect(page.locator('head link[hreflang="ru"]')).toHaveAttribute('href',path+'?lang=ru');
 await page.locator('#language').click();
 await page.locator('[data-language="ru"]').click();
 await expect(page).toHaveURL(path+'?lang=ru');
 await expect(page.locator('#app')).toContainText(descriptions.ru);
 await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute('href',path+'?lang=ru');
 await expect(page.locator('head link[hreflang="en"]')).toHaveAttribute('href',path+'?lang=en');
 await page.goto(path+'?lang=en&lang=ru');
 await expect(page.locator('html')).toHaveAttribute('lang','ro');
 await expect(page.locator('#app')).toContainText(descriptions.ro);
 verify();
});

test('large local video is encoded before upload with progress and playable output',async({page})=>{
 const {execFileSync}=await import('node:child_process');const {mkdtempSync,readFileSync,rmSync}=await import('node:fs');const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const dir=mkdtempSync(join(tmpdir(),'brosura-video-'));try{const path=join(dir,'phone.webm');execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','color=c=blue:s=960x540:r=15','-f','lavfi','-i','sine=frequency=440:sample_rate=48000','-t','1.2','-c:v','libvpx','-deadline','realtime','-b:v','300k','-c:a','libopus','-b:a','32k','-reserve_index_space','25165824','-y',path]);
 const ownerWorkspace={business:{...business},pending:{},items:[item],actions:[],design:null};
 const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace,discoveryBusinesses:[ownerWorkspace.business],discoveryItems:ownerWorkspace.items});
 await mockSignIn(page,'/business/cabinet');await expect(page.locator('#biz-details')).toBeVisible();
 await page.locator('.workspace-sub-nav [data-key="sections"]').click();await expect(page.locator('input[name="videos"]')).toHaveAttribute('accept',/video\/quicktime/);expect(await page.evaluate(()=>loadDeferredChunk('media',true))).toBe(true);await page.locator('input[name="videos"]').setInputFiles(path);
 await page.evaluate(()=>{const button=document.createElement('button');button.id='video-encoding-fixture';button.textContent='Encode test';button.style.cssText='position:fixed;top:40%;left:35%;z-index:2147483647;width:160px;height:50px;background:white;color:black';document.body.append(button);button.addEventListener('click',()=>{window.encodingResult=(async()=>{const audio=startVideoAudio();try{const file=document.querySelector('input[name="videos"]').files[0],phases=[];const blob=await optimizeUploadVideo(file,audio,(phase,pct)=>phases.push([phase,pct]));const v=makeLocalVideo(blob);try{await videoReady(v.video,'loadeddata');return {input:file.size,output:blob.size,type:blob.type,width:v.video.videoWidth,height:v.video.videoHeight,phases,encoded:Array.from(new Uint8Array(await blob.arrayBuffer()))}}finally{v.dispose()}}finally{await audio?.context.close()}})()},{once:true})});
 await page.locator('#video-encoding-fixture').click();
 const result=await page.evaluate(()=>window.encodingResult);
 expect(result.input).toBeGreaterThan(20*1024*1024);expect(result.output).toBeLessThan(2*1024*1024);expect(result.output).toBeGreaterThan(0);expect(['video/mp4','video/webm']).toContain(result.type);expect(result.width).toBe(960);expect(result.height).toBe(540);expect(result.phases.some(p=>p[0]==='compress')).toBeTruthy();expect(result.phases.at(-1)).toEqual(['ready',100]);const {writeFileSync}=await import('node:fs');const audioDir=mkdtempSync(join(tmpdir(),'brosura-video-audio-'));try{const path=join(audioDir,'encoded.'+(result.type==='video/mp4'?'mp4':'webm'));writeFileSync(path,Buffer.from(result.encoded));const audio=execFileSync('ffprobe',['-v','error','-select_streams','a','-show_entries','stream=codec_name','-of','csv=p=0',path],{encoding:'utf8'}).trim();expect(audio.length).toBeGreaterThan(0);const {spawnSync}=await import('node:child_process');const volume=spawnSync('ffmpeg',['-hide_banner','-i',path,'-vn','-af','volumedetect','-f','null','-'],{encoding:'utf8'});expect(volume.status).toBe(0);const peak=Number(volume.stderr.match(/max_volume: (-?[\d.]+) dB/)?.[1]);expect(peak).toBeGreaterThan(-45)}finally{rmSync(audioDir,{recursive:true,force:true})}verify();}finally{rmSync(dir,{recursive:true,force:true})}
});


test('catalog and section row labels scroll; only the explicit handle starts reordering',async({page})=>{
 const ownerWorkspace={business:{...business},pending:{},items:[item],actions:[],design:null};
 const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace,discoveryBusinesses:[ownerWorkspace.business],discoveryItems:ownerWorkspace.items});
 await page.setViewportSize({width:390,height:844});await mockSignIn(page,'/business/cabinet');await expect(page.locator('#biz-details')).toBeVisible();
 for(const [tab,label,handle] of [['products','.catalog-editor-row .biz-item-label','.catalog-editor-row [data-section-drag]'],['sections','.design-section:has([data-section-drag]) > span:first-child','.design-section [data-section-drag]']]){
  await page.locator('.workspace-sub-nav [data-key="'+tab+'"]').click();await expect(page.locator(label).first()).toBeVisible();
  const result=await page.evaluate(({label,handle})=>{const l=document.querySelector(label),h=document.querySelector(handle);const down=el=>el.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true,pointerId:97,pointerType:'touch',isPrimary:true,button:0,clientY:200}));down(l);const ignored=!document.body.classList.contains('section-drag-active');down(h.querySelector('path')||h);const started=document.body.classList.contains('section-drag-active');document.dispatchEvent(new PointerEvent('pointercancel',{bubbles:true,pointerId:97,pointerType:'touch'}));return {ignored,started,labelTouch:getComputedStyle(l).touchAction,handleTouch:getComputedStyle(h).touchAction,cleaned:!document.body.classList.contains('section-drag-active')}},{label,handle});
  expect(result.ignored,tab).toBe(true);expect(result.started,tab).toBe(true);expect(result.labelTouch,tab).not.toBe('none');expect(result.handleTouch,tab).toBe('none');expect(result.cleaned,tab).toBe(true);
 }
 verify();
});


test('real Social Club demo preview has seven equally sized centered glyphs and extra divider spacing',async({page})=>{
 const ownerWorkspace={business:{...business},pending:{},items:[item],actions:[],design:null};
 const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace,discoveryBusinesses:[ownerWorkspace.business],discoveryItems:ownerWorkspace.items});
 await page.setViewportSize({width:390,height:844});await mockSignIn(page,'/business/cabinet');await expect(page.locator('#biz-details')).toBeVisible();await page.locator('.workspace-sub-nav [data-key="design"]').click();
 await page.locator('[data-action="design-side"][data-key="inside"]').click();const preset=page.locator('[data-action="template-inspect"][data-key="inside:social-club"]').first();await preset.click();await expect(page.locator('.brochure-preview-overlay')).toBeVisible();
 const toolbar=page.locator('.brochure-preview-interior .brochure-header-tools');await expect(toolbar).toBeVisible();await expect(toolbar.locator('button')).toHaveCount(7);
 const d=await toolbar.evaluate(el=>{const r=el.getBoundingClientRect(),parent=el.parentElement.getBoundingClientRect(),s=getComputedStyle(el.parentElement),buttons=[...el.querySelectorAll('button')],rects=buttons.map(b=>b.getBoundingClientRect()),line=el.querySelector('.brochure-tools-divider').getBoundingClientRect();return {center:Math.abs(r.left+r.width/2-parent.left-parent.width/2-(parseFloat(s.paddingLeft)-parseFloat(s.paddingRight))/2),glyphs:buttons.map(b=>b.querySelector(':scope > .icon').getBoundingClientRect().width),gap1:line.left-rects[2].right,gap2:rects[3].left-line.right}});
 expect(d.center).toBeLessThan(2);expect(d.gap1).toBeGreaterThanOrEqual(15);expect(d.gap2).toBeGreaterThanOrEqual(15);for(const w of d.glyphs)expect(w).toBeCloseTo(18,0);verify();
});


test('template cards show only names and all interior thumbnails begin at the actual profile',async({page})=>{
 const ownerWorkspace={business:{...business},pending:{},items:[item],actions:[],design:null};
 const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace,discoveryBusinesses:[ownerWorkspace.business],discoveryItems:ownerWorkspace.items});
 await page.setViewportSize({width:390,height:844});await mockSignIn(page,'/business/cabinet');await expect(page.locator('#biz-details')).toBeVisible();await page.locator('.workspace-sub-nav [data-key="design"]').click();await page.locator('[data-action="design-side"][data-key="inside"]').click();
 const result=await page.evaluate(()=>{const root=document.createElement('div');return availableTemplatePresets('inside').map(p=>{root.innerHTML=templateThumbnailHTML('inside',p.id);const stage=root.querySelector('.legacy-preview-stage'),first=p.id==='the-residence'?stage?.querySelector('.residence-layout > .residence-aside > .sig-section-profile'):stage?.querySelector('.signature-interior')?.firstElementChild;return {id:p.id,profile:first?.classList.contains('sig-section-profile')===true,brand:!!first?.querySelector('.sig-brand'),toolbar:!!first?.querySelector('.brochure-header-tools')}})});
 expect(result.length).toBeGreaterThan(50);for(const r of result){expect(r.profile,r.id).toBe(true);expect(r.brand,r.id).toBe(true);expect(r.toolbar,r.id).toBe(true)}
 for(const side of ['inside','cover']){await page.locator('[data-action="design-side"][data-key="'+side+'"]').click();const cards=await page.locator('.preset-grid .preset-choice').evaluateAll(nodes=>nodes.map(n=>({children:[...n.children].map(x=>x.classList.contains('template-thumbnail-slot')?'thumbnail':x.tagName.toLowerCase()),name:n.querySelector(':scope > small')?.textContent.trim()})));expect(cards.length).toBeGreaterThan(40);for(const c of cards){expect(c.children).toEqual(['thumbnail','small']);expect(c.name).toBeTruthy()}}
 verify();
});


test('23 removed templates and their matched covers have no registry entries or renderer selections',async({page})=>{
 const removed=["nordic-linen","atelier-noir","espresso-crumb","medica-pure","estate-arch","maison-couture","gallery-rail","studio-lens","velvet-rose","ritual-house","bloom","linkpage","accordion","searchbook","gazette","alphabet","pages","palazzo","the-canopy","cameo-house","ribbon-studio","aperture-house","the-spine"],removedCovers=["cv-linen-arch","cv-double-hairline","cv-roastery-stamp","cv-clinical-card","cv-arch-strip","cv-maison-couture","cv-gallery-rail","cv-studio-lens","cv-velvet-rose","cv-ritual-house","center-card","logo-first","capsule","cv-searchbook","top-band","cv-alphabet","ribbon","cv-palazzo","cv-the-canopy","cv-cameo-house","cv-ribbon-studio","cv-aperture-house","cv-the-spine"];
 const ownerWorkspace={business:{...business,design:{inside:'nordic-linen',cover:'corner-card'}},pending:{},items:[item],actions:[],design:null};
 const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace,discoveryBusinesses:[ownerWorkspace.business],discoveryItems:ownerWorkspace.items});
 await page.setViewportSize({width:390,height:844});await page.goto(origin+'/business');
 const registry=await page.evaluate(({removed,removedCovers})=>{
  const inside=availableTemplatePresets('inside').map(p=>p.id),covers=availableTemplatePresets('cover').map(p=>p.id);
  return {inside,covers,definitions:designPresets.filter(p=>removed.includes(p.id)).map(p=>p.id),coverDefinitions:coverPresets.filter(p=>removedCovers.includes(p.id)).map(p=>p.id),rendererKeys:Object.keys(agencySpecimens).filter(id=>removed.includes(id)),paired:inside.every((id,i)=>interiorCoverPairs[id]===covers[i]),old:normalizedDesign({inside:'nordic-linen',cover:'corner-card'})};
 },{removed,removedCovers});
 expect(removed.length).toBe(23);expect(registry.inside.length).toBe(63);expect(registry.covers.length).toBe(63);
 expect(registry.definitions).toEqual([]);expect(registry.coverDefinitions).toEqual([]);expect(registry.rendererKeys).toEqual([]);expect(registry.paired).toBe(true);
 expect(registry.old.inside).toBe('ticket');expect(registry.old.cover).toBe('corner-card');
 await page.getByRole('button',{name:'Explorează toate șabloanele'}).click();
 const gallery=page.getByRole('dialog',{name:'Toate șabloanele'});
 expect(await gallery.locator('[data-action="landing-preview"]').evaluateAll(nodes=>nodes.map(n=>n.dataset.key.split(':')[1]))).toEqual(registry.inside);
 await gallery.getByRole('button',{name:'Închide'}).click();
 await page.evaluate(()=>sessionStorage.setItem('brosura-landing-template','nordic-linen'));expect(await page.evaluate(()=>landingTemplatePreference())).toBeNull();
 await mockSignIn(page,'/business/cabinet');await expect(page.locator('#biz-details')).toBeVisible();
 await page.locator('.workspace-sub-nav [data-key="design"]').click();
 await page.locator('[data-action="design-side"][data-key="inside"]').click();
 await expect(page.locator('[data-current-template="true"][data-key="inside:ticket"]')).toHaveCount(1);
 expect(await page.locator('.preset-grid .preset-choice').evaluateAll(nodes=>nodes.map(n=>n.dataset.key.split(':')[1]))).toEqual(registry.inside.filter(id=>id!=='ticket'));
 await page.locator('[data-current-template="true"][data-key="inside:ticket"]').click();
 await expect(page.locator('.brochure-preview-overlay .signature-ticket')).toHaveCount(1);
 await expect(page.locator('.brochure-preview-overlay .sig-brand')).toHaveText(ownerWorkspace.business.name);
 await page.locator('.brochure-preview-overlay .preview-close').click();
 await page.locator('[data-action="design-side"][data-key="cover"]').click();
 expect(await page.locator('.preset-grid .preset-choice').evaluateAll(nodes=>nodes.map(n=>n.dataset.key.split(':')[1]))).toEqual(registry.covers.filter(id=>id!=='corner-card'));
 expect(ownerWorkspace.actions).not.toContain('design-save');expect(ownerWorkspace.actions).not.toContain('publish');
 verify();
});

for(const plan of ['standard','plus'])test('push and checkout links are included; only SMS has the Plus modal: '+plan,async({page})=>{
 const ownerWorkspace={business:{...business},pending:{},items:[item],actions:[],design:null,plan};const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace,discoveryBusinesses:[ownerWorkspace.business],discoveryItems:ownerWorkspace.items});await mockSignIn(page,'/business/cabinet');await expect(page.locator('#biz-details')).toBeVisible();
 await page.locator('.workspace-main-nav [data-key="campaigns"]').click();await expect(page.locator('.campaign-frequency')).toContainText('salva mesajul ca schiță');await expect(page.locator('.campaign-frequency')).not.toContainText('72 de ore');await expect(page.locator('[data-action="biz-notice-new"]')).toBeEnabled();await expect(page.locator('.billing-modal')).toHaveCount(0);
 await page.locator('[data-action="biz-notice-channel"][data-key="sms"]').click();const modal=page.locator('.billing-modal');await expect(modal).toContainText('Business Plus');await expect(modal).toContainText('În curând');await expect(modal).not.toContainText(/furnizor|provider|plăți online|Buton de plată|Cumpără/i);await expect(modal.locator('[data-payment-demo]')).toHaveCount(0);await modal.locator('[data-action="close"]').last().click();
 await page.locator('.workspace-main-nav [data-key="details"]').click();await page.locator('.workspace-sub-nav [data-key="products"]').click();const row=page.locator('.catalog-editor-row').first();await expect(row.locator('.catalog-editor-actions button')).toHaveCount(3);await expect(row.getByRole('button',{name:'Buton de plată'})).toHaveCount(0);
 await page.setViewportSize({width:320,height:740});await row.getByRole('button',{name:'Editează',exact:true}).click();await page.locator('#biz-item').getByRole('switch',{name:'Buton de plată'}).click();await expect(modal).toContainText('Buton de plată');await expect(modal).toContainText('PayPal, maib');await expect(modal).toContainText('redirecționează clientul către pagina ta de plată');await expect(modal).toContainText('nu procesează plăți și nu colectează datele cardului sau alte date de plată');await expect(modal).not.toContainText('În curând');await expect(modal.locator('[data-payment-demo]')).toBeVisible();await expect(modal.locator('[data-payment-demo][href]')).toHaveCount(0);await expect(modal).not.toContainText(/Campanii SMS|abonaților tăi/i);const example=modal.locator('[data-payment-product-example]');await expect(example.locator('.detail .product-photo')).toBeVisible();await expect(example.locator('.detail h1')).toContainText('Vază');await expect(example.locator('.detail .price')).toContainText('1.280 lei');await expect(example.locator('.detail [data-payment-demo]')).toContainText('Cumpără');await expect(example.locator('.item-details-link,.page-actions,a,button,[data-action]')).toHaveCount(0);const fits=await example.evaluate(el=>{const detail=el.querySelector('.detail'),button=detail.querySelector('[data-payment-demo]').getBoundingClientRect(),r=detail.getBoundingClientRect();return button.left>=r.left&&button.right<=r.right&&button.bottom<=r.bottom});expect(fits).toBe(true);await modal.locator('[data-action="close"]').last().click();verify();
});


test('profile and contacts use desktop cards and retain the mobile form flow',async({page})=>{
 const ownerWorkspace={business:{...business},pending:{},items:[item],actions:[],design:null};
 const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace,discoveryBusinesses:[ownerWorkspace.business],discoveryItems:ownerWorkspace.items});
 await page.setViewportSize({width:1440,height:900});await mockSignIn(page,'/business/cabinet');
 const form=page.locator('#biz-details');await expect(form).toBeVisible();
 const geometry=await form.evaluate(f=>{const p=f.querySelector('.details-profile-group').getBoundingClientRect(),c=f.querySelector('.details-contacts-group').getBoundingClientRect();return {aligned:Math.abs(p.top-c.top)<2,sideBySide:c.left>=p.right+12,overflow:f.scrollWidth>f.clientWidth+1}});
 expect(geometry).toEqual({aligned:true,sideBySide:true,overflow:false});
 const matchedContactButtons=()=>form.locator('.details-contacts-group .biz-phone-row').evaluateAll(rows=>rows.map(row=>{const input=row.querySelector('input'),button=row.querySelector('[data-action="biz-phone-remove"]'),a=input.getBoundingClientRect(),b=button.getBoundingClientRect();return {radius:getComputedStyle(button).borderTopLeftRadius===getComputedStyle(input).borderTopLeftRadius,sameHeight:Math.abs(a.height-b.height)<1&&Math.abs(a.top-b.top)<1,usable:b.width>=44&&b.height>=44,contained:b.right<=row.getBoundingClientRect().right+1}}));
 const assertContactButtons=async()=>expect(await matchedContactButtons()).toEqual(Array(3).fill({radius:true,sameHeight:true,usable:true,contained:true}));
 await assertContactButtons();
 await form.locator('[data-action="biz-phone-add"]').click();await expect(form.locator('#biz-phone-list input')).toHaveCount(2);
 await form.locator('#biz-phone-list [data-action="biz-phone-remove"]').last().click();await expect(form.locator('#biz-phone-list input')).toHaveCount(1);
 for(const kind of ['whatsapp','viber']){const list=form.locator('#biz-'+kind+'-list');await form.locator('[data-action="biz-messaging-add"][data-key="'+kind+'"]').click();await expect(list.locator('input')).toHaveCount(2);await list.locator('[data-action="biz-phone-remove"]').last().click();await expect(list.locator('input')).toHaveCount(1);}
 await page.setViewportSize({width:390,height:844});
 await assertContactButtons();
 await expect(form.locator('.details-desktop-heading')).toBeHidden();
 expect(await form.locator('.details-profile-group').evaluate(e=>getComputedStyle(e).display)).toBe('contents');
 expect(await form.locator('.details-contacts-group').evaluate(e=>getComputedStyle(e).display)).toBe('contents');
 const mobile=await form.evaluate(f=>{const p=f.querySelector('[name="name"]').getBoundingClientRect(),c=f.querySelector('#biz-phone-list input').getBoundingClientRect();return {stacked:c.top>p.bottom,overflow:f.scrollWidth>f.clientWidth+1}});
 expect(mobile).toEqual({stacked:true,overflow:false});await expect(form.getByRole('button',{name:'Salvează',exact:true})).toBeVisible();verify();
});

test('retained sculptural template headers retain their own photo geometry and actions in real demo rendering',async({page},testInfo)=>{
 test.setTimeout(90000);
 const ownerWorkspace={business:{...business},pending:{},items:[item],actions:[],design:null};
 const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace,discoveryBusinesses:[ownerWorkspace.business],discoveryItems:ownerWorkspace.items});
 await mockSignIn(page,'/business/cabinet');await expect(page.locator('#biz-details')).toBeVisible();
 const ids=["orbit-atelier","the-fold","the-dossier","marquee-studio","quadrant-house","the-letter","capsule-studio"];
 const photo=origin+'/assets/darkroom-lens.svg';
 for(const width of [320,390,1440]){
  await page.setViewportSize({width,height:844});
  for(const id of ids){
   for(const hasPhoto of [true,false]){
    const actual=await page.evaluate(({id,photo,hasPhoto})=>{
     const b=templateExampleBusiness('inside',id);
     b.name='International Atelier & Design Studio';
     b.design={...b.design,banner:photo,showBanner:hasPhoto,logo:'',sections:['profile','social','announcement','products','services','about','gallery']};
     b.items=b.items.map((i,n)=>i.map((v,k)=>k===6&&n<2?photo:v));
     const app=document.querySelector('#app');app.className='public-brochure-page';app.innerHTML=signatureBrochure(b,true);
     const root=app.querySelector('.signature-'+id),h=root.querySelector('header.sig-hero'),rect=n=>n.getBoundingClientRect(),r=rect(root),head=rect(h),buttons=[...h.querySelectorAll('.brochure-header-tools button')].map(n=>{const q=rect(n);return {x:q.x,y:q.y,right:q.right,bottom:q.bottom,w:q.width,h:q.height,enabled:!n.disabled}});
     const title=rect(h.querySelector('.sig-brand')),logo=rect(h.querySelector('.sig-logo')),banner=h.querySelector('.sig-banner'),pic=banner?rect(banner):null;
     return {root:{x:r.x,right:r.right},header:{x:head.x,right:head.right,top:head.top,bottom:head.bottom},title:{x:title.x,y:title.y,right:title.right,bottom:title.bottom},logo:{x:logo.x,y:logo.y,right:logo.right,bottom:logo.bottom},photo:pic&&{x:pic.x,y:pic.y,right:pic.right,bottom:pic.bottom,w:pic.width,h:pic.height},buttons,scroll:document.documentElement.scrollWidth,viewport:document.documentElement.clientWidth,items:root.querySelectorAll('.premium-item-'+id).length};
    },{id,photo,hasPhoto});
    expect(actual.scroll,id+' page width '+width).toBeLessThanOrEqual(actual.viewport+2);
    expect(actual.buttons.length,id).toBe(7);
    for(const q of actual.buttons){expect(q.w,id+' control width').toBeGreaterThanOrEqual(23);expect(q.h,id+' control height').toBeGreaterThanOrEqual(23);expect(q.x,id+' control left').toBeGreaterThanOrEqual(actual.root.x-1);expect(q.right,id+' control right').toBeLessThanOrEqual(actual.root.right+1);expect(q.enabled,id).toBe(true)}
    expect(actual.title.right,id+' title').toBeLessThanOrEqual(actual.root.right+1);
    expect(actual.items,id).toBeGreaterThan(0);
    expect(!!actual.photo,id).toBe(hasPhoto);
    if(id==='orbit-atelier'&&hasPhoto){expect(Math.abs(actual.photo.w-actual.photo.h),id).toBeLessThan(2);expect(actual.buttons[0].right,id).toBeLessThanOrEqual(actual.photo.x+2);expect(actual.buttons[3].x,id).toBeGreaterThanOrEqual(actual.photo.right-2)}
    if(id==='the-fold'&&hasPhoto)expect(actual.title.x,id).toBeGreaterThanOrEqual(actual.photo.right-1);
    if(id==='the-dossier'){expect(actual.buttons[0].x,id).toBeGreaterThanOrEqual(actual.title.right-2);await expect(page.locator('.dossier-actions .bespoke-tool-label')).toHaveCount(7)}
    if(id==='marquee-studio'&&hasPhoto){expect(actual.photo.y,id).toBeGreaterThanOrEqual(actual.title.bottom-1);expect(actual.buttons[0].x,id).toBeGreaterThanOrEqual(actual.photo.right-1)}
    if(id==='quadrant-house'&&hasPhoto){expect(actual.title.right,id).toBeLessThanOrEqual(actual.photo.x+2);expect(actual.buttons[0].y,id).toBeGreaterThan(actual.title.y)}
    if(id==='the-letter'&&hasPhoto){expect(actual.photo.bottom,id).toBeLessThanOrEqual(actual.title.y+2);expect(actual.buttons[0].y,id).toBeGreaterThan(actual.title.bottom)}
    if(id==='capsule-studio'&&hasPhoto){expect(actual.photo.w,id).toBeGreaterThan(actual.photo.h);expect(actual.photo.y,id).toBeGreaterThan(actual.title.bottom);expect(actual.buttons[0].y,id).toBeGreaterThanOrEqual(actual.photo.bottom)}
    if(width===390&&hasPhoto)await testInfo.attach(id+'-mobile-render',{body:await page.locator('header.sig-hero').screenshot(),contentType:'image/png'});
   }
  }
 }
 verify();
});

test('remaining sculptural covers are selectable and rendered by the matched cover renderer',async({page})=>{
 const ownerWorkspace={business:{...business},pending:{},items:[item],actions:[],design:null};
 const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace,discoveryBusinesses:[ownerWorkspace.business],discoveryItems:ownerWorkspace.items});
 await mockSignIn(page,'/business/cabinet');await expect(page.locator('#biz-details')).toBeVisible();
 const result=await page.evaluate(()=>{
  const ids=['the-letter','capsule-studio'];
  const insideIds=availableTemplatePresets('inside').map(p=>p.id),coverIds=availableTemplatePresets('cover').map(p=>p.id);
  return ids.map(id=>{
   const cid=interiorCoverPairs[id],b=templateExampleBusiness('cover',cid),p=coverPreset(cid);
   const root=document.createElement('div');root.innerHTML=matchedCoverRender(b,b.design,p,true);
   const cover=root.querySelector('.mc-'+cid);return {id,cid,inside:insideIds.includes(id),cover:coverIds.includes(cid),matched:cover?.dataset.matchingInterior===id,title:!!cover?.querySelector('.mc-title')?.textContent,photo:!!cover?.querySelector('.mc-photo')};
  });
 });
 expect(result).toEqual(['the-letter','capsule-studio'].map(id=>({id,cid:'cv-'+id,inside:true,cover:true,matched:true,title:true,photo:true})));
 verify();
});

test('retained distinct template pairs use distinct industries, catalogues and matching cover examples',async({page})=>{
 const ownerWorkspace={business:{...business},pending:{},items:[item],actions:[],design:null};
 const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace,discoveryBusinesses:[ownerWorkspace.business],discoveryItems:ownerWorkspace.items});
 await mockSignIn(page,'/business/cabinet');await expect(page.locator('#biz-details')).toBeVisible();
 const data=await page.evaluate(()=>Object.keys(distinctTemplateDemos).map(id=>{
  const b=templateExampleBusiness('inside',id),c=templateExampleBusiness('cover',interiorCoverPairs[id]);
  return {id,name:b.name,cat:b.cat,banner:b.design.banner,items:b.items.map(x=>x[5]),count:b.items.length,offer:b.items.some(x=>x[7]),matching:b.name===c.name&&b.cat===c.cat&&b.design.banner===c.design.coverImage&&JSON.stringify(b.items.map(x=>x[5]))===JSON.stringify(c.items.map(x=>x[5])),gallery:b.content.gallery.length,matched:!!categories[b.cat]};
 }));
 expect(data.length).toBe(9);
 for(const field of ['name','cat','banner'])expect(new Set(data.map(x=>x[field])).size).toBe(9);
 expect(new Set(data.flatMap(x=>x.items)).size).toBe(data.flatMap(x=>x.items).length);
 for(const d of data){expect(d.count,d.id).toBe(4);expect(d.offer,d.id).toBe(true);expect(d.matching,d.id).toBe(true);expect(d.gallery,d.id).toBe(3);expect(d.matched,d.id).toBe(true)}
 verify();
});


test('selectable templates preview the optional before-and-after demo except intentionally image-free examples',async({page})=>{
 const ownerWorkspace={business:{...business},pending:{},items:[item],actions:[],design:null};
 const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace,discoveryBusinesses:[ownerWorkspace.business],discoveryItems:ownerWorkspace.items});
 await mockSignIn(page,'/business/cabinet');await expect(page.locator('#biz-details')).toBeVisible();
 const results=await page.evaluate(()=>{
  const previous=lang,root=document.createElement('div'),out=[];
  try{
   for(const locale of ['ro','ru','en']){
    lang=locale;
    for(const side of ['inside','cover'])for(const p of availableTemplatePresets(side)){
     const b=templateExampleBusiness(side,p.id),pairs=comparisons(b);
     root.innerHTML=brochure(b,false,true);
     const section=root.querySelector('.sig-section-comparison'),slider=section?.querySelector('[data-compare-handle]'),images=section?.querySelectorAll('.compare-stage img'),caption=section?.querySelector('.compare-demo-caption')?.textContent||'';
     const separatePhotoFiles=['darkroom','lightwell','ink-current','vitrine','counterpoint'].includes(coverInteriorPairs[p.id]||p.id);
     out.push({id:p.id,side,locale,sections:b.design.sections.filter(k=>k==='comparison').length,pairs:pairs.length,demonstration:pairs.every(x=>x.demo===true&&(x.before!==x.after)===separatePhotoFiles&&!!x.before&&!!x.after),slider:slider?.getAttribute('role')==='slider'&&slider?.getAttribute('aria-valuenow')==='50',photos:images?.length===2&&(images[0].src!==images[1].src)===separatePhotoFiles,caption:caption.includes({ro:'Secțiunea este opțională. O poți elimina',ru:'Раздел необязателен. Вы можете удалить',en:'This section is optional. You can remove it'}[locale])&&caption.includes({ro:'propriile fotografii reale',ru:'собственные реальные фотографии',en:'your own real photographs'}[locale])});
    }
   }
  }finally{lang=previous}
  return out;
 });
 expect(results.length).toBeGreaterThan(300);
 for(const r of results){const key=r.locale+' '+r.side+' '+r.id;if(['kilometru','cv-kilometru','classic-pricelist','cv-classic-pricelist','ledger-list','cv-ledger-list','ratecard','cv-ratecard'].includes(r.id)){expect(r.sections,key).toBe(0);expect(r.pairs,key).toBe(0);expect(r.slider,key).toBe(false);continue}expect(r.sections,key).toBe(1);expect(r.pairs,key).toBeGreaterThan(0);expect(r.demonstration,key).toBe(true);expect(r.slider,key).toBe(true);expect(r.photos,key).toBe(true);expect(r.caption,key).toBe(true)}
 verify();
});

test('affiliate Sub-ID link generator, report filters, and two dimensions render in an actual browser',async({page})=>{
 const {portalHtml,portalScript,portalCss}=await import('../api/affiliate-portal.mjs');
 const account={id:'77000000-0000-4000-8000-000000000123',display_name:'Fixture Partner',status:'active',referral_code:'example123456'};
 const data={account,is_admin:false,totals:{balance_bani:36500},referral_count:1,converted_count:1,referrals:[{business_name:'Fixture business',subid1:'tiktok',subid2:'video_01',paid_months:2,earned_bani:36500}],commissions:[],payouts:[],adjustments:[]};
 const reportCalls=[];
 await page.addInitScript(()=>localStorage.setItem('brosura-affiliate-auth-v1',JSON.stringify({access_token:'fixture',expires_at:4102444800})));
 await page.context().route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.origin===origin){
   if(u.searchParams.get('asset')==='js')return route.fulfill({contentType:'application/javascript',body:portalScript});
   if(u.searchParams.get('asset')==='css')return route.fulfill({contentType:'text/css',body:portalCss});
   return route.fulfill({contentType:'text/html',body:portalHtml({url:backend,key:env.BROSURA_TEST_SUPABASE_KEY,businessUrl:origin+'/business'},false)});
  }
  if(u.origin!==backend)return route.abort();
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST, OPTIONS'};
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
  if(u.pathname.endsWith('/affiliate_portal'))return route.fulfill({headers,json:data});
  if(u.pathname.endsWith('/affiliate_click_count'))return route.fulfill({headers,json:1});
  if(u.pathname.endsWith('/affiliate_link_report')){reportCalls.push(route.request().postDataJSON());return route.fulfill({headers,json:{total:2,totals:{clicks:120,registrations:12,converted:3,commission_bani:36500},rows:[{referral_code:'example123456',is_standard:true,subid1:null,subid2:null,clicks:100,registrations:10,converted:2,commission_bani:20000},{referral_code:'old-brand',subid1:'tiktok',subid2:'video_01',clicks:20,registrations:2,converted:1,commission_bani:16500}]}});}
  return route.abort();
 });
 await page.goto(origin+'/affiliate-test');
 await expect(page.locator('#language')).toHaveText('RO');
 await expect(page.locator('#language')).toHaveCSS('border-radius','50%');
 await expect(page.locator('#language')).toHaveCSS('width','38px');
 await expect(page.locator('#language-options')).toBeHidden();
 await page.locator('#language').click();await expect(page.locator('#language-options')).toBeVisible();await expect(page.locator('[data-language="ro"]')).toBeHidden();await page.keyboard.press('Escape');await expect(page.locator('#language-options')).toBeHidden();
 await page.locator('#language').click();await page.locator('.brand').click();await expect(page.locator('#language-options')).toBeHidden();
 await page.locator('#language').click();await page.locator('[data-language="en"]').click();await expect(page.getByRole('heading',{name:'Sub-ID link generator'})).toBeVisible();await page.getByRole('button',{name:'What are Sub-IDs?'}).click();await expect(page.getByRole('dialog')).toContainText('optional labels');await page.getByRole('button',{name:'Got it'}).click();
 await page.locator('input[name="subid1"]').fill('test_channel');
 await page.locator('#language').click();await page.locator('[data-language="ru"]').click();await expect(page.getByRole('heading',{name:'Генератор ссылок Sub-ID'})).toBeVisible();await page.getByRole('button',{name:'Что такое Sub-ID?'}).click();await expect(page.getByRole('dialog')).toContainText('необязательные метки');await page.getByRole('button',{name:'Понятно'}).click();await expect(page.locator('input[name="subid1"]')).toHaveValue('test_channel');
 await page.locator('#language').click();await page.locator('[data-language="ro"]').click();await expect(page.getByRole('heading',{name:'Generator linkuri Sub-ID'})).toBeVisible();
 await page.locator('input[name="subid1"]').fill('tiktok');
 await page.locator('input[name="subid2"]').fill('video_01');
 const link=page.getByLabel('Link de recomandare cu Sub-ID');
 await expect(link).toHaveValue(origin+'/business?ref=example123456&subid1=tiktok&subid2=video_01');
 const info=page.getByRole('button',{name:'Ce sunt Sub-ID-urile?',exact:true});
 await info.click();const help=page.getByRole('dialog',{name:'Ce sunt Sub-ID-urile?'});await expect(help).toBeVisible();await expect(help).toContainText('video_01');await expect(help).toContainText('Rapoarte');
 await page.keyboard.press('Escape');await expect(help).not.toBeVisible();await expect(info).toBeFocused();
 await info.click();await help.getByRole('button',{name:'Am înțeles'}).click();await expect(help).not.toBeVisible();await expect(link).toHaveValue(origin+'/business?ref=example123456&subid1=tiktok&subid2=video_01');
 await page.getByRole('button',{name:'Rapoarte',exact:true}).click();
 const linkReport=page.getByRole('table').filter({has:page.getByRole('columnheader',{name:'Accesări unice',exact:true})});
 await expect(linkReport.getByRole('cell').filter({hasText:'Link standard'})).toContainText('ref=example123456');
 const campaignRow=linkReport.getByRole('row').filter({hasText:'video_01'});await expect(campaignRow).toContainText('ref=old-brand');await expect(campaignRow.getByRole('cell',{name:/^10\s*%$/})).toBeVisible();await expect(campaignRow.getByRole('cell',{name:/^5\s*%$/})).toBeVisible();await expect(campaignRow.getByRole('cell',{name:/^50\s*%$/})).toBeVisible();
 await expect(campaignRow.getByRole('cell',{name:'video_01',exact:true})).toBeVisible();
 await expect(campaignRow.getByRole('cell',{name:'tiktok',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Ce sunt Sub-ID-urile?',exact:true}).click();await expect(page.getByRole('dialog')).toBeVisible();await page.getByRole('button',{name:'Închide explicația'}).click();await expect(page.getByRole('dialog')).not.toBeVisible();
 await page.locator('input[name="from"]').fill('2026-12-01');
 await page.locator('input[name="to"]').fill('2026-12-31');
 await page.getByRole('button',{name:'Aplică filtrul'}).click();
 await expect.poll(()=>reportCalls.at(-1)?.p_from).toBe('2026-12-01');
 expect(reportCalls.at(-1).p_to).toBe('2026-12-31');
 const downloadPromise=page.waitForEvent('download');
 await page.getByRole('button',{name:'Exportă pagina CSV'}).click();
 expect((await downloadPromise).suggestedFilename()).toBe('brosura-reports.csv');
 await page.getByRole('button',{name:'Afaceri',exact:true}).click();
 await expect(page.getByRole('cell',{name:'video_01',exact:true})).toBeVisible();
});


test('affiliate public registration, questionnaire and administrator screens honour language',async({page})=>{
 const {portalHtml,portalScript,portalCss}=await import('../api/affiliate-portal.mjs');
 const account={id:'77000000-0000-4000-8000-000000000123',display_name:'Fixture Partner',status:'pending',referral_code:'example123456'};
 await page.context().route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.origin===origin){
   if(u.searchParams.get('asset')==='js')return route.fulfill({contentType:'application/javascript',body:portalScript});
   if(u.searchParams.get('asset')==='css')return route.fulfill({contentType:'text/css',body:portalCss});
   return route.fulfill({contentType:'text/html',body:portalHtml({url:backend,key:env.BROSURA_TEST_SUPABASE_KEY,businessUrl:origin+'/business',lang:u.searchParams.get('lang')},u.pathname==='/affiliate-admin')});
  }
  if(u.origin!==backend)return route.abort();
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST, OPTIONS'};
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
  if(u.pathname.endsWith('/signup'))return route.fulfill({headers,json:{user:{id:account.id}}});
  if(u.pathname.endsWith('/logout'))return route.fulfill({status:204,headers,body:''});
  if(u.pathname.endsWith('/admin_mfa_status'))return route.fulfill({headers,json:{is_admin:true,required:false,elevated:false,activated:false,factors:[]}});
  if(u.pathname.endsWith('/affiliate_portal')){
   const payload=route.request().postDataJSON(),action=payload.p_action;
   if(action==='admin_referral_code'){if(payload.p_data.code==='reserved')return route.fulfill({status:400,headers,json:{message:'Referral code already reserved',code:'23505'}});account.referral_code=payload.p_data.code;return route.fulfill({headers,json:{ok:true}})}
   return route.fulfill({headers,json:action==='admin_list'?{total:1,accounts:[{...account,referrals:0,totals:{}}]}:action==='admin_detail'?{account,totals:{},referrals:[],application:{experience:'no',strategy:'Test strategy',channels:'Direct',submitted_at:'2026-12-01'}}:{account:null,is_admin:true}});
  }
  if(u.pathname.endsWith('/affiliate_click_count'))return route.fulfill({headers,json:0});
  return route.abort();
 });
 await page.goto(origin+'/affiliate-test?lang=en');
 await expect(page.locator('#language')).toHaveText('EN');await expect(page.locator('#language')).toHaveCSS('border-radius','50%');
 await page.setViewportSize({width:1440,height:900});await expect(page.locator('#language')).toHaveCSS('width','42px');
 await page.setViewportSize({width:390,height:844});await expect(page.locator('#language')).toHaveCSS('width','38px');
 await expect(page.getByRole('heading',{name:'Create an account'})).toBeVisible();
 await page.getByRole('button',{name:'Already have an account? Sign in'}).click();
 await expect(page.getByRole('heading',{name:'Welcome'})).toBeVisible();
 await page.getByRole('button',{name:'New here? Create an account'}).click();
 await expect(page.getByLabel('Full name')).toBeVisible();
 await page.getByLabel('Full name').fill('Test Name');
 await page.locator('#language').click();await page.locator('[data-language="ru"]').click();
 await expect(page.getByLabel('Ваше имя')).toHaveValue('Test Name');
 await expect(page.getByRole('button',{name:'Создать аккаунт'})).toBeVisible();
 await page.locator('input[name="email"]').fill('fixture@example.invalid');await page.locator('input[name="phone"]').fill('069123456');await page.locator('input[name="password"]').fill('SyntheticTestOnly123!');await page.getByRole('button',{name:'Создать аккаунт'}).click();await expect(page.getByRole('heading',{name:'Добро пожаловать'})).toBeVisible();await page.reload();await expect(page.getByRole('heading',{name:'Добро пожаловать'})).toBeVisible();
 await page.evaluate(()=>localStorage.setItem('brosura-affiliate-auth-v1',JSON.stringify({access_token:'fixture',expires_at:4102444800})));
 await page.reload();
 await expect(page.getByRole('heading',{name:'Заявка на сотрудничество'})).toBeVisible();
 await expect(page.getByLabel('Как вы планируете продвигать Broșura.md? Какова ваша стратегия?')).toBeVisible();
 await page.evaluate(()=>localStorage.setItem('brosura-auth-v1',JSON.stringify({access_token:'fixture',expires_at:4102444800})));
 await page.goto(origin+'/affiliate-admin?lang=en');
 await expect(page.getByRole('heading',{name:'Affiliate programme'})).toBeVisible();
 await expect(page.locator('.admin-status-mark')).toHaveAttribute('data-status','pending');
 await page.getByRole('button',{name:'Open',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Partnership application'})).toBeVisible();
 await expect(page.getByRole('heading',{name:'Commission terms'})).toBeVisible();
 await page.getByLabel('Referral code',{exact:true}).fill('Ion-Brand');await expect(page.getByLabel('Link preview')).toHaveValue(origin+'/business?ref=ion-brand');await page.getByRole('button',{name:'Save referral link'}).click();await expect(page.getByText('Referral link updated.',{exact:true})).toBeVisible();await expect(page.getByLabel('Referral code',{exact:true})).toHaveValue('ion-brand');
 await page.getByLabel('Referral code',{exact:true}).fill('reserved');await page.getByRole('button',{name:'Save referral link'}).click();await expect(page.getByText('This code is already reserved for another affiliate, including as an old link. Choose another code.')).toBeVisible();
 await page.locator('#language').click();await page.locator('[data-language="ru"]').click();
 await expect(page.getByRole('heading',{name:'Условия комиссий'})).toBeVisible();
});


test('new visitors register first, admins sign in first, accepted business signup is remembered',async({page})=>{
 const authRequests=[],verify=await setup(page,{signupAccepted:true,authRequests});
 await page.goto(origin+'/cabinet');await expect(page.locator('#auth-form input[name="name"]')).toBeVisible();
 await page.goto(origin+'/admin');await expect(page.locator('#auth-form input[name="name"]')).toHaveCount(0);await expect(page.locator('[data-action="auth-switch"]')).toHaveCount(0);
 await page.goto(origin+'/business/cabinet');await expect(page.locator('#auth-form input[name="business_name"]')).toBeVisible();
 await page.locator('#auth-form input[name="name"]').fill('Fixture Name');await page.locator('#auth-form input[name="business_name"]').fill('Fixture Business');await page.locator('#auth-form input[name="email"]').fill('fixture@example.invalid');await page.locator('#auth-form input[name="phone"]').fill('069123456');await page.locator('#auth-form input[name="password"]').fill('SyntheticTestOnly123!');await page.locator('#auth-form button').click();
 await expect(page.locator('.auth-error-dialog p')).toContainText('Verifică emailul');expect(authRequests.some(x=>x.includes('/signup?'))).toBe(true);
 await page.reload();await expect(page.locator('#auth-form input[name="email"]')).toBeVisible();await expect(page.locator('#auth-form input[name="name"]')).toHaveCount(0);expect(await page.evaluate(()=>localStorage.getItem('brosura-account-seen-v1'))).toBe('1');
 await page.locator('[data-action="auth-switch"]').click();await expect(page.locator('#auth-form input[name="business_name"]')).toBeVisible();verify();
});

test('successful consumer sign-in is remembered after session removal',async({page})=>{
 const verify=await setup(page,{authenticatedRole:'consumer'});await mockSignIn(page,'/cabinet');await expect(page.locator('.visitor-cabinet')).toBeVisible();
 expect(await page.evaluate(()=>localStorage.getItem('brosura-account-seen-v1'))).toBe('1');
 await page.evaluate(()=>localStorage.removeItem('brosura-auth-v1'));await page.goto(origin+'/cabinet');await expect(page.locator('#auth-form input[name="email"]')).toBeVisible();await expect(page.locator('#auth-form input[name="name"]')).toHaveCount(0);verify();
});


for(const admin of [false,true])test('affiliate empty sections, recovery, reload and navigation: '+(admin?'administrator':'affiliate'),async({page})=>{
 const {portalHtml,portalScript,portalCss}=await import('../api/affiliate-portal.mjs');
 const account={id:'77000000-0000-4000-8000-000000000123',display_name:'Empty Partner',status:'pending',referral_code:'example123456'};
 const data={account,is_admin:admin,totals:{},referral_count:0,converted_count:0,referrals:[],commissions:[],payouts:[],adjustments:[],referral_aliases:[]};
 let failData=false,failReport=false,emptyList=admin;
 await page.addInitScript(admin=>localStorage.setItem(admin?'brosura-auth-v1':'brosura-affiliate-auth-v1',JSON.stringify({access_token:'fixture',expires_at:4102444800})),admin);
 await page.context().route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.origin===origin){
   if(u.searchParams.get('asset')==='js')return route.fulfill({contentType:'application/javascript',body:portalScript});
   if(u.searchParams.get('asset')==='css')return route.fulfill({contentType:'text/css',body:portalCss});
   return route.fulfill({contentType:'text/html',body:portalHtml({url:backend,key:env.BROSURA_TEST_SUPABASE_KEY,businessUrl:origin+'/business',lang:'en'},admin)});
  }
  if(u.origin!==backend)return route.abort();
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST, OPTIONS'};
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
  if(u.pathname.endsWith('/admin_mfa_status'))return route.fulfill({headers,json:{is_admin:true,required:false,elevated:false,activated:false,factors:[]}});
  if(u.pathname.endsWith('/affiliate_portal')){
   const action=route.request().postDataJSON().p_action;
   if(failData&&(!admin||action==='admin_detail'))return route.fulfill({status:503,headers,json:{message:'Synthetic data unavailable'}});
   return route.fulfill({headers,json:action==='admin_list'?{total:emptyList?0:1,accounts:emptyList?[]:[account]}:data});
  }
  if(u.pathname.endsWith('/affiliate_click_count'))return route.fulfill({headers,json:0});
  if(u.pathname.endsWith('/affiliate_link_report')){
   if(failReport)return route.fulfill({status:503,headers,json:{message:'Synthetic report unavailable'}});
   return route.fulfill({headers,json:{total:0,totals:{clicks:0,registrations:0,converted:0,commission_bani:0},rows:[]}});
  }
  return route.abort();
 });
 await page.goto(origin+(admin?'/affiliate-admin':'/affiliate-test')+'?lang=en');
 if(admin){
  await expect(page.getByText('No affiliates yet. New applications will appear here.')).toBeVisible();
  emptyList=false;await page.getByRole('button',{name:'Refresh'}).click();await page.getByRole('button',{name:'Open',exact:true}).click();
 }
 const tab=name=>page.getByRole('navigation').getByRole('button',{name,exact:true});
 await tab('Businesses').click();await expect(page.getByText('No referred businesses yet.',{exact:false})).toBeVisible();
 await tab('Commissions').click();await expect(page.getByText('No commissions yet.',{exact:false})).toBeVisible();
 await tab('Payouts').click();await expect(page.getByText('No affiliate payouts yet.')).toBeVisible();await expect(page.getByText('No adjustments yet.')).toBeVisible();
 await tab('Reports').click();await expect(page.getByText('No activity for the selected period yet.',{exact:false})).toBeVisible();
 await page.reload();await expect(tab('Reports')).toHaveAttribute('aria-current','page');await expect(page.getByText('No activity for the selected period yet.',{exact:false})).toBeVisible();
 failReport=true;await page.getByRole('button',{name:'Apply filter'}).click();await expect(page.getByRole('button',{name:'Try again'})).toBeVisible();await expect(tab('Reports')).toHaveAttribute('aria-current','page');
 failReport=false;await page.getByRole('button',{name:'Try again'}).click();await expect(page.getByText('No activity for the selected period yet.',{exact:false})).toBeVisible();
 failData=true;await tab('Businesses').click();await expect(page.getByRole('heading',{name:'This section could not be loaded'})).toBeVisible();await expect(tab('Businesses')).toHaveAttribute('aria-current','page');await expect(tab('Reports')).toBeVisible();
 failData=false;await page.getByRole('button',{name:'Try again'}).click();await expect(page.getByText('No referred businesses yet.',{exact:false})).toBeVisible();await expect(tab('Businesses')).toHaveAttribute('aria-current','page');
 await page.goBack();await expect(tab('Reports')).toHaveAttribute('aria-current','page');await expect(page.getByText('No activity for the selected period yet.',{exact:false})).toBeVisible();
 await tab('Commissions').click();await page.locator('#language').click();await page.locator('[data-language="ru"]').click();await expect(page.getByText('Комиссий пока нет.',{exact:false})).toBeVisible();
 await page.locator('#language').click();await page.locator('[data-language="ro"]').click();await expect(page.getByText('Nu există încă comisioane.',{exact:false})).toBeVisible();
 if(admin){await page.getByRole('button',{name:'Înapoi la afiliați'}).click();await expect(page.getByRole('heading',{name:'Program de afiliați'})).toBeVisible();await expect(page.getByRole('button',{name:'Deschide',exact:true})).toBeVisible()}
});


test('affiliate payout threshold, confirmation and admin queue',async({page})=>{
 const {portalHtml,portalScript,portalCss}=await import('../api/affiliate-portal.mjs');
 const account={id:'77000000-0000-4000-8000-000000000123',display_name:'Payout Partner',status:'active',referral_code:'example123456'};
 let balance=19999,requests=[],admin=false;
 await page.addInitScript(()=>{for(const key of ['brosura-auth-v1','brosura-affiliate-auth-v1'])localStorage.setItem(key,JSON.stringify({access_token:'fixture',expires_at:4102444800}))});
 await page.context().route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.origin===origin){if(u.searchParams.get('asset')==='js')return route.fulfill({contentType:'application/javascript',body:portalScript});if(u.searchParams.get('asset')==='css')return route.fulfill({contentType:'text/css',body:portalCss});return route.fulfill({contentType:'text/html',body:portalHtml({url:backend,key:env.BROSURA_TEST_SUPABASE_KEY,businessUrl:origin+'/business',lang:'en'},u.pathname==='/affiliate-admin')})}
  if(u.origin!==backend)return route.abort();
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST, OPTIONS'};
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
  if(u.pathname.endsWith('/affiliate_click_count'))return route.fulfill({headers,json:0});
  if(u.pathname.endsWith('/admin_mfa_status'))return route.fulfill({headers,json:{is_admin:true,required:false,elevated:false,activated:false,factors:[]}});
  if(u.pathname.endsWith('/affiliate_portal')){
   const {p_action,p_data}=route.request().postDataJSON();
   if(p_action==='request_payout'){requests=[{id:account.id,affiliate_id:account.id,amount_bani:balance,status:'pending',requested_at:'2026-12-13T10:00:00Z',display_name:account.display_name}];return route.fulfill({headers,json:{ok:true}})}
   if(p_action==='admin_payout'){expect(p_data.request_id).toBe(account.id);expect(p_data.amount_bani).toBe(20000);requests[0].status='paid';balance=0;return route.fulfill({headers,json:{ok:true}})}
   const data={account,is_admin:admin,totals:{balance_bani:balance},payout_requests:requests,referrals:[{business_id:'77000000-0000-4000-8000-000000000125',business_name:'Fixture Business',archived:false,access_status:'active',registered_at:'2026-12-10T10:00:00Z',attributed_at:'2026-12-11T10:00:00Z'}],referral_count:1};
   return route.fulfill({headers,json:p_action==='admin_list'?{total:1,accounts:[account],pending_payout_count:requests.filter(r=>r.status==='pending').length,pending_payout_requests:requests.filter(r=>r.status==='pending')}:data});
  }return route.abort();
 });
 await page.goto(origin+'/affiliate-test?lang=en');
 await page.getByRole('button',{name:'Businesses',exact:true}).click();await expect(page.locator('thead th').filter({hasText:'Registration date'})).toBeVisible();await expect(page.getByRole('row').filter({hasText:'Fixture Business'})).toContainText('10/12/2026');
 await page.getByRole('button',{name:'Payouts',exact:true}).click();await expect(page.getByRole('button',{name:'Request payout',exact:true})).toBeDisabled();
 balance=20000;await page.getByRole('button',{name:'Refresh'}).click();await expect(page.getByRole('button',{name:'Request payout',exact:true})).toBeEnabled();
 await page.getByRole('button',{name:'Request payout',exact:true}).click();await page.getByRole('button',{name:'Confirm request'}).click();await expect(page.getByRole('dialog',{name:'Request submitted'})).toContainText('72 hours');await expect(page.getByRole('dialog',{name:'Request payout',exact:true})).toHaveCount(0);await page.getByRole('dialog',{name:'Request submitted'}).getByRole('button',{name:'Close'}).click();await expect(page.getByRole('button',{name:'Request payout',exact:true})).toBeDisabled();
 admin=true;await page.goto(origin+'/affiliate-admin?lang=en');await expect(page.getByRole('heading',{name:'Pending payout requests'})).toBeVisible();await page.getByRole('button',{name:'Review request'}).click();await expect(page.getByRole('button',{name:'Payouts',exact:true})).toHaveAttribute('aria-current','page');await expect(page.locator('input[name="amount"]')).toHaveValue('200');await expect(page.locator('input[name="amount"]')).toHaveAttribute('readonly','');
 await page.locator('input[name="reference"]').fill('fixture-transfer');await page.locator('input[name="reason"]').fill('Test completed transfer');page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Confirm completed transfer'}).click();await expect(page.getByRole('cell',{name:'Paid',exact:true})).toBeVisible();
 await page.getByRole('navigation').getByRole('button',{name:'Businesses',exact:true}).click();
 await expect(page.locator('thead th').filter({hasText:'Registration date'})).toBeVisible();
 const row=page.getByRole('row').filter({hasText:'Fixture Business'});await expect(row).toContainText('10/12/2026');await expect(row).not.toContainText('11/12/2026');
 await expect(row.getByRole('button',{name:'Payment',exact:true})).toBeVisible();
 await page.locator('#language').click();await page.locator('[data-language="ro"]').click();await expect(page.locator('thead th').filter({hasText:'Data înregistrării'})).toBeVisible();
 await page.locator('#language').click();await page.locator('[data-language="ru"]').click();await expect(page.locator('thead th').filter({hasText:'Дата регистрации'})).toBeVisible();
});


test('normal admin business list displays a red A only for affiliate-referred businesses',async({page})=>{
 const referred={...business,name:'Affiliate Fixture',affiliate_referred:true,items:[],item_total:0};
 const direct={...business,id:'77000000-0000-4000-8000-000000000012',name:'Direct Fixture',slug:'direct-fixture',affiliate_referred:false,items:[],item_total:0};
 const verify=await setup(page,{authenticatedRole:'admin',adminCatalogue:[referred,direct]});
 await mockSignIn(page,'/admin');
 await page.locator('[data-action="admin-area"][data-key="businesses"]').click();
 const referredCard=page.locator('.admin-business').filter({hasText:'Affiliate Fixture'}),directCard=page.locator('.admin-business').filter({hasText:'Direct Fixture'});
 const badge=referredCard.locator('h2 .admin-affiliate-badge');
 await expect(referredCard.locator('h2 .admin-status-mark')).toHaveAttribute('data-status','active');
 await expect(directCard.locator('h2 .admin-status-mark')).toHaveText('✓');
 await expect(badge).toHaveText('A');await expect(badge).toHaveCSS('background-color','rgb(220, 38, 38)');await expect(badge).toHaveCSS('border-radius','50%');await expect(badge).toHaveCSS('width','18px');
 await expect(directCard.locator('.admin-affiliate-badge')).toHaveCount(0);
 await expect(page.locator('.admin-affiliate-badge')).toHaveCount(1);
 await expect(badge).toHaveAttribute('title','Prin afiliat');
 await page.locator('#language').click();await page.locator('[data-language="en"]').click();await expect(badge).toHaveAttribute('title','Referred by affiliate');
 await page.locator('#language').click();await page.locator('[data-language="ru"]').click();await expect(badge).toHaveAttribute('title','Через партнёра');
 verify();
});

test('business management confirms the selected account and shows pending cleanup in History',async({page})=>{
 const record={...business,name:'<b>Demo A</b>',custom_slug:'current-fixture-url',access_status:'active',item_total:0,items:[]};
 const verify=await setup(page,{authenticatedRole:'admin',adminCatalogue:[record]});
 const id=record.id,actions=[];
 const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST, OPTIONS'};
 await page.route('**/rpc/admin_accounts',async route=>{
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
  const {p_action:action,p_data:data}=route.request().postDataJSON();
  actions.push([action,data]);
  let json={rows:[]};
  if(action==='preview')json={kind:'business',id,label:record.name,status:'active',token:'review-only',challenge:'DELETE 00000011',
   counts:{items:7},preserve_login:true,enabled:true,worker:true,details:{name:record.name,slug:record.slug,custom_slug:record.custom_slug}};
  if(action==='delete')json={state:'pending'};
  if(action==='history')json={rows:[{id,kind:'business',target_id:id,action:'delete',state:'pending',reason:'request',account_name:record.name,new_value:{status:'deleted'}}]};
  return route.fulfill({headers,json});
 });
 await mockSignIn(page,'/admin');
 const nav=key=>page.locator('[data-action="admin-area"][data-key="'+key+'"]');
 const dialog=page.locator('#account-dialog');
 await expect(nav('accounts')).toHaveCount(0);
 await nav('businesses').click();
 const menu=page.locator('.admin-business .account-menu summary');
 await menu.click();
 await page.locator('[data-action="admin-account-view"]').click();
 await expect(dialog.getByLabel('Adresă broșură')).toHaveValue(origin+'/current-fixture-url');
 await dialog.locator('[data-action="admin-account-back"]').click();
 await expect(dialog).toHaveCount(0);
 await menu.click();
 await page.locator('[data-action="admin-account-open-delete"]').click();
 await expect(dialog).toBeVisible();
 await expect(dialog).toContainText('<b>Demo A</b>');
 await expect(dialog.locator('small b')).toHaveCount(0);
 await expect(dialog).toContainText('Celelalte conturi rămân accesibile');
 const remove=dialog.locator('[data-action="admin-account-delete"]');
 await dialog.locator('#account-reason').selectOption('request');
 await dialog.locator('#account-confirm').fill('DELETE WRONG');await remove.click();
 expect(actions.filter(([action])=>action==='delete')).toHaveLength(0);
 await dialog.locator('#account-confirm').fill('DELETE 00000011');
 page.once('dialog',d=>d.accept());await remove.click();
 await expect(dialog).toHaveCount(0);
 expect(actions.filter(([action])=>action==='delete')).toEqual([['delete',{id,kind:'business',reason:'request',token:'review-only',confirmation:'DELETE 00000011'}]]);
 await nav('history').click();
 const history=page.locator('.account-panel article');
 await expect(history).toContainText('În așteptare');
 await expect(history).toContainText(record.name);
 await expect(history).toContainText(id);
 await expect(history).toContainText('Șters');
 await page.locator('#account-kind').selectOption('business');
 await page.locator('#account-directory-search button').click();
 await expect(page.locator('.account-panel article')).toContainText('În așteptare');
 await expect(page.locator('#account-kind')).toHaveValue('business');
 expect(await page.evaluate(()=>document.body.scrollWidth<=innerWidth)).toBeTruthy();verify();
});

test('enrolled administrator cannot open dashboard until second factor is verified',async({page})=>{
 const verify=await setup(page,{authenticatedRole:'admin',adminCatalogue:[]});
 const id='77000000-0000-4000-8000-000000000077';
 let elevated=false,activated=false,attempts=0;
 const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST, GET, OPTIONS'};
 await page.route('**/rpc/admin_mfa_status',route=>route.request().method()==='OPTIONS'?route.fulfill({status:204,headers}):route.fulfill({headers,json:{is_admin:true,required:true,elevated,activated,factors:[{id,status:'verified'}]}}));
 await page.route('**/auth/v1/factors/'+id+'/challenge',route=>route.request().method()==='OPTIONS'?route.fulfill({status:204,headers}):route.fulfill({headers,json:{id:'fixture-challenge'}}));
 await page.route('**/auth/v1/factors/'+id+'/verify',route=>{if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});attempts++;if(route.request().postDataJSON().code!=='123456')return route.fulfill({status:422,headers,json:{message:'Invalid code'}});elevated=true;return route.fulfill({headers,json:{access_token:'fixture-elevated',refresh_token:'fixture-refresh',expires_in:3600,user:{id:'77000000-0000-4000-8000-000000000099',email:'fixture@example.invalid'}}})});
 await page.route('**/rpc/admin_mfa_activate',route=>{if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});activated=true;return route.fulfill({headers,json:true})});
 await page.goto(origin+'/admin');
 const card=page.locator('.admin-auth-card');
 const checkCard=async()=>{
  await expect(card).toBeVisible();
  await expect(card.locator('.admin-auth-emblem')).toBeVisible();
  await expect(card).toHaveCSS('max-width','440px');
  for(const width of [320,390,1440]){
   await page.setViewportSize({width,height:844});
   const size=await card.evaluate(el=>{const r=el.getBoundingClientRect();return {width:r.width,left:r.left,right:r.right,viewport:innerWidth,scroll:document.body.scrollWidth}});
   expect(size.width).toBeLessThanOrEqual(440);
   expect(Math.abs(size.left-(size.viewport-size.right))).toBeLessThanOrEqual(2);
   expect(size.scroll).toBeLessThanOrEqual(width);
  }
 };
 await checkCard();
 await mockSignIn(page,'/admin');
 await expect(page.locator('#admin-mfa-code')).toBeVisible();
 await checkCard();
 await page.setViewportSize({width:390,height:844});
 await expect(page.locator('#admin-mfa-code')).toHaveAttribute('autocomplete','one-time-code');
 await expect(page.locator('.admin-dashboard-nav')).toHaveCount(0);
 await page.locator('#admin-mfa-code').fill('111111');await page.locator('[data-action="admin-mfa-verify"]').click();
 await expect(page.locator('[role="alert"]')).toBeVisible();
 await page.locator('#admin-mfa-code').fill('123456');await page.locator('[data-action="admin-mfa-verify"]').click();
 await expect(page.locator('.admin-dashboard-nav')).toBeVisible();
 expect(attempts).toBe(2);expect(activated).toBe(true);verify();
});

function assertSeparatedToolbar(geometry, label){
 expect(geometry.visible,label+' divider visible').toBe(true);
 expect(geometry.separated,label+' contact and audience groups separated').toBe(true);
 expect(geometry.thin,label+' divider is one pixel thick').toBe(true);
}
function measureSeparatedToolbar(toolbar){
 const buttons=[...toolbar.querySelectorAll('button,[data-legacy-control]')];
 const contacts=buttons.filter(b=>b.classList.contains('profile-popup-btn')).map(b=>b.getBoundingClientRect());
 const actions=buttons.filter(b=>!b.classList.contains('profile-popup-btn')).map(b=>b.getBoundingClientRect());
 const divider=toolbar.querySelector('.brochure-tools-divider'),r=divider.getBoundingClientRect(),s=getComputedStyle(divider);
 const vertical=r.height>r.width;
 const separated=contacts.length>=2&&actions.length===4&&(vertical
  ?Math.max(...contacts.map(b=>b.right))<=r.left+1&&Math.min(...actions.map(b=>b.left))>=r.right-1
  :Math.max(...contacts.map(b=>b.bottom))<=r.top+1&&Math.min(...actions.map(b=>b.top))>=r.bottom-1);
 return {visible:s.display!=='none'&&s.visibility==='visible'&&Number(s.opacity)>0&&r.width>0&&r.height>0,thin:Math.abs(Math.min(r.width,r.height)-1)<.5,separated,contacts:contacts.length,actions:actions.length};
}

test('all brochure templates keep contact and audience actions visibly separated, including optional address and photo',async({page})=>{
 test.setTimeout(120000);
 const ownerWorkspace={business:{...business},pending:{},items:[item],actions:[],design:null};
 const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace,discoveryBusinesses:[ownerWorkspace.business],discoveryItems:ownerWorkspace.items});
 await mockSignIn(page,'/business/cabinet');await expect(page.locator('#biz-details')).toBeVisible();
 const ids=await page.evaluate(()=>availableTemplatePresets('inside').map(p=>p.id));
 expect(ids.length).toBeGreaterThan(40);
 for(const width of [320,390,1440]){
  await page.setViewportSize({width,height:844});
  for(const id of ids){
   for(const address of [true,false]){
    const b={...business,contact_details:{addressPublic:address,address:address?'12 Example Street, Chișinău, Moldova':''},design:{inside:id,cover:id,banner:origin+'/assets/darkroom-lens.svg',showBanner:address,sections:['profile','products','services']}};
    const rendered=renderPublicPage('/architecture-fixture',[b],[item],previewConfig(env));
    await page.evaluate(({html,id})=>{ensureResidenceIndexStyles(id);const app=document.querySelector('#app');app.className='public-brochure-page';app.innerHTML=html},{html:rendered.html,id});
    const toolbar=page.locator('#app .brochure-header-tools');
    await expect(toolbar,id).toHaveCount(1);
    const geometry=await toolbar.evaluate(measureSeparatedToolbar);
    assertSeparatedToolbar(geometry,id+' '+width+' address='+address);
    expect(geometry.contacts,id).toBe(address?3:2);
    expect(geometry.actions,id).toBe(4);
   }
  }
 }
 verify();
});

for(const [route,target] of [['/cabinet','/login'],['/business/cabinet','/business/cabinet']]){
 test('password recovery request stays on isolated backend '+route,async({page})=>{
  const authRequests=[],verify=await setup(page,{authRequests});
  await page.goto(origin+route);
  await expect(page.locator('#auth-form')).toBeVisible();
  if(await page.locator('#auth-form input[name="name"]').count())await page.locator('[data-action="auth-switch"]').click();
  await page.locator('[data-action="auth-forgot"]').click();
  await page.locator('#password-recovery-form input[name="email"]').fill('fixture@example.invalid');
  await page.locator('#password-recovery-form button').click();
  await expect(page.locator('.auth-error-dialog p')).toContainText('Dacă adresa este înregistrată');
  const url=new URL(authRequests.find(x=>x.includes('/recover?')));
  expect(url.origin).toBe(backend);expect(url.searchParams.get('redirect_to')).toBe(origin+target);verify();
 });
 test('recovery link requires new password before dashboard '+target,async({page})=>{
  const sessionRequests=[],verify=await setup(page,{authenticatedRole:'consumer',sessionRequests});
  await page.goto(origin+target+'#type=recovery&access_token=mock-recovery-token&refresh_token=mock-recovery-refresh');
  const form=page.locator('#password-recovery-form');
  await expect(form).toBeVisible();
  await expect(page).toHaveURL(origin+target);
  expect(await page.evaluate(()=>localStorage.getItem('brosura-auth-v1'))).toBeNull();
  await form.locator('[name="password"]').fill('SyntheticTestOnly123!');
  await form.locator('[name="confirm_password"]').fill('DifferentPassword123!');
  await form.locator('button').click();
  await expect(page.locator('.auth-error-dialog p')).toContainText('Parolele trebuie să coincidă');
  await page.locator('.auth-error-dialog button').click();
  expect(sessionRequests).not.toContain('password-update:Bearer mock-recovery-token');
  await form.locator('[name="password"]').fill('SyntheticTestOnly123!');
  await form.locator('[name="confirm_password"]').fill('SyntheticTestOnly123!');
  await form.locator('button').click();
  await expect(page.locator('.auth-error-dialog p')).toContainText('Parola a fost actualizată');
  expect(sessionRequests).toContain('password-update:Bearer mock-recovery-token');
  expect(sessionRequests).toContain('logout');
  expect(await page.evaluate(()=>localStorage.getItem('brosura-auth-v1'))).toBeNull();verify();
 });
}
test('recovery without token never opens a reset form or dashboard',async({page})=>{
 const verify=await setup(page);
 await page.goto(origin+'/login#type=recovery');
 await expect(page.locator('.auth-error-dialog p')).toContainText('Linkul este invalid sau a expirat');
 await expect(page.locator('#password-recovery-form')).toHaveCount(0);verify();
});

test('Users blocks and unblocks a consumer account from its own record',async({page})=>{
 const verify=await setup(page,{authenticatedRole:'admin',adminCatalogue:[]});
 const id=business.id,actions=[];let status='active',releaseInitialList;
 const initialList=new Promise(resolve=>{releaseInitialList=resolve});
 const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST, OPTIONS'};
 await page.route('**/rpc/admin_accounts',async route=>{
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
  const {p_action:action,p_data:data}=route.request().postDataJSON();actions.push([action,data]);
  if(action==='list'&&actions.length===1)await initialList;
  const row={kind:data.kind,id,label:'Test account',email:'demo@example.invalid',status};
  let json={enabled:true,worker:true,rows:[row]};
  if(action==='preview')json={...row,token:'review-only',challenge:'DELETE 00000011',block_challenge:'BLOCK 00000011',
   can_block:status!=='blocked',can_unblock:status==='blocked',counts:{sessions:2},enabled:true,worker:true,preserve_login:true};
  if(action==='block'||action==='unblock'){status=action==='block'?'blocked':'active';json={state:'complete',status}}
  return route.fulfill({headers,json});
 });
 await mockSignIn(page,'/admin');
 await page.setViewportSize({width:390,height:844});
 const row=page.locator('.account-panel article').filter({hasText:'Test account'});
 const dialog=page.locator('#account-dialog');
 const open=async action=>{
  await row.locator('summary').click();
  await row.locator('[data-action="admin-account-open-'+action+'"]').click();
 };
 await page.locator('[data-action="admin-area"][data-key="users"]').click();
 await page.locator('#account-query').fill('demo@example.invalid');
 releaseInitialList();
 await expect(row).toBeVisible();
 await expect(page.locator('#account-query')).toHaveValue('demo@example.invalid');
 await page.locator('#account-directory-search button').click();
 await open('block');
 await expect(dialog).toContainText('Utilizatori');
 await dialog.locator('#account-reason').selectOption('testing');
 await dialog.locator('#account-confirm').fill('BLOCK WRONG');
 await dialog.locator('[data-action="admin-account-block"]').click();
 expect(actions.filter(([action])=>action==='block')).toHaveLength(0);
 await dialog.locator('#account-confirm').fill('BLOCK 00000011');
 page.once('dialog',d=>d.accept());await dialog.locator('[data-action="admin-account-block"]').click();
 await expect(row.locator('.admin-status-mark')).toHaveAttribute('data-status','blocked');
 await expect(page.locator('#account-query')).toHaveValue('demo@example.invalid');
 await open('unblock');
 await dialog.locator('#account-reason').selectOption('testing');
 page.once('dialog',d=>d.accept());await dialog.locator('[data-action="admin-account-unblock"]').click();
 await expect(row.locator('.admin-status-mark')).toHaveAttribute('data-status','active');
 expect(actions.some(([action,data])=>action==='list'&&data.query==='demo@example.invalid')).toBe(true);
 expect(actions.find(([action])=>action==='block')[1].kind).toBe('consumer');
 expect(actions.find(([action])=>action==='unblock')[1].kind).toBe('consumer');
 expect(await page.evaluate(()=>document.body.scrollWidth<=innerWidth)).toBeTruthy();verify();
});

for(const route of ['/cabinet','/business/cabinet']){
 test('suspended or blocked sign-in shows a visible error dialog: '+route,async({page})=>{
  const verify=await setup(page);
  await page.route('**/auth/v1/token?grant_type=password',r=>r.request().method()==='OPTIONS'?r.fulfill({status:204,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST, OPTIONS'}}):r.fulfill({status:400,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'},json:{error_code:'user_banned',msg:'User is banned'}}));
  await mockSignIn(page,route);
  const dialog=page.getByRole('alertdialog');
  await expect(dialog).toBeVisible();await expect(dialog).toContainText('suspendat sau blocat');await expect(dialog).toContainText('Contactează administratorul');
  await expect(dialog.getByRole('button')).toBeFocused();await dialog.getByRole('button').click();await expect(dialog).toHaveCount(0);verify();
 });
}
test('affiliate banned sign-in shows red error dialog',async({page})=>{
 const {portalHtml,portalScript,portalCss}=await import('../api/affiliate-portal.mjs');
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.context().route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.origin===origin){
   if(u.searchParams.get('asset')==='js')return route.fulfill({contentType:'application/javascript',body:portalScript});
   if(u.searchParams.get('asset')==='css')return route.fulfill({contentType:'text/css',body:portalCss});
   return route.fulfill({contentType:'text/html',body:portalHtml({url:backend,key:env.BROSURA_TEST_SUPABASE_KEY,businessUrl:origin+'/business',lang:'ro'},false)});
  }
  if(u.origin!==backend)return route.abort();
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST, OPTIONS'};
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
  if(u.pathname.endsWith('/token'))return route.fulfill({status:400,headers,json:{error_code:'user_banned',msg:'User is banned'}});
  return route.abort();
 });
 await page.goto(origin+'/affiliate-test?lang=ro');
 await expect(page.locator('input[name="name"]')).toBeVisible();
 await page.getByRole('button',{name:'Ai deja un cont? Autentifică-te'}).click();
 await page.locator('input[name="email"]').fill('fixture@example.invalid');await page.locator('input[name="password"]').fill('SyntheticTestOnly123!');
 await page.locator('form button[type="submit"]').click();
 await expect(page.getByRole('alertdialog')).toContainText('suspendat sau blocat');
 await expect(page.getByRole('alertdialog').getByRole('button')).toBeFocused();
 await page.getByRole('alertdialog').getByRole('button').click();await expect(page.getByRole('alertdialog')).toHaveCount(0);expect(errors).toEqual([]);
});

test('Notify sends one in-app message from an active consumer record',async({page})=>{
 const verify=await setup(page,{authenticatedRole:'admin',adminCatalogue:[]});
 const id=business.id,actions=[];
 const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST, OPTIONS'};
 await page.route('**/rpc/admin_accounts',async route=>{
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
  const {p_action:action,p_data:data}=route.request().postDataJSON();
  actions.push([action,data]);
  const account={kind:'consumer',id,label:'Inbox fixture',email:'inbox@example.invalid',status:'active'};
  const json=action==='preview'?{...account,enabled:true,token:'review-only'}:action==='notify'?{state:'complete'}:{rows:[account]};
  return route.fulfill({headers,json});
 });
 await mockSignIn(page,'/admin');
 await page.locator('[data-action="admin-area"][data-key="users"]').click();
 const row=page.locator('.account-panel article').filter({hasText:'Inbox fixture'});
 await row.locator('summary').click();
 await row.locator('[data-action="admin-account-open-notify"]').click();
 const dialog=page.locator('#account-dialog');
 await expect(dialog).toContainText('Inbox fixture');
 await dialog.locator('#account-notice-title').fill('Synthetic notice');
 await dialog.locator('#account-notice-message').fill('One inbox only');
 page.once('dialog',request=>request.accept());
 await dialog.locator('[data-action="admin-account-notify"]').click();
 await expect(page.locator('.account-panel [role="status"]')).toContainText('Notificarea a fost trimisă');
 expect(actions.filter(([action])=>action==='notify')).toEqual([['notify',{kind:'consumer',id,token:'review-only',title:'Synthetic notice',message:'One inbox only'}]]);
 verify();
});

test('Businesses and Users show status icons next to account names',async({page})=>{
 const businessStatuses=['active','suspended','paused','pending','blocked'];
 const consumerStatuses=['active','suspended','blocked'];
 const catalogue=businessStatuses.map((status,i)=>({...business,id:business.id.slice(0,-1)+i,name:'Business '+status,access_status:status,items:[]}));
 const verify=await setup(page,{authenticatedRole:'admin',adminCatalogue:catalogue});
 await page.route('**/rpc/admin_accounts',async route=>{
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST, OPTIONS'};
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
  expect(route.request().postDataJSON().p_data.kind).toBe('consumer');
  const rows=consumerStatuses.map((status,i)=>({kind:'consumer',id:business.id.slice(0,-1)+i,label:'Consumer '+status,email:'fixture@example.invalid',status}));
  return route.fulfill({headers,json:{rows}});
 });
 await mockSignIn(page,'/admin');
 await page.locator('[data-action="admin-area"][data-key="businesses"]').click();
 for(const status of businessStatuses){
  const mark=page.locator('.admin-business h2 .admin-status-mark[data-status="'+status+'"]');
  await expect(mark).toBeVisible();await expect(mark).toHaveAttribute('aria-label',/\S+/);
 }
 await page.locator('[data-action="admin-area"][data-key="users"]').click();
 for(const status of consumerStatuses){
  const mark=page.locator('.account-panel article b .admin-status-mark[data-status="'+status+'"]');
  await expect(mark).toBeVisible();await expect(mark).toHaveAttribute('aria-label',/\S+/);
 }
 verify();
});

test('administrator edits profile information without destructive action reason',async({page})=>{
 const verify=await setup(page,{authenticatedRole:'admin',adminCatalogue:[]});const id=business.id,actions=[];let name='Initial customer';
 await page.route('**/rpc/admin_accounts',async route=>{
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST, OPTIONS'};
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
  const {p_action:a,p_data:p}=route.request().postDataJSON();actions.push([a,p]);
  const row={kind:p.kind,id,label:name,email:'demo@example.invalid',status:'active'};
  let json={enabled:true,worker:true,email_blocking:true,rows:[row]};
  if(a==='preview')json={...row,token:'review-only',challenge:'DELETE 00000011',can_edit:true,details:{name,email:'demo@example.invalid',phone:'069123456',language:'ro',confirmed:true},counts:{sessions:2},enabled:true,worker:true,blocked:null};
  if(a==='edit'){name=p.fields.name;json={state:'complete'}}
  return route.fulfill({headers,json});
 });
 await mockSignIn(page,'/admin');await page.locator('[data-action="admin-area"][data-key="users"]').click();
 await page.locator('.account-panel article summary').click();
 await page.locator('[data-action="admin-account-edit"]').click();
 await expect(page.locator('#account-dialog #account-reason')).toHaveCount(0);
 await expect(page.locator('#account-edit-name')).toHaveValue('Initial customer');await expect(page.locator('#account-edit-email')).toHaveAttribute('readonly','');
 await page.locator('#account-edit-name').fill('Corrected customer');await page.locator('#account-edit-language').selectOption('en');
 await page.locator('[data-action="admin-account-save"]').click();await expect(page.locator('.account-panel article')).toContainText('Corrected customer');
 expect(actions.filter(([a])=>a==='edit')).toEqual([['edit',{kind:'consumer',id,token:'review-only',fields:{name:'Corrected customer',language:'en'}}]]);verify();
});

test('affiliate admin verifies existing authenticator on the same page and gates privileged data',async({page})=>{
 const {portalHtml,portalScript,portalCss}=await import('../api/affiliate-portal.mjs');
 const id='77000000-0000-4000-8000-000000000077',uid='77000000-0000-4000-8000-000000000099';
 const account={id:'77000000-0000-4000-8000-000000000123',display_name:'Affiliate fixture',status:'active'};
 let elevated=false,attempts=0,privileged=0,redirects=0;
 await page.addInitScript(({uid})=>{for(const key of ['brosura-auth-v1','brosura-affiliate-auth-v1'])localStorage.setItem(key,JSON.stringify({access_token:'fixture',refresh_token:'fixture-refresh',expires_at:4102444800,user:{id:uid}}))},{uid});
 await page.context().route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.origin===origin){
   if(u.pathname==='/admin')redirects++;
   if(u.searchParams.get('asset')==='js')return route.fulfill({contentType:'application/javascript',body:portalScript});
   if(u.searchParams.get('asset')==='css')return route.fulfill({contentType:'text/css',body:portalCss});
   return route.fulfill({contentType:'text/html',body:portalHtml({url:backend,key:env.BROSURA_TEST_SUPABASE_KEY,businessUrl:origin+'/business',lang:'en'},true)});
  }
  if(u.origin!==backend)return route.abort();
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST, GET, OPTIONS'};
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
  if(u.pathname.endsWith('/admin_mfa_status'))return route.fulfill({headers,json:{is_admin:true,required:true,elevated:elevated&&route.request().headers().authorization==='Bearer elevated-fixture',activated:true,factors:[{id,status:'verified'}]}});
  if(u.pathname.endsWith('/factors/'+id+'/challenge'))return route.fulfill({headers,json:{id:'challenge-fixture'}});
  if(u.pathname.endsWith('/factors/'+id+'/verify')){
   attempts++;if(route.request().postDataJSON().code!=='123456')return route.fulfill({status:422,headers,json:{message:'Invalid code'}});
   elevated=true;return route.fulfill({headers,json:{access_token:'elevated-fixture',refresh_token:'new-fixture',expires_in:3600,user:{id:uid}}});
  }
  if(u.pathname.endsWith('/affiliate_portal')){
   privileged++;expect(route.request().headers().authorization).toBe('Bearer elevated-fixture');
   return route.fulfill({headers,json:route.request().postDataJSON().p_action==='admin_list'?{total:1,accounts:[account]}:{is_admin:true,account:null}});
  }
  if(u.pathname.endsWith('/admin_accounts')){
   expect(route.request().headers().authorization).toBe('Bearer elevated-fixture');
   const {p_action,p_data}=route.request().postDataJSON();
   expect(p_data.kind).toBe('affiliate');expect(p_data.id).toBe(account.id);
   if(p_action==='preview')return route.fulfill({headers,json:{...account,label:account.display_name,enabled:true,can_block:true,token:'review-only',block_challenge:'BLOCK 00000123'}});
   expect(p_action).toBe('block');expect(p_data.confirmation).toBe('BLOCK 00000123');
   account.status='blocked';
   return route.fulfill({headers,json:{state:'complete',status:account.status}});
  }
  return route.abort();
 });
 await page.goto(origin+'/affiliate-admin?lang=en');
 const code=page.locator('#affiliate-admin-mfa-code');
 await expect(code).toBeVisible();expect(privileged).toBe(0);expect(redirects).toBe(0);
 await code.fill('111111');await page.getByRole('button',{name:'Verify',exact:true}).click();await expect(page.getByRole('alertdialog')).toContainText('Verification failed');await page.getByRole('alertdialog').getByRole('button').click();expect(privileged).toBe(0);
 await code.fill('123456');await page.getByRole('button',{name:'Verify',exact:true}).click();
 await expect(page.getByText(account.display_name)).toBeVisible();
 expect(attempts).toBe(2);expect(privileged).toBe(2);expect(redirects).toBe(0);expect(new URL(page.url()).pathname).toBe('/affiliate-admin');
 const row=page.getByRole('row').filter({hasText:account.display_name});
 await row.locator('summary').click();
 await row.getByRole('button',{name:'Block',exact:true}).click();
 const dialog=page.getByRole('dialog');
 await expect(dialog).toContainText(account.id);
 await dialog.locator('[name="reason"]').selectOption('testing');
 await dialog.locator('[name="confirmation"]').fill('BLOCK 00000123');
 page.once('dialog',challenge=>challenge.accept());
 await dialog.getByRole('button',{name:'Block',exact:true}).click();
 await expect(row.locator('.admin-status-mark')).toHaveAttribute('data-status','blocked');
});

test('affiliate referrals, commissions and reports show the retained business name',async({page})=>{
 const {portalHtml,portalScript,portalCss}=await import('../api/affiliate-portal.mjs');
 const account={id:'77000000-0000-4000-8000-000000000123',display_name:'History Fixture',status:'active',referral_code:'history-fixture'};
 let linkReports=0;
 const referrals=[{business_id:null,business_name:'Former Studio',archived:true,access_status:'deleted',status_changed_at:'2026-12-14T12:00:00Z',status_reason:'policy',paid_months:1},{business_id:'77000000-0000-4000-8000-000000000124',business_name:'Current Studio',access_status:'suspended',status_changed_at:'2026-12-13T12:00:00Z'}];
 await page.addInitScript(()=>{for(const key of ['brosura-auth-v1','brosura-affiliate-auth-v1'])localStorage.setItem(key,JSON.stringify({access_token:'fixture',expires_at:4102444800}))});
 await page.context().route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.origin===origin){
   if(u.searchParams.get('asset')==='js')return route.fulfill({contentType:'application/javascript',body:portalScript});
   if(u.searchParams.get('asset')==='css')return route.fulfill({contentType:'text/css',body:portalCss});
   return route.fulfill({contentType:'text/html',body:portalHtml({url:backend,key:env.BROSURA_TEST_SUPABASE_KEY,businessUrl:origin+'/business',lang:'en'},true)});
  }
  if(u.origin!==backend)return route.abort();
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST, OPTIONS'};
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
  if(u.pathname.endsWith('/admin_mfa_status'))return route.fulfill({headers,json:{is_admin:true,required:true,elevated:true,activated:true,factors:[]}});
  if(u.pathname.endsWith('/affiliate_click_count'))return route.fulfill({headers,json:0});
  if(u.pathname.endsWith('/affiliate_link_report')){
   linkReports++;
   return route.fulfill({headers,json:{rows:[],totals:{}}});
  }
  if(u.pathname.endsWith('/affiliate_portal')){
   const {p_action,p_data}=route.request().postDataJSON();
   if(p_action==='admin_list')return route.fulfill({headers,json:{total:1,accounts:[account]}});
   const businesses=p_data?.offset===50?[{...referrals[0],business_name:'Another Former Studio'}]:referrals;
   return route.fulfill({headers,json:{account,is_admin:true,totals:{},referrals:businesses,referral_count:51,
    commissions:[{...referrals[0],service_month:'2026-12-01',amount_bani:12345}]}});
  }
  return route.abort();
 });
 await page.goto(origin+'/affiliate-admin?lang=en');await page.getByRole('button',{name:'Open',exact:true}).click();
 await page.getByRole('button',{name:'Businesses',exact:true}).click();
 const former=page.getByRole('row').filter({hasText:'Former Studio (Deleted)'});
 await expect(former).toBeVisible();await expect(former).toContainText('Policy violation');await expect(former.getByRole('button')).toHaveCount(0);
 await expect(page.getByRole('row').filter({hasText:'Current Studio (Suspended)'})).toBeVisible();
 await page.getByRole('button',{name:'Commissions',exact:true}).click();
 await expect(former).toBeVisible();
 await page.getByRole('button',{name:'Reports',exact:true}).click();
 await expect(former).toBeVisible();
 await expect.poll(()=>linkReports).toBe(1);
 const from=page.locator('input[name="from"]');
 await from.fill('2026-12-01');
 await page.locator('form').filter({has:from}).locator('button[type="submit"]').click();
 await expect.poll(()=>linkReports).toBe(2);
 await page.getByRole('button',{name:'Next',exact:true}).click();
 await expect(page.getByRole('row').filter({hasText:'Another Former Studio (Deleted)'})).toBeVisible();
 await expect(from).toHaveValue('2026-12-01');
 expect(linkReports).toBe(2);
});

test('product and service share a single photo picker, with checkout just above visibility',async({page})=>{
 const ownerWorkspace={business:{...business},pending:{},items:[item],actions:[],design:null};
 const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace,discoveryBusinesses:[ownerWorkspace.business],discoveryItems:ownerWorkspace.items});
 await page.setViewportSize({width:320,height:740});
 await mockSignIn(page,'/business/cabinet');
 await page.locator('.workspace-sub-nav [data-key="products"]').click();
 await page.locator('[data-action="biz-item-new"]').click();
 const form=page.locator('#biz-item'),picker=form.locator('.item-photo-picker'),photo=picker.getByLabel('Adaugă o fotografie'),checkout=form.locator('.payment-plus-setting');
 await expect(form.locator('input[type="file"]')).toHaveCount(1);
 await expect(form.locator('[data-payment-demo]')).toHaveCount(0);
 await expect(picker.locator('svg')).toBeVisible();
 expect(await checkout.evaluate(el=>({
  afterPhoto:el.previousElementSibling?.matches('.item-photo-picker'),
  beforeVisibility:!!el.nextElementSibling?.querySelector('[name="published"]')
 }))).toEqual({afterPhoto:true,beforeVisibility:true});
 await photo.setInputFiles({name:'photo.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aZxoAAAAASUVORK5CYII=','base64')});
 await expect(picker.locator('img')).toHaveAttribute('src',/^blob:/);
 await expect(picker.getByLabel('Adaugă o fotografie')).toHaveCount(1);
 await form.locator('[name="kind"]').selectOption('service');
 await expect(form.locator('input[type="file"]')).toHaveCount(1);
 await expect(picker.locator('img')).toBeVisible();
 await checkout.getByRole('switch').click();
 await expect(page.locator('.billing-modal [data-payment-product-example]')).toBeVisible();
 await expect(form.locator('[data-payment-demo]')).toHaveCount(0);
 verify();
});

test('standard Business owner can enable, publish, and remove a checkout link',async({page})=>{
 const link='https://shop.example.invalid/pay?item=fixture&currency=MDL';
 const liveItem={...item,destination_url:null};
 const ownerWorkspace={business:{...business,design:{inside:'photo-journal'}},pending:{},items:[liveItem],actions:[],design:null,plan:'standard'};
 const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace,discoveryBusinesses:[ownerWorkspace.business],discoveryItems:ownerWorkspace.items});
 await mockSignIn(page,'/business/cabinet');
 await page.locator('.workspace-sub-nav [data-key="products"]').click();
 const edit=page.locator('[data-action="biz-item-edit"]').first(),form=page.locator('#biz-item'),toggle=form.locator('[data-action="biz-payment-toggle"]'),url=form.locator('[name="destination_url"]'),modal=page.locator('.billing-modal');
 await edit.click();
 await expect(url).toBeDisabled();
 await toggle.click();
 await expect(toggle).toHaveAttribute('aria-checked','true');
 await expect(modal).toContainText('Lipește propriul link de plată');
 await expect(modal.locator('[data-payment-product-example]')).toBeVisible();
 await modal.getByRole('button',{name:'Am înțeles'}).click();
 await expect(url).toBeEditable();
 await url.fill('http://shop.example.invalid/pay');
 await form.getByRole('button',{name:'Salvează',exact:true}).click();
 await expect(form.locator('.item-save-status')).toContainText('link de plată valid');
 expect(ownerWorkspace.actions).not.toContain('item');
 await url.fill(link);
 await form.getByRole('button',{name:'Salvează',exact:true}).click();
 await expect(page.locator('.biz-status')).toContainText('salvate în schiță');
 expect(ownerWorkspace.itemPatches[liveItem.id].destination_url).toBe(link);
 expect(liveItem.destination_url).toBeNull();
 await page.locator('.workspace-action-bar [data-action="biz-publish-workspace"]').click();
 await expect(page.locator('#brochure-published-title')).toBeVisible();
 expect(liveItem.destination_url).toBe(link);
 await page.locator('#modal-root button[data-action="close"]').click();
 await expect(form).toHaveCount(0);
 await edit.click();
 await expect(url).toHaveValue(link);
 await toggle.click();
 await expect(url).toBeDisabled();
 await form.getByRole('button',{name:'Salvează',exact:true}).click();
 await expect(page.locator('.biz-status')).toContainText('salvate în schiță');
 expect(liveItem.destination_url).toBe(link);
 await page.locator('.workspace-action-bar [data-action="biz-publish-workspace"]').click();
 await expect(page.locator('#brochure-published-title')).toBeVisible();
 expect(liveItem.destination_url).toBeNull();
 verify();
});

for(const kind of ['product','service'])test('public item details use the merchant checkout URL for '+kind,async({page})=>{
 const link='https://shop.example.invalid/pay?item=fixture&currency=MDL';
 const title=kind==='product'?'Cafea de origine':'Consultație pentru cafea';
 const description='Descoperă metode de preparare pentru cafeaua de origine.';
 const verify=await setup(page,{discoveryItems:[{...item,kind,title_ro:title,description_ro:description,destination_url:link}]});
 await page.goto(origin+'/architecture-fixture');
 const checkout=page.locator('a.item-payment-button');
 await expect(checkout).toHaveCount(0);
 await page.locator('.item-details-link').first().click();
 await expect(checkout).toHaveAttribute('href',link);
 await expect(checkout).toHaveAttribute('target','_blank');
 await expect(checkout).toHaveAttribute('rel','noopener noreferrer ugc nofollow');
 await expect(checkout).toContainText(kind==='product'?'Cumpără':'Plătește');
 const url=origin+'/architecture-fixture/'+item.id;
 const canonical=page.locator('head link[rel="canonical"]');
 await expect(canonical).toHaveAttribute('href',url);
 await expect(page).toHaveTitle(title+' · '+business.name+' | Broșura.md');
 await expect(page.locator('head meta[name="description"]')).toHaveAttribute('content',description);
 await expect(page.locator('head meta[property="og:image"]')).toHaveAttribute('content',/\/api\/business-og\?slug=architecture-fixture&v=/);
 await page.goto(url);
 await expect(checkout).toHaveAttribute('href',link);
 await expect(canonical).toHaveAttribute('href',url);
 verify();
});

test('business public free text rejects links but dedicated contact inputs remain separate',async({page})=>{const ownerWorkspace={business:{...business},pending:{},items:[item],actions:[],design:null};const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace,discoveryBusinesses:[ownerWorkspace.business],discoveryItems:ownerWorkspace.items});await mockSignIn(page,'/business/cabinet');const form=page.locator('#biz-details');await expect(form).toBeVisible();await form.locator('[name="name"]').fill('https://example.invalid');await form.getByRole('button',{name:'Salvează',exact:true}).click();await expect(page.locator('.biz-status')).toContainText('Linkurile externe nu sunt permise');expect(ownerWorkspace.actions).not.toContain('business');verify();});

test('new business cover help stays beside the selector and reserves a screenshot slot',async({page})=>{
 const verify=await setup(page,{authenticatedRole:'owner',discoveryBusinesses:[],discoveryItems:[]});
 await mockSignIn(page,'/business/cabinet');
 const gallery=page.locator('.setup-template-gallery');await expect(gallery).toBeVisible();
 const cover=gallery.locator('[data-action="template-setup-side"][data-key="cover"]'),inside=gallery.locator('[data-action="template-setup-side"][data-key="inside"]');
 await cover.click();
 const help=gallery.getByRole('button',{name:'Ce este coperta?'}),toolbar=gallery.locator('.setup-template-toolbar');
 for(const width of [320,390,1440]){
  await page.setViewportSize({width,height:844});await expect(help).toBeVisible();
  const geometry=await toolbar.evaluate(el=>{const tabs=el.querySelector('.studio-tabs').getBoundingClientRect(),btn=el.querySelector('.setup-cover-help').getBoundingClientRect(),bar=el.getBoundingClientRect();return {sameRow:Math.abs((tabs.top+tabs.bottom)/2-(btn.top+btn.bottom)/2)<2,sideBySide:btn.left>=tabs.right,contained:btn.right<=bar.right+1,overflow:el.scrollWidth>el.clientWidth+1}});
  expect(geometry).toEqual({sameRow:true,sideBySide:true,contained:true,overflow:false});
  await help.click();const modal=page.getByRole('dialog',{name:'Ce este coperta?'}),slot=modal.locator('[data-cover-directory-screenshot]');
  await expect(modal).toBeVisible();await expect(modal).toContainText('directorul public Broșura.md');await expect(modal).toContainText('de a te diferenția de alte afaceri');await expect(modal).not.toContainText('Când directorul este disponibil');
  await expect(slot).toBeVisible();await expect(slot.locator('img')).toHaveCount(0);
  const layout=await slot.evaluate(el=>{const r=el.getBoundingClientRect(),p=el.previousElementSibling.getBoundingClientRect(),ok=el.nextElementSibling.getBoundingClientRect();return {height:r.height,afterText:r.top>=p.bottom,beforeButton:ok.top>=r.bottom}});
  expect(layout.height).toBeGreaterThan(100);expect(layout.afterText).toBe(true);expect(layout.beforeButton).toBe(true);await modal.getByRole('button',{name:'OK',exact:true}).click();await expect(modal).toHaveCount(0);
 }
 await inside.click();await expect(help).toHaveCount(0);await cover.click();await expect(help).toBeVisible();verify();
});

test('existing business cover help stays on the template row and does not change the draft',async({page})=>{
 const ownerWorkspace={business:{...business},pending:{},items:[item],actions:[],design:null};
 const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace});
 await mockSignIn(page,'/business/cabinet');
 await page.locator('.workspace-sub-nav [data-key="design"]').click();
 await page.locator('[data-action="design-side"][data-key="inside"]').click();
 const toolbar=page.locator('.design-template-toolbar'),help=toolbar.getByRole('button',{name:'Ce este coperta?'});
 const modal=page.getByRole('dialog',{name:'Ce este coperta?'});
 for(const width of [320,390,1440]){
  await page.setViewportSize({width,height:844});
  const shape=await toolbar.evaluate(el=>{const tabs=el.querySelector('.studio-tabs').getBoundingClientRect(),btn=el.querySelector('.setup-cover-help').getBoundingClientRect(),bar=el.getBoundingClientRect();return {aligned:Math.abs((tabs.top+tabs.bottom-btn.top-btn.bottom)/2)<2,onRight:btn.left>=tabs.right,contained:btn.right<=bar.right+1}});
  expect(shape).toEqual({aligned:true,onRight:true,contained:true});
  await help.click();await expect(modal).toContainText('Când se lansează directorul public Broșura.md');await expect(modal).toContainText('deschidă broșura');
  const slot=modal.locator('[data-cover-directory-screenshot]');await expect(slot).toBeVisible();await expect(slot.locator('img')).toHaveCount(0);
  expect((await slot.boundingBox()).height).toBeGreaterThan(100);
  if(width===320)await page.goBack();else await modal.getByRole('button',{name:'Închide'}).click();
  await expect(modal).toHaveCount(0);await expect(help).toBeFocused();
 }
 await toolbar.getByRole('button',{name:'Copertă'}).click();
 await help.click();await expect(modal).toBeVisible();await modal.getByRole('button',{name:'OK',exact:true}).click();
 await expect(modal).toHaveCount(0);
 await page.locator('.workspace-sub-nav [data-key="images"]').click();
 const imageHelp=page.locator('.business-cover-heading').getByRole('button',{name:'Ce este coperta?'});
 for(const width of [320,390,1440]){
  await page.setViewportSize({width,height:844});await expect(imageHelp).toBeVisible();
  const aligned=await page.locator('.business-cover-heading').evaluate(el=>{const a=el.querySelector('h3').getBoundingClientRect(),b=el.querySelector('button').getBoundingClientRect(),r=el.getBoundingClientRect();return b.left>=a.right&&Math.abs((a.top+a.bottom-b.top-b.bottom)/2)<2&&b.right<=r.right+1});
  expect(aligned).toBeTruthy();
  await imageHelp.click();await expect(modal).toContainText('Când se lansează directorul public Broșura.md');
  await expect(modal.locator('[data-cover-directory-screenshot]')).toBeVisible();
  if(width===320)await page.goBack();else await modal.getByRole('button',{name:'OK',exact:true}).click();
  await expect(modal).toHaveCount(0);await expect(imageHelp).toBeFocused();
  await expect(page.locator('.business-images-panel')).toBeVisible();
 }
 expect(ownerWorkspace.actions.filter(a=>['publish','design-save','business'].includes(a))).toEqual([]);verify();
});

test('Darkroom uses its matched cover, working restoration slider and an aligned 3 + 4 toolbar',async({page},testInfo)=>{
 const ownerWorkspace={business:{...business},pending:{},items:[item],actions:[],design:null};
 const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace});
 await mockSignIn(page,'/business/cabinet');
 await expect(page.locator('#biz-details')).toBeVisible();
 for(const width of [320,390,1440]){
  await page.setViewportSize({width,height:844});
  const demo=await page.evaluate(()=>{
   const id='darkroom',coverId=interiorCoverPairs[id],b=templateExampleBusiness('inside',id),cover=templateExampleBusiness('cover',coverId);
   const app=document.querySelector('#app');app.className='public-brochure-page';app.innerHTML=signatureBrochure(b,true)+matchedCoverRender(cover,cover.design,coverPreset(coverId),true);
   return {brand:b.name,coverBrand:cover.name,coverId,selectable:['inside','cover'].every(side=>availableTemplatePresets(side).some(p=>p.id===(side==='inside'?id:coverId)))};
  });
  expect(demo).toEqual({brand:'Cadru 36',coverBrand:'Cadru 36',coverId:'cv-darkroom',selectable:true});
  const toolbar=page.locator('.darkroom-dock .brochure-header-tools');
  const layout=await toolbar.evaluate(node=>{
   const bs=[...node.querySelectorAll('button')],r=bs.map(b=>b.getBoundingClientRect()),d=node.querySelector('.brochure-tools-divider').getBoundingClientRect();
   return {actions:bs.map(b=>b.dataset.kind||b.dataset.action),aligned:r.every(b=>Math.abs(b.y-r[0].y)<1&&b.width>=26),split:d.left-r[2].right>=6&&r[3].left-d.right>=6,overflow:document.documentElement.scrollWidth>document.documentElement.clientWidth};
  });
  expect(layout).toEqual({actions:['contacts','hours','address','favorites','webFollows','alerts','share'],aligned:true,split:true,overflow:false});
  await expect(page.locator('.signature-darkroom .premium-item-darkroom')).toHaveCount(9);
  const aboutContrast=await page.locator('.signature-darkroom .sig-about').evaluate(card=>{
   const text=card.querySelector('p');
   const luminance=rgb=>rgb.match(/[\d.]+/g).slice(0,3).map(v=>Number(v)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
   const ratio=()=>{const a=luminance(getComputedStyle(text).color),b=luminance(getComputedStyle(card).backgroundColor);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)};
   const defaults=ratio(), brochure=card.closest('.signature-darkroom'),oldStyle=brochure.getAttribute('style');
   brochure.style.setProperty('--design-paper','#161d1a');brochure.style.setProperty('--design-paper-ink','#fff');
   const custom=ratio();brochure.setAttribute('style',oldStyle);return {defaults,custom};
  });
  expect(aboutContrast.defaults).toBeGreaterThanOrEqual(4.5);
  expect(aboutContrast.custom).toBeGreaterThanOrEqual(4.5);
  const composition=await page.locator('.darkroom-stage').evaluate(stage=>{
   const rect=s=>stage.querySelector(s).getBoundingClientRect();
   const photo=rect('.darkroom-image'),name=rect('.darkroom-name'),logo=rect('.darkroom-seal .sig-logo'),meta=rect('.sig-meta');
   return {overlap:name.left<photo.right&&name.right>photo.right,inside:name.top>photo.top&&name.bottom<photo.bottom,sealBelow:logo.top>=name.bottom&&logo.left>photo.right,metaAbove:meta.bottom<=name.top};
  });
  expect(composition).toEqual({overlap:true,inside:true,sealBelow:true,metaAbove:true});

  const cover=page.locator('.mc-cv-darkroom');
  await expect(cover).toHaveAttribute('data-matching-interior','darkroom');
  await expect(cover.locator('.mc-title')).toHaveText('Cadru 36');
  await expect(cover.locator('.mc-photo img')).toHaveAttribute('src',/darkroom-portrait-v2\.webp$/);
  if(width===390)await testInfo.attach('darkroom-mobile',{body:await page.locator('header.premium-hero-darkroom').screenshot(),contentType:'image/png'});
  const stage=page.locator('.signature-darkroom .compare-stage');
  await stage.scrollIntoViewIfNeeded();
  await expect.poll(()=>stage.locator('img').evaluateAll(imgs=>imgs.map(img=>img.complete&&img.naturalWidth>0))).toEqual([true,true]);
  await expect(stage.locator('.compare-before')).toHaveAttribute('src',/darkroom-mono-v2\.webp$/);
  const handle=stage.locator('[data-compare-handle]');
  await expect(handle).toHaveAttribute('aria-valuenow','50');
  await handle.press('ArrowRight');
  await expect(handle).toHaveAttribute('aria-valuenow','52');
 }
 await page.evaluate(()=>{
  const b=templateExampleBusiness('inside','darkroom');b.contacts.addressPublic=false;b.design.showBanner=false;b.name='International Analogue Equipment Repair Workshop';
  document.querySelector('#app').innerHTML=signatureBrochure(b,true);
 });
 await expect(page.locator('.darkroom-dock button')).toHaveCount(6);
 await expect(page.locator('.darkroom-dock .brochure-tools-divider')).toBeVisible();
 await expect(page.locator('.premium-hero-darkroom .darkroom-image')).toHaveCount(0);
 verify();
});

test('comparison follows a touch drag in fractional steps and stays steady in the viewport',async({browser})=>{
 const context=await browser.newContext({hasTouch:true,isMobile:true,viewport:{width:390,height:820},deviceScaleFactor:2});
 try{
  const page=await context.newPage(),ownerWorkspace={business:{...business},pending:{},items:[item],actions:[],design:null};
  const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace});
  await mockSignIn(page,'/business/cabinet');await expect(page.locator('#biz-details')).toBeVisible();
  await page.evaluate(()=>{
   const app=document.querySelector('#app');app.className='public-brochure-page';app.innerHTML=signatureBrochure(templateExampleBusiness('inside','darkroom'),true);
  });
  const stage=page.locator('.signature-darkroom .compare-stage'),handle=stage.locator('[data-compare-handle]');
  await handle.scrollIntoViewIfNeeded();
  await expect.poll(()=>stage.locator('img').evaluateAll(imgs=>imgs.map(img=>img.complete&&img.naturalWidth>0))).toEqual([true,true]);
  const r=await handle.boundingBox(),s=await stage.boundingBox(),x=r.x+r.width/2,y=r.y+r.height/2;
  const cdp=await context.newCDPSession(page);
  try{
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
   for(const delta of [7,19,38,67,93]){
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+delta,y:y+7}]});
    await expect.poll(()=>stage.evaluate(el=>parseFloat(el.style.getPropertyValue('--split')))).toBeCloseTo(50+delta*100/s.width,0);
   }
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await expect(handle).not.toHaveClass(/compare-dragging/);
   await expect(handle).toHaveAttribute('aria-valuenow',String(Math.round(50+93*100/s.width)));
   expect(Math.abs((await stage.boundingBox()).y-s.y)).toBeLessThan(2);
  }finally{await cdp.detach()}
  verify();
 }finally{await context.close()}
});

test('Lightwell has a distinct responsive header, readable About text and a matched photo cover',async({page},testInfo)=>{
 const ownerWorkspace={business:{...business},pending:{},items:[item],actions:[],design:null};
 const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace});
 await mockSignIn(page,'/business/cabinet');await expect(page.locator('#biz-details')).toBeVisible();
 for(const width of [320,390,1440]){
  await page.setViewportSize({width,height:844});
  const pairs=await page.evaluate(()=>{
   const b=templateExampleBusiness('inside','lightwell'),c=templateExampleBusiness('cover','cv-lightwell'),app=document.querySelector('#app');
   app.className='public-brochure-page';app.innerHTML=signatureBrochure(b,true)+matchedCoverRender(c,c.design,coverPreset('cv-lightwell'),true);
   return {inside:b.name,cover:c.name,choices:availableTemplatePresets('cover').some(p=>p.id==='cv-lightwell')&&availableTemplatePresets('inside').some(p=>p.id==='lightwell')};
  });
  expect(pairs).toEqual({inside:'Sticla Vie',cover:'Sticla Vie',choices:true});
  const header=page.locator('.premium-hero-lightwell'),photo=header.locator('.lightwell-glazing img');
  await expect(header.locator('.lightwell-sill h1')).toHaveText('Sticla Vie');
  await expect.poll(()=>photo.evaluate(img=>img.naturalWidth)).toBe(680);
  const geometry=await header.locator('.lightwell-scene').evaluate(scene=>{
   const rect=s=>scene.querySelector(s).getBoundingClientRect(),img=rect('.lightwell-glazing'),rail=rect('.lightwell-column'),logo=rect('.sig-logo'),title=rect('h1'),style=getComputedStyle(scene.querySelector('.lightwell-glazing'));
   return {sideBySide:rail.left>=img.right-1&&logo.left>=rail.left,below:title.top>=img.bottom,clipped:style.clipPath.startsWith('polygon(')&&style.maskImage.includes('linear-gradient'),overflow:document.documentElement.scrollWidth>document.documentElement.clientWidth};
  });
  expect(geometry).toEqual({sideBySide:true,below:true,clipped:true,overflow:false});
  const toolbar=header.locator('.brochure-header-tools');
  expect(await toolbar.evaluate(el=>[...el.querySelectorAll('button')].map(b=>b.dataset.kind||b.dataset.action))).toEqual(['contacts','hours','address','favorites','webFollows','alerts','share']);
  assertSeparatedToolbar(await toolbar.evaluate(measureSeparatedToolbar),'Lightwell at '+width);
  await expect(page.locator('.signature-lightwell .premium-item-lightwell')).toHaveCount(3);
  const contrast=await page.locator('.signature-lightwell .sig-about').evaluate(card=>{
   const luminance=rgb=>rgb.match(/[\d.]+/g).slice(0,3).map(x=>Number(x)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
   const a=luminance(getComputedStyle(card.querySelector('p')).color),b=luminance(getComputedStyle(card).backgroundColor);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
  });
  expect(contrast).toBeGreaterThanOrEqual(4.5);
  const cover=page.locator('.mc-cv-lightwell');
  await expect(cover).toHaveAttribute('data-matching-interior','lightwell');
  await expect(cover.locator('.lightwell-glazing img')).toHaveAttribute('src',/lightwell-bloom\.webp$/);
  await expect(cover.locator('.sig-logo')).toHaveCount(0);
  const stage=page.locator('.signature-lightwell .compare-stage');
  await stage.scrollIntoViewIfNeeded();
  await expect.poll(()=>stage.locator('img').evaluateAll(imgs=>imgs.map(img=>img.naturalWidth))).toEqual([680,680]);
  await stage.locator('[data-compare-handle]').press('ArrowRight');
  await expect(stage.locator('[data-compare-handle]')).toHaveAttribute('aria-valuenow','52');
  if(width===390)await testInfo.attach('lightwell-mobile',{body:await header.screenshot(),contentType:'image/png'});
 }
 await page.evaluate(()=>{
  const b=templateExampleBusiness('inside','lightwell');b.design.showBanner=false;b.contacts.addressPublic=false;
  document.querySelector('#app').innerHTML=signatureBrochure(b,true);
 });
 await expect(page.locator('.lightwell-scene .lightwell-glazing')).toHaveCount(0);
 await expect(page.locator('.lightwell-dock button')).toHaveCount(6);
 verify();
});

test('Ink Current uses offset panes and caption-over-photo cards for both catalogue sections',async({page},testInfo)=>{
 const ownerWorkspace={business:{...business},pending:{},items:[item],actions:[],design:null};
 const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace});
 await mockSignIn(page,'/business/cabinet');await expect(page.locator('#biz-details')).toBeVisible();
 for(const width of [320,390,1440]){
  await page.setViewportSize({width,height:844});
  const example=await page.evaluate(()=>{
   const slug='ink-current',cid=interiorCoverPairs[slug],b=templateExampleBusiness('inside',slug),c=templateExampleBusiness('cover',cid);
   const app=document.querySelector('#app');app.className='public-brochure-page';app.innerHTML=signatureBrochure(b,true)+matchedCoverRender(c,c.design,coverPreset(cid),true);
   return {inside:b.name,cover:c.name,available:availableTemplatePresets('inside').some(p=>p.id===slug)&&availableTemplatePresets('cover').some(p=>p.id===cid)};
  });
  expect(example).toEqual({inside:'Hârtie pe Apă',cover:'Hârtie pe Apă',available:true});
  const root=page.locator('.signature-ink-current'),header=root.locator('header.sig-hero'),cover=page.locator('.mc-cv-ink-current');
  await expect(header.locator('h1')).toHaveText('Hârtie pe Apă');
  await expect(header.locator('.ink-panes img')).toHaveCount(1);
  await expect.poll(()=>header.locator('.ink-panes img').evaluate(i=>i.naturalWidth)).toBe(690);
  const composition=await header.evaluate(el=>{
   const rect=s=>el.querySelector(s).getBoundingClientRect(), panes=el.querySelector('.ink-panes'),style=getComputedStyle(panes);
   return {titleAbove:rect('h1').bottom<=rect('.ink-panes').top,logoBelow:rect('.sig-logo').top>=rect('.ink-panes').bottom,mask:style.maskImage.includes('linear-gradient')&&style.clipPath.startsWith('polygon('),overflow:document.documentElement.scrollWidth>document.documentElement.clientWidth};
  });
  expect(composition).toEqual({titleAbove:true,logoBelow:true,mask:true,overflow:false});
  assertSeparatedToolbar(await header.locator('.brochure-header-tools').evaluate(measureSeparatedToolbar),'Ink Current at '+width);
  await expect(cover).toHaveAttribute('data-matching-interior','ink-current');
  await expect(cover.locator('.ink-panes img')).toHaveAttribute('src',/ink-current-flow\.webp$/);
  await expect(cover.locator('.sig-logo')).toHaveCount(0);
  for(const section of ['products','services']){
   const items=root.locator('.sig-section-'+section+' .premium-item-ink-current');
   await expect(items).toHaveCount(2);
   await expect(items.first().locator('.item-details-link')).toBeVisible();
   const layout=await items.first().evaluate(el=>{
    const rect=s=>el.querySelector(s).getBoundingClientRect(),p=rect('.premium-item-media'),t=rect('.ink-proof-title'),s=rect('.ink-proof-strip');
    return {captionOnPhoto:t.top>=p.top-1&&t.bottom<p.bottom,stripBelow:s.top>=p.bottom-1,detailOnStrip:!!el.querySelector('.ink-proof-strip .item-details-link')};
   });
   expect(layout).toEqual({captionOnPhoto:true,stripBelow:true,detailOnStrip:true});
  }
  const ratio=await root.locator('.sig-about').evaluate(card=>{
   const lum=c=>c.match(/[\d.]+/g).slice(0,3).map(v=>Number(v)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
   const a=lum(getComputedStyle(card.querySelector('p')).color),b=lum(getComputedStyle(card).backgroundColor);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
  });
  expect(ratio).toBeGreaterThanOrEqual(4.5);
  const slider=root.locator('[data-compare-handle]');await slider.press('ArrowRight');await expect(slider).toHaveAttribute('aria-valuenow','52');
  if(width===390)await testInfo.attach('ink-current-mobile',{body:await header.screenshot(),contentType:'image/png'});
 }
 await page.evaluate(()=>{
  const b=templateExampleBusiness('inside','ink-current');b.design.showBanner=false;b.contacts.addressPublic=false;
  b.items=b.items.map(i=>i.map((v,n)=>n===6?'':v));
  document.querySelector('#app').innerHTML=signatureBrochure(b,true);
 });
 await expect(page.locator('.ink-panes')).toHaveCount(0);
 await expect(page.locator('.ink-dock button')).toHaveCount(6);
 await expect(page.locator('.premium-item-ink-current.no-photo')).toHaveCount(4);
 verify();
});

for(const choose of [false,true]){
 test('visitor can register with '+(choose?'one category':'no categories'),async({page})=>{
  const signupBodies=[],verify=await setup(page,{signupAccepted:true,signupBodies});
  await page.goto(origin+'/cabinet');
  const form=page.locator('#auth-form');
  await form.locator('[name="name"]').fill('Fixture Visitor');
  await form.locator('[name="phone"]').fill('+37369123456');
  await form.locator('[name="email"]').fill('fixture@example.invalid');
  await form.locator('[name="password"]').fill('SyntheticTestOnly123!');
  await form.locator('button.btn').click();
  const picker=page.locator('.interest-modal');
  await expect(picker).toContainText(/opțional|optional/);
  if(choose){await picker.locator('[data-interest-key="accessories"]').check();await picker.locator('[data-action="interest-save"]').click()}
  else await picker.locator('[data-action="interest-skip"]').click();
  await expect.poll(()=>signupBodies.map(body=>body.data.visitor_interest_keys)).toEqual([choose?['accessories']:[]]);
  await expect(picker).toHaveCount(0);verify();
 });
}
test('zero interests do not block the cabinet and visitors can save or clear interests',async({page})=>{
 const interestWrites=[],verify=await setup(page,{authenticatedRole:'visitor',interests:[],interestWrites});
 await page.goto(origin+'/cabinet');
 if(await page.locator('#auth-form [name="name"]').count())await page.locator('[data-action="auth-switch"]').click();
 const form=page.locator('#auth-form');
 await form.locator('[name="email"]').fill('fixture@example.invalid');
 await form.locator('[name="password"]').fill('SyntheticTestOnly123!');
 await form.locator('button.btn').click();
 await expect(page.locator('.visitor-profile')).toBeVisible();
 await expect(page.locator('.interest-modal')).toHaveCount(0);
 await page.locator('[data-action="interest-edit"]').click();
 await page.locator('.interest-modal [data-interest-key="accessories"]').check();
 await page.locator('#interest-save').click();
 await expect(page.locator('.visitor-interest-tags span')).toHaveCount(1);
 await page.locator('[data-action="interest-edit"]').click();
 await page.locator('.interest-modal [data-interest-key="accessories"]').uncheck();
 await page.locator('#interest-save').click();
 await expect.poll(()=>interestWrites).toEqual([['accessories'],[]]);
 await expect(page.locator('.visitor-interest-tags span')).toHaveCount(0);
 await page.locator('.visitor-cabinet-nav a[href="/cabinet/favorites"]').click();
 await expect(page.locator('.cabinet-empty')).toBeVisible();verify();
});

for(const width of [390,1440]){
 test('business landing shows one full brochure and public template selection ('+width+'px)',async({page})=>{
  test.setTimeout(60000);
  await page.setViewportSize({width,height:880});
  const signupBodies=[],verify=await setup(page,{signupAccepted:true,signupBodies});
  await page.goto(origin+'/business');
  await expect(page.locator('.landing-hero-copy > h1')).toHaveText('Prezintă-ți afacerea în propriul stil.');
  await expect(page.locator('.landing-hero-copy > h2')).toHaveText('Atrage clienți noi și dă-le un motiv să revină.');
  for(const heading of ['h1','h2','.landing-kicker'])await expect(page.locator('.landing-hero-copy '+heading)).toHaveCSS('text-align','center');
  await expect(page.locator('.landing-hero-copy .landing-keep-word')).toHaveText('dă-le');
  await expect(page.locator('.landing-hero-copy .landing-keep-word')).toHaveCSS('white-space','nowrap');
  if(width===390)expect(await page.locator('.landing-hero').evaluate(el=>{const copy=el.querySelector('.landing-hero-copy').getBoundingClientRect(),phone=el.querySelector('.landing-phone').getBoundingClientRect(),card=el.getBoundingClientRect();return copy.width>phone.width+30&&copy.left>=card.left+6&&copy.right<=card.right-6;})).toBe(true);
  await expect(page.locator('.landing-hero-copy > p')).toHaveCount(0);
  const intro=page.locator('.landing-intro-explainer');
  await expect(intro.getByRole('heading',{name:'Ce este Broșura.md?'})).toHaveCount(1);
  await expect(intro).toContainText('Un mini-site complet personalizabil');
  await expect(intro).toContainText('produsele, serviciile, prețurile, ofertele, galeria foto și datele de contact');
  await expect(intro).toContainText('fără să îți scrie pentru fiecare detaliu');
  await expect(intro).toContainText('un design care te reprezintă');
  await expect(intro).toContainText('editezi și actualizezi broșura ușor');
  expect(await intro.evaluate(el=>el.previousElementSibling.classList.contains('landing-hero')&&el.nextElementSibling.classList.contains('landing-hero-video')&&el.nextElementSibling.nextElementSibling.classList.contains('landing-hero-actions')&&el.scrollWidth<=el.clientWidth+1)).toBe(true);
  expect(await page.locator('.landing-hero-copy').evaluate(el=>{const [h1,h2]=[el.querySelector('h1'),el.querySelector('h2')];return h1.scrollWidth<=h1.clientWidth+1&&h2.scrollWidth<=h2.clientWidth+1&&parseFloat(getComputedStyle(h2).fontSize)<parseFloat(getComputedStyle(h1).fontSize)})).toBe(true);
  const heroPhone=page.locator('.landing-hero .landing-phone-interior');
  await expect(heroPhone).toHaveCount(1);
  await expect(heroPhone).toContainText('Kinetic Studio');
  await expect(heroPhone.locator('.brochure-announcement')).toHaveCount(0);
  await expect(heroPhone.locator('.landing-phone-hit')).toHaveAttribute('data-key','inside:poster');
  await expect(page.locator('.landing-hero-copy')).not.toContainText(/\d+ lei/);
  await expect(page.locator('.landing-plan-price strong')).toHaveText('99 lei');
  await expect(page.locator('.landing-plan-price s')).toHaveText('169 lei');
  await expect(page.locator('.landing-plan-value')).toHaveText('Cam cât o cafea + o felie de cheesecake pe lună, pentru afacerea ta.');
  await expect(page.locator('.landing-plan-coffee-art')).toBeVisible();
  await expect(page.locator('.landing-plan-coffee-art [data-cheesecake-slice] ellipse')).toHaveCount(0);
  await expect(page.locator('.landing-plan-coffee-art [data-cheesecake-slice] path')).toHaveCount(3);
  const priceComposition=await page.locator('.landing-plan-price-group').evaluate(group=>{
   const bounds=group.getBoundingClientRect(),price=group.querySelector('.landing-plan-price').getBoundingClientRect(),art=group.querySelector('.landing-plan-coffee-art').getBoundingClientRect(),caption=group.querySelector('.landing-plan-value').getBoundingClientRect();
   return art.top>=price.bottom-1&&caption.top>=price.bottom-1&&art.right<=caption.left+1&&caption.right<=bounds.right+1&&Math.abs((art.top+art.bottom)-(caption.top+caption.bottom))<=2;
  });
  expect(priceComposition).toBe(true);
  await expect(page.locator('.landing-plan-section')).toContainText('Ofertă pe timp limitat');
  await expect(page.locator('.landing-plan-section')).toContainText('pentru totdeauna');
  await expect(page.locator('.landing-plan-section')).toContainText('40 de zile gratuite');
  await expect(page.locator('.landing-trial-no-card')).toHaveText('Începe gratis. Fără card bancar. Fără obligații.');
  await expect(page.getByRole('heading',{name:'De ce ai nevoie de Broșura.md?'})).toBeVisible();
  const why=page.locator('.landing-feature-section .landing-tool-grid');
  await expect(why.locator('article')).toHaveCount(6);
  for(const benefit of ['propriul mini-site','întregul catalog','notificări direct pe telefon','Direct de pe telefon','statistici avansate']){
   await expect(why).toContainText(benefit);
  }
  const cardColours=await why.locator('article').evaluateAll(cards=>cards.map(card=>{
   const style=getComputedStyle(card);
   return [style.backgroundColor,style.borderColor].join('/');
  }));
  expect(new Set(cardColours).size).toBe(1);
  await expect(why).toContainText('directorul public Broșura.md');
  await expect(why).not.toContainText('72 de ore');
  await expect(page.locator('.landing-plan-included')).toContainText('directorul public Broșura.md');
  await expect(page.locator('.landing-plan-section')).not.toContainText('72 de ore');
  await expect(page.locator('.landing-plan-included li')).toHaveCount(7);
  await expect(page.locator('.landing-showcase-grid .landing-phone-window')).toHaveCount(3);
  const lowerPhones=page.locator('.landing-showcase-grid .landing-phone-interior');
  expect(await lowerPhones.locator('.landing-phone-hit').evaluateAll(nodes=>nodes.map(n=>n.dataset.key))).toEqual(['inside:pearl-studio','inside:darkroom','inside:splitview']);
  const lowerDemos=await page.evaluate(()=>landingTemplateIds.map(id=>{
   const interior=templateExampleBusiness('inside',id),cover=templateExampleBusiness('cover',interiorCoverPairs[id]);
   const snapshot=b=>b.items.map(i=>[i[0],i[1],i[3],i[6],i[13],i[18]]);
   const photos=interior.items.map(i=>i[6]).filter(Boolean);
   return {id,name:interior.name,items:snapshot(interior),cover:snapshot(cover),photos,packages:interior.items.filter(i=>activePackages(i)).length,discounts:interior.items.filter(item=>itemHasOffer(item)).length,kinds:[...new Set(interior.items.map(i=>i[13]))]};
  }));
  expect(lowerDemos.map(d=>[d.id,d.name,d.items.length,d.packages])).toEqual([['pearl-studio','Herbarium Spa',11,2],['darkroom','Cadru 36',9,2],['splitview','Kiln & Linen',9,2]]);
  expect(lowerDemos[0].photos).toHaveLength(11);
  expect(lowerDemos[0].discounts).toBe(3);
  expect(lowerDemos[0].items.filter(item=>item[4]==='service')).toHaveLength(8);
  expect(lowerDemos[0].items.filter(item=>item[4]==='product')).toHaveLength(3);
  for(const [i,d] of lowerDemos.entries()){
   expect(d.items).toEqual(d.cover);
   expect(d.discounts).toBeGreaterThan(0);
   expect(d.kinds.sort()).toEqual(['product','service']);
   expect(new Set(d.photos).size).toEqual(d.photos.length);
   for(const photo of d.photos){const image=assets[new URL(photo).pathname];expect(image?.contentType).toBe('image/webp');expect(image.body.length).toBeGreaterThan(1000);}
   await expect(lowerPhones.nth(i).locator('[data-offer-item]')).toHaveCount(d.items.length);
   await expect(lowerPhones.nth(i).locator('.pkg-badge')).toHaveCount(2);
   await expect(lowerPhones.nth(i).locator('.brochure-announcement')).toHaveCount(1);
   const sectionOrder=scope=>scope.locator('.sig-section').evaluateAll(nodes=>nodes.map(n=>[...n.classList].find(c=>c.startsWith('sig-section-'))).filter(Boolean));
   const phoneOrder=await sectionOrder(lowerPhones.nth(i));
   expect(phoneOrder.slice(0,2)).toEqual(['sig-section-profile','sig-section-announcement']);
   await page.locator('.landing-showcase-grid .landing-example-open').nth(i).click();
   const example=page.locator('.brochure-preview-overlay');
   await expect(example.locator('.brochure-announcement')).toBeVisible();
   expect(await sectionOrder(example)).toEqual(phoneOrder);
   expect(await example.locator('[data-offer-item]').count()).toBe(d.items.length);
   if(d.id==='splitview')await expect(example.locator('.duet-profile-v2')).toBeVisible();
   await example.locator('.preview-close').click();
   await expect(example).toHaveCount(0);
  }

  // A live timer tick must not strip the promotional badges from the inert demo phones.
  await page.evaluate(()=>tickOffers());
  await expect(heroPhone.locator('.sig-section-products .discount-label')).toHaveCount(1);
  for(const [i,d] of lowerDemos.entries())await expect(lowerPhones.nth(i).locator('.discount-label')).toHaveCount(d.discounts);

  for(const viewportWidth of width===390?[320,390,560,760,768]:[width]){
   await page.setViewportSize({width:viewportWidth,height:880});
   const shells=await page.locator('.landing-phone').evaluateAll(nodes=>nodes.map(el=>{
    const {width,height}=el.getBoundingClientRect(),frame=getComputedStyle(el),screen=getComputedStyle(el.querySelector('.landing-phone-window'));
    return [Math.round(width),Math.round(height),frame.borderRadius,frame.backgroundImage,screen.borderWidth,screen.borderRadius];
   }));
   expect(shells).toEqual(Array(4).fill(shells[0]));
   const buttons=await page.locator('.landing-showcase-grid .landing-example-open').evaluateAll(nodes=>nodes.map(el=>[getComputedStyle(el).whiteSpace,el.scrollWidth<=el.clientWidth]));
   expect(buttons).toEqual(Array(3).fill(['nowrap',true]));
  }
  await page.setViewportSize({width,height:880});
  await page.locator('.landing-hero .landing-example-open').click();
  const overlay=page.locator('.brochure-preview-overlay');
  const posterItems=scope=>scope.locator('.signature-poster .sig-item-poster').evaluateAll(rows=>rows.map(row=>row.dataset.offerItem));
  for(const scope of [heroPhone,overlay]){
   await expect(scope.locator('.signature-poster .poster-heading .sig-brand')).toHaveText('Kinetic Studio');
   await expect(scope.locator('.sig-section-services .sig-item-poster .poster-caption').first()).toHaveCount(1);
   await expect(scope.locator('.signature-agency')).toHaveCount(0);
  }
  for(const scope of [heroPhone,overlay]){
   await expect(scope.locator('.sig-section-services .sig-item-poster')).toHaveCount(8);
   await expect(scope.locator('.sig-section-products .sig-item-poster')).toHaveCount(3);
   await expect(scope.locator('.sig-section-services .pkg-badge')).toHaveCount(2);
   await expect(scope.locator('.sig-section-products .pkg-badge')).toHaveCount(0);
   await expect(scope.locator('.sig-section-products .discount-label')).toHaveCount(1);
   for(const section of ['services','products']){
    const copy=scope.locator('.sig-section-'+section+' .sig-item-poster > .sig-item-copy');
    expect(await copy.count()).toBeGreaterThan(0);
    const spacing=await copy.evaluateAll(nodes=>nodes.map(node=>{
     const style=getComputedStyle(node);
     return [style.marginLeft,style.marginRight,style.marginTop];
    }));
    expect(spacing).toEqual(Array(spacing.length).fill(['16px','16px','6px']));
   }
  }
  const sharedDemo=await page.evaluate(()=>{
   const snapshot=b=>b.items.map(i=>[i[0],i[1],i[3],i[6],i[13],i[18]]);
   const interior=templateExampleBusiness('inside','poster'),cover=templateExampleBusiness('cover','poster');
   return {interior:snapshot(interior),cover:snapshot(cover),hero:snapshot(landingHeroBusiness()),photos:interior.items.map(i=>i[6]),sections:[interior.design.sections,landingHeroBusiness().design.sections]};
  });
  expect(sharedDemo.interior).toEqual(sharedDemo.hero);
  expect(sharedDemo.interior).toEqual(sharedDemo.cover);
  expect(sharedDemo.sections[0]).toEqual(sharedDemo.sections[1]);
  expect(new Set(sharedDemo.photos).size).toBe(11);
  for(const url of sharedDemo.photos){
   const image=assets[new URL(url).pathname];
   expect(image?.contentType).toBe('image/webp');
   expect(image.body.length).toBeGreaterThan(1000);
  }
  await overlay.locator('[data-offer-item$="/sample-poster-mat-session"] .pkg-badge').click();
  const posterPackage=page.locator('#preview-dialog-layer');
  await expect(posterPackage.locator('.offer-category')).toHaveText('Pilates la saltea');
  await expect(posterPackage.locator('.pkg-tier-line strong')).toHaveText(['1 ședință','3 ședințe','5 ședințe','10 ședințe']);
  expect(await posterPackage.locator('.pkg-current-price').allTextContents()).toEqual(await page.evaluate(()=>[250,690,1050,1900].map(money)));
  await expect(posterPackage.locator('.pkg-best')).toHaveCount(1);
  await page.goBack();
  await expect(posterPackage.locator('[data-package-offer]')).toHaveCount(0);
  const heroItems=await posterItems(heroPhone);
  expect(heroItems.length).toBeGreaterThan(0);
  expect(await posterItems(overlay)).toEqual(heroItems);
  await expect(overlay.locator('.brochure-announcement')).toHaveCount(0);
  await expect(overlay.locator('[data-landing-template-start]')).toBeVisible();
  await overlay.locator('.preview-close').click();
  await expect(overlay).toHaveCount(0);
  const trigger=page.getByRole('button',{name:'Explorează toate șabloanele'});
  await trigger.click();
  const gallery=page.getByRole('dialog',{name:'Toate șabloanele'});
  await expect(gallery).toBeVisible();
  expect(await gallery.locator('.preset-choice').count()).toBeGreaterThan(30);
  await gallery.getByRole('button',{name:'Închide'}).click();
  await expect(gallery).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await trigger.click();
  await gallery.locator('[data-key="inside:poster"]').click();
  await expect(overlay.locator('.poster-heading .sig-brand')).toHaveText('Kinetic Studio');
  expect(await posterItems(overlay)).toEqual(heroItems);
  await expect(overlay.locator('.sig-item-poster > .sig-item-copy').first()).toHaveCSS('margin-left','16px');
  await expect(overlay.locator('.sig-item-poster > .sig-item-copy').first()).toHaveCSS('margin-right','16px');
  await overlay.locator('.preview-close').click();
  await expect(gallery).toBeVisible();
  await gallery.locator('[data-key="inside:kinetic-studio"]').click();
  await expect(overlay).toContainText('KINETIC REFORMER CLUB');
  {
   const scope=overlay;
   await expect(scope.locator('.pro-brand-row .sig-brand')).toHaveCSS('text-align',/^(left|start)$/);
   await expect(scope.locator('.pro-brand-row .sig-meta')).toHaveCSS('text-align',/^(left|start)$/);
   await expect(scope).toContainText('Bandă elastică');
   await expect(scope.locator('.sig-section-products .pkg-badge')).toHaveCount(0);
   const product=scope.locator('[data-offer-item$="/sample-kinetic-band"]');
   await expect(product.locator('.old-price')).toHaveText('150 lei');
   await expect(product.locator('.discount-label')).toHaveText('−20%');
   await expect(scope.locator('.sig-section-products .discount-label')).toHaveCount(1);
   await expect(scope.locator('.sig-section-services .pkg-badge')).toHaveCount(2);
   await expect(scope.locator('.brochure-filter-chip').filter({hasText:'Pilates la saltea'})).toHaveCount(1);
   const service=scope.locator('[data-offer-item$="/sample-kinetic-mat-session"]');
   await expect(service).toContainText('Pilates în grup');
   await expect(service.locator('.pkg-badge')).toHaveText('Pachete disponibile');
   await expect(service.locator('.agency-price')).toContainText('250 lei');
  }
  await overlay.locator('[data-offer-item$="/sample-kinetic-mat-session"] .pkg-badge').click();
  const packageDialog=page.locator('#preview-dialog-layer');
  await expect(packageDialog.locator('.offer-category')).toHaveText('Pilates la saltea');
  await expect(packageDialog.locator('.offer-item-name')).toHaveText('Pilates în grup');
  await expect(packageDialog.locator('.pkg-tier-line strong')).toHaveText(['1 ședință','3 ședințe','5 ședințe','10 ședințe']);
  expect(await packageDialog.locator('.pkg-current-price').allTextContents()).toEqual(await page.evaluate(()=>[250,690,1050,1900].map(money)));
  await expect(packageDialog.locator('.pkg-best')).toHaveCount(1);
  await expect(packageDialog.locator('[data-package-timer]')).toHaveCount(0);
  await page.goBack();
  await expect(packageDialog.locator('[data-package-offer]')).toHaveCount(0);
  await overlay.locator('.preview-close').click();
  await expect(gallery).toBeVisible();
  const deepCard=gallery.locator('[data-key="inside:ink-current"]');
  await deepCard.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
  const galleryPosition=()=>deepCard.evaluate(el=>[el.closest('dialog').scrollTop,el.parentElement.scrollTop,el.getBoundingClientRect().top]);
  const beforePreview=await galleryPosition();
  await deepCard.click();
  await expect(overlay).toContainText('Hârtie pe Apă');
  await overlay.locator('.preview-close').click();
  await expect(gallery).toBeVisible();
  await expect(deepCard).toBeFocused();
  expect(await galleryPosition()).toEqual(beforePreview);
  await gallery.locator('[data-key="inside:ink-current"]').click();
  await expect(overlay.locator('[data-landing-template-start]')).toHaveText('Alege-l pentru afacerea ta');
  await overlay.locator('[data-landing-template-start]').click();
  await expect(page).toHaveURL(/\/business\/cabinet\?lang=ro&template=ink-current$/);
  const form=page.locator('#auth-form');
  await form.locator('[name="name"]').fill('Fixture Owner');
  await form.locator('[name="business_name"]').fill('Fixture Workshop');
  await form.locator('[name="phone"]').fill('+37369123456');
  await form.locator('[name="email"]').fill('fixture@example.invalid');
  await form.locator('[name="password"]').fill('SyntheticTestOnly123!');
  await form.locator('button.btn').click();
  await expect.poll(()=>signupBodies.map(x=>x.data.landing_template_id)).toEqual(['ink-current']);
  verify();
 });
}
test('new business setup restores the chosen landing template after email confirmation',async({page})=>{
 const verify=await setup(page,{authenticatedRole:'business',authMetadata:{landing_template_id:'lightwell',business_name:'Fixture Studio'},discoveryBusinesses:[],discoveryItems:[]});
 await mockSignIn(page,'/business/cabinet');
 await expect(page.locator('#new-business')).toBeVisible();
 await expect(page.locator('[data-setup-template]')).toContainText('Lightwell');
 await expect(page.locator('.setup-template-gallery [data-key="inside:lightwell"]')).toHaveAttribute('aria-pressed','true');
 verify();
});

test('Vitrine pairs a matted hero with a readable catalogue and matched cover',async({page},testInfo)=>{
 const ownerWorkspace={business:{...business},pending:{},items:[item],actions:[],design:null};
 const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace});
 await mockSignIn(page,'/business/cabinet');await expect(page.locator('#biz-details')).toBeVisible();
 for(const width of [320,390,1440]){
  await page.setViewportSize({width,height:880});
  await page.evaluate(()=>{
   const b=templateExampleBusiness('inside','vitrine'),id=interiorCoverPairs.vitrine,c=templateExampleBusiness('cover',id);
   const app=document.querySelector('#app');app.className='public-brochure-page';app.innerHTML=signatureBrochure(b,true)+matchedCoverRender(c,c.design,coverPreset(id),true);
  });
  const root=page.locator('.signature-vitrine'),hero=root.locator('header.sig-hero'),cover=page.locator('.mc-cv-vitrine');
  await expect(hero.locator('h1')).toHaveText('Ramă Botanică');
  await expect.poll(()=>hero.locator('.vitrine-mat img').evaluate(i=>i.naturalWidth)).toBe(780);
  const layout=await hero.evaluate(el=>{
   const rect=s=>el.querySelector(s).getBoundingClientRect();
   return {artAbove:rect('.vitrine-mat').bottom<=rect('h1').top,toolsBelow:rect('.vitrine-plaque').bottom<=rect('.vitrine-dock').top,matVisible:rect('.vitrine-mat').width>rect('.vitrine-mat img').width+20,overflow:document.documentElement.scrollWidth>document.documentElement.clientWidth};
  });
  expect(layout).toEqual({artAbove:true,toolsBelow:true,matVisible:true,overflow:false});
  assertSeparatedToolbar(await hero.locator('.brochure-header-tools').evaluate(measureSeparatedToolbar),'Vitrine at '+width);
  await expect(cover).toHaveAttribute('data-matching-interior','vitrine');
  await expect(cover.locator('.vitrine-mat img')).toHaveAttribute('src',/vitrine-iris\.webp$/);
  await expect(cover.locator('.sig-logo,.rc-seal')).toHaveCount(0);
  for(const section of ['products','services']){
   const cards=root.locator('.sig-section-'+section+' .premium-item-vitrine');
   await expect(cards).toHaveCount(2);
   await expect(cards.first().locator('.item-details-link')).toHaveCount(0);
   expect(await cards.first().evaluate(el=>{
    const r=s=>el.querySelector(s).getBoundingClientRect();
    return r('.premium-item-details').right<=r('.premium-item-media').left&&r('.premium-item-tools').top>=r('.vitrine-entry').bottom;
   })).toBe(true);
  }
  const ratio=await root.locator('.sig-about').evaluate(card=>{
   const lum=c=>c.match(/[\d.]+/g).slice(0,3).map(v=>Number(v)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
   const a=lum(getComputedStyle(card.querySelector('p')).color),b=lum(getComputedStyle(card).backgroundColor);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)
  });
  expect(ratio).toBeGreaterThanOrEqual(4.5);
  const slider=root.locator('[data-compare-handle]');await slider.press('ArrowRight');await expect(slider).toHaveAttribute('aria-valuenow','52');
  if(width===390)await testInfo.attach('vitrine-mobile',{body:await hero.screenshot(),contentType:'image/png'});
 }
 await page.evaluate(()=>{
  const b=templateExampleBusiness('inside','vitrine');b.design.showBanner=false;b.contacts.addressPublic=false;
  b.items=b.items.map(i=>i.map((v,n)=>n===6?'':v));
  document.querySelector('#app').innerHTML=signatureBrochure(b,true);
 });
 await expect(page.locator('.vitrine-mat')).toHaveCount(0);
 await expect(page.locator('.vitrine-dock button')).toHaveCount(6);
 await expect(page.locator('.premium-item-vitrine.no-photo')).toHaveCount(4);
 verify();
});
test('Selecta replaces Carte in place with an interactive catalogue index and independently selectable showcases',async({page})=>{
 const verify=await setup(page);
 await page.goto(origin+'/business');
 await page.getByRole('button',{name:'Explorează toate șabloanele'}).click();
 await page.getByRole('dialog',{name:'Toate șabloanele'}).locator('[data-key="inside:carte"]').click();
 const preview=page.locator('.brochure-preview-overlay');
 await expect(preview.locator('.signature-carte h1')).toHaveText('Miez de Ceai');
 await expect(preview.locator('[data-landing-template-start]')).toHaveAttribute('href',/template=carte$/);
 expect(await page.evaluate(()=>[interiorCoverPairs.carte,availableTemplatePresets('inside').find(p=>p.id==='carte').name(),availableTemplatePresets('cover').some(p=>p.id==='cv-carte')])).toEqual(['cv-carte','Selecta',true]);
 for(const width of [320,390,1440]){
  await page.setViewportSize({width,height:880});
  await page.evaluate(()=>{
   const b=templateExampleBusiness('inside','carte'),id=interiorCoverPairs.carte,c=templateExampleBusiness('cover',id);
   selectaSelections.clear();document.querySelector('.brochure-preview-scroll').innerHTML=signatureBrochure(b,true)+matchedCoverRender(c,c.design,coverPreset(id),true);
  });
  const root=preview.locator('.signature-carte'),cover=preview.locator('.mc-cv-carte'),rows=root.locator('.premium-item-carte');
  await expect(rows).toHaveCount(6);
  await expect(root.locator('.premium-item-carte.no-photo .premium-item-media')).toHaveCount(0);
  await expect(root.locator('.premium-item-carte .discount-label')).toHaveCount(1);
  await expect(root.locator('.premium-item-carte .pkg-badge')).toHaveCount(1);
  await expect(cover).toHaveAttribute('data-matching-interior','carte');
  await cover.locator('.mc-photo img').scrollIntoViewIfNeeded();
  await expect.poll(()=>cover.locator('.mc-photo img').evaluate(i=>i.naturalWidth)).toBe(880);
  await root.locator('header.sig-hero').scrollIntoViewIfNeeded();
  assertSeparatedToolbar(await root.locator('.brochure-header-tools').evaluate(measureSeparatedToolbar),'Selecta at '+width);
  for(const [kind,count] of [['products',4],['services',2]]){
   const section=root.locator('.sig-section-'+kind),tabs=section.locator('.selecta-index-list button'),active=section.locator('.selecta-leaf:not([hidden])');
   await expect(tabs).toHaveCount(count);
   await expect(active).toHaveCount(1);
   for(let n=0;n<count;n++){
    const tab=tabs.nth(n),name=await tab.locator('.selecta-index-name').innerText();
    await tab.click();
    await expect(tab).toHaveAttribute('aria-pressed','true');
    await expect(active.locator('h3')).toHaveText(name);
    expect(await active.locator('.premium-item-carte').evaluate(el=>{
     const box=el.getBoundingClientRect(),actions=[...el.querySelectorAll('.page-actions button')].map(x=>x.getBoundingClientRect()),media=el.querySelector('.premium-item-media');
     return box.width>0&&actions.length===4&&actions.every(a=>a.width>0&&Math.abs(a.top-actions[0].top)<1&&a.right<=box.right+1)&&el.scrollWidth<=el.clientWidth+1&&(!media||media.getBoundingClientRect().width>=box.width-2);
    })).toBe(true);
   }
   expect(await section.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  }
  await expect(root.locator('.sig-section-products .selecta-leaf:not([hidden]) h3')).toHaveText('Ceainic ceramic');
  // A same-page re-render preserves the selection rather than resetting to item one.
  await page.evaluate(()=>{const b=templateExampleBusiness('inside','carte');document.querySelector('.brochure-preview-scroll').innerHTML=signatureBrochure(b,true)});
  await expect(root.locator('.sig-section-products .selecta-leaf:not([hidden]) h3')).toHaveText('Ceainic ceramic');
  await expect(root.locator('.sig-section-services .selecta-leaf:not([hidden]) h3')).toHaveText('Atelier de infuzare');
 }
 verify();
});
test('Modo replaces Paralel in place and switches the same catalogue between prices and portfolio',async({page})=>{
 const verify=await setup(page);
 await page.setViewportSize({width:390,height:880});await page.goto(origin+'/business');
 const pair=await page.evaluate(()=>[interiorCoverPairs.paralel,coverInteriorPairs['cv-paralel'],availableTemplatePresets('inside').find(p=>p.id==='paralel').name(),availableTemplatePresets('cover').find(p=>p.id==='cv-paralel').name()]);
 expect(pair).toEqual(['cv-paralel','paralel','Modo','Modo']);
 await page.getByRole('button',{name:'Explorează toate șabloanele'}).click();
 const gallery=page.getByRole('dialog',{name:'Toate șabloanele'});
 await gallery.locator('[data-key="inside:paralel"]').click();
 const overlay=page.locator('.brochure-preview-overlay'),root=overlay.locator('.signature-paralel');
 await expect(root.locator('.sig-brand')).toHaveText('ARC Brow Studio');
 await expect(root).toHaveAttribute('data-modo-view','prices');
 await expect(root.locator('[data-offer-item]')).toHaveCount(4);
 await expect(root.locator('.modo-category-head h3')).toHaveText(['Sprâncene','Gene']);
 const snapshot=()=>root.locator('[data-offer-item]').evaluateAll(cards=>cards.map(c=>({id:c.dataset.offerItem,photo:c.querySelector('.sig-item-photo')?.getBoundingClientRect().width,w:c.clientWidth,scroll:c.scrollWidth,visible:c.getBoundingClientRect().height>0,actions:[...c.querySelectorAll('.page-actions button')].every((b,n,l)=>Math.abs(b.getBoundingClientRect().top-l[0].getBoundingClientRect().top)<2&&b.getBoundingClientRect().right<=c.getBoundingClientRect().right+1)})));
 for(const width of [320,390,1440]){
  await page.setViewportSize({width,height:880});
  await root.locator('[data-modo-set="prices"]').click();
  const compact=await snapshot();expect(compact.every(c=>c.visible&&c.actions&&c.scroll<=c.w+1)).toBe(true);
  await root.locator('[data-modo-set="portfolio"]').click();
  await expect(root).toHaveAttribute('data-modo-view','portfolio');
  const visual=await snapshot();
  expect(visual.map(c=>c.id)).toEqual(compact.map(c=>c.id));
  expect(visual.every((c,n)=>c.visible&&c.actions&&c.scroll<=c.w+1&&c.photo>compact[n].photo)).toBe(true);
 }
 await root.locator('[data-offer-item$="/sample-modo-0"] .pkg-badge').click();
 const dialog=page.locator('#preview-dialog-layer');
 await expect(dialog.locator('.pkg-tier-line strong')).toHaveText(['1 ședință','3 ședințe','5 ședințe']);
 await page.goBack();
 await expect(dialog.locator('[data-package-offer]')).toHaveCount(0);
 await expect(root).toHaveAttribute('data-modo-view','portfolio');
 const demo=await page.evaluate(()=>{const b=templateExampleBusiness('cover','cv-paralel'),d=normalizedDesign(b.design);return {name:b.name,cover:matchedCoverRender(b,d,coverPreset(d.cover)).includes('mc-cv-paralel'),photos:b.items.map(i=>i[6]),coverPhoto:b.coverPhoto}});
 expect(demo.name).toBe('ARC Brow Studio');expect(demo.cover).toBe(true);
 expect(new Set(demo.photos).size).toBe(4);
 for(const url of [...demo.photos,demo.coverPhoto])expect(assets[new URL(url).pathname].contentType).toBe('image/webp');
 verify();
});

test('Counterpoint is paired globally and keeps its header and programme rows readable',async({page})=>{
 const verify=await setup(page);
 await page.goto(origin+'/business');
 await page.getByRole('button',{name:'Explorează toate șabloanele'}).click();
 await page.getByRole('dialog',{name:'Toate șabloanele'}).locator('[data-key="inside:counterpoint"]').click();
 const preview=page.locator('.brochure-preview-overlay');
 await expect(preview.locator('.signature-counterpoint h1')).toHaveText('Atelier Arcuș');
 await expect(preview.locator('[data-landing-template-start]')).toHaveAttribute('href',/template=counterpoint$/);
 const registry=await page.evaluate(()=>({inside:availableTemplatePresets('inside').filter(p=>p.id==='counterpoint').length,cover:availableTemplatePresets('cover').filter(p=>p.id==='cv-counterpoint').length,pair:interiorCoverPairs.counterpoint}));
 expect(registry).toEqual({inside:1,cover:1,pair:'cv-counterpoint'});
 for(const width of [320,390,1440]){
  await page.setViewportSize({width,height:880});
  await page.evaluate(()=>{
   const b=templateExampleBusiness('inside','counterpoint'),id=interiorCoverPairs.counterpoint,c=templateExampleBusiness('cover',id);
   document.querySelector('.brochure-preview-scroll').innerHTML=signatureBrochure(b,true)+matchedCoverRender(c,c.design,coverPreset(id),true);
  });
  const root=preview.locator('.signature-counterpoint'),hero=root.locator('header.sig-hero'),cover=preview.locator('.mc-cv-counterpoint');
  await expect(hero.locator('h1')).toHaveText('Atelier Arcuș');
  await expect.poll(()=>hero.locator('.counterpoint-photo img').evaluate(i=>i.naturalWidth)).toBe(880);
  await expect(cover).toHaveAttribute('data-matching-interior','counterpoint');
  await cover.locator('.mc-photo img').scrollIntoViewIfNeeded();
  await expect.poll(()=>cover.locator('.mc-photo img').evaluate(i=>i.naturalWidth)).toBe(880);
  await hero.scrollIntoViewIfNeeded();
  expect(await cover.evaluate(el=>{const a=el.querySelector('.mc-copy').getBoundingClientRect(),b=el.querySelector('.mc-photo').getBoundingClientRect();return a.right<=b.left&&b.width>0&&b.height>0})).toBe(true);
  await expect(root.locator('.premium-item-counterpoint')).toHaveCount(5);
  await expect(root.locator('.premium-item-counterpoint.no-photo .premium-item-media')).toHaveCount(0);
  assertSeparatedToolbar(await hero.locator('.brochure-header-tools').evaluate(measureSeparatedToolbar),'Counterpoint at '+width);
  expect(await hero.evaluate(el=>{
   const r=s=>el.querySelector(s).getBoundingClientRect();
   return r('.counterpoint-identity').right<=r('.counterpoint-photo').left&&r('.counterpoint-dock').top>=r('.counterpoint-spread').bottom&&document.documentElement.scrollWidth<=innerWidth;
  })).toBe(true);
 }
 verify();
});
test('Vitrine can be opened from the public template picker',async({page})=>{
 const verify=await setup(page);
 await page.goto(origin+'/business');
 await page.getByRole('button',{name:'Explorează toate șabloanele'}).click();
 await page.getByRole('dialog',{name:'Toate șabloanele'}).locator('[data-key="inside:vitrine"]').click();
 const preview=page.locator('.brochure-preview-overlay');
 await expect(preview.locator('.signature-vitrine h1')).toHaveText('Ramă Botanică');
 await expect(preview.locator('[data-landing-template-start]')).toHaveAttribute('href',/template=vitrine$/);
 verify();
});

test('cover alignment is independent, immediate, draft-safe and kept on publication',async({page})=>{
 const ownerWorkspace={business:{...business,design:{cover:'cv-lightwell',inside:'lightwell'}},pending:{},items:[item],actions:[],design:null};
 const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace});
 await page.setViewportSize({width:320,height:844});
 await mockSignIn(page,'/business/cabinet');
 await page.locator('.workspace-sub-nav [data-key="design"]').click();
 await page.locator('[data-action="design-side"][data-key="cover"]').click();
 await page.locator('[data-current-template="true"]').click();
 const preview=page.locator('.brochure-preview-overlay'),field=key=>preview.locator('.template-text-field').filter({has:page.locator('[data-template-copy="'+key+'"]')});
 const title=preview.locator('.mc-title'),subtitle=preview.locator('.mc-sub');
 await preview.locator('[data-action="template-preview-mode"][data-key="business"]').click();
 await preview.locator('[data-action="preview-personalise-toggle"]').click();
 await field('coverSubtitle').locator('textarea').fill('Endospheres\nMasaj Manual');
 await field('coverTitle').getByRole('button',{name:'Centru',exact:true}).click();
 const left=field('coverSubtitle').getByRole('button',{name:'Stânga',exact:true});
 await left.click();
 await expect(left).toHaveAttribute('aria-pressed','true');
 await expect(title).toHaveCSS('text-align','center');
 await expect(subtitle).toHaveCSS('text-align','left');
 await expect(subtitle).toHaveText(/Endospheres\s+Masaj Manual/);
 await left.click();await expect(subtitle).not.toHaveAttribute('data-cover-text-aligned','');
 await left.click();
 expect(ownerWorkspace.actions.filter(x=>['design-save','publish'].includes(x))).toEqual([]);
 await preview.locator('[data-action="template-preview-apply"]').click();
 await expect.poll(()=>ownerWorkspace.design?.coverTextAlignment).toEqual({coverTitle:'center',coverSubtitle:'left'});
 expect(ownerWorkspace.business.design.coverTextAlignment).toBeUndefined();
 await page.locator('[data-current-template="true"]').click();
 await expect(subtitle).toHaveCSS('text-align','left');
 await preview.locator('[data-action="template-preview-publish"]').click();
 await expect.poll(()=>ownerWorkspace.business.design.coverTextAlignment).toEqual({coverTitle:'center',coverSubtitle:'left'});
 const layouts=await page.evaluate(()=>{
  const failures=[];
  for(const preset of availableTemplatePresets('cover')){
   const b=templateExampleBusiness('cover',preset.id);
   const root=document.createElement('template');
   root.innerHTML=cover({...b,design:{...b.design,coverTextAlignment:{coverTitle:'right'}}},0);
   if(!root.content.querySelector('[data-cover-text-aligned][style*="--cover-text-align:right"]'))failures.push(preset.id);
  }
  const clean=normalizedDesign({coverTextAlignment:{coverTitle:'left',insideBrand:'right',coverCity:'invalid'}}).coverTextAlignment;
  return {failures,clean,insideControls:templateTextEditor({name:'Demo'},'inside',normalizedDesign({}))};
 });
 expect(layouts).toEqual({failures:[],clean:{coverTitle:'left'},insideControls:''});
 verify();
});

test('owner address saves without leaving the editor or shifting the current field',async({page})=>{
 const ownerWorkspace={business:{...business},pending:{},items:[item],actions:[],design:null};
 const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace});
 await page.setViewportSize({width:390,height:720});
 await mockSignIn(page,'/business/cabinet');
 const form=page.locator('#biz-details'),address=form.locator('[name="address"]'),save=form.getByRole('button',{name:'Salvează',exact:true});
 await form.locator('[name="address_public"]').check();
 await address.fill('Strada Florilor 12, Chișinău');
 const area=form.locator('[name="service_area"]');
 await area.fill('Chișinău și suburbii');
 await save.evaluate(el=>el.scrollIntoView({block:'center'}));
 const start=await page.evaluate(()=>window.scrollY),top=await save.evaluate(el=>el.getBoundingClientRect().top);
 expect(start).toBeGreaterThan(120);
 let release;ownerWorkspace.readGate=new Promise(resolve=>{release=resolve});
 try{
  const before=ownerWorkspace.actions.length;
  await save.click();
  await expect.poll(()=>ownerWorkspace.actions.slice(before)).toContain('get');
  await expect(address).toBeVisible();
  expect(await page.evaluate(()=>window.scrollY)).toBe(start);
 }finally{release();delete ownerWorkspace.readGate}
 await expect(page.locator('.biz-status')).toContainText('salvate în schiță');
 await expect(address).toHaveValue('Strada Florilor 12, Chișinău');
 await expect(area).toHaveValue('Chișinău și suburbii');
 expect(ownerWorkspace.pending.contact_details.serviceArea).toBe('Chișinău și suburbii');
 expect(Math.abs((await save.evaluate(el=>el.getBoundingClientRect().top))-top)).toBeLessThan(2);
 await expect(page.locator('.workspace-sub-nav [data-key="details"]')).toHaveAttribute('aria-current','page');
 verify();
});

test('exiting a preview or its nested popup returns to the prior scroll positions',async({page})=>{
 const ownerWorkspace={business:{...business,contact_details:{phones:['+37379123456']}},pending:{},items:[item],actions:[],design:null};
 const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace});
 await page.setViewportSize({width:390,height:700});
 await mockSignIn(page,'/business/cabinet');
 await expect(page.locator('#biz-details')).toBeVisible();
 await page.evaluate(()=>window.scrollTo(0,460));
 const start=await page.evaluate(()=>window.scrollY);
 expect(start).toBeGreaterThan(300);
 const preview=page.locator('.brochure-preview-overlay');
 const open=page.locator('.workspace-action-bar [data-action="biz-preview-workspace"]');
 await open.click();
 const contact=preview.locator('[data-action="profile-popup"][data-kind="contacts"]').first();
 await expect(contact).toBeVisible();await contact.scrollIntoViewIfNeeded();
 const scroll=preview.locator('.brochure-preview-scroll');
 await scroll.evaluate(el=>{el.scrollTop=80});
 const inside=await scroll.evaluate(el=>el.scrollTop);expect(inside).toBeGreaterThan(0);
 await contact.click();
 await expect(page.locator('#preview-dialog-layer .modal')).toBeVisible();
 await page.goBack();
 await expect(page.locator('#preview-dialog-layer .modal')).toHaveCount(0);
 expect(await scroll.evaluate(el=>el.scrollTop)).toBe(inside);
 await preview.locator('.preview-close').click();
 await expect(preview).toHaveCount(0);
 await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBe(start);
 await open.click();await expect(preview).toBeVisible();
 await page.goBack();await expect(preview).toHaveCount(0);
 await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBe(start);
 verify();
});

test('short catalogue copy stays readable without a redundant details link',async({page})=>{
 const verify=await setup(page);
 await page.goto(origin+'/architecture-fixture');
 await expect(page.locator('#app')).toContainText(item.title_ro);
 const pairs=await page.evaluate(()=>Object.entries(interiorCoverPairs));
 const description_ro='Mobilier din lemn masiv, realizat la comandă, în atelierul nostru din Chișinău.';
 const product={...item,description_ro,offer_price:null,offer_ends_at:null,image_url:null};
 const service={...product,id:'77000000-0000-4000-8000-000000000022',kind:'service'};
 await page.setViewportSize({width:320,height:800});
 for(const [inside,cover] of pairs){
  const b={...business,design:{inside,cover,sections:['profile','products','services']}};
  const r=renderPublicPage('/architecture-fixture',[b],[product,service],previewConfig(env));
  const result=await page.evaluate(({markup,description})=>{
   const app=document.querySelector('#app');app.classList.add('public-brochure-page');app.innerHTML=markup;
   const staleRoutes=app.querySelectorAll('[data-route*="77000000-"],[href*="77000000-"]');
   return {opensItem:staleRoutes.length>0,links:app.querySelectorAll('.item-details-link').length,copies:app.textContent.split(description).length-1,
    clipped:[...app.querySelectorAll('.sig-item-copy')].some(p=>p.scrollHeight>p.clientHeight+1)};
  },{markup:r.html,description:description_ro});
  expect(result,inside).toEqual({opensItem:inside==='ink-current',links:inside==='ink-current'?2:0,copies:inside==='ink-current'?0:2,clipped:false});
 }
 verify();
});

for(const width of [390,1440])test('template list keeps the same row on close, Back and Apply '+width,async({page})=>{
 const ownerWorkspace={business:{...business},pending:{},items:[item],actions:[],design:null};
 const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace});
 await page.setViewportSize({width,height:740});
 await mockSignIn(page,'/business/cabinet');
 await expect(page.locator('#biz-details')).toBeVisible();
 await page.locator('.workspace-sub-nav [data-key="design"]').click();
 await page.locator('[data-action="design-side"][data-key="inside"]').click();
 const cards=page.locator('.preset-grid [data-action="template-inspect"]'),preview=page.locator('.brochure-preview-overlay');
 for(const action of ['close','back','apply']){
  if(action==='apply')await page.locator('[data-action="design-side"][data-key="cover"]').click();
  const card=action==='back'?cards.last():cards.nth(Math.floor(await cards.count()/2));
  await card.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
  await page.waitForTimeout(300);
  const position=()=>card.evaluate(el=>[scrollY,el.getBoundingClientRect().top,el.parentNode.scrollTop]);
  const start=await position();
  expect(start[0]).toBeGreaterThan(500);
  await card.click();await expect(preview).toBeVisible();
  if(action==='back')await page.goBack();
  else if(action==='apply')await preview.locator('[data-action="template-preview-apply"]').click();
  else await preview.locator('.preview-close').click();
  await expect(preview).toHaveCount(0);
  await page.waitForTimeout(500);
  const end=await position();
  if(action==='apply'){
   expect(ownerWorkspace.actions).toContain('design-save');
   expect(Math.abs(end[1]-start[1])).toBeLessThanOrEqual(1);
  }else expect(end).toEqual(start);
 }
 verify();
});

test('new products and services return to the list only after a successful Save',async({page})=>{
 const ownerWorkspace={business:{...business},pending:{},items:[],actions:[],design:null,failCreate:true};
 const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace});
 await page.setViewportSize({width:390,height:740});
 await mockSignIn(page,'/business/cabinet');
 await page.locator('.workspace-sub-nav [data-key="products"]').click();
 const add=page.locator('[data-action="biz-item-new"]'),form=page.locator('#biz-item');
 for(const kind of ['product','service']){
  await add.click();
  const title=form.locator('[name="title_ro"]'),save=form.getByRole('button',{name:'Salvează',exact:true});
  await expect(title).toHaveValue('');
  await form.locator('[name="kind"]').selectOption(kind);
  await title.fill('Test '+kind);
  if(ownerWorkspace.failCreate){
   await save.click();
   await expect(form.locator('.item-save-status')).toContainText('403');
   await expect(title).toHaveValue('Test '+kind);
   ownerWorkspace.failCreate=false;
  }
  await save.click();
  await expect(form).toHaveCount(0);
  await expect(add).toBeInViewport();
  await expect(page.locator('[data-item-sort-list]')).toContainText('Test '+kind);
 }
 expect(ownerWorkspace.items.map(row=>row.kind)).toEqual(['product','service']);
 expect(ownerWorkspace.actions).not.toContain('publish');
 verify();
});

test('fully visible item titles and photos stay on the brochure',async({page})=>{
 const fixture={...business,design:{inside:'photo-journal'}};
 const product={...item,image_url:origin+'/assets/darkroom-lens.svg',description_ro:'Scurt',offer_price:null,offer_ends_at:null};
 const verify=await setup(page,{discoveryBusinesses:[fixture],discoveryItems:[product]});
 await page.goto(origin+'/architecture-fixture');
 const card=page.locator('.sig-item').first();
 await expect(card.locator('.item-details-link')).toHaveCount(0);
 for(const part of ['.sig-item-title','.sig-photo-link','.sig-item-copy']){
  await card.locator(part).click();
  if(part==='.sig-photo-link')await page.locator('.media-overlay [data-action="close"]').click();
  await expect(page).toHaveURL(origin+'/architecture-fixture');
 }
 await expect(card.locator('.actions button').first()).toBeVisible();
 verify();
});

test('Save returns to Add after creating and editing promoted products and services',async({page})=>{
 const ownerWorkspace={business:{...business},pending:{},items:[],actions:[],design:null};
 const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace});
 await page.setViewportSize({width:390,height:740});
 await mockSignIn(page,'/business/cabinet');
 await page.locator('.workspace-sub-nav [data-key="products"]').click();
 const add=page.locator('[data-action="biz-item-new"]'),form=page.locator('#biz-item');
 const save=async()=>{
  await form.getByRole('button',{name:'Salvează',exact:true}).click();
  await expect(form).toHaveCount(0);
  await expect(add).toBeInViewport();
 };
 for(const kind of ['product','service']){
  await add.click();
  await form.locator('[name="kind"]').selectOption(kind);
  await form.locator('[name="title_ro"]').fill('Promo '+kind);
  await form.locator('[name="price"]').fill('200');
  await form.locator('[name="promotion"]').check();
  await form.locator('[name="promotion_kind"]').selectOption(kind==='product'?'percent':'amount');
  await form.locator('[name="promotion_value"]').fill('20');
  if(kind==='product')await form.locator('[name="offer_end"]').fill('2099-01-01T12:00');
  await save();
  const row=ownerWorkspace.items.find(r=>r.kind===kind);
  expect(row.offer_price).toBe(kind==='product'?160:180);
  await page.locator('[data-action="biz-item-edit"][data-key="'+row.id+'"]').click();
  await form.locator('[name="promotion_kind"]').selectOption('price');
  await form.locator('[name="promotion_value"]').fill('125');
  await save();
  expect(ownerWorkspace.itemPatches[row.id].offer_price).toBe(125);
 }
 expect(ownerWorkspace.items).toHaveLength(2);
 expect(ownerWorkspace.actions).not.toContain('publish');
 verify();
});

test('filters keep the full brochure and only change catalogue rows across all templates',async({page})=>{
 test.setTimeout(90000);
 const verify=await setup(page);
 await page.goto(origin+'/architecture-fixture');
 await expect(page.locator('#app')).toContainText(item.title_ro);
 const pairs=await page.evaluate(()=>Object.entries(interiorCoverPairs));
 const product={...item,category:'A'},service={...item,id:'77000000-0000-4000-8000-000000000022',kind:'service',category:'B',title_ro:'Serviciu',offer_price:null,offer_ends_at:null};
 await page.setViewportSize({width:390,height:800});
 for(const [inside,cover] of pairs){
  const b={...business,design:{inside,cover,popularIds:[service.id],featuredIds:[product.id],sections:['profile','products','services','about']}};
  const errors=await page.evaluate(({b,rows})=>{
   const data=localizeBusiness(b,rows),app=document.querySelector('#app'),errors=[];
   app.className='public-brochure-page';
   app.innerHTML=brochure(data);
   const profile=()=>app.querySelector('.sig-section-profile')?.innerHTML.replace(/data-key="[^"]+"/g,'');
   const header=profile(),chips=()=>Array.from(app.querySelectorAll('.brochure-filter-chip'),a=>a.dataset.route).join('|'),all=chips();
   for(const [filter,n] of [['filter-discount',0],['filter-popular',1],['filter-featured',0],['group-41',0],['group-42',1]]){
    app.innerHTML=categoryPage(data,brochureCategoryGroup(data,filter));
    if(!header||profile()!==header||chips()!==all||!app.querySelector('.filter-current')?.dataset.route.endsWith('/'+filter))errors.push(filter+' header or filters');
    const path=app.querySelector('.catalogue-path');
    if(filter.startsWith('group-')){
     if(!path||path.textContent!==(n?'Servicii›B':'Produse›A')||path.querySelector('a').dataset.route!=='/'+data.slug)errors.push(filter+' path');
    }else if(path)errors.push(filter+' unexpected path');
    const cards=app.querySelectorAll('[data-offer-item]');
    if(cards.length!==1||!cards[0].dataset.offerItem.endsWith(rows[n].id)||!cards[0].closest('.sig-section-'+(n?'services':'products')))errors.push(filter+' items');
   }
   return errors;
  },{b,rows:[product,service]});
  expect(errors,inside).toEqual([]);
 }
 verify();
});

for(const inside of ['photo-journal','the-residence',''])test('filter navigation preserves the profile, sharing and All '+(inside||'classic'),async({page})=>{
 const fixture={...business,description_ro:'Descrierea completă a afacerii și a serviciilor sale. '.repeat(24),design:inside?{inside,sections:['profile','products','services','about']}: {}};
 const rows=[{...item,category:'A'},{...item,id:'77000000-0000-4000-8000-000000000022',kind:'service',category:'B',offer_price:null,offer_ends_at:null}];
 const verify=await setup(page,{discoveryBusinesses:[fixture],discoveryItems:rows});
 await page.setViewportSize({width:390,height:740});
 await page.goto(origin+'/architecture-fixture');
 const profile=page.locator('.sig-section-profile,.section-profile'),cards=page.locator('[data-offer-item]');
 await expect(cards).toHaveCount(2);
 await page.evaluate(()=>window.scrollTo(0,80));
 const start=await page.evaluate(()=>window.scrollY);
 await page.locator('.filter-discount').click();
 await expect(profile).toBeVisible();
 await expect(cards).toHaveCount(1);
 await expect(profile.locator('[data-action="share"]')).toHaveAttribute('data-key','architecture-fixture/category/filter-discount');
 expect(await page.evaluate(()=>document.documentElement.scrollHeight-innerHeight)).toBeGreaterThanOrEqual(start);
 expect(await page.evaluate(()=>window.scrollY)).toBe(start);
 await page.locator('.filter-category').last().click();
 await expect(cards).toHaveAttribute('data-offer-item','architecture-fixture/'+rows[1].id);
 await expect(page.locator('.catalogue-path')).toHaveText('Servicii›B');
 await page.locator('.category-reset').click();
 await expect(page.locator('.catalogue-path')).toHaveCount(0);
 await expect(cards).toHaveCount(2);
 await page.locator('.filter-discount').click();
 await page.evaluate(()=>{const now=Date.now;try{Date.now=()=>Date.parse('2100-01-01T00:00:00Z');tickOffers()}finally{Date.now=now}});
 await expect(cards).toHaveCount(0);
 await expect(profile).toBeVisible();
 await expect(page.locator('.filter-all')).toBeVisible();
 verify();
});

test('discount preview keeps the business header and full catalogue on Back',async({page})=>{
 const ownerWorkspace={business:{...business,design:{inside:'lightwell'}},pending:{},items:[item,{...item,id:'77000000-0000-4000-8000-000000000022',kind:'service',offer_price:null,offer_ends_at:null}],actions:[],design:null};
 const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace});
 await mockSignIn(page,'/business/cabinet');
 await expect(page.locator('#biz-details')).toBeVisible();
 await page.locator('.workspace-action-bar [data-action="biz-preview-workspace"]').click();
 const preview=page.locator('.brochure-preview-scroll'),cards=preview.locator('[data-offer-item]');
 await expect(cards).toHaveCount(2);
 await preview.locator('.filter-discount').click();
 await expect(cards).toHaveCount(1);
 await expect(preview.locator('.sig-section-profile')).toBeVisible();
 await page.goBack();
 await expect(cards).toHaveCount(2);
 verify();
});

test('catalogue editor fields and placeholder text share one type scale',async({page})=>{
 const fixture={...item,kind:'service',category:'Masaj Corp',title_ro:'Masaj Clasic',description_ro:'Pe zi',destination_url:'https://pay.example.invalid/fixture',offer_price:80};
 const ownerWorkspace={business:{...business},pending:{},items:[fixture],actions:[],design:null};
 const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace});
 await mockSignIn(page,'/business/cabinet');
 await page.locator('.workspace-sub-nav [data-key="products"]').click();
 await page.locator('[data-action="biz-item-edit"]').first().click();
 const form=page.locator('#biz-item');
 await expect(form.locator('[name=kind]')).toHaveValue('service');
 await expect(form.locator('[name=title_ro]')).toHaveValue('Masaj Clasic');
 await expect(form.locator('.item-category-picker summary')).toHaveText('Masaj Corp');
 await expect(form.locator('[name=desc_ro]')).toHaveValue('Pe zi');
 await form.locator('.item-category-picker summary').click();
 for(const width of [320,390,1440]){
  await page.setViewportSize({width,height:844});
  const typography=await form.evaluate(el=>{
   const selectors=['[name=kind]','[name=title_ro]','.item-category-picker summary','.category-select-option','[name=desc_ro]','[name=price]','[name=promotion_value]','[name=destination_url]'];
   const spec=style=>[style.fontFamily,style.fontSize,style.fontWeight];
   const controls=selectors.map(sel=>spec(getComputedStyle(el.querySelector(sel))));
   const hint=spec(getComputedStyle(el.querySelector('[name=destination_url]'),'::placeholder'));
   const label=getComputedStyle(el.querySelector('.item-category-field')).fontWeight;
   return {controls,hint,label};
  });
  expect(typography.controls[0].slice(1)).toEqual(['16px','400']);
  expect(typography.controls.every(x=>x.join()===typography.controls[0].join())).toBe(true);
  expect(typography.hint).toEqual(typography.controls[0]);
  expect(Number(typography.label)).toBeGreaterThan(400);
 }
 expect(ownerWorkspace.actions.some(x=>['publish','item','business'].includes(x))).toBe(false);
 verify();
});
 
test('Kilometru opens from the public picker with an accessible rental fleet and matching cover',async({page})=>{
 const verify=await setup(page);
 await page.setViewportSize({width:390,height:844});
 await page.goto(origin+'/business');
 await page.getByRole('button',{name:'Explorează toate șabloanele'}).click();
 await page.getByRole('dialog',{name:'Toate șabloanele'}).locator('[data-key="inside:kilometru"]').click();
 const preview=page.locator('.brochure-preview-overlay'),root=preview.locator('.signature-kilometru'),hero=root.locator('.premium-hero-kilometru');
 await expect(hero.locator('h1')).toHaveText('LINIA 47');
 await expect.poll(()=>hero.locator('.km-view img').evaluate(i=>i.naturalWidth)).toBe(1120);
 await expect(preview.locator('[data-landing-template-start]')).toHaveAttribute('href',/template=kilometru$/);
 const fleet=root.locator('.premium-item-kilometru');
 await expect(fleet).toHaveCount(4);
 await expect(root.getByText(/^Tarif pe zi\./)).toHaveCount(3);
 await expect(fleet.last()).not.toContainText('Tarif pe zi');
 for(const locator of [fleet.first().locator('.price'),root.locator('.filter-all.filter-current')]){
  const contrast=await locator.evaluate(el=>{
   const lum=rgb=>rgb.match(/[\d.]+/g).slice(0,3).map(x=>Number(x)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((s,x,i)=>s+x*[.2126,.7152,.0722][i],0);
   const ink=lum(getComputedStyle(el).color),paper=lum(getComputedStyle(el.matches('.price')?el.closest('article'):el).backgroundColor);
   return (Math.max(ink,paper)+.05)/(Math.min(ink,paper)+.05);
  });expect(contrast).toBeGreaterThanOrEqual(4.5);
 }
 await expect(fleet.first().locator('.old-price')).toBeVisible();
 await expect(fleet.first().locator('.item-details-link')).toBeVisible();
 await expect(fleet.first().getByText('Cumpără',{exact:true})).toHaveCount(0);
 for(const width of [320,390,1440]){
  await page.setViewportSize({width,height:880});
  assertSeparatedToolbar(await hero.locator('.brochure-header-tools').evaluate(measureSeparatedToolbar),'Kilometru at '+width);
  expect(await fleet.first().evaluate(el=>el.querySelector('.premium-item-media').getBoundingClientRect().right<=el.querySelector('.km-item-info').getBoundingClientRect().left&&el.scrollWidth<=el.clientWidth+1)).toBe(true);
 }

 await expect(root.locator('.compare-stage,[data-compare-handle]')).toHaveCount(0);
 await page.setViewportSize({width:390,height:844});
 await fleet.first().locator('.item-details-link').click();
 const detail=preview.locator('.sig-detail.signature-kilometru');
 await expect(detail.locator('h1')).toHaveText('Volkswagen Golf');
 await expect(detail.locator('.item-description')).toContainText('Tarif pe zi.');
 await expect(detail.locator('[data-offer-timing]')).toHaveCount(0);
 const coverCheck=await page.evaluate(()=>{
  const id=interiorCoverPairs.kilometru,b=templateExampleBusiness('cover',id);
  const n=document.createElement('template');
  n.innerHTML=cover({...b,design:{...b.design,coverTextAlignment:{coverTitle:'right'}}},0);
  return {id,title:n.content.querySelector('.mc-title')?.textContent,align:n.content.querySelector('.mc-title')?.style.getPropertyValue('--cover-text-align'),logo:!!n.content.querySelector('.sig-logo,.rc-seal')};
 });
 expect(coverCheck).toEqual({id:'cv-kilometru',title:'LINIA 47',align:'right',logo:false});
 verify();
});


test('catalogue lists never substitute stock art for missing item photos',async({page})=>{
 const ownerWorkspace={business:{...business},pending:{},items:[item],actions:[],design:null};
 const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace});
 await mockSignIn(page,'/business/cabinet');
 const checked=await page.evaluate(()=>{
  const logo=location.origin+'/assets/darkroom-before.svg',photo=location.origin+'/assets/darkroom-lens.svg',b=localizeBusiness({id:'photo-fixture',slug:'photo-fixture',name:'Photo coverage',category_key:'beauty',logo_url:logo,published:true,access_status:'active'},[
   {id:'service-no-image',business_id:'photo-fixture',kind:'service',category:'Example',published:true,title_ro:'Serviciu fără poză',price:300,offer_price:280,description_ro:'O descriere scurtă.'},
   {id:'product-no-image',business_id:'photo-fixture',kind:'product',category:'Example',published:true,title_ro:'Produs fără poză',price:100},
   {id:'service-with-image',business_id:'photo-fixture',kind:'service',category:'Example',published:true,title_ro:'Serviciu cu poză',price:400,image_url:photo}
  ]);
  const box=document.createElement('template'),errors=[];let photosKept=0;
  const check=(html,id)=>{
   box.innerHTML=html;
   const q=(item)=>box.content.querySelector('[data-offer-item="photo-fixture/'+item+'"]');
   for(const item of ['service-no-image','product-no-image']){
    const n=q(item);if(!n||!n.textContent.includes('fără poză')||n.querySelector('img,picture,.sig-item-photo,.item-image,.premium-item-media'))errors.push(id+'/'+item);
   }
   const images=[...(q('service-with-image')?.querySelectorAll('img.product-photo,.sig-item-photo img,.agency-product-photo img')||[])];
   if(images.some(i=>!i.closest('[data-action="item-photos"]')||i.closest('[data-route]')))errors.push(id+'/missingViewer');
   if(images.some(i=>i.getAttribute('src')!==photo))errors.push(id+'/wrongPhoto');
   photosKept+=images.length;
  };
  for(const p of designPresets){
   const design=normalizedDesign({inside:p.id,sections:['profile','products','services']});
   const row={...b,design};check(brochure(row,false,true),p.id);
   const g=groupOf(row.items[0]);check(categoryPage(row,g,true),p.id+'/filtered');
  }
  check(brochure({...b,design:{}},false,true),'legacy');
  box.innerHTML=offerPopupRows(b);
  if(box.content.querySelector('img,.offer-popup-image')||!box.content.textContent.includes('Serviciu fără poză'))errors.push('offers');
  return {errors,photosKept,templates:designPresets.length,nocturne:designPresets.some(p=>p.id==='nocturne')||coverPresets.some(p=>p.id==='cv-nocturne')};
 });
 expect(checked.errors).toEqual([]);
 expect(checked.photosKept).toBeGreaterThan(100);
 expect(checked.templates).toBeGreaterThan(60);
 expect(checked.nocturne).toBe(false);
 verify();
});

const packageFixture={unit:'session',rows:[{qty:2,total:180},{qty:4,total:320,url:'https://shop.example.invalid/pay-four'}],end:'2099-01-01T00:00:00.000Z'};
const packagedItem={...item,offer_price:null,offer_ends_at:null,packages:packageFixture,description_ro:'Scurt'};
for(const kind of ['product','service'])test('quick packages from the list · '+kind,async({page})=>{
 const ownerWorkspace={business,pending:{city:'Draft city'},items:[{...packagedItem,kind,packages:null}],actions:[],design:null};
 const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace});
 await page.setViewportSize({width:kind==='service'?320:1280,height:760});
 await mockSignIn(page,'/business/cabinet');
 await page.locator('.workspace-sub-nav [data-key="products"]').click();
 const box=page.locator('[data-quick-packages]'),discount=page.locator('[data-quick-promotion]'),form=page.locator('#quick-packages');
 await box.click();
 await expect(form).toBeVisible();
 await page.goBack();
 await expect(form).toHaveCount(0);
 await expect(box).not.toBeChecked();
 await box.click();
 await expect(form.locator('[name=pack_unit]')).toHaveValue(kind==='service'?'session':'piece');
 await form.locator('[name=pack_total]').fill('215');
 const save=form.locator('[type=submit]');
 await save.click();
 await expect(form.locator('[role=alert]')).not.toBeEmpty();
 await form.locator('[name=pack_total]').fill('160');
 await form.locator('[name=pack_unit]').selectOption('procedure');
 await form.locator('[data-pack-add]').click();
 await form.locator('[name=pack_qty]').last().fill('4');
 await form.locator('[name=pack_total]').last().fill('300');
 expect(await form.evaluate(f=>f.scrollWidth<=f.clientWidth+1)).toBeTruthy();
 await save.click();
 await expect(box).toBeChecked();
 await expect(discount).toBeDisabled();
 expect(ownerWorkspace.items[0].packages.rows).toEqual([{qty:2,total:160},{qty:4,total:300}]);
 expect(ownerWorkspace.actions).not.toContain('publish');
 await page.locator('[data-package-edit]').click();
 await form.locator('[data-pack-remove]').last().click();
 await save.click();
 await expect(form).toHaveCount(0);
 await expect(page.locator('[data-package-edit]')).toBeVisible();
 await expect.poll(()=>ownerWorkspace.items[0].packages.rows.length).toBe(1);
 if(kind==='product'){
  await page.locator('[data-action="biz-item-edit"]').first().click();
  await expect(page.locator('#biz-item [name=pack_enabled]')).toBeChecked();
  await expect(page.locator('#biz-item [name=promotion]')).toBeDisabled();
  await expect(page.locator('#biz-item [name=pack_unit]')).toHaveValue('procedure');
 }else{
  await box.click();await save.click();
  await expect(box).not.toBeChecked();await expect(discount).toBeEnabled();
  expect(ownerWorkspace.items[0].packages).toBeNull();
 }
 verify();
});
test('packages edit, conflict, preview, save, reload and publish',async({page})=>{
 const ownerWorkspace={business:{...business,design:{inside:'photo-journal'}},pending:{},items:[{...packagedItem,packages:null}],actions:[],design:null};
 const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace});
 await page.setViewportSize({width:360,height:760});
 await mockSignIn(page,'/business/cabinet');
 await page.locator('.workspace-sub-nav [data-key="products"]').click();
 const edit=page.locator('[data-action="biz-item-edit"]').first(),form=page.locator('#biz-item'),field=n=>form.locator('[name="'+n+'"]');
 await edit.click();
 await form.locator('[data-action="package-help"]').click();
 await expect(page.locator('.modal')).toContainText('320 lei');
 await page.locator('.modal [data-action="close"]').click();
 await field('promotion').check();await expect(field('pack_enabled')).toBeDisabled();await field('promotion').uncheck();
 await field('pack_enabled').check();await expect(field('promotion')).toBeDisabled();
 await expect(field('pack_unit').locator('option[value="procedure"]')).toHaveText('proceduri');
 await field('pack_unit').selectOption('procedure');
 await field('pack_total').first().fill('180');
 await form.locator('[data-pack-add]').click();
 await field('pack_qty').last().fill('4');await field('pack_total').last().fill('320');
 await expect(form.locator('[data-pack-saving]').last()).toContainText('80 lei');
 await field('pack_links').check();await field('pack_url').last().fill(packageFixture.rows[1].url);
 await field('pack_timed').check();await field('pack_end').fill('2099-01-01T00:00');
 await page.locator('[data-action="biz-preview-workspace"]').click();
 await expect(page.locator('.brochure-preview-scroll .pkg-badge')).toHaveText('Pachete disponibile');
 await page.locator('.brochure-preview-scroll .pkg-badge').click();
 await expect(page.locator('#preview-dialog-layer [data-package-offer]')).toHaveCount(1);
 await expect(page.locator('#preview-dialog-layer .pkg-option')).toHaveCount(3);
 await expect(page.locator('#preview-dialog-layer .pkg-tier-line strong')).toHaveText(['1 procedură','2 proceduri','4 proceduri']);
 await expect(page.locator('#preview-dialog-layer .pkg-unit-price .pkg-current-price')).toHaveText('100 lei');
 expect(await page.evaluate(()=>{const current=lang;const result=[];for(const locale of ['ro','ru','en']){lang=locale;result.push(packageQuantity('procedure',1),packageQuantity('procedure',22),packageQuantity('procedure',15));}lang=current;return result})).toEqual(['1 procedură','22 de proceduri','15 proceduri','1 процедура','22 процедуры','15 процедур','1 procedure','22 procedures','15 procedures']);
 await expect(page.locator('#preview-dialog-layer [data-package-timer]')).toHaveCount(1);
 await page.goBack();await page.locator('.preview-close').click();
 await form.getByRole('button',{name:'Salvează',exact:true}).click();
 await expect(page.locator('[data-action="biz-item-new"]')).toBeVisible();
 expect(ownerWorkspace.itemPatches[item.id].packages.rows).toEqual(packageFixture.rows);
 expect(ownerWorkspace.itemPatches[item.id].packages.unit).toBe('procedure');
 expect(ownerWorkspace.items[0].packages).toBeNull();
 await expect(page.locator('[data-quick-promotion]')).toBeDisabled();
 await expect(page.locator('[data-quick-packages]')).toBeChecked();
 await edit.click();await expect(field('pack_total').last()).toHaveValue('320');
 await expect(field('pack_unit')).toHaveValue('procedure');
 await page.locator('[data-action="biz-publish-workspace"]').click();
 await expect(page.locator('#brochure-published-title')).toBeVisible();
 expect(ownerWorkspace.items[0].packages.rows).toEqual(packageFixture.rows);
 expect(ownerWorkspace.items[0].packages.unit).toBe('procedure');
 await expect(page.locator('#brochure-published-title')).toBeVisible();
 verify();
});
test('packages filter, badge, details, checkout and expiry',async({page})=>{
 const verify=await setup(page,{discoveryBusinesses:[{...business,design:{inside:'photo-journal'}}],discoveryItems:[packagedItem,{...item,id:'77000000-0000-4000-8000-000000000022'}]});
 await page.setViewportSize({width:360,height:740});await page.goto(origin+'/architecture-fixture');
 await page.locator('.filter-packages').click();
 await expect(page.locator('[data-offer-item]')).toHaveCount(1);
 const badge=page.locator('.pkg-badge');await expect(badge).toHaveAccessibleName(/Pachete disponibile.*20%/);
 const badgeStyle=locator=>locator.evaluate(el=>{const s=getComputedStyle(el);return [s.fontSize,s.fontWeight,s.lineHeight,s.padding,s.borderRadius]});
 const sizing=await badgeStyle(badge);
 await badge.scrollIntoViewIfNeeded();const top=await page.evaluate(()=>scrollY);
 await badge.click();await expect(page.locator('.modal [data-package-offer]')).toHaveCount(1);
 await expect(page.locator('.modal .offer-item-name')).toHaveText(item.title_ro);
 await expect(page.locator('.modal .pkg-tier-line strong')).toHaveText(['1 ședință','2 ședințe','4 ședințe']);
 await expect(page.locator('.modal .pkg-promotion-foot a')).toHaveCount(1);
 await expect(page.locator('.modal [data-package-timer]')).toHaveCount(1);
 await expect(page.locator('.modal .offer-best')).toHaveCount(1);
 await expect(page.locator('.modal [data-package-checkout]')).toHaveAttribute('href',packageFixture.rows[1].url);
 await page.goBack();await expect(page.locator('.modal')).toHaveCount(0);
 await expect.poll(()=>page.evaluate(()=>scrollY)).toBe(top);
 await page.locator('.item-details-link').click();await expect(page.locator('.detail .pkg-list')).toContainText('4 ședințe');
 await expect(page.locator('.pkg-best')).toHaveCount(1);
 await expect(page.locator('.detail .pkg-list')).toHaveCount(1);
 await expect(page.locator('.detail .pkg-list .pkg-unit-price strong')).toHaveText('1 ședință');
 await expect(page.locator('.detail .pkg-list .pkg-unit-price .pkg-current-price')).toHaveText('100 lei');
 const priceOrder=await page.locator('.detail').evaluate(el=>['.item-description','.pkg-unit-price','.pkg-option:not(.pkg-unit-price)'].map(s=>el.querySelector(s).getBoundingClientRect().top));
 expect(priceOrder[0]).toBeLessThan(priceOrder[1]);
 expect(priceOrder[1]).toBeLessThan(priceOrder[2]);
 await expect(page.locator('.detail [data-item-price]')).toHaveCount(0);
 await expect(page.locator('.detail .pkg-list .pkg-option')).toHaveCount(3);
 for(const selector of ['strong','.pkg-current-price']){
  const font=await page.locator('.detail .pkg-tier-line '+selector).evaluateAll(nodes=>nodes.map(n=>{const s=getComputedStyle(n);return [s.fontFamily,s.fontSize,s.fontWeight,s.lineHeight]}));
  expect(font).toHaveLength(3);
  expect(font.slice(1)).toEqual([font[0],font[0]]);
 }
 await expect(page.locator('.detail .pkg-list .pkg-promotion-head [data-countdown]')).toHaveCount(1);
 const offers=()=>page.locator('head script[type="application/ld+json"]').evaluate(el=>JSON.parse(el.textContent)['@graph'].find(node=>node['@type']==='Product').offers);
 expect((await offers()).map(offer=>offer.price)).toEqual([100,180,320]);
 await page.evaluate(end=>{Date.now=()=>Date.parse(end);tickOffers()},packageFixture.end);
 await expect(page.locator('.pkg-list')).toHaveCount(0);
 await expect(page.locator('.detail [data-item-price]')).toHaveText('100 lei');
 await expect.poll(async()=>(await offers()).price).toBe(100);
 await page.goto(origin+'/architecture-fixture');
 expect(await badgeStyle(page.locator('.discount-label'))).toEqual(sizing);
 verify();
});
test('uneven catalogue cards stack independently and follow height changes',async({page})=>{
 const verify=await setup(page);
 await page.setViewportSize({width:390,height:820});
 await page.goto(origin+'/architecture-fixture');
 await expect(page.locator('#app')).toContainText(item.title_ro);
 for(const inside of ['photo-journal']){
  await page.evaluate(({b,row,inside})=>{
   const design={inside,cover:interiorCoverPairs[inside]};
   const rows=[0,1,2,3].map(i=>({...row,id:row.id.slice(0,-1)+i,sort_position:i,image_url:location.origin+'/assets/darkroom-lens.svg'}));
   document.querySelector('#app').innerHTML=brochure(localizeBusiness({...b,design},rows));
  },{b:business,row:item,inside});
  const cards=page.locator('#app .catalogue-stack > [data-offer-item]');
  await expect(cards).toHaveCount(4);
  for(const taller of [1,0]){
   await cards.evaluateAll((nodes,index)=>nodes.forEach((n,i)=>n.style.paddingBottom=i===index?'100px':'0px'),taller);
   await expect.poll(()=>cards.evaluateAll((nodes,index)=>{
    const rects=nodes.map(n=>n.getBoundingClientRect()),short=rects[1-index],next=rects[2];
    return Math.abs(short.left-next.left)<1&&next.top-short.bottom>=9&&next.top-short.bottom<12;
   },taller)).toBe(true);
  }
 }
 verify();
});

for(const width of [320,360,390,1440])test('packages sit beside the price without altering the four actions '+width,async({page})=>{
 const verify=await setup(page);await page.goto(origin+'/architecture-fixture');
 await expect(page.locator('#app')).toContainText(item.title_ro);
 await page.setViewportSize({width,height:730});
 const errors=await page.evaluate(({b,row})=>{
  const app=document.querySelector('#app'),errors=[];
  const previous=lang; for(const locale of ['ro','ru','en']){lang=locale; for(const photo of [null,location.origin+'/assets/darkroom-lens.svg'])for(const [inside,cover] of [...Object.entries(interiorCoverPairs),['legacy','']]){
   const design=inside==='legacy'?{}:{inside,cover};
   app.innerHTML=brochure(localizeBusiness({...b,design},[{...row,image_url:photo}]));
   const badge=app.querySelector('.pkg-badge'),price=badge?.parentElement,box=badge?.getBoundingClientRect(),card=badge?.closest('[data-offer-item]'),actions=card?.querySelector('.page-actions');
   if(!box?.width||!price?.matches('.price,.agency-price')||badge.textContent!=={ro:'Pachete disponibile',ru:'Доступные пакеты',en:'Available packages'}[locale]||badge.closest('a,.page-actions')||box.right>innerWidth+1||box.left<0)errors.push([inside,'price badge']);
   const value=price&&[...price.childNodes].find(n=>n.nodeType===3&&n.textContent.trim()),range=document.createRange();
   if(value&&box){
    range.selectNodeContents(value);const r=range.getBoundingClientRect(),gap=parseFloat(getComputedStyle(price).columnGap)||0;
    const fits=r.width+box.width+gap<=price.clientWidth-1;
    if((fits||inside==='opaline'&&locale==='ro'&&innerWidth>=390)&&(r.top>=box.bottom||r.bottom<=box.top))errors.push([locale,inside,'price and badge should share a line when they fit']);
   }
   const controls=[...(actions?.querySelectorAll('button[data-action]')||[])].map(n=>n.dataset.action);
   const footer=actions.closest('.catalogue-tools').getBoundingClientRect(),detail=card.querySelector('.item-details-link').getBoundingClientRect();
   if(footer.width<100||detail.left<card.getBoundingClientRect().left-1||detail.right>card.getBoundingClientRect().right+1)errors.push([inside,locale,'footer bounds',footer.width]);
   const boxes=[...actions.querySelectorAll('button[data-action]')].map(n=>n.getBoundingClientRect());
   if(boxes.some((r,j)=>r.width<23.9||Math.abs(r.top-boxes[0].top)>1||j&&r.left<boxes[j-1].right-1||r.right>card.getBoundingClientRect().right+1))errors.push([inside,locale,'action row']);
   if(controls.join()!=='favorites,webFollows,alerts,share'||actions?.className!=='page-actions'||!app.querySelector('.item-details-link'))errors.push([inside,'original actions']);
  }
  }lang=previous;return errors;
 },{b:business,row:packagedItem});
 expect(errors).toEqual([]);verify();
});

test('discount countdowns only appear with a deadline',async({page})=>{
 const undated={...item,offer_ends_at:null,description_ro:'Vezi descrierea completă a produsului.'};
 const verify=await setup(page,{discoveryBusinesses:[{...business,design:{inside:'photo-journal'}}],discoveryItems:[undated]});
 await page.goto(origin+'/architecture-fixture');
 await expect(page.locator('[data-offer-item] .discount-label')).toBeVisible();
 await expect(page.locator('[data-offer-timing]')).toHaveCount(0);
 const result=await page.evaluate(({b,undated,dated})=>{
  const errors=[],host=document.createElement('div');
  for(const [inside,cover] of [...Object.entries(interiorCoverPairs),['legacy','']]){
   const design=inside==='legacy'?{}:{inside,cover};
   for(const photo of [null,location.origin+'/assets/darkroom-lens.svg']){
    for(const row of [undated,dated]){
     const subject=localizeBusiness({...b,design},[{...row,image_url:photo}]);
     host.innerHTML=brochure(subject);
     const card=host.querySelector('[data-offer-item]');
     const timers=card?.querySelectorAll('[data-countdown]');
     if(!card?.querySelector('.discount-label')||timers?.length!==Number(!!row.offer_ends_at)||(!row.offer_ends_at&&card.querySelector('[data-offer-timing]')))errors.push([inside,!!photo,!!row.offer_ends_at,timers?.length]);
     host.innerHTML=offerPopupRows(subject);
     if(host.querySelectorAll('[data-offer-timing]').length!==Number(!!row.offer_ends_at))errors.push([inside,'popup timing']);
    }
   }
  }
  return errors;
 },{b:business,undated,dated:item});
 expect(result).toEqual([]);
 const key=await page.locator('[data-offer-item]').getAttribute('data-offer-item');
 await page.goto(origin+'/'+key);
 await expect(page.locator('.detail .discount-label')).toBeVisible();
 await expect(page.locator('.detail [data-offer-timing]')).toHaveCount(0);
 verify();
});

test('item discount expires from the visible price and metadata in the same open tab',async({page})=>{
 const verify=await setup(page);
 await page.goto(origin+'/architecture-fixture/'+item.id);
 const price=page.locator('.detail [data-item-price]'),description=page.locator('head meta[name="description"]');
 const offer=()=>page.locator('head script[type="application/ld+json"]').evaluate(el=>JSON.parse(el.textContent)['@graph'].find(node=>node['@type']==='Product').offers);
 await expect(price.locator('del')).toHaveText('100 lei');
 await expect(description).toHaveAttribute('content',/80 MDL$/);
 expect((await offer()).price).toBe(80);
 await page.evaluate(end=>{Date.now=()=>Date.parse(end);tickOffers()},item.offer_ends_at);
 await expect(price).toHaveText('100 lei');
 await expect(price.locator('del')).toHaveCount(0);
 await expect(description).toHaveAttribute('content',/100 MDL$/);
 expect((await offer()).price).toBe(100);
 expect((await offer()).validThrough).toBeUndefined();
 await expect(page).toHaveURL(origin+'/architecture-fixture/'+item.id);
 verify();
});

test('item photos support batches, limits, reordering, preview and draft saves',async({page})=>{
 const ownerWorkspace={business:{...business,design:{inside:'photo-journal'}},pending:{},items:[{...item,kind:'service',image_url:origin+'/assets/darkroom-before.svg'}],actions:[],design:null};
 const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace});
 await page.setViewportSize({width:350,height:760});
 await mockSignIn(page,'/business/cabinet');
 await page.locator('.workspace-sub-nav [data-key="products"]').click();
 const edit=page.locator('[data-action="biz-item-edit"]').first(),form=page.locator('#biz-item'),picker=form.locator('[data-item-photo]'),rows=form.locator('.photo-row');
 await edit.click();
 const photos=Array.from({length:5},(_,n)=>({name:n+'.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aZxoAAAAASUVORK5CYII=','base64')}));
 await picker.setInputFiles(photos);
 await expect(form.locator('[data-photo-error]')).toContainText('5');
 await expect(rows).toHaveCount(1);
 await picker.setInputFiles(photos.slice(0,2));await picker.setInputFiles(photos.slice(2,4));
 await expect(rows).toHaveCount(5);
 const handle=n=>rows.nth(n).locator('[data-section-drag]');
 await expect(rows.locator('button')).toHaveCount(10);
 await rows.first().evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
 const drag=async(a,b)=>{
  const from=await handle(a).boundingBox(),to=await handle(b).boundingBox();
  await page.mouse.move(from.x+16,from.y+16);await page.mouse.down();
  await page.mouse.move(to.x+16,to.y+(a<b?28:8),{steps:12});await page.mouse.up();
  await page.waitForTimeout(220);
 };
 await drag(0,3);
 await expect(rows.nth(3).locator('img')).toHaveAttribute('src',/before.svg/);
 await drag(3,0);
 await expect(rows.first().locator('img')).toHaveAttribute('src',/before.svg/);
 await handle(0).press('ArrowDown');
 await expect(rows.first().locator('span')).toHaveText('Principală');
 await expect(rows.nth(1).locator('img')).toHaveAttribute('src',/before.svg/);
 await rows.last().locator('[data-action="photo-edit"]').click();
 await expect(rows).toHaveCount(4);
 await picker.setInputFiles(photos.slice(4));
 await page.locator('[data-action="biz-preview-workspace"]').click();
 await page.locator('.brochure-preview-scroll [data-action="item-photos"]').first().click();
 await expect(page.locator('#preview-dialog-layer .media-top')).toContainText('1 / 5');
 expect(await page.locator('#preview-dialog-layer .media-stage').evaluate(el=>{const r=el.getBoundingClientRect();return Math.abs((r.top+r.bottom)/2-innerHeight/2)<2})).toBe(true);
 await page.goBack();await page.locator('.preview-close').click();
 await form.getByRole('button',{name:'Salvează',exact:true}).click();
 await expect(page.locator('[data-action="biz-item-new"]')).toBeVisible();
 const patch=ownerWorkspace.itemPatches[item.id];
 expect(patch.extra_images).toHaveLength(4);expect(patch.extra_images[0]).toContain('before.svg');
 expect(patch.image_url).toContain('brochure-images');
 await edit.click();await expect(rows).toHaveCount(5);
 verify();
});
test('item photos open independently, swipe both ways and return to the list',async({page})=>{
 const photos=['darkroom-before.svg','darkroom-restored.svg','darkroom-lens.svg'].map(x=>origin+'/assets/'+x);
 const verify=await setup(page,{discoveryBusinesses:[{...business,design:{inside:'photo-journal'}}],discoveryItems:[{...item,image_url:photos[0],extra_images:photos.slice(1),description_ro:'Scurt'},{...item,id:'77000000-0000-4000-8000-000000000022',image_url:photos[0]}]});
 await page.setViewportSize({width:360,height:720});await page.goto(origin+'/architecture-fixture');
 const photo=page.locator('[data-photo-count]').first(),viewer=page.locator('.media-overlay'),stage=viewer.locator('.media-stage img');
 await photo.scrollIntoViewIfNeeded();const top=await page.evaluate(()=>scrollY);
 await photo.locator('img').click();await expect(stage).toHaveAttribute('src',photos[0]);
 const centred=()=>stage.evaluate(el=>{const r=el.getBoundingClientRect();return Math.abs((r.top+r.bottom)/2-innerHeight/2)<2&&Math.abs((r.left+r.right)/2-innerWidth/2)<2});
 expect(await centred()).toBe(true);
 const swipe=async(from,to)=>stage.evaluate((img,[x,y])=>{
  const touch=clientX=>new Touch({identifier:0,target:img,clientX,clientY:170});
  img.dispatchEvent(new TouchEvent('touchstart',{bubbles:true,touches:[touch(x)]}));
  img.dispatchEvent(new TouchEvent('touchend',{bubbles:true,changedTouches:[touch(y)]}));
  const active=document.querySelector('.media-stage'),outgoing=document.querySelector('.media-departing');return {enter:active.getAnimations()[0]?.effect?.getKeyframes()[0]?.transform,leave:outgoing?.getAnimations()[0]?.effect?.getKeyframes()[1]?.transform};
 },[from,to]);
 const forward=await swipe(250,60);expect(forward.enter).toContain('100%');expect(forward.leave).toContain('-100%');await expect(stage).toHaveAttribute('src',photos[1]);
 await expect(viewer.locator('.media-departing')).toHaveCount(0);
 const back=await swipe(60,250);expect(back.enter).toContain('-100%');expect(back.leave).toContain('100%');await expect(stage).toHaveAttribute('src',photos[0]);
 await expect(viewer.locator('.media-departing')).toHaveCount(0);
 await page.keyboard.press('ArrowRight');await viewer.locator('[data-action="media-next"]').click();
 await expect(stage).toHaveAttribute('src',photos[2]);
 await page.goBack();await expect(viewer).toHaveCount(0);await expect.poll(()=>page.evaluate(()=>scrollY)).toBe(top);
 await page.locator('[data-action="item-photos"]:not([data-photo-count])').first().click();
 await expect(stage).toBeVisible();await expect(viewer.locator('.media-nav')).toBeHidden();expect(await centred()).toBe(true);
 await viewer.locator('[data-action="close"]').click();verify();
});


test('mixed gallery centres photos and video and respects reduced motion',async({page})=>{
 const {execFileSync}=await import('node:child_process');
 const clip=execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','color=c=blue:s=320x180:r=10','-t','0.5','-c:v','libvpx','-deadline','realtime','-f','webm','pipe:1']);
 const pics=['darkroom-before.svg','darkroom-restored.svg'].map(x=>origin+'/assets/'+x),video=origin+'/assets/gallery-fixture.webm';
 const publicBusiness={...business,design:{inside:'photo-journal',sections:['profile','products','gallery']},brochure_content:{gallery:pics,videos:[video]}};
 const verify=await setup(page,{discoveryBusinesses:[publicBusiness]});
 await page.route('**/assets/gallery-fixture.webm',route=>route.fulfill({contentType:'video/webm',body:clip}));
 await page.setViewportSize({width:390,height:720});await page.goto(origin+'/architecture-fixture');
 const buttons=page.locator('[data-action="media-open"]'),viewer=page.locator('.media-overlay'),stage=viewer.locator('.media-stage');
 await expect(buttons).toHaveCount(3);await expect.poll(()=>buttons.last().locator('video').evaluate(el=>el.readyState)).toBeGreaterThanOrEqual(1);
 await buttons.last().evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));const scroll=await page.evaluate(()=>scrollY);
 await buttons.last().click();const player=stage.locator('video');await expect(player).toHaveAttribute('src',video);await expect(player).toHaveAttribute('controls','');
 await expect.poll(()=>player.evaluate(el=>el.readyState)).toBeGreaterThanOrEqual(1);
 const centred=()=>stage.evaluate(el=>{const r=el.getBoundingClientRect();return Math.abs((r.top+r.bottom)/2-innerHeight/2)<2&&Math.abs((r.left+r.right)/2-innerWidth/2)<2});
 expect(await centred()).toBe(true);
 // Verify exact Back scroll restoration at an unchanged viewport size before the rotation test.
 await page.goBack();await expect(viewer).toHaveCount(0);await expect.poll(()=>page.evaluate(()=>scrollY)).toBe(scroll);
 await buttons.last().click();await expect(player).toBeVisible();
 await page.setViewportSize({width:720,height:340});expect(await centred()).toBe(true);
 await viewer.locator('[data-action="media-prev"]').click();await expect(stage.locator('img')).toHaveAttribute('src',pics[1]);await expect(viewer.locator('.media-departing')).toHaveCount(0);
 expect(await centred()).toBe(true);await page.emulateMedia({reducedMotion:'reduce'});
 await viewer.locator('[data-action="media-prev"]').click();await expect(stage.locator('img')).toHaveAttribute('src',pics[0]);await expect(viewer.locator('.media-departing')).toHaveCount(0);expect(await stage.evaluate(el=>el.getAnimations().length)).toBe(0);
 // Orientation changes can reflow the brochure; test return to the same visible gallery rather than an exact old pixel.
 await page.setViewportSize({width:390,height:720});await page.goBack();await expect(viewer).toHaveCount(0);await expect(page).toHaveURL(/architecture-fixture/);await expect(buttons.last()).toBeInViewport();
 verify();
});

test('directory footer opens offers and all active packages without navigating',async({page})=>{
 const second={...packagedItem,id:item.id.slice(0,-1)+'3',title_ro:'Masaj',kind:'service',category:'Endospheres',price:125,packages:{...packageFixture,unit:'procedure',end:'2099-02-01T00:00:00.000Z'}};
 const verify=await setup(page,{discoveryItems:[{...item,category:'Îngrijire'},{...packagedItem,id:item.id.slice(0,-1)+'2'},second]});
 await page.setViewportSize({width:360,height:660});await page.goto(origin+'/');
 const strip=page.locator('.directory-deals'),icons=strip.locator('button'),modal=page.locator('.modal');
 await expect(icons).toHaveText(['Reduceri','Pachete']);
 await expect(page.locator('.brochure-card-cover button')).toHaveCount(0);
 expect(await icons.evaluateAll(ns=>ns.every(n=>n.querySelector('svg')))).toBe(true);
 await icons.last().evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));const top=await page.evaluate(()=>scrollY);
 await icons.last().click();await expect(modal).toHaveClass(/offer-modal pkg-modal/);
 await expect(modal.getByRole('heading',{name:'Pachete',exact:true})).toBeVisible();
 await expect(modal.locator('.offer-business-name')).toHaveText(business.name);
 await expect(modal.locator('.offer-popup-list > .offer-popup-row')).toHaveCount(2);
 await expect(modal.locator('[data-package-offer] .price .old-price')).toHaveCount(4);
 await expect(modal.locator('[data-package-offer] .discount-label')).toHaveText(['−10%','−20%','−28%','−36%']);
 await expect(modal.locator('[data-package-offer] .pkg-unit-price strong')).toHaveText(['1 ședință','1 procedură']);
 await expect(modal.locator('[data-package-offer] .pkg-unit-price .pkg-current-price')).toHaveText(['100 lei','125 lei']);
 for(const row of await modal.locator('[data-package-offer]').all()){
  const lines=await row.locator('.pkg-tier-line').evaluateAll(nodes=>nodes.map(el=>{
   const label=el.querySelector('strong'),price=el.querySelector('.pkg-current-price');
   const font=n=>{const s=getComputedStyle(n);return [s.fontFamily,s.fontSize,s.fontWeight,s.lineHeight]};
   return [font(label),font(price),Math.round(label.getBoundingClientRect().left),Math.round(el.querySelector('.price').getBoundingClientRect().right)];
  }));
  expect(lines).toHaveLength(3);
  expect(lines.slice(1)).toEqual([lines[0],lines[0]]);
 }
 await expect(modal.locator('[data-package-offer]').first().locator('.offer-category')).toHaveCount(0);
 await expect(modal.locator('[data-package-offer]').last().locator('.offer-category')).toHaveText('Endospheres');
 await expect(modal.locator('[data-package-offer] .pkg-promotion-foot a[data-route]')).toHaveCount(2);
 await expect(modal.locator('.offer-best')).toHaveCount(2);
 await expect(modal.locator('.offer-countdown')).toHaveCount(2);
 expect(await modal.locator('.offer-countdown').evaluateAll(ns=>ns.map(n=>n.dataset.countdown).sort())).toEqual([packageFixture.end,second.packages.end]);
 await expect(modal.locator('[data-package-offer]')).toHaveCount(2);
 expect(await modal.locator('[data-package-offer]').evaluateAll(rows=>rows.map(row=>[row.querySelectorAll('.pkg-option').length,row.querySelectorAll('.pkg-promotion-head [data-countdown]').length,row.querySelectorAll('.pkg-promotion-foot a').length]))).toEqual([[3,1,1],[3,1,1]]);
 expect(await page.evaluate(({b,row})=>{const shop=localizeBusiness(b,[row]);const {unit,rows}=shop.items[0][18];shop.items[0][18]={unit,rows};return packagePopupCard(shop,shop.items[0]).includes('data-countdown')},{b:business,row:second})).toBe(false);
 await expect(modal.getByText('Pachete disponibile',{exact:true})).toHaveCount(0);
 const rowStyle=()=>modal.locator('.offer-popup-row').first().evaluate(el=>{const s=getComputedStyle(el);return [s.borderRadius,s.padding,s.backgroundColor,s.borderColor]});
 const packageRowStyle=await rowStyle();
 const offerColors=()=>modal.locator('.offer-popup-row').first().evaluate(row=>[
  getComputedStyle(row.querySelector('.discount-label')).backgroundColor,
  getComputedStyle(row.querySelector('.offer-visit')).color
 ]);
 const packageColors=await offerColors();
 expect(packageColors).toEqual(['rgb(105, 67, 164)','rgb(105, 67, 164)']);
 expect(await modal.locator('.offer-countdown').first().evaluate(el=>getComputedStyle(el).color)).toBe(packageColors[1]);
 await page.evaluate(()=>document.documentElement.dataset.theme='dark');
 expect((await offerColors())[1]).toBe('rgb(210, 181, 255)');
 await page.evaluate(()=>document.documentElement.dataset.theme='light');
 await expect(modal.locator('[data-package-offer]').filter({hasText:'Masaj'})).toContainText('4 proceduri');await expect(modal.locator('.pkg-option')).toHaveCount(6);
 await expect(page).toHaveURL(origin+'/');await page.goBack();await expect(modal).toHaveCount(0);
 await expect.poll(()=>page.evaluate(()=>scrollY)).toBe(top);
 await icons.first().click();await expect(modal.locator('.offer-popup-row')).toHaveCount(1);
 await expect(modal.locator('.offer-category')).toHaveText('Îngrijire');
 expect(await rowStyle()).toEqual(packageRowStyle);
 expect((await offerColors())[0]).toBe('rgb(163, 62, 48)');
 expect((await offerColors())[1]).not.toBe(packageColors[1]);
 await modal.locator('[data-action="close"]').click();await expect(modal).toHaveCount(0);
 await expect(page).toHaveURL(origin+'/');
 await icons.last().click();
 await modal.locator('[data-package-offer]').filter({hasText:'Masaj'}).locator('.pkg-promotion-foot a').click();
 await expect(page.locator('.detail h1')).toHaveText('Masaj');
 await expect(page.locator('.detail .item-category-path')).toHaveText('Servicii›Endospheres');
 await expect(page.locator('.detail .pkg-unit-price .pkg-current-price')).toHaveText('125 lei');
 await expect(modal).toHaveCount(0);
 await page.goto(origin+'/');
 await page.evaluate(()=>{Date.now=()=>Date.parse('2100-01-01T00:00:00Z');tickOffers()});
 await expect(strip).toHaveCount(0);
 await page.goto(origin+'/architecture-fixture/'+second.id);
 await expect(page.locator('.detail h1')).toHaveText('Masaj');
 await expect(page.locator('.detail .item-image')).toHaveCount(0);
 await expect(page.locator('.detail .pkg-option')).toHaveCount(3);verify();
});

test('directory offer strips fill one button or split evenly between two',async({page})=>{
 const shops=['Both','Discounts only','Packages only','Neither'].map((name,n)=>({...business,name,id:business.id.slice(0,-2)+(41+n),slug:'test-shop-'+n}));
 const offer=(row,n,k)=>({...row,id:item.id.slice(0,-2)+k,business_id:shops[n].id});
 const laterPack={...packagedItem,packages:{...packageFixture,end:'2099-02-01T00:00:00.000Z'}};
 const verify=await setup(page,{discoveryBusinesses:shops,discoveryItems:[offer(item,0,31),offer(laterPack,0,32),offer(item,1,33),offer(packagedItem,2,34)]});
 for(const [width,locale,expected] of [[320,'en',['Discounts','Packages']],[390,'ru',['Скидки','Пакеты']],[1440,'ro',['Reduceri','Pachete']]]){
  await page.setViewportSize({width,height:720});await page.goto(origin+'/?lang='+locale);
  const cards=page.locator('.brochure-card');
  await expect(cards).toHaveCount(4);
  const strip=name=>cards.filter({has:page.getByRole('heading',{name,exact:true})}).locator('.directory-deals');
  const both=strip('Both');
  await expect(both.locator('button')).toHaveText(expected);
  await expect(strip('Discounts only').locator('button')).toHaveText([expected[0]]);
  await expect(strip('Packages only').locator('button')).toHaveText([expected[1]]);
  await expect(strip('Neither')).toHaveCount(0);
  const problems=await cards.evaluateAll(cards=>cards.flatMap(card=>{
   const footer=card.querySelector('.directory-deals');if(!footer)return [];
   const row=footer.getBoundingClientRect(),box=card.getBoundingClientRect(),info=card.querySelector('.brochure-card-info').getBoundingClientRect();
   if(footer!==card.lastElementChild||row.top<info.bottom||Math.abs(row.width-box.width)>3||Math.abs(row.bottom-box.bottom)>2)return ['footer placement'];
   return [...footer.children].flatMap(b=>{const rect=b.getBoundingClientRect(),pack=b.dataset.action==='business-packages',label=b.querySelector('span').getBoundingClientRect(),split=footer.children.length===2;
    return Math.abs(rect.width-row.width/(split?2:1))>1||Math.abs(rect.left-row.left-(split&&pack?row.width/2:0))>1||label.right>rect.right||label.left<rect.left?['button placement']:[]});
  }));
  expect(problems).toEqual([]);
 }
 await page.evaluate(()=>{Date.now=()=>Date.parse('2099-01-15T00:00:00Z');tickOffers()});
 const remainder=page.locator('.brochure-card').filter({has:page.getByRole('heading',{name:'Both',exact:true})}).locator('.directory-deals');
 await expect(remainder.locator('button')).toHaveText(['Pachete']);
 expect(await remainder.evaluate(el=>Math.abs(el.getBoundingClientRect().width-el.firstElementChild.getBoundingClientRect().width))).toBeLessThan(1);
 await page.evaluate(()=>{Date.now=()=>Date.parse('2099-03-01T00:00:00Z');tickOffers()});
 await expect(page.locator('.directory-deals')).toHaveCount(0);
 verify();
});

test('item and category routes keep the original brochure header across legacy and registered templates',async({page})=>{
 const verify=await setup(page);
 await page.goto(origin+'/architecture-fixture');
 const result=await page.evaluate(({b,row})=>{
  const errors=[],root=document.createElement('div');document.body.append(root);
  const contact=e=>e?.querySelector('.brochure-header-tools [data-kind=contacts]')?.dataset.key;
  for(const inside of [...new Set([...Object.keys(interiorCoverPairs),'legacy','the-residence'])]){
   const design=inside==='legacy'?{}:{inside,banner:location.origin+'/assets/darkroom-lens.svg'};
   const shop=localizeBusiness({...b,cover_url:location.origin+'/assets/darkroom-lens.svg',design},[{...row,category:'Care'}]);
   const category=groupOf(shop.items[0]), key=shop.slug;
   root.innerHTML=brochure(shop);
   const selector='.sig-section-profile,.section-profile', hero=root.querySelector(selector);
   const heroClass=hero?.firstElementChild?.className, heroImages=[...(hero?.querySelectorAll('img')||[])].map(img=>img.getAttribute('src'));
   root.innerHTML=categoryPage(shop,category);
   const categoryHero=root.querySelector(selector);
   if(!categoryHero||categoryHero.firstElementChild?.className!==heroClass||contact(categoryHero)!==key)errors.push(inside+': category');
   root.innerHTML=detail(shop,shop.items[0]);
   const itemHero=root.querySelector(selector);
   const hint=root.querySelector('.detail .item-alert-hint');
   if(!hint?.nextElementSibling?.matches('.page-actions')||hint.nextElementSibling.querySelectorAll('button[data-action]').length!==4)errors.push(inside+': alert hint');
   const trail=root.querySelector('.detail .item-category-path');
   if(trail?.textContent!=='Produse›Care'||trail.querySelector('a strong')?.textContent!=='Care'||trail.querySelectorAll('a').length!==2)errors.push(inside+': product path');
   if(!itemHero||itemHero.firstElementChild?.className!==heroClass||contact(itemHero)!==key||root.querySelectorAll('.brochure-header-tools').length!==1||root.querySelectorAll('h1').length!==1||!root.querySelector('.detail h1'))errors.push(inside+': item');
   if(JSON.stringify([...(itemHero?.querySelectorAll('img')||[])].map(img=>img.getAttribute('src')))!==JSON.stringify(heroImages))errors.push(inside+': banner');
   root.innerHTML=detail(shop,shop.items[0],true,true);
   if(root.querySelector('.brochure-header-tools,.item-category-path,.item-alert-hint'))errors.push(inside+': embedded payment example');
  }
  root.remove();return errors;
 },{b:business,row:item});
 expect(result).toEqual([]);
 verify();
});

test('opening contacts from a direct detail page preserves the item and its actions',async({page})=>{
 const shop={...business,contact_phone:'+37369123456',design:{inside:'opaline'},cover_url:origin+'/assets/darkroom-lens.svg'};
 const verify=await setup(page,{discoveryBusinesses:[shop],discoveryItems:[item]});
 await page.setViewportSize({width:390,height:760});
 const path='/architecture-fixture/'+item.id,direct=origin+path;
 const rendered=renderPublicPage(path,[shop],[item],previewConfig(env));
 expect(rendered.found).toBe(true);
 expect(rendered.html).toContain('brochure-header-tools');
 expect(rendered.html.match(/<h1[ >]/g)).toHaveLength(1);
 await page.goto(direct);
 await expect(page.locator('.detail h1')).toHaveText(item.title_ro);
 await expect(page.locator('.detail .item-category-path')).toHaveText('Produse');
 await expect(page.locator('.detail .page-actions')).toHaveCount(1);
 const tools=page.locator('.detail .item-alert-tools');
 await expect(tools.locator('.item-alert-hint')).toHaveText('Primește oferte prin notificări sau SMS');
 await expect(tools.locator('.item-alert-hint .bell,.item-alert-hint .sms')).toHaveCount(2);
 expect(await tools.locator('.page-actions button[data-action]').evaluateAll(nodes=>nodes.map(n=>n.dataset.action))).toEqual(['favorites','webFollows','alerts','share']);
 await expect(tools.locator('.item-alert-hint + .page-actions')).toBeVisible();
 await expect(page.locator('#app h1')).toHaveCount(1);
 const contact=page.locator('.brochure-header-tools [data-kind="contacts"]');
 await contact.click();
 await expect(page.locator('.modal a[href="tel:+37369123456"]')).toBeVisible();
 await page.goBack();
 await expect(page.locator('.modal')).toHaveCount(0);
 await expect(page).toHaveURL(direct);
 await expect(contact).toBeVisible();
 verify();
});

test('brochure filters show All, active Discounts and Packages, then other filters',async({page})=>{
 const pack={...packagedItem,id:item.id.slice(0,-1)+'2',kind:'service',category:'Massage'};
 const other={...item,id:item.id.slice(0,-1)+'3',category:'Care',offer_price:null,offer_ends_at:null};
 const shop={...business,design:{inside:'opaline',featuredIds:[pack.id],popularIds:[other.id]}};
 const verify=await setup(page,{discoveryBusinesses:[shop],discoveryItems:[{...item,category:'Special'},pack,other]});
 await page.setViewportSize({width:390,height:760});await page.goto(origin+'/architecture-fixture');
 const bar=page.locator('.brochure-category-bar');
 const order=async()=>bar.locator('a').evaluateAll(as=>as.map(a=>a.classList.contains('filter-category')?'category':a.dataset.route.split('/').pop().replace('architecture-fixture','all')));
 await expect(bar.locator('a')).toHaveCount(8);
 expect(await order()).toEqual(['all','filter-discount','filter-packages','filter-featured','filter-popular','category','category','category']);
 const rail=page.locator('.brochure-filter-rail'),prev=rail.locator('[data-filter-scroll="-1"]'),next=rail.locator('[data-filter-scroll="1"]');
 const palette=chip=>chip.evaluate(el=>{const s=getComputedStyle(el);return [s.backgroundColor,s.color,s.borderColor]});
 const neutral=await palette(bar.locator('.filter-category').first());
 expect(await palette(bar.locator('.filter-packages'))).toEqual(neutral);
 const first=await palette(bar.locator('.filter-all'));
 await expect(prev).toBeHidden();
 await expect(next).toBeVisible();
 await next.click();
 await expect(prev).toBeVisible();
 await expect.poll(()=>bar.evaluate(el=>el.scrollLeft)).toBeGreaterThan(0);
 await expect(page).toHaveURL(origin+'/architecture-fixture');
 await bar.evaluate(el=>{el.scrollLeft=el.scrollWidth});
 await expect(next).toBeHidden();
 await prev.click();
 await expect(next).toBeVisible();
 await bar.evaluate(el=>{el.scrollLeft=0});
 await expect(prev).toBeHidden();
 await bar.locator('.filter-packages').click();
 await expect(page.locator('[data-offer-item]')).toHaveCount(1);
 expect(await palette(bar.locator('.filter-packages'))).toEqual(first);
 await page.setViewportSize({width:1440,height:760});
 await expect(prev).toBeHidden();
 await expect(next).toBeHidden();
 await expect(bar.locator('[aria-current=page]')).toHaveClass(/filter-packages/);
 expect((await order()).slice(0,3)).toEqual(['all','filter-discount','filter-packages']);
 const missing=await page.evaluate(({shop,pack,other})=>{
  const keys=rows=>{const box=document.createElement('div');box.innerHTML=brochureCategoryBar(localizeBusiness(shop,rows));return [...box.querySelectorAll('.filter-special')].map(a=>a.dataset.route.split('/').pop())};
  return [keys([pack,other]),keys([other])];
 },{shop,pack,other});
 expect(missing).toEqual([['filter-packages','filter-featured','filter-popular'],['filter-popular']]);
 verify();
});

test('desktop catalogue actions stay together with long titles, discounts and packages',async({page})=>{
 const title_ro='Masaj Manual Clasic + Terapia Punctelor Trigger '.repeat(2);
 const ownerWorkspace={business,pending:{},items:[{...item,title_ro},{...packagedItem,title_ro,id:item.id.slice(0,-1)+'4',kind:'service'}],actions:[],design:null};
 const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace});
 await mockSignIn(page,'/business/cabinet');
 await page.locator('.workspace-sub-nav [data-key="products"]').click();
 const rows=page.locator('.catalog-editor-row');
 await expect(rows).toHaveCount(2);
 for(const width of [761,980,1024,1440]){
  await page.setViewportSize({width,height:850});
  expect(await rows.evaluateAll(nodes=>nodes.map(row=>{
   const boxes=[...row.querySelectorAll('.catalog-action')].map(b=>b.getBoundingClientRect());
   return boxes.length===3&&boxes.every(b=>b.width>0&&b.top===boxes[0].top&&b.right<=row.getBoundingClientRect().right+1)&&row.scrollWidth<=row.clientWidth+1;
  }))).toEqual([true,true]);
 }
 verify();
});

test('category heading keeps a long name on one line and resets inside preview',async({page})=>{
 const category='Împachetări în Tunel și tratamente pentru corp și față';
 const ownerWorkspace={business:{...business,design:{inside:'lightwell'}},pending:{},items:[item,{...item,id:'77000000-0000-4000-8000-000000000022',kind:'service',category}],actions:[],design:null};
 const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace});
 await page.setViewportSize({width:360,height:760});
 await mockSignIn(page,'/business/cabinet');
 await expect(page.locator('#biz-details')).toBeVisible();
 await page.locator('.workspace-action-bar [data-action="biz-preview-workspace"]').click();
 const preview=page.locator('.brochure-preview-scroll'),path=preview.locator('.catalogue-path');
 await preview.locator('.filter-category').click();
 await expect(path).toHaveText('Servicii›'+category);
 for(const width of [320,390,1280]){
  await page.setViewportSize({width,height:760});
  expect(await path.evaluate(h=>{
   const label=h.lastElementChild,rect=h.getBoundingClientRect(),host=h.closest('.brochure-preview-scroll').getBoundingClientRect();
   h.scrollLeft=h.scrollWidth;
   return rect.right<=host.right+1&&label.clientWidth>50&&label.getBoundingClientRect().right<=rect.right+1&&(innerWidth>390||h.scrollLeft>0)&&h.offsetHeight<=parseFloat(getComputedStyle(h).lineHeight)+2;
  })).toBe(true);
 }
 await path.locator('a').click();
 await expect(path).toHaveCount(0);
 await expect(preview.locator('[data-offer-item]')).toHaveCount(2);
 verify();
});

for(const preview of [false,true])test('detail breadcrumb links return to category and full catalogue '+(preview?'preview':'public'),async({page})=>{
 const shop={...business,design:{inside:'lightwell'}},service={...packagedItem,kind:'service',title_ro:'Corp',category:'Endospheres'};
 const rows=[service,{...item,id:item.id.slice(0,-1)+'4',category:'Altele'}];
 const ownerWorkspace={business:shop,pending:{},items:rows,actions:[],design:null};
 const verify=await setup(page,preview?{authenticatedRole:'owner',ownerWorkspace}:{discoveryBusinesses:[shop],discoveryItems:rows});
 await page.setViewportSize({width:360,height:760});
 if(preview){
  await mockSignIn(page,'/business/cabinet');
  await expect(page.locator('#biz-details')).toBeVisible();
  await page.locator('.workspace-action-bar [data-action="biz-preview-workspace"]').click();
 }else await page.goto(origin+'/'+shop.slug+'/'+service.id);
 const root=page.locator(preview?'.brochure-preview-scroll':'#app'),trail=root.locator('.item-category-path');
 const open=()=>root.locator('[data-offer-item$="'+service.id+'"] .item-details-link').first().click();
 if(preview)await open();
 await expect(trail).toHaveText('Servicii›Endospheres');
 await expect(trail.locator('a strong')).toHaveText('Endospheres');
  for(const width of [320,390,1280]){
   await page.setViewportSize({width,height:760});
   const result=await trail.evaluate(nav=>{
    const nodes=[...nav.children],original=nodes.map(n=>n.textContent);
    const measure=()=>nodes.map(n=>n.getBoundingClientRect());
    const short=measure();
    nodes[2].textContent='Resolady și tratamente pentru corp '.repeat(4);
    const long=measure(),box=nav.getBoundingClientRect();
    const stable=long.every((r,i)=>Math.abs(r.y-short[i].y)<1&&(!i||Math.abs((r.left-long[i-1].right)-(short[i].left-short[i-1].right))<1));
    const arrows=[1].every(i=>long[i].width>3&&Math.abs(short[i].width-long[i].width)<1&&long[i].left-long[i-1].right>=5);
    nav.scrollLeft=nav.scrollWidth;
    const scrolls=nav.scrollLeft>0&&Math.abs(measure().at(-1).right-box.right)<2&&box.right<=innerWidth+1;
    nav.scrollLeft=0;
    nodes.forEach((n,i)=>n.textContent=original[i]);
    return {stable,arrows,scrolls};
   });
   expect(result).toEqual({stable:true,arrows:true,scrolls:true});
  }
 await trail.getByText('Endospheres').click();
 await expect(root.locator('.catalogue-path')).toHaveText('Servicii›Endospheres');
 await expect(root.locator('[data-offer-item]')).toHaveCount(1);
 await open();
 await trail.getByText('Servicii').click();
 await expect(root.locator('[data-offer-item]')).toHaveCount(2);
 await expect(root.locator('.catalogue-path')).toHaveCount(0);
 verify();
});

for(const width of [390,1440]){
 test('business landing educational media and practical FAQ ('+width+'px)',async({page})=>{
  test.setTimeout(60000);
  await page.setViewportSize({width,height:880});
  const verify=await setup(page);
  await page.goto(origin+'/business?lang=ro');
  const video=page.locator('.landing-video-trigger'),retention=page.locator('.landing-retention'),faq=page.locator('.landing-faq');
  await expect(video).toContainText('Broșura ta online în 5 minute, de pe telefon. Fără cunoștințe tehnice.');
  await expect(video.locator('small')).toHaveCount(0);
  const hero=page.locator('.landing-hero'),heroCTA=page.locator('.landing-hero-actions'),showcase=page.locator('.landing-showcase');
  await expect(hero.locator('.landing-cta,.landing-secondary,.landing-video-trigger')).toHaveCount(0);
  await expect(heroCTA.locator('.landing-cta')).toHaveCount(1);
  await expect(heroCTA).toContainText('Creează broșura ta');
  await expect(showcase.locator('.landing-example>h3')).toHaveCount(0);
  await expect(showcase.locator('.landing-example-open')).toHaveCount(3);
  const geometry=await page.evaluate(()=>{
   const box=s=>document.querySelector(s).getBoundingClientRect(),hero=box('.landing-hero'),action=box('.landing-hero-actions'),gallery=box('.landing-gallery-trigger'),showcase=box('.landing-showcase'),primary=box('.landing-plan-primary'),plus=box('.landing-plan-soon');
   return {ctaBelow:hero.bottom<=action.top&&action.bottom<=showcase.top,galleryCentered:Math.abs((gallery.left+gallery.right-showcase.left-showcase.right)/2)<2,plusBelow:primary.bottom<=plus.top&&Math.abs(primary.width-plus.width)<2,compactPlus:plus.height<primary.height};
  });
  expect(geometry).toEqual({ctaBelow:true,galleryCentered:true,plusBelow:true,compactPlus:true});
  await expect(retention.locator('.landing-retention-steps li')).toHaveCount(3);
  await expect(retention.locator('.landing-retention-shot img')).toHaveCount(3);
  await retention.scrollIntoViewIfNeeded();
  const screenshots=retention.locator('.landing-retention-shot img');
  for(let i=0;i<3;i++){await screenshots.nth(i).scrollIntoViewIfNeeded();await expect.poll(()=>screenshots.nth(i).evaluate(img=>img.complete&&img.naturalWidth>0)).toBe(true);}
  expect(await screenshots.evaluateAll(nodes=>nodes.map(n=>new URL(n.src).pathname))).toEqual(['/assets/landing-retention-subscribe-v1.webp','/assets/landing-retention-campaign-v1.webp','/assets/landing-retention-push-v2.webp']);
  await expect(retention.locator('.landing-retention-hint,.landing-retention-caption')).toHaveCount(0);
  const directory=page.locator('.landing-directory');
  await expect(directory.getByRole('heading')).toHaveText('Lasă clienții noi să te descopere.');
  await expect(directory).toContainText('Reducerile și pachetele disponibile');
  await expect(directory.locator('.landing-directory-placeholder')).toBeVisible();
  await expect(directory.locator('img')).toHaveCount(0);
  expect(await directory.evaluate(node=>node.scrollWidth<=node.clientWidth+1)).toBe(true);
  const columns=await directory.evaluate(node=>getComputedStyle(node).gridTemplateColumns.split(' ').length);
  expect(columns).toBe(width===390?1:2);
  await expect(faq.locator('details')).toHaveCount(10);
  const order=await page.locator('#landing-retention-title,#landing-directory-title,#landing-faq-title,.landing-plan-section,.landing-feature-section,.landing-final').evaluateAll(nodes=>nodes.map(node=>node.id||node.className));
  expect(order).toEqual(['landing-section landing-feature-section','landing-retention-title','landing-directory-title','landing-section landing-plan-section','landing-faq-title','landing-final']);
  await video.scrollIntoViewIfNeeded();
  const before=await page.evaluate(()=>window.scrollY);
  await video.click();
  const dialog=page.getByRole('dialog',{name:'De la idee la broșură'});
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('.landing-video-placeholder')).toBeVisible();
  await expect(dialog.locator('video')).toHaveCount(0);
  await expect(dialog.locator('.landing-video-steps li')).toHaveCount(3);
  await page.goBack();
  await expect(dialog).toHaveCount(0);
  await expect.poll(()=>page.evaluate(y=>Math.abs(window.scrollY-y),before)).toBeLessThanOrEqual(2);
  await video.click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button',{name:'Închide'}).click();
  await expect(dialog).toHaveCount(0);
  await expect(video).toBeFocused();
  const rows=faq.locator('details');
  await rows.last().locator('summary').click();
  await expect(rows.last().locator('p')).toContainText('prețul valabil în momentul în care ai activat perioada de probă');
  await expect(rows.last().locator('p')).not.toContainText(/99|169/);
  await rows.last().locator('summary').click();
  await rows.nth(1).locator('summary').click();
  await expect(rows.nth(1)).toHaveAttribute('open','');
  await expect(rows.nth(1)).toContainText('Broșura completează site-ul tău');
  await rows.nth(2).locator('summary').click();
  await expect(rows.nth(1)).not.toHaveAttribute('open','');
  await expect(rows.nth(2)).toContainText('Mai ales atunci!');
  await rows.nth(2).locator('summary').click();
  await expect(rows.nth(2)).not.toHaveAttribute('open','');
  // No horizontal scrolling in the new content, including the narrowest handset layout.
  if(width===390)await page.setViewportSize({width:320,height:880});
  expect(await page.locator('.landing-retention,.landing-faq,.landing-video-trigger').evaluateAll(nodes=>nodes.every(n=>n.scrollWidth<=n.clientWidth+2))).toBe(true);
  if(width===390){
   for(const [locale,videoLabel,faqHeading] of [['ru','Ваша брошюра онлайн за 5 минут с телефона. Без технических навыков.','Частые вопросы'],['en','Your brochure live in 5 minutes, from your phone. No technical skills needed.','Frequently asked questions']]){
    await page.goto(origin+'/business?lang='+locale);
    await expect(video).toContainText(videoLabel);
    await expect(faq.locator('h2')).toHaveText(faqHeading);
    await expect(retention.locator('.landing-retention-steps li')).toHaveCount(3);
    await expect(faq.locator('details')).toHaveCount(10);
    const pricing=faq.locator('details').last();
    await pricing.locator('summary').click();
    await expect(pricing.locator('p')).toContainText(locale==='ru'?'цене, действовавшей на момент активации пробного периода':'price that was in effect when you activated your free trial');
    await expect(pricing.locator('p')).not.toContainText(/99|169/);
    await video.click();
    await expect(page.locator('.landing-video-modal')).toBeVisible();
    await page.goBack();
    await expect(page.locator('.landing-video-modal')).toHaveCount(0);
   }
  }
  verify();
 });
}

test('landing retention screenshots open the shared swipeable gallery at the selected image',async({page})=>{
 test.setTimeout(60000);
 const verify=await setup(page);
 const urls=['subscribe-v1','campaign-v1','push-v2'].map(id=>'/assets/landing-retention-'+id+'.webp');
 for(const width of [390,1440]){
  await page.setViewportSize({width,height:880});await page.goto(origin+'/business');
  const shots=page.locator('.landing-retention-shot'),viewer=page.locator('.media-overlay'),image=viewer.locator('.media-stage img');
  await expect(shots).toHaveCount(3);await expect(page.locator('button.landing-retention-shot[aria-haspopup="dialog"]')).toHaveCount(3);
  for(let i=0;i<3;i++){
   const shot=shots.nth(i);await shot.scrollIntoViewIfNeeded();await expect.poll(()=>shot.locator('img').evaluate(el=>el.complete&&el.naturalWidth>0)).toBe(true);
   await shot.evaluate(el=>el.scrollIntoView({block:'center',inline:'center',behavior:'instant'}));
   const location=await page.evaluate(()=>({url:location.href,y:scrollY,rail:document.querySelector('.landing-retention-steps').scrollLeft}));
   await shot.click();await expect(image).toHaveAttribute('src',urls[i]);await expect(viewer.locator('.media-top span')).toHaveText((i+1)+' / 3');
   expect(page.context().pages()).toHaveLength(1);await expect(page).toHaveURL(location.url);
   expect(await image.evaluate(el=>{const r=el.getBoundingClientRect();return Math.abs((r.top+r.bottom)/2-innerHeight/2)<2&&Math.abs((r.left+r.right)/2-innerWidth/2)<2})).toBe(true);
   const delta=i===2?-1:1;
   const swipe=await image.evaluate((img,d)=>{const touch=x=>new Touch({identifier:0,target:img,clientX:x,clientY:200});img.dispatchEvent(new TouchEvent('touchstart',{bubbles:true,touches:[touch(d>0?260:70)]}));img.dispatchEvent(new TouchEvent('touchend',{bubbles:true,changedTouches:[touch(d>0?70:260)]}));return document.querySelector('.media-stage').getAnimations().length},delta);
   expect(swipe).toBeGreaterThan(0);await expect(image).toHaveAttribute('src',urls[i+delta]);await expect(viewer.locator('.media-departing')).toHaveCount(0);
   await page.goBack();await expect(viewer).toHaveCount(0);await expect(page).toHaveURL(location.url);
   await expect.poll(()=>page.evaluate(()=>({y:scrollY,rail:document.querySelector('.landing-retention-steps').scrollLeft}))).toEqual({y:location.y,rail:location.rail});
  }
  const lock=shots.last().locator('img');expect(await lock.evaluate(el=>el.naturalHeight/el.naturalWidth>1.4&&getComputedStyle(el).objectFit==='contain')).toBe(true);
 }
 verify();
});

test('approved platform footer, favicon and motto on business and visitor pages',async({page})=>{
 const verify=await setup(page);
 for(const width of [390,1440]){
  await page.setViewportSize({width,height:880});
  for(const path of ['/business','/']){
   await page.goto(origin+path+'?lang=ro');
   const logo=page.locator('#footer .platform-footer-symbol'),wordmark=page.locator('#footer .platform-footer-wordmark'),motto=page.locator('#footer .platform-footer-motto');
   await expect(logo).toHaveAttribute('src','/assets/brand-footer-symbol-v3.webp');
   await expect(wordmark).toHaveAttribute('src','/assets/brand-footer-wordmark-v3.webp');
   await logo.scrollIntoViewIfNeeded();
   await expect.poll(()=>logo.evaluate(el=>el.complete&&el.naturalWidth>0)).toBe(true);
   await expect.poll(()=>wordmark.evaluate(el=>el.complete&&el.naturalWidth>0)).toBe(true);
   expect(await logo.evaluate(el=>el.getBoundingClientRect().height)).toBeLessThanOrEqual(45);
   expect(await motto.innerText()).toBe('broșura ta digitală');
   const alignment=await page.locator('#footer .platform-footer-brand').evaluate(el=>{
    const r=s=>el.querySelector(s).getBoundingClientRect(),mark=r('.platform-footer-symbol'),name=r('.platform-footer-wordmark'),motto=r('.platform-footer-motto'),copy=r('.platform-footer-copy');
    return {centered:Math.abs((name.left+name.right)/2-(motto.left+motto.right)/2)<1,beside:mark.right<=copy.left,aligned:Math.abs((mark.top+mark.bottom)/2-(copy.top+copy.bottom)/2)<1};
   });
   expect(alignment).toEqual({centered:true,beside:true,aligned:true});
   await expect(page.locator('body > header .brand')).toHaveText('broșura.md');
   await expect(page.locator('body > header .brand i')).toHaveCSS('color','rgb(139, 106, 52)');
   await page.evaluate(()=>document.documentElement.dataset.theme='dark');
   await expect(page.locator('body > header .brand i')).toHaveCSS('color','rgb(214, 183, 120)');
   await page.evaluate(()=>document.documentElement.removeAttribute('data-theme'));
   await expect(page.locator('body > header .brand img')).toHaveCount(0);
   await expect(page.locator('link[rel=icon][sizes="32x32"]')).toHaveAttribute('href','/assets/brand-favicon-32-v2.png');
   expect(await page.locator('#footer').evaluate(el=>el.scrollWidth<=el.clientWidth+2)).toBe(true);
  }
 }
 verify();
});

test('Classic List offers compact photo-free prices, packages, detail navigation and matching cover',async({page})=>{
 const verify=await setup(page);
 await page.setViewportSize({width:390,height:844});
 await page.goto(origin+'/business');
 await page.getByRole('button',{name:'Explorează toate șabloanele'}).click();
 await page.getByRole('dialog',{name:'Toate șabloanele'}).locator('[data-key="inside:classic-pricelist"]').click();
 const preview=page.locator('.brochure-preview-overlay'),root=preview.locator('.signature-classic-pricelist'),rows=root.locator('.premium-item-classic-pricelist');
 await expect(root.locator('.sig-brand')).toHaveText('FIR DREPT');
 await expect(preview.locator('[data-landing-template-start]')).toHaveAttribute('href',/template=classic-pricelist$/);
 await expect(root.locator('.classic-group-head h3')).toHaveText(['Scurtări','Ajustări','Reparații']);
 await expect(rows).toHaveCount(8);
 await expect(rows.locator('img,.sig-item-photo')).toHaveCount(0);
 await expect(rows.locator('.pkg-badge')).toHaveCount(1);
 await expect(rows.locator('.discount-label')).toHaveCount(1);
 await expect(rows.locator('.old-price')).toHaveCount(1);
 for(const width of [320,390,1440]){
  await page.setViewportSize({width,height:844});
  assertSeparatedToolbar(await root.locator('.brochure-header-tools').evaluate(measureSeparatedToolbar),'Classic List at '+width);
  expect(await rows.evaluateAll(cards=>cards.every(c=>{const a=c.querySelector('.classic-line-name').getBoundingClientRect(),b=c.querySelector('.classic-line-price').getBoundingClientRect();return a.right<=b.left+1&&c.scrollWidth<=c.clientWidth+1&&c.querySelectorAll('.page-actions button').length===4}))).toBe(true);
 }
 await page.setViewportSize({width:390,height:844});
 await rows.first().locator('.pkg-badge').click();
 await expect(page.locator('#preview-dialog-layer .pkg-tier-line strong')).toHaveText(['1 bucată','3 bucăți','5 bucăți']);
 await page.goBack();
 await rows.first().locator('.item-details-link').click();
 await expect(preview.locator('.sig-detail.signature-classic-pricelist h1')).toHaveText('Scurtare pantaloni');
 await expect(preview.locator('.brochure-header-tools')).toBeVisible();
 const localized=await page.evaluate(()=>{const old=lang,out=[];try{for(const l of ['ro','ru','en']){lang=l;const b=templateExampleBusiness('inside','classic-pricelist'),c=templateExampleBusiness('cover','cv-classic-pricelist');const el=document.createElement('div');el.innerHTML=cover(c,0);const photo=b.items[1].slice();photo[6]='https://example.invalid/photo.jpg';const card=document.createElement('div');card.innerHTML=sigItem(b,photo,0,'classic-pricelist');out.push({same:b.name===c.name&&JSON.stringify(b.items)===JSON.stringify(c.items),cover:!!el.querySelector('.mc-cv-classic-pricelist .mc-title'),coverPhoto:el.querySelector('.mc-photo img')?.getAttribute('src')?.endsWith('/assets/classic-tailoring-cover.webp'),detail:!!card.querySelector('.item-details-link'),noListPhoto:!card.querySelector('img')})}}finally{lang=old}return out});
 expect(localized).toEqual(Array.from({length:3},()=>({same:true,cover:true,coverPhoto:true,detail:true,noListPhoto:true})));
 const result=await page.evaluate(()=>{
  const box=document.createElement('div');box.style.cssText='width:250px;position:fixed;left:0;top:0;z-index:99999';document.body.append(box);
  const c=templateExampleBusiness('cover','cv-classic-pricelist');
  const luminance=rgb=>rgb.match(/[\d.]+/g).slice(0,3).map(Number).map(n=>n/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((n,x,i)=>n+x*[.2126,.7152,.0722][i],0);
  const outcomes=[];
  for(const hasPhoto of [true,false]){
   box.innerHTML=cover({...c,coverPhoto:'',design:{...c.design,coverImage:hasPhoto?c.design.coverImage:''}},0);
   const title=box.querySelector('.mc-title'),paper=box.querySelector('.mc-copy'),a=luminance(getComputedStyle(title).color),b=luminance(getComputedStyle(paper).backgroundColor);
   outcomes.push({title:title.textContent,contrast:(Math.max(a,b)+.05)/(Math.min(a,b)+.05),photo:!!box.querySelector('.mc-photo img')});
  }
  box.remove();return outcomes;
 });
 expect(result.map(r=>[r.title,r.photo])).toEqual([['FIR DREPT',true],['FIR DREPT',false]]);
 for(const r of result)expect(r.contrast).toBeGreaterThanOrEqual(4.5);
 verify();
});

test('Ledger expandable price list opens categories, keeps all controls and matches the cover',async({page})=>{
 const verify=await setup(page);
 await page.setViewportSize({width:390,height:844});
 await page.goto(origin+'/business');
 await page.getByRole('button',{name:'Explorează toate șabloanele'}).click();
 await page.getByRole('dialog',{name:'Toate șabloanele'}).locator('[data-key="inside:ledger-list"]').click();
 const preview=page.locator('.brochure-preview-overlay'),root=preview.locator('.signature-ledger-list'),groups=root.locator('.ledger-group'),rows=root.locator('.premium-item-ledger-list');
 await expect(root.locator('.sig-brand')).toHaveText('PARLÉ');
 await expect(preview.locator('[data-landing-template-start]')).toHaveAttribute('href',/template=ledger-list$/);
 await expect(groups.locator('summary strong')).toHaveText(['Lecții individuale','Lecții în grup','Pregătire pentru examene']);
 await expect(rows).toHaveCount(8);await expect(rows.locator('img,.sig-item-photo')).toHaveCount(0);
 await expect(groups.nth(0)).toHaveJSProperty('open',true);await expect(groups.nth(1)).toHaveJSProperty('open',false);
 await expect(groups.nth(0).locator('.ledger-discounts')).toHaveText('Reduceri');
 await expect(groups.nth(1).locator('.ledger-packages')).toHaveText('Pachete');
 await groups.nth(1).locator('summary').click();await expect(groups.nth(1)).toHaveJSProperty('open',true);
 await groups.nth(2).locator('summary').click();await expect(groups.nth(2)).toHaveJSProperty('open',true);
 for(const width of [320,390,1440]){
  await page.setViewportSize({width,height:844});
  assertSeparatedToolbar(await root.locator('.brochure-header-tools').evaluate(measureSeparatedToolbar),'Ledger at '+width);
  expect(await rows.evaluateAll(cards=>cards.every(c=>{const a=c.querySelector('.ledger-entry-title').getBoundingClientRect(),b=c.querySelector('.ledger-entry-price').getBoundingClientRect();return a.right<=b.left+1&&c.scrollWidth<=c.clientWidth+1&&c.querySelectorAll('.page-actions button').length===4}))).toBe(true);
 }
 await page.setViewportSize({width:390,height:844});
 await rows.first().locator('.pkg-badge').click();
 await expect(page.locator('#preview-dialog-layer .pkg-tier-line strong')).toHaveText(['1 lecție','5 lecții','10 lecții']);
 await page.goBack();await expect(groups.nth(1)).toHaveJSProperty('open',true);
 await rows.first().locator('.item-details-link').click();await expect(preview.locator('.sig-detail.signature-ledger-list h1')).toHaveText('Engleză individual');
 await expect(preview.locator('.brochure-header-tools')).toBeVisible();
 const matches=await page.evaluate(()=>{const old=lang,out=[];try{for(const l of ['ro','ru','en']){lang=l;const b=templateExampleBusiness('inside','ledger-list'),c=templateExampleBusiness('cover','cv-ledger-list'),el=document.createElement('div');el.innerHTML=cover(c,0);const photo=b.items[1].slice();photo[6]='https://example.invalid/photo.jpg';const card=document.createElement('div');card.innerHTML=sigItem(b,photo,0,'ledger-list');out.push({matching:b.name===c.name&&JSON.stringify(b.items)===JSON.stringify(c.items),photo:el.querySelector('.mc-photo img')?.getAttribute('src')?.endsWith('/assets/ledger-learning-cover.webp'),title:el.querySelector('.mc-title')?.textContent,details:!!card.querySelector('.item-details-link'),noListPhoto:!card.querySelector('img')})}}finally{lang=old}return out});
 expect(matches).toEqual(Array.from({length:3},()=>({matching:true,photo:true,title:'PARLÉ',details:true,noListPhoto:true})));
 verify();
});

test('Pocket List shows every name and price, expands item actions and retains its matching cover',async({page})=>{
 const verify=await setup(page);await page.setViewportSize({width:390,height:844});await page.goto(origin+'/business');
 await page.getByRole('button',{name:'Explorează toate șabloanele'}).click();
 const gallery=page.getByRole('dialog',{name:'Toate șabloanele'});await expect(gallery.locator('[data-key="inside:ratecard"]')).toContainText('Pocket List');await gallery.locator('[data-key="inside:ratecard"]').click();
 const preview=page.locator('.brochure-preview-overlay'),root=preview.locator('.signature-ratecard'),rows=root.locator('.premium-item-ratecard');
 await expect(root.locator('.sig-brand')).toHaveText('MILO PAWS');
 await expect(preview.locator('[data-landing-template-start]')).toHaveAttribute('href',/template=ratecard$/);
 await expect(root.locator('.pocket-group-heading h3')).toHaveText(['Tuns & îngrijire','Baie & periaj','Servicii suplimentare']);
 await expect(rows).toHaveCount(8);await expect(rows.locator('img,.sig-item-photo')).toHaveCount(0);
 await expect(rows.locator('.pkg-badge')).toHaveCount(1);await expect(rows.locator('.old-price')).toHaveCount(1);
 await expect(rows.nth(2).locator('.price')).toHaveText('Preț la cerere');
 await expect(rows.first().locator('.pocket-panel')).toBeVisible();await expect(rows.nth(1).locator('.pocket-panel')).toBeHidden();
 await rows.nth(1).locator('[data-pocket-toggle]').click();await expect(rows.nth(1).locator('.pocket-panel')).toBeVisible();
 await rows.nth(1).locator('[data-pocket-toggle]').click();await expect(rows.nth(1).locator('.pocket-panel')).toBeHidden();
 for(const width of [320,390,1440]){
  await page.setViewportSize({width,height:844});
  assertSeparatedToolbar(await root.locator('.brochure-header-tools').evaluate(measureSeparatedToolbar),'Pocket List at '+width);
  expect(await rows.evaluateAll(cards=>cards.every(c=>{const a=c.querySelector('.pocket-toggle').getBoundingClientRect(),b=c.querySelector('.pocket-price').getBoundingClientRect();return a.right<=b.left+1&&c.scrollWidth<=c.clientWidth+1&&c.querySelectorAll('.page-actions button').length===4}))).toBe(true);
 }
 await page.setViewportSize({width:390,height:844});
 await rows.first().locator('.pkg-badge').click();await expect(page.locator('#preview-dialog-layer .pkg-tier-line strong')).toHaveText(['1 ședință','3 ședințe','5 ședințe']);await page.goBack();
 await rows.first().locator('.item-details-link').click();await expect(preview.locator('.sig-detail.signature-ratecard h1')).toHaveText('Tuns talie mică');await expect(preview.locator('.brochure-header-tools')).toBeVisible();
 const matches=await page.evaluate(()=>{const old=lang,out=[];try{for(const l of ['ro','ru','en']){lang=l;const b=templateExampleBusiness('inside','ratecard'),c=templateExampleBusiness('cover','cv-ratecard'),el=document.createElement('div');el.innerHTML=cover(c,0);const photo=b.items[1].slice();photo[6]='https://example.invalid/photo.jpg';const card=document.createElement('div');card.innerHTML=sigItem(b,photo,0,'ratecard');out.push({matching:b.name===c.name&&JSON.stringify(b.items)===JSON.stringify(c.items),photo:el.querySelector('.mc-photo img')?.getAttribute('src')?.endsWith('/assets/ratecard-grooming-cover.webp'),title:el.querySelector('.mc-title')?.textContent,details:!!card.querySelector('.item-details-link'),noListPhoto:!card.querySelector('img')})}}finally{lang=old}return out});
 expect(matches).toEqual(Array.from({length:3},()=>({matching:true,photo:true,title:'MILO PAWS',details:true,noListPhoto:true})));
 verify();
});

test('admin dashboard is compact and action menus stay inside mobile and desktop layouts',async({page})=>{
 test.setTimeout(90000);
 const catalogue=[{...business,items:[]}],verify=await setup(page,{authenticatedRole:'admin',adminCatalogue:catalogue});
 const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST, OPTIONS'};
 const rpc=(name,json)=>page.route('**/rpc/'+name,r=>r.request().method()==='OPTIONS'?r.fulfill({status:204,headers}):r.fulfill({headers,json}));
 await rpc('admin_mfa_status',{is_admin:true,required:true,elevated:true,activated:true,factors:[]});
 await rpc('admin_dashboard',{accounts:{},businesses:{},items:{},traffic:{},campaign_totals:{},recent_audit:[],business_rank:[],controls:{business:true,daily_limit:6},as_of:'2026-12-28T17:30:00Z'});
 await rpc('admin_accounts',{rows:[{id:business.id,kind:'consumer',label:'Synthetic customer',email:'long-fixture-account@example.invalid',status:'active'}]});
 await rpc('notification_admin',{enabled:false,opted_in:0,push_devices:0,daily_limit:6,campaigns:[]});
 await rpc('brosura_ops_health',{pending_inbox:0,pending_push:0,recent_scheduler_failures:0,database_bytes:33*1048576,inbox_batch:250,push_batch:25,worker_enabled:true});
 await mockSignIn(page,'/admin');
 const nav=key=>page.locator('[data-action="admin-area"][data-key="'+key+'"]');
 await expect(page.locator('.admin-dashboard')).toBeVisible();
 await expect(page.getByText('MFA activă',{exact:true})).toHaveCount(0);
 await expect(page.locator('.admin-dashboard-nav button')).toHaveCount(9);
 await expect(page.locator('.admin-dash-actions button').first()).toHaveCSS('font-size','13px');
 for(const width of [320,390,768,1440]){
  await page.setViewportSize({width,height:844});
  for(const section of ['users','businesses']){
   await nav(section).click();
   const row=page.locator(section==='users'?'.account-panel article':'.admin-business').first();
   const menu=row.locator('.account-menu'),summary=menu.locator('summary'),content=menu.locator('.account-menu-content');
   await expect(summary).toBeVisible();await summary.scrollIntoViewIfNeeded();
   const before=await row.boundingBox();
   await summary.click();await expect(content).toBeVisible();
   const after=await row.boundingBox(),popup=await content.boundingBox();
   expect(after.width,width+' '+section+' width').toBeCloseTo(before.width,0);
   expect(after.height,width+' '+section+' height').toBeCloseTo(before.height,0);
   expect(popup.x,width+' '+section+' left edge').toBeGreaterThanOrEqual(0);
   expect(popup.x+popup.width,width+' '+section+' right edge').toBeLessThanOrEqual(width+1);
   if(await page.evaluate(()=>CSS.supports('anchor-scope: --admin-actions'))){expect(popup.y,width+' '+section+' top').toBeGreaterThanOrEqual(0);expect(popup.y+popup.height,width+' '+section+' bottom').toBeLessThanOrEqual(845);}
   await expect(content.locator('[data-action="admin-account-open-delete"]')).toBeVisible();
   expect(await page.evaluate(()=>document.body.scrollWidth<=innerWidth)).toBeTruthy();
   if(section==='businesses'){
    const view=row.locator('.admin-business-heading>.admin-buttons>a');
    expect(Math.abs((await view.boundingBox()).height-(await summary.boundingBox()).height)).toBeLessThanOrEqual(1);
   }
   await summary.click();
  }
  await nav('control').click();
  const refresh=page.locator('[data-action="admin-ops-refresh"]'),metrics=refresh.locator('xpath=../following-sibling::div[contains(@class,"admin-dash-metrics")]');
  await expect(metrics).toBeVisible();
  await expect(page.locator('#notice-settings')).toBeVisible();
  // Read both rectangles together after both independent data loads settle.
  await expect.poll(()=>page.evaluate(()=>{
   const button=document.querySelector('[data-action="admin-ops-refresh"]');
   const grid=button?.closest('.admin-dash-section')?.querySelector('.admin-dash-metrics');
   return button&&grid?grid.getBoundingClientRect().top-button.getBoundingClientRect().bottom:-1;
  })).toBeGreaterThanOrEqual(8);
  expect(await page.evaluate(()=>document.body.scrollWidth<=innerWidth)).toBeTruthy();
  await nav('overview').click();
 }
 verify();
});

test('affiliate administration uses readable responsive records and floating action menus',async({page})=>{
 test.setTimeout(90000);
 const {portalHtml,portalScript,portalCss}=await import('../api/affiliate-portal.mjs');
 const accounts=[
  {id:'77000000-0000-4000-8000-000000000123',display_name:'Fixture partner one',status:'active',referral_code:'fixture-one',referrals:3,terms:{model:'recurring',rate_bps:2500,paid_months:12},totals:{balance_bani:1800}},
  {id:'77000000-0000-4000-8000-000000000124',display_name:'Fixture partner two',status:'pending',referrals:0,totals:{balance_bani:0}}
 ];
 const data={account:accounts[0],is_admin:true,terms:accounts[0].terms,totals:{balance_bani:1800},referral_count:1,converted_count:1,referrals:[{business_id:'77000000-0000-4000-8000-000000000125',business_name:'Synthetic studio',access_status:'active',paid_months:1,earned_bani:1800}],commissions:[{business_name:'Synthetic studio',service_month:'2026-12',subscription_bani:9900,amount_bani:1800}],payout_requests:[],payouts:[],adjustments:[]};
 const requests=[];
 await page.addInitScript(()=>localStorage.setItem('brosura-auth-v1',JSON.stringify({access_token:'fixture',expires_at:4102444800,user:{id:'77000000-0000-4000-8000-000000000099'}})));
 await page.context().route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.origin===origin){
   if(u.searchParams.get('asset')==='js')return route.fulfill({contentType:'application/javascript',body:portalScript});
   if(u.searchParams.get('asset')==='css')return route.fulfill({contentType:'text/css',body:portalCss});
   return route.fulfill({contentType:'text/html',body:portalHtml({url:backend,key:env.BROSURA_TEST_SUPABASE_KEY,businessUrl:origin+'/business',lang:u.searchParams.get('lang')},true)});
  }
  if(u.origin!==backend)return route.abort();
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST, GET, OPTIONS'};
  if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
  if(u.pathname.endsWith('/admin_mfa_status'))return route.fulfill({headers,json:{is_admin:true,required:true,elevated:true,activated:true,factors:[]}});
  if(u.pathname.endsWith('/affiliate_click_count'))return route.fulfill({headers,json:7});
  if(u.pathname.endsWith('/affiliate_link_report'))return route.fulfill({headers,json:{total:1,rows:[{referral_code:'fixture-one',clicks:7,registrations:1,converted:1,commission_bani:1800}],totals:{clicks:7,registrations:1,converted:1,commission_bani:1800}}});
  if(u.pathname.endsWith('/affiliate_portal')){
   const {p_action}=route.request().postDataJSON();requests.push(p_action);
   if(p_action==='admin_list')return route.fulfill({headers,json:{total:2,accounts,pending_payout_count:1,pending_payout_requests:[{affiliate_id:accounts[0].id,display_name:accounts[0].display_name,amount_bani:20000,requested_at:'2026-12-28T17:00:00Z'}]}});
   return route.fulfill({headers,json:data});
  }
  return route.abort();
 });
 const row=page.getByRole('row').filter({hasText:accounts[0].display_name,has:page.locator('.affiliate-account-menu')});
 await page.goto(origin+'/affiliate-admin?lang=ro');
 await expect(row).toBeVisible();
 for(const width of [320,390,768,1440]){
  await page.setViewportSize({width,height:844});
  const summary=row.locator('summary'),menu=row.locator('.affiliate-account-actions');
  await summary.scrollIntoViewIfNeeded();
  const before=await row.boundingBox(),open=await row.getByRole('button',{name:'Deschide',exact:true}).boundingBox();
  await summary.click();await expect(menu).toBeVisible();
  const after=await row.boundingBox(),popup=await menu.boundingBox(),trigger=await summary.boundingBox();
  expect(after.height).toBeCloseTo(before.height,0);expect(after.width).toBeCloseTo(before.width,0);
  expect(Math.abs(trigger.height-open.height)).toBeLessThanOrEqual(1);
  expect(popup.x).toBeGreaterThanOrEqual(0);expect(popup.x+popup.width).toBeLessThanOrEqual(width+1);
  if(await page.evaluate(()=>CSS.supports('anchor-scope: --affiliate-actions'))){expect(popup.y).toBeGreaterThanOrEqual(0);expect(popup.y+popup.height).toBeLessThanOrEqual(845)}
  await expect(menu.getByRole('button',{name:'Șterge definitiv',exact:true})).toBeVisible();
  const menuButton=await menu.getByRole('button',{name:'Șterge definitiv',exact:true}).boundingBox();
  expect(menuButton.width).toBeGreaterThanOrEqual(popup.width-16);
  expect(await page.evaluate(()=>document.body.scrollWidth<=innerWidth)).toBeTruthy();
  await summary.click();
 }
 await page.setViewportSize({width:390,height:844});
 await expectReloadSamePosition(page,300);
 await row.getByRole('button',{name:'Deschide',exact:true}).click();
 await expect(page.getByRole('heading',{name:accounts[0].display_name})).toBeVisible();
 const scope=page.locator('#main>.affiliate-account-menu'),nav=page.locator('nav.tabs');
 await expect(nav.getByRole('button')).toHaveCount(5);
 const before=await nav.boundingBox();await scope.locator('summary').click();await expect(scope.locator('.affiliate-account-actions')).toBeVisible();
 expect((await nav.boundingBox()).y).toBeCloseTo(before.y,0);
 await scope.locator('summary').click();
 for(const [label,heading] of [['Afaceri','Afaceri recomandate'],['Rapoarte','Rapoarte'],['Comisioane','Istoric comisioane'],['Plăți','Plăți și ajustări']]){
  await nav.getByRole('button',{name:label,exact:true}).click();await expect(page.getByRole('heading',{name:heading,exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.body.scrollWidth<=innerWidth)).toBeTruthy();
 }
 expect(requests.every(action=>['me','admin_list','admin_detail'].includes(action))).toBeTruthy();
});

async function expectReloadSamePosition(page,preferred=650){
 const expected=await page.evaluate(y=>{
  const max=document.documentElement.scrollHeight-innerHeight;
  if(max<100)throw Error('Fixture must be tall enough to scroll');
  window.scrollTo(0,Math.min(y,max-20));return window.scrollY;
 },preferred);
 expect(expected).toBeGreaterThan(50);
 await expect.poll(()=>page.evaluate(()=>scrollY)).toBeCloseTo(expected,0);
 await page.reload();
 await expect.poll(()=>page.evaluate(y=>Math.abs(scrollY-y),expected),{timeout:18000}).toBeLessThanOrEqual(2);
 await page.waitForTimeout(380);
 expect(await page.evaluate(y=>Math.abs(scrollY-y),expected)).toBeLessThanOrEqual(2);
}

test('refresh restores landing and legal page positions, but fresh navigation starts at top',async({page})=>{
 const verify=await setup(page);await page.setViewportSize({width:390,height:844});
 await page.goto(origin+'/business');await expect(page.locator('.business-landing')).toBeVisible();
 await expectReloadSamePosition(page,950);
 await page.goto(origin+'/privacy');await expect(page.locator('#app')).not.toBeEmpty();
 await expect.poll(()=>page.evaluate(()=>scrollY)).toBeLessThanOrEqual(2);
 await expectReloadSamePosition(page,480);
 verify();
});

test('refresh restores a directory result list at its previously loaded depth',async({page})=>{
 const moreBusinesses=Array.from({length:30},(_,i)=>({...business,id:'77000000-0000-4000-8000-'+String(100+i).padStart(12,'0'),slug:'directory-fixture-'+i,name:'Directory fixture '+i}));
 const verify=await setup(page,{discoveryBusinesses:moreBusinesses,discoveryItems:[]});
 await page.setViewportSize({width:390,height:844});await page.goto(origin+'/');
 await expect(page.locator('[data-action="discovery-more"]')).toBeVisible();
 await page.locator('[data-action="discovery-more"]').click();
 await expect(page.locator('[data-action="discovery-more"]')).toHaveCount(0);
 await expectReloadSamePosition(page,await page.evaluate(()=>document.documentElement.scrollHeight-innerHeight-200));
 await expect(page.locator('#gallery .brochure-discovery-grid>*')).toHaveCount(30);
 verify();
});

test('refresh restores the selected business editor position',async({page})=>{
 test.setTimeout(90000);
 const ownerWorkspace={business:{...business},pending:{},items:[item],actions:[],design:null};
 const verify=await setup(page,{authenticatedRole:'owner',ownerWorkspace});
 await page.setViewportSize({width:390,height:844});await mockSignIn(page,'/business/cabinet');
 await page.locator('.workspace-sub-nav [data-key="design"]').click();
 await expect(page.locator('.design-template-toolbar')).toBeVisible();
 await expectReloadSamePosition(page,1200);
 await expect(page.locator('.workspace-sub-nav [data-key="design"]')).toHaveAttribute('aria-current','page');
 expect(ownerWorkspace.actions.filter(a=>['publish','design-save','business'].includes(a))).toEqual([]);verify();
});

test('refresh retains the admin area and scroll position after asynchronous loading',async({page})=>{
 const catalogue=Array.from({length:14},(_,i)=>({...business,id:'77000000-0000-4000-8000-'+String(100+i).padStart(12,'0'),slug:'admin-fixture-'+i,name:'Admin fixture '+i,items:[]}));
 const verify=await setup(page,{authenticatedRole:'admin',adminCatalogue:catalogue});
 await page.setViewportSize({width:390,height:844});await mockSignIn(page,'/admin');
 await page.locator('[data-action="admin-area"][data-key="businesses"]').click();
 await expect(page.locator('.admin-business')).toHaveCount(14);
 await expectReloadSamePosition(page,1500);
 await expect(page.locator('[data-action="admin-area"][data-key="businesses"]')).toHaveAttribute('aria-current','page');
 await expect(page.locator('.admin-business')).toHaveCount(14);verify();
});

test('refresh preserves the public brochure position and normal item navigation',async({page})=>{
 const items=Array.from({length:16},(_,i)=>({...item,id:'77000000-0000-4000-8001-'+String(100+i).padStart(12,'0'),category:'Fixture',title_ro:'Produs '+i,description_ro:'Detalii despre produs. '.repeat(80)}));
 const verify=await setup(page,{discoveryBusinesses:[business],discoveryItems:items});
 await page.setViewportSize({width:390,height:844});
 await page.goto(origin+'/architecture-fixture');await expect(page.locator('#app')).toContainText('Produs 15');
 await expectReloadSamePosition(page,1000);
 // Ordinary navigation still starts a new item page at the top.
 const href=await page.locator('#app a[href^="/architecture-fixture/"]').filter({hasText:'Detalii'}).first().getAttribute('href');
 await page.goto(origin+href);
 await expect.poll(()=>page.evaluate(()=>scrollY)).toBeLessThanOrEqual(2);
 await expect(page.locator('#app')).toContainText('Detalii despre produs.');
 await expectReloadSamePosition(page,600);
 verify();
});

test('brochure image markup is crawlable and falls back to the stable original on mobile',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 const media=origin+'/api/media?key='+encodeURIComponent(business.id+'/'+business.id+'/'+item.id+'.png');
 const coverBusiness={...business,cover_url:media,logo_url:media};
 const photoItem={...item,image_url:media};
 const verify=await setup(page,{discoveryBusinesses:[coverBusiness],discoveryItems:[photoItem]});
 const requested=[];
 await page.route('**/api/media?*',async route=>{
  const url=new URL(route.request().url()),width=url.searchParams.get('w');
  requested.push(width||'original');
  if(width==='640')return route.fulfill({status:404});
  return route.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=','base64')});
 });
 const rendered=renderPublicPage('/architecture-fixture',[coverBusiness],[photoItem],previewConfig(env));
 expect(rendered.html).toContain('src="'+media+'" alt="Fotografie de copertă · '+business.name+'" fetchpriority="high"');
 expect(rendered.html).toContain('src="'+media+'" alt="'+item.title_ro+'" loading="lazy"');
 await page.goto(origin+'/architecture-fixture');
 const hero=page.locator('.profile-cover-img');
 await expect(hero).toHaveAttribute('src',media);
 await expect.poll(()=>requested.includes('640')&&requested.includes('original')).toBe(true);
 await expect.poll(()=>hero.evaluate(img=>img.naturalWidth)).toBe(1);
 await expect(page.locator('.profile-avatar-img')).toHaveAttribute('alt','');
 await page.locator('.item-image[data-action="item-photos"]').click();
 await expect(page.getByRole('dialog',{name:item.title_ro}).locator('img')).toHaveAttribute('alt','Fotografie · '+item.title_ro+' · 1');
 verify();
});


test('an old item link opened within the directory keeps its language and back navigation',async({page})=>{
 const renamed={...business,custom_slug:'current-brochure-url',slug_aliases:['old-brochure-url']};
 const other={...business,id:'77000000-0000-4000-8000-000000000077',slug:'unrelated-brochure',name:'Unrelated fixture'};
 const requests=[];
 const verify=await setup(page,{discoveryBusinesses:[other,renamed],catalogueRequests:requests});
 await page.goto(origin+'/unrelated-brochure?lang=en');
 await expect(page.locator('#app')).toContainText('Unrelated fixture');
 await page.evaluate(id=>go('/old-brochure-url/'+id),item.id);
 await expect(page).toHaveURL(origin+'/current-brochure-url/'+item.id+'?lang=en');
 await expect(page.locator('#app h1')).toHaveText(item.title_en);
 expect(requests.some(url=>url.includes('mode=data&route=old-brochure-url'))).toBe(true);
 await page.goBack();
 await expect(page).toHaveURL(origin+'/unrelated-brochure?lang=en');
 verify();
});

test('public SSR mobile performance samples by route',async({browser})=>{
 test.setTimeout(120000);
 const config=previewConfig(env);
 const source={businesses:[business],items:[item],categories:['other'],total:1,has_more:false};
 const routes=[
  ['directory','/',injectHomePage(html,renderDiscoveryPage(source,config),source).replace('<head>','<head><meta name="brosura-homepage-gate" content="live">')],
  ['business','/business',injectHomePage(html,renderBusinessLanding(config))],
  ...['/architecture-fixture','/architecture-fixture/'+item.id].map((path,i)=>[
   i?'item':'brochure',path,injectPublicPage(html,renderPublicPage(path,[business],[item],config),{path,businesses:[business],items:[item]})
  ])
 ];
 for(const [name,path,document] of routes){
  const samples=[];
  for(let sample=0;sample<3;sample++){
   const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});
   const verify=await setup(page);
   await page.route(url=>url.origin===origin&&url.pathname===path,route=>route.fulfill({contentType:'text/html; charset=utf-8',body:document}));
   const cdp=await page.context().newCDPSession(page);
   await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
   await page.addInitScript(()=>{
    const lab=window.performanceSample={lcp:null,shifts:[],events:[]};
    const observe=(type,fn,extra={})=>{try{new PerformanceObserver(list=>list.getEntries().forEach(fn)).observe({type,buffered:true,...extra})}catch{}};
    observe('largest-contentful-paint',entry=>{lab.lcp=Math.round(entry.startTime)});
    observe('layout-shift',entry=>{if(!entry.hadRecentInput)lab.shifts.push([entry.startTime,entry.value,entry.sources.map(source=>source.node?.id||source.node?.localName).filter(Boolean).slice(0,4)])});
    observe('event',entry=>{if(entry.interactionId)lab.events.push(entry.duration)},{durationThreshold:16});
   });
   await page.goto(origin+path);
   await expect(page.locator('#app h1').first()).toBeVisible();
   await page.waitForTimeout(450);
   await page.locator('#language').click();
   await expect(page.locator('#language-options')).toBeVisible();
   await page.waitForTimeout(120);
   samples.push(await page.evaluate(()=>{
    const {lcp,shifts,events}=window.performanceSample;
    let cls=0,total=0,start=0,last=0;
    for(const [time,value] of shifts){
     if(time-last>1000||time-start>5000){start=time;total=0}
     total+=value;last=time;cls=Math.max(cls,total);
    }
    return {lcp,cls:Number(cls.toFixed(3)),interactionMs:events.length?Math.max(...events):null,shiftNodes:[...new Set(shifts.flatMap(entry=>entry[2]))]};
   }));
   verify();
   await page.close();
  }
  console.log('PUBLIC_SSR_MOBILE',JSON.stringify({route:name,samples}));
  expect(samples.some(sample=>sample.lcp>0),name).toBe(true);
 }
});

test('administrator manages SEO with local previews and sitemap checks',async({page})=>{
 const verify=await setup(page,{authenticatedRole:'admin',adminCatalogue:[business]});
 const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST, OPTIONS'};
 const writeActions=[],history=[];
 const automatic={path:'/',title:null,description:null,noindex:false,revision:null};
 let entry=automatic;
 await page.route('**/rpc/admin_mfa_status',r=>r.request().method()==='OPTIONS'?r.fulfill({status:204,headers}):r.fulfill({headers,json:{is_admin:true,required:true,elevated:true,activated:true,factors:[]}}));
 await page.route('**/rpc/admin_seo',async r=>{
  if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers});
  expect(r.request().headers().authorization).toMatch(/^Bearer /);
  const {p_action:action,p_data:data}=r.request().postDataJSON();
  if(action==='save'||action==='reset'){
   writeActions.push({action,data});
   entry=action==='save'?{...automatic,title:data.title,description:data.description,noindex:data.noindex,revision:'fixture-revision'}:automatic;
   history.push({actor:'synthetic-admin',target:data.target,locale:data.locale,action,created_at:'2027-01-01T00:00:00Z',eligibility_after:data.noindex,eligibility_before:false});
  }
  return r.fulfill({headers,json:action==='history'?history:entry});
 });
 await page.route(url=>url.origin===origin&&url.pathname.startsWith('/sitemap'),r=>r.fulfill({contentType:'application/xml',
  body:'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>'+origin+'/</loc></url></urlset>'}));
 await page.route(origin+'/business',r=>r.fulfill({contentType:'text/html',
  body:'<!doctype html><html><head><title>Business school</title><meta property="og:image" content="'+origin+'/assets/unavailable-photo.jpg"></head><body><h1>Business school</h1></body></html>'}));
 await page.route(origin+'/assets/unavailable-photo.jpg',r=>r.fulfill({status:404,body:''}));
 await mockSignIn(page,'/admin');
 await page.locator('[data-action="admin-area"][data-key="seo"]').click();
 const panel=page.locator('.admin-seo');
 const title=panel.getByLabel('Titlu SEO');
 await expect(title).toBeVisible();
 await panel.locator('[data-seo-select="target"]').selectOption('marketing');
 await expect(panel.locator('#admin-seo-editor a')).toHaveAttribute('href',origin+'/business');
 await panel.getByRole('button',{name:'Verifică pagina'}).click();
 await expect(panel.getByText(/Imagine indisponibilă/)).toContainText('Lipsesc description, canonical');
 await expect(panel.getByText('Business school').first()).toBeVisible();
 await title.fill('Broșuri pentru afacerile din Moldova');
 await panel.getByLabel('Descriere SEO').fill('Creează o broșură digitală pentru magazin.');
 await panel.getByLabel(/Exclude pagina/).check();
 await panel.getByRole('button',{name:'Salvează',exact:true}).click();
 await expect(panel.getByText('Setările SEO au fost salvate.')).toBeVisible();
 expect(writeActions[0].data).toMatchObject({kind:'platform',target:'marketing',locale:'ro',noindex:true,revision:null});
 await panel.getByRole('button',{name:'Revino la automat'}).click();
 await expect(title).toHaveValue('');
 expect(writeActions[1].data.revision).toBe('fixture-revision');
 await panel.getByRole('button',{name:'Sitemapuri',exact:true}).click();
 await panel.getByRole('button',{name:'Verifică sitemapurile'}).click();
 await expect(panel.getByText(origin+'/sitemap-marketing.xml')).toBeVisible();
 await panel.getByRole('button',{name:'Istoric SEO',exact:true}).click();
 await expect(panel.getByText('synthetic-admin').first()).toBeVisible();
 expect(await panel.evaluate(node=>node.scrollWidth<=node.clientWidth+1)).toBe(true);
 verify();
});
