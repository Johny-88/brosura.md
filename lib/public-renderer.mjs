import vm from 'node:vm';
import {readClientSource} from './application-assets.mjs';
// Execute only repository-owned application code. User/database values enter as JSON, never code.
// The isolated rendering context has no network, credentials, timers, request cookies or persistent user state.
let compiled;
function script(){
 if(compiled)return compiled;
 const source=readClientSource(),marker='if(!startSmsClickRedirect()){';
 const i=source.lastIndexOf(marker);
 if(i<0||source.indexOf(marker)!==i)throw Error('Application startup marker missing');
 compiled=new vm.Script(source.slice(0,i)+
 `\n globalThis.__renderPublic=function(input){
  const data=JSON.parse(input);
  lang='ro';theme='light';
  const groups=catalogueItemsByBusiness(data.items);
  catalog.splice(0,catalog.length,...data.businesses.map(b=>localizeBusiness(b,groups.get(b.id)||[])));
  publicCatalogReady=true;publicCatalogScope=data.path.split('/')[1]||'all';
  return JSON.stringify(renderPublicBrochureRoute(data.path));
 };\n`,{filename:'brosura-shared-renderer.js'});
 return compiled;
}
export function renderPublicPage(path,businesses,items){
 const noop=()=>{},storage={getItem:()=>null,setItem:noop,removeItem:noop},node={};
 const location={protocol:'https:',hostname:'brosura.md',pathname:path,hash:'',search:'',href:'https://brosura.md'+path};
 const doc={querySelector:()=>null,querySelectorAll:()=>[],getElementById:()=>node,addEventListener:noop,fonts:null};
 class Observer{observe(){}disconnect(){}unobserve(){}}
 const input=JSON.stringify({path,businesses,items});
 const sandbox={document:doc,localStorage:storage,sessionStorage:storage,location,navigator:{},matchMedia:()=>({matches:false,addEventListener:noop}),structuredClone,URL,URLSearchParams,MutationObserver:Observer,ResizeObserver:Observer,IntersectionObserver:Observer,addEventListener:noop,setInterval:()=>0,setTimeout:()=>0,clearTimeout:noop,clearInterval:noop,requestAnimationFrame:()=>0,cancelAnimationFrame:noop,queueMicrotask:noop,__input:input};
 sandbox.window=sandbox;
 const context=vm.createContext(sandbox,{codeGeneration:{strings:false,wasm:false}});
 script().runInContext(context,{timeout:1000});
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
