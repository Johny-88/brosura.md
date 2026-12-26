import {test,expect} from '@playwright/test';
import {buildApplication} from '../lib/application-assets.mjs';
const {html,assets}=buildApplication(null);
async function fixture(page,app='visitor',ios=false){
 const origin=app==='business'?'https://business.brosura.md':'https://brosura.md';
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>{
  const {origin:host,pathname}=new URL(route.request().url());
  if(host===origin&&pathname==='/')return route.fulfill({contentType:'text/html',body:html});
  if(host===origin&&assets[pathname])return route.fulfill(assets[pathname]);
  if(pathname==='/api/homepage-preview')return route.fulfill({json:{paused:false,allowed:true}});
  return route.fulfill({json:[]});
 });
 await page.addInitScript(ios=>{
  if(ios)Object.defineProperty(navigator,'userAgent',{value:'iPhone Safari'});
  Object.defineProperty(navigator,'serviceWorker',{value:{register:async()=>{},getRegistration:async()=>null,addEventListener(){}}});
  window.badges=[];
  navigator.setAppBadge=async n=>badges.push(n);
  navigator.clearAppBadge=async()=>badges.push(0);
  const timer=window.setTimeout;
  window.setTimeout=(fn,ms,...args)=>timer(fn,ms===4500?100:ms,...args);
 },ios);
 await page.goto(origin+'/?lang=en');
 await page.evaluate(()=>{window.fireInstall=()=>{
  const e=new Event('beforeinstallprompt',{cancelable:true});
  e.prompt=async()=>{};e.userChoice=Promise.resolve({outcome:'dismissed'});dispatchEvent(e);
 }});
 await expect(page.locator('link[rel=manifest]')).toHaveCount(1);
 const src=await page.locator('link[rel=manifest]').getAttribute('href');
 expect(JSON.parse(assets[src].body).start_url).toBe(app==='business'?'/business/cabinet':'/');
 expect(errors).toEqual([]);
}
const install=page=>page.getByRole('button',{name:'Install',exact:true});
async function returnVisit(page,days){
 await page.evaluate(days=>{
  const key='brosura-pwa-v1:';
  for(const field of ['last','shown','dismissed']){
   if(localStorage[key+field])localStorage[key+field]=Number(localStorage[key+field])-days*86400000;
  }
  document.dispatchEvent(new Event('visibilitychange'));
  window.dispatchEvent(new Event('visibilitychange'));
 },days);
}
test('first visit, reload, return, decline, seven days, install and unread sync',async({page})=>{
 await fixture(page);
 await page.evaluate(()=>fireInstall());
 await page.waitForTimeout(300);
 await expect(install(page)).toHaveCount(0);
 await page.reload();
 await page.waitForTimeout(300);
 await expect(install(page)).toHaveCount(0);
 await page.evaluate(()=>{const e=new Event('beforeinstallprompt');e.prompt=async()=>{};e.userChoice=Promise.resolve({outcome:'dismissed'});dispatchEvent(e)});
 await returnVisit(page,1);
 await install(page).click({timeout:3500});
 await page.reload();
 await page.evaluate(()=>dispatchEvent(new Event('beforeinstallprompt')));
 await returnVisit(page,6);
 await page.waitForTimeout(300);
 await expect(install(page)).toHaveCount(0);
 await returnVisit(page,1);
 await expect(install(page)).toBeVisible();
 await page.evaluate(()=>dispatchEvent(new Event('appinstalled')));
 await expect(install(page)).toHaveCount(0);
 await page.reload();
 await page.evaluate(()=>dispatchEvent(new Event('beforeinstallprompt')));
 await returnVisit(page,10);
 await page.waitForTimeout(300);
 await expect(install(page)).toHaveCount(0);
 expect(await page.evaluate(async()=>{await updateAppBadge(7);await updateAppBadge(0);return badges})).toEqual([7,0]);
});
test('business iOS guide and explicit dismissal',async({page})=>{
 await page.setViewportSize({width:375,height:720});
 await fixture(page,'business',true);
 await returnVisit(page,1);
 await install(page).click({timeout:4000});
 await expect(page.getByRole('dialog')).toContainText('Open as Web App');
 await page.keyboard.press('Escape');
 await expect(page.getByRole('dialog')).toHaveCount(0);
 await expect.poll(()=>page.evaluate(()=>localStorage['brosura-pwa-v1:dismissed'])).toBeTruthy();
 expect(await page.evaluate(()=>dataLayer.map(x=>x.event))).not.toContain('pwa_installed');
});
test('standalone launches are separate from confirmed installation and stay silent',async({page})=>{
 await page.addInitScript(()=>Object.defineProperty(navigator,'standalone',{value:true}));
 await fixture(page,'visitor',true);
 const events=()=>page.evaluate(()=>dataLayer.map(e=>e.event));
 expect(await events()).toEqual(['pwa_first_open','pwa_open']);
 await page.reload();
 expect(await events()).toEqual(['pwa_open']);
 await returnVisit(page,10);
 await expect(install(page)).toHaveCount(0);
});
test('dismissal by X without installing persists, including across tabs',async({page})=>{
 await fixture(page,'visitor',true);
 await returnVisit(page,1);
 await page.locator('aside[aria-label] button.x').click({timeout:4000});
 await page.reload();
 await returnVisit(page,6);
 await page.waitForTimeout(300);
 await expect(install(page)).toHaveCount(0);
 await returnVisit(page,1);
 await expect(install(page)).toBeVisible();
 const other=await page.context().newPage();
 await fixture(other,'visitor',true);
 await other.evaluate(()=>dispatchEvent(new Event('appinstalled')));
 await expect(install(page)).toHaveCount(0);
});
test('one badge follows real inbox state and clears on sign-out without permission prompts',async({page})=>{
 await fixture(page);
 const counts=await page.evaluate(async()=>{
  let unread=4;
  designApi=async()=>({unread,enabled:true});
  session={user:{id:'one'}};
  await refreshInbox(true);
  unread=2;await refreshInbox(true);
  setSession(null);
  session={user:{id:'two'}};
  unread=1;await refreshInbox(true);
  unread=0;await refreshInbox(true);
  return badges;
 });
 expect(counts).toEqual([4,2,0,1,0]);
});
