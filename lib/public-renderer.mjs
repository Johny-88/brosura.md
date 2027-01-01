import vm from 'node:vm';
import {readClientSource,readInlineSource} from './application-assets.mjs';
import {prepareHtml} from './preview-environment.mjs';
// Execute only repository-owned application code. User/database values enter as JSON, never code.
// The isolated rendering context has no network, credentials, timers, request cookies or persistent user state.
const compiled=new Map();
function script(config){
 const key=config?.origin||'production';
 if(compiled.has(key))return compiled.get(key);
 const client=config?prepareHtml(readInlineSource(),config).match(/<script>([\s\S]*?)<\/script>/)[1]:readClientSource();
 const source=client.replace(/\/\* BROSURA_DEFER_BEGIN:seo \*\/[\s\S]*?\/\* BROSURA_DEFER_END:seo \*\//,'');
 const marker='if(!startSmsClickRedirect()){';
 const i=source.lastIndexOf(marker);
 if(i<0||source.indexOf(marker)!==i)throw Error('Application startup marker missing');
 const result=new vm.Script(source.slice(0,i)+
 `\n globalThis.__renderPublic=function(input){
  const data=JSON.parse(input);
  lang=data.locale||'ro';theme='light';serverOfferTime=data.now??null;
  const groups=catalogueItemsByBusiness(data.items);
  catalog.splice(0,catalog.length,...data.businesses.map(b=>localizeBusiness(b,groups.get(b.id)||[])));
  publicCatalogReady=true;publicCatalogScope=data.path.split('/')[1]||'all';
  return JSON.stringify(renderPublicBrochureRoute(data.path));
 };
 globalThis.__renderBusinessLanding=function(locale){
  lang=locale;theme='light';
  return JSON.stringify({html:business()});
 };
 globalThis.__discoveryLabels=function(){return JSON.stringify(Object.fromEntries(Object.entries(categories).map(([k,v])=>[k,Object.values(v).join(' ')])))};
 globalThis.__renderDiscovery=function(input){
  const data=JSON.parse(input);
  lang=data.locale||'ro';theme='light';
  if(data.businesses){
   const groups=catalogueItemsByBusiness(data.items);
   discoveryState={key:discoveryKey(),rows:data.businesses.map(b=>localizeBusiness(b,groups.get(b.id)||[])),categories:data.categories.filter(k=>Object.hasOwn(categories,k)),total:data.total,hasMore:data.has_more,cursor:data.businesses.at(-1)?.id||null,loading:false,error:false,updatedAt:Date.now()};
  }
  return JSON.stringify({found:true,title:publicSeoEngine.homeSeo('https://brosura.md',lang).title,html:home()});
 };\n`,{filename:'brosura-shared-renderer.js'});
 compiled.set(key,result);return result;
}
function renderContext(path,input,config,locale='ro',origin=config?.origin||'https://brosura.md'){
 const noop=()=>{},storage={getItem:()=>null,setItem:noop,removeItem:noop},node={};
 const location={origin,protocol:'https:',hostname:new URL(origin).hostname,pathname:path,hash:'',search:locale==='ro'?'':'?lang='+locale,href:origin+path+(locale==='ro'?'':'?lang='+locale)};
 const doc={querySelector:()=>null,querySelectorAll:()=>[],getElementById:()=>node,addEventListener:noop,fonts:null};
 class Observer{observe(){}disconnect(){}unobserve(){}}
 const sandbox={document:doc,localStorage:storage,sessionStorage:storage,location,navigator:{},matchMedia:()=>({matches:false,addEventListener:noop}),structuredClone,URL,URLSearchParams,MutationObserver:Observer,ResizeObserver:Observer,IntersectionObserver:Observer,addEventListener:noop,setInterval:()=>0,setTimeout:()=>0,clearTimeout:noop,clearInterval:noop,requestAnimationFrame:()=>0,cancelAnimationFrame:noop,queueMicrotask:noop,__input:input};
 sandbox.window=sandbox;
 const context=vm.createContext(sandbox,{codeGeneration:{strings:false,wasm:false}});
 script(config).runInContext(context,{timeout:1000});
 return context;
}
export function discoveryLabels(config=null){return JSON.parse(new vm.Script('__discoveryLabels()').runInContext(renderContext('/',null,config),{timeout:1000}))}
export function renderDiscoveryPage(data,config=null,locale='ro'){return JSON.parse(new vm.Script('__renderDiscovery(__input)').runInContext(renderContext('/',JSON.stringify({...data,locale}),config,locale),{timeout:1000}))}
export function renderBusinessLanding(config=null,locale='ro'){
 const path=config?'/business':'/',origin=config?.origin||'https://business.brosura.md';
 const context=renderContext(path,locale,config,locale,origin);
 return JSON.parse(new vm.Script('__renderBusinessLanding(__input)').runInContext(context,{timeout:1000}));
}
export function renderPublicPage(path,businesses,items,config=null,locale='ro',now=Date.now()){
 const result=JSON.parse(new vm.Script('__renderPublic(__input)').runInContext(renderContext(path,JSON.stringify({path,businesses,items,locale,now}),config,locale),{timeout:1000}));
 if(typeof result.found!=='boolean'||typeof result.html!=='string'||typeof result.title!=='string')throw Error('Invalid server render');
 return result;
}
export function jsonForHtml(data){return JSON.stringify(data).replace(/[<>&\u2028\u2029]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'))}
export function injectPublicPage(shell,rendered,seed){
 const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 // No raw database strings enter HTML attributes or script markup outside escaping/legacy templates.
 if(!shell.includes('<main id="app"></main>'))throw Error('Missing application mount');
 return shell.replace(/<title>[^<]*<\/title>/,()=>'<title>'+escape(rendered.title)+'</title>').replace('<main id="app"></main>',()=>'<main id="app"'+(rendered.found?' class="public-brochure-page"':'')+'>'+rendered.html+'</main>'+ (seed?'<script type="application/json" id="brosura-public-seed">'+jsonForHtml(seed)+'</script>':''));
}

export function injectHomePage(shell,rendered,seed){
 if(!shell.includes('<main id="app"></main>')||typeof rendered?.html!=='string')throw Error('Invalid discovery render');
 return shell.replace('<main id="app"></main>',()=>'<main id="app">'+rendered.html+'</main>'+ (seed?'<script type="application/json" id="brosura-home-seed">'+jsonForHtml(seed)+'</script>':''));
}
