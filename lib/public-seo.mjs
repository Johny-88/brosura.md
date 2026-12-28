import {jsonForHtml} from './public-renderer.mjs';
import {seoHead} from './public-seo-core.mjs';
export {publicSeo,homeSeo,publicLocale,localeUrl,seoHead,brochureRouteKind,isReservedBrochureSlug,seoRoutePolicy,prelaunchRobots} from './public-seo-core.mjs';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function injectSeo(html,seo){
 if(!seo)return html;
 if(!html.includes('</head>'))throw Error('Missing head');
 const tags=seoHead(seo).map(({tag,attrs,json})=>{
  const a=Object.entries(attrs).map(([k,v])=>' '+k+'="'+esc(v)+'"').join('');
  return '<'+tag+a+' data-brosura-seo>'+ (tag==='script'?jsonForHtml(json)+'</script>':'');
 }).join('');
 if(seo.robots&&seo.robots!=='noindex, nofollow')html=html.replace(/(<meta name="robots" content=")noindex,\s*nofollow(">)/,(_,start,end)=>start+esc(seo.robots)+end);
 return html.replace(/<html lang="ro">/,()=>'<html lang="'+seo.locale+'">').replace(/<title>[^<]*<\/title>/,()=>'<title>'+esc(seo.title)+'</title>').replace('</head>',()=>tags+'</head>');
}
