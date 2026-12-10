import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {prepareHtml} from './preview-environment.mjs';
const stylesMarker='<!-- BROSURA_STYLES -->',clientMarker='<!-- BROSURA_CLIENT -->';
export function readInlineSource(){
 const shell=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const css=readFileSync(new URL('../app/styles.css',import.meta.url),'utf8');
 const js=readFileSync(new URL('../app/client.js',import.meta.url),'utf8');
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
 const css=style[1],js=script[1],cssPath=assetName('css',css),jsPath=assetName('js',js);
 const html=prepared.replace(style[0],()=>'<link rel="stylesheet" href="'+cssPath+'">').replace(script[0],()=>'<script src="'+jsPath+'"></script>');
 return {html,assets:{[cssPath]:{body:css,contentType:'text/css; charset=utf-8'},[jsPath]:{body:js,contentType:'application/javascript; charset=utf-8'}}};
}
