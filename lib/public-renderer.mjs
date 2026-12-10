import vm from 'node:vm';
import {readClientSource,buildApplication} from './application-assets.mjs';
// Execute only repository-owned application code. User/database values enter as JSON, never code.
// The isolated rendering context has no network, credentials, timers, request cookies or persistent user state.
const compiled=new Map();
function script(config){
 const key=config?.origin||'production';
 if(compiled.has(key))return compiled.get(key);
 const source=config?Object.entries(buildApplication(config).assets).find(([p])=>p.endsWith('.js'))[1].body:readClientSource(),marker='if(!startSmsClickRedirect()){';
 const i=source.lastIndexOf(marker);
 if(i<0||source.indexOf(marker)!==i)throw Error('Application startup marker missing');
 const result=new vm.Script(source.slice(0,i)+
 `\n globalThis.__renderPublic=function(input){
  const data=JSON.parse(input);
  lang='ro';theme='light';
  const groups=catalogueItemsByBusiness(data.items);
  catalog.splice(0,catalog.length,...data.businesses.map(b=>localizeBusiness(b,groups.get(b.id)||[])));
  publicCatalogReady=true;publicCatalogScope=data.path.split('/')[1]||'all';
  return JSON.stringify(renderPublicBrochureRoute(data.path));
 };\n`,{filename:'brosura-shared-renderer.js'});
 compiled.set(key,result);return result;
}
export function renderPublicPage(path,businesses,items,config=null){
 const noop=()=>{},storage={getItem:()=>null,setItem:noop,removeItem:noop},node={};
 const origin=config?.origin||'https://brosura.md',location={protocol:'https:',hostname:new URL(origin).hostname,pathname:path,hash:'',search:'',href:origin+path};
 const doc={querySelector:()=>null,querySelectorAll:()=>[],getElementById:()=>node,addEventListener:noop,fonts:null};
 class Observer{observe(){}disconnect(){}unobserve(){}}
 const input=JSON.stringify({path,businesses,items});
 const sandbox={document:doc,localStorage:storage,sessionStorage:storage,location,navigator:{},matchMedia:()=>({matches:false,addEventListener:noop}),structuredClone,URL,URLSearchParams,MutationObserver:Observer,ResizeObserver:Observer,IntersectionObserver:Observer,addEventListener:noop,setInterval:()=>0,setTimeout:()=>0,clearTimeout:noop,clearInterval:noop,requestAnimationFrame:()=>0,cancelAnimationFrame:noop,queueMicrotask:noop,__input:input};
 sandbox.window=sandbox;
 const context=vm.createContext(sandbox,{codeGeneration:{strings:false,wasm:false}});
 script(config).runInContext(context,{timeout:1000});
 const result=JSON.parse(new vm.Script('__renderPublic(__input)').runInContext(context,{timeout:1000}));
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
