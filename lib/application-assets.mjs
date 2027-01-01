import {existsSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {prepareHtml} from './preview-environment.mjs';
import {refreshScrollScript} from './refresh-scroll.mjs';
const stylesMarker='<!-- BROSURA_STYLES -->',clientMarker='<!-- BROSURA_CLIENT -->';
const clientParts=["auth-session","account-management","catalogue-data","business-editor","discovery-render","pwa","admin-seo"];
export function readClientSource(){
 let js=readFileSync(new URL('../app/client.js',import.meta.url),'utf8');
 for(const name of clientParts){
  const marker='/* BROSURA_CLIENT_PART:'+name+' */\n';
  if(js.split(marker).length!==2)throw Error('Missing or duplicate application part: '+name);
  const part=readFileSync(new URL('../app/client/'+name+'.js',import.meta.url),'utf8');
  js=js.replace(marker,()=>part);
 }
 if(js.includes('/* BROSURA_CLIENT_PART:'))throw Error('Unresolved application part');
 const scrollMarker='/* BROSURA_REFRESH_SCROLL */';if(js.split(scrollMarker).length!==2)throw Error('Missing refresh scroll marker');js=js.replace(scrollMarker,()=>refreshScrollScript);
 const seoMarker='/* BROSURA_PUBLIC_SEO_CORE */';if(js.split(seoMarker).length!==2)throw Error('Missing public SEO source marker');
 const translationSource=readFileSync(new URL('./content-translations.mjs',import.meta.url),'utf8').replace(/^export function /gm,'function ');
 const seoSource=readFileSync(new URL('./public-seo-core.mjs',import.meta.url),'utf8').replace(/^import .*from "\.\/content-translations\.mjs";\n/m,'').replace(/\/\* BROSURA_SEO_SERVER_BEGIN \*\/[\s\S]*?\/\* BROSURA_SEO_SERVER_END \*\/\n/g,'').replace(/^export function /gm,'function ');
 js=js.replace(seoMarker,()=> 'const contentTranslationEngine=(()=>{\n'+translationSource+'\nreturn {contentTranslationGroups,translatedContentRow};\n})();\nconst publicSeoEngine=(()=>{\nconst {contentTranslationGroups,translatedContentRow}=contentTranslationEngine;\n'+seoSource+'\nreturn {publicSeo,homeSeo,directoryQueryVariant,brochureRouteKind,brochureCopyValue,publicLocaleParam,publicBusinessText,publicBusinessEmail,publicBusinessHours,socialProfile,publicLocale,localeUrl,seoHead,mediaKey,mediaDisplayUrl,businessLandingPlan,publicItemPrice,publicItemPackages,publicPackagePrice,publicPackageUnits};\n})();');
 return js;
}
export function readInlineSource(){
 const shell=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const css=readFileSync(new URL('../app/styles.css',import.meta.url),'utf8');
 const js=readClientSource();
 if(shell.split(stylesMarker).length!==2||shell.split(clientMarker).length!==2)throw Error('Invalid application source markers');
 return shell.replace(stylesMarker,()=>'<style>'+css+'</style>').replace(clientMarker,()=>'<script>'+js+'</script>');
}
function assetName(type,body){return '/assets/app-'+createHash('sha256').update(body).digest('hex').slice(0,32)+'.'+type}
export function buildApplication(config,source=readInlineSource()){
 // Apply preview isolation before splitting so neither output asset can leak production config.
 const prepared=prepareHtml(source,config);
 const style=prepared.match(/<style>([\s\S]*?)<\/style>/);
 const script=prepared.match(/<script>([\s\S]*?)<\/script>/);
 if(!style||!script||[...prepared.matchAll(/<style>/g)].length!==1||[...prepared.matchAll(/<script>/g)].length!==1)throw Error('Invalid application asset structure');
 const css=style[1],parts={admin:[],business:[],media:[],seo:[]};
 const full=script[1];
 let js=full.replace(/\/\* BROSURA_DEFER_BEGIN:(admin|business|media|seo) \*\/\n([\s\S]*?)\/\* BROSURA_DEFER_END:\1 \*\/\n/g,(_,name,body)=>{parts[name].push(body);return ''});
 if(js.includes('BROSURA_DEFER_BEGIN')||js.includes('BROSURA_DEFER_END')||Object.values(parts).some(p=>!p.length))throw Error('Invalid deferred module boundaries');
 const manifest={},deferredAssets={};
 for(const [name,blocks] of Object.entries(parts)){
  const body=blocks.join('\n'),path=assetName('js',body);
  manifest[name]=path;deferredAssets[path]={body,contentType:'application/javascript; charset=utf-8'};
 }
 const marker='/* BROSURA_CHUNK_MANIFEST */{}';
 if(js.split(marker).length!==2)throw Error('Missing deferred manifest');
 js=js.replace(marker,()=>JSON.stringify(manifest));
 const webApps={};
 for(const audience of ['visitor','business']){
  const business=audience==='business';
  const body=JSON.stringify({
   id:'/',scope:'/',start_url:business?'/business/cabinet':'/',display:'standalone',
   name:business?'Broșura Business':'Broșura.md',short_name:business?'Broșura Biz':'Broșura.md',
   theme_color:'#faf8f4',background_color:'#faf8f4',
   icons:['icon-192','icon-512','maskable-512'].map(key=>({
    src:'/assets/brand-'+key+'-v1.png',type:'image/png',
    sizes:key.endsWith('192')?'192x192':'512x512',purpose:key.startsWith('maskable')?'maskable':'any'
   }))
  });
  const url=assetName('webmanifest',body);
  webApps[url]={body,contentType:'application/manifest+json'};
  js=js.replace('__PWA_'+audience+'__',url);
 }
 const cssPath=assetName('css',css),jsPath=assetName('js',js);
 const darkroomAssets=Object.fromEntries(['before','restored','lens'].map(t=>['/assets/darkroom-'+t+'.svg',{body:readFileSync(new URL('../app/darkroom-'+t+'.svg',import.meta.url),'utf8'),contentType:'image/svg+xml; charset=utf-8'}]));
 const darkroomPhotos=Object.fromEntries(['portrait','camera','lens','mono','color'].map(t=>['/assets/darkroom-'+t+'-v2.webp',{body:readFileSync(new URL('../app/darkroom-'+t+'-v2.webp',import.meta.url)),contentType:'image/webp'}]));
 const lightwellPhotos=Object.fromEntries(['bloom','bloom-mono','archive'].map(t=>['/assets/lightwell-'+t+'.webp',{body:readFileSync(new URL('../app/lightwell-'+t+'.webp',import.meta.url)),contentType:'image/webp'}]));
 const inkCurrentPhotos=Object.fromEntries(['flow','flow-mono','proof'].map(t=>['/assets/ink-current-'+t+'.webp',{body:readFileSync(new URL('../app/ink-current-'+t+'.webp',import.meta.url)),contentType:'image/webp'}]));
 const vitrinePhotos=Object.fromEntries(['iris','iris-mono','yoshino'].map(t=>['/assets/vitrine-'+t+'.webp',{body:readFileSync(new URL('../app/vitrine-'+t+'.webp',import.meta.url)),contentType:'image/webp'}]));
 const html=prepared.replace(style[0],()=>'<link rel="stylesheet" href="'+cssPath+'">').replace(script[0],()=>'<script src="'+jsPath+'"></script>');
 const cartePhotos=Object.fromEntries(['hero','leaves','pot'].map(t=>['/assets/carte-'+t+'.webp',{body:readFileSync(new URL('../app/carte-'+t+'.webp',import.meta.url)),contentType:'image/webp'}]));
 const counterpointPhotos=Object.fromEntries(['hero','hero-mono','bridge','strings','violins'].map(t=>['/assets/counterpoint-'+t+'.webp',{body:readFileSync(new URL('../app/counterpoint-'+t+'.webp',import.meta.url)),contentType:'image/webp'}]));
 const posterPhotos=Object.fromEntries(["starter","regular","dropin","private","combined","duo","mat","mobility","band","mat-product","bottle","hero"].map(t=>['/assets/poster-'+t+'.webp',{body:readFileSync(new URL('../app/poster-'+t+'.webp',import.meta.url)),contentType:'image/webp'}]));
 const modoPhotos=Object.fromEntries(["hero","brow","tint","lashes","refill"].map(t=>['/assets/modo-'+t+'.webp',{body:readFileSync(new URL('../app/modo-'+t+'.webp',import.meta.url)),contentType:'image/webp'}]));
 const landingDemoPhotos=Object.fromEntries(['cafe-bread', 'cafe-croissant', 'cafe-filter', 'cafe-flat', 'cafe-toast', 'cafe-v60', 'darkroom-film', 'darkroom-workshop', 'kiln-bowl', 'kiln-cups', 'kiln-glaze', 'kiln-plates', 'kiln-workshop','landing-retention-subscribe-v1','landing-retention-campaign-v1','landing-retention-push-v1','landing-retention-push-v2','pearl-hero','pearl-hydration','pearl-mask','pearl-gua-sha','pearl-facial','pearl-aroma','pearl-stones','pearl-scalp','pearl-feet','pearl-serum','pearl-cream','pearl-oil'].map(t=>['/assets/'+t+'.webp',{body:readFileSync(new URL('../app/'+t+'.webp',import.meta.url)),contentType:'image/webp'}]));
 for(const locale of ['ro','ru','en']){
  const filename='landing-business-demo-'+locale+'.vtt',file=new URL('../app/'+filename,import.meta.url);
  if(existsSync(file))landingDemoPhotos['/assets/'+filename]={body:readFileSync(file),contentType:'text/vtt; charset=utf-8'};
 }
 const brandFiles=['brand-lockup-v1.webp','brand-footer-v2.webp','brand-footer-symbol-v3.webp','brand-footer-wordmark-v3.webp','brand-favicon-16-v1.png','brand-favicon-32-v1.png','brand-favicon-48-v1.png','brand-favicon-v1.ico','brand-favicon-16-v2.png','brand-favicon-32-v2.png','brand-favicon-48-v2.png','brand-favicon-v2.ico','brand-icon-180-v1.png','brand-icon-192-v1.png','brand-icon-512-v1.png','brand-maskable-512-v1.png','brand-badge-96-v1.png','brand-share-v1.jpg','brand-share-v2.jpg','share-business-v1.jpg','share-directory-v1.jpg','brand-email-transparent-v1.png'];
 const brandTypes={webp:'image/webp',png:'image/png',ico:'image/x-icon',jpg:'image/jpeg'};
 const brandAssets=Object.fromEntries(brandFiles.map(name=>['/assets/'+name,{body:readFileSync(new URL('../app/branding/'+name,import.meta.url)),contentType:brandTypes[name.split('.').at(-1)]}]));
 const rateCover={'/assets/ratecard-grooming-cover.webp':{body:readFileSync(new URL('../app/ratecard-grooming-cover.webp',import.meta.url)),contentType:'image/webp'}};
 const ledgerCover={'/assets/ledger-learning-cover.webp':{body:readFileSync(new URL('../app/ledger-learning-cover.webp',import.meta.url)),contentType:'image/webp'}};
 const classicCover={'/assets/classic-tailoring-cover.webp':{body:readFileSync(new URL('../app/classic-tailoring-cover.webp',import.meta.url)),contentType:'image/webp'}};
 const kilometruPhotos=Object.fromEntries(['golf','octavia','suv','angle'].map(t=>['/assets/kilometru-'+t+'.webp',{body:readFileSync(new URL('../app/kilometru-'+t+'.webp',import.meta.url)),contentType:'image/webp'}]));
 return {html,assets:{[cssPath]:{body:css,contentType:'text/css; charset=utf-8'},[jsPath]:{body:js,contentType:'application/javascript; charset=utf-8'},...deferredAssets,'/assets/directory-intro-v8.css':{body:readFileSync(new URL('../app/directory-intro-v8.css',import.meta.url),'utf8'),contentType:'text/css; charset=utf-8'},'/assets/admin-dashboard-v2.css':{body:readFileSync(new URL('../app/admin-dashboard-v2.css',import.meta.url),'utf8'),contentType:'text/css; charset=utf-8'},'/assets/admin-auth-v1.css':{body:readFileSync(new URL('../app/admin-auth-v1.css',import.meta.url),'utf8'),contentType:'text/css; charset=utf-8'},...darkroomAssets,...darkroomPhotos,...lightwellPhotos,...inkCurrentPhotos,...vitrinePhotos,...kilometruPhotos,...classicCover,...ledgerCover,...rateCover,...counterpointPhotos,...cartePhotos,...posterPhotos,...modoPhotos,...landingDemoPhotos,...brandAssets,...webApps},corePath:jsPath,chunkPaths:manifest};
}
