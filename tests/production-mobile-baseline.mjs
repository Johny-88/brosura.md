// Read-only, anonymous production browser baseline; deliberately block writes.
import { chromium } from '@playwright/test';
const target='https://brosura.md/ions-cafe';
const browser=await chromium.launch({headless:true});
try {
 const results=[];
 for(let n=0;n<3;n++){
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2,serviceWorkers:'block',locale:'ro-RO'});
  let blockedWrites=0;
  await context.route('**/*',route=>{
   if(!['GET','HEAD','OPTIONS'].includes(route.request().method())){blockedWrites++;return route.abort();}
   return route.continue();
  });
  const page=await context.newPage();
  const cdp=await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:150,downloadThroughput:1600000/8,uploadThroughput:750000/8,connectionType:'cellular3g'});
  await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
  await page.addInitScript(()=>{
   window.lab={lcp:null,cls:0};
   try{new PerformanceObserver(l=>{for(const e of l.getEntries())window.lab.lcp=e.startTime}).observe({type:'largest-contentful-paint',buffered:true})}catch{}
   try{new PerformanceObserver(l=>{for(const e of l.getEntries())if(!e.hadRecentInput)window.lab.cls+=e.value}).observe({type:'layout-shift',buffered:true})}catch{}
  });
  const response=await page.goto(target,{waitUntil:'domcontentloaded',timeout:60000});
  if(!response||response.status()!==200)throw Error('Public route returned '+response?.status());
  await page.waitForFunction(()=>document.querySelector('#app.public-brochure-page')&&document.querySelector('#app h1,#app h2'),{},{timeout:60000});
  const rendered=await page.evaluate(()=>performance.now());
  await page.waitForTimeout(3000);
  const metrics=await page.evaluate(()=>{const n=performance.getEntriesByType('navigation')[0];return {...window.lab,ttfb:n.responseStart,domContentLoaded:n.domContentLoadedEventEnd,encodedDocumentBytes:n.encodedBodySize,viewport:innerWidth,resourceCount:performance.getEntriesByType('resource').length}});
  results.push({run:n+1,...metrics,brochureRenderedMs:Math.round(rendered),blockedWrites});
  await context.close();
 }
 console.log('PRODUCTION_READ_ONLY_MOBILE_LAB',JSON.stringify(results));
}finally{await browser.close();}
