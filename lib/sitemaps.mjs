import {sitemapCandidatePath,brochureRouteKind} from './public-seo-core.mjs';
import {directoryRoute} from './directory-landings.mjs';

const prefixPattern=/^[0-9a-f]{2}$/;
const inventoryPageSize=10000;
export const BROCHURES_PER_SITEMAP=4;
const maxPages=100000;
const xml=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const opening='<?xml version="1.0" encoding="UTF-8"?>';
const ns=' xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"';

export function sitemapIndex(origin,counts=[],{directoryLandings=false,emptyParts=new Set()}={}){
 if(!Array.isArray(counts)||counts.length>512)throw Error('Invalid sitemap inventory');
 const paths=new Set(['/sitemap-home.xml']);
 if(directoryLandings)paths.add('/sitemap-directories.xml');
 for(const row of counts){
  if(!row||!['business','item'].includes(row.kind)||!prefixPattern.test(row.prefix)||!Number.isSafeInteger(row.count)||row.count<1)throw Error('Invalid sitemap count');
  if(row.kind!=='business')continue;
  for(let p=1;p<=Math.ceil(row.count/BROCHURES_PER_SITEMAP);p++){
   if(p>maxPages||paths.size>=30000)throw Error('Sitemap index limit exceeded');
   const part='catalogue-'+row.prefix+'-'+p;
   if(!emptyParts.has(part))paths.add('/sitemap-'+part+'.xml');
  }
 }
 return opening+'<sitemapindex'+ns+'>'+[...paths].map(p=>'<sitemap><loc>'+xml(origin+p)+'</loc></sitemap>').join('')+'</sitemapindex>';
}

export function sitemapInventorySlice(page){
 const offset=(page-1)*BROCHURES_PER_SITEMAP;
 const start=offset%inventoryPageSize;
 return {inventoryPage:Math.floor(offset/inventoryPageSize)+1,start,end:start+BROCHURES_PER_SITEMAP};
}

export function sitemapPage(origin,paths,{marketingPreview=false,directoryLandings=false,includeAbout=false,imagesByPath}={}){
 if(!Array.isArray(paths)||!paths.length||paths.length>50000||new Set(paths).size!==paths.length)throw Error('Invalid sitemap page');
 if(paths.some(path=>!(includeAbout&&path==='/director/despre')&&!(marketingPreview&&path==='/business')&&!(directoryLandings&&directoryRoute(path)?.path===path)&&!sitemapCandidatePath(path)))throw Error('Invalid sitemap URL');
 const imageNs=imagesByPath&&paths.some(path=>imagesByPath.get(path)?.length)?' xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"':'';
 const body=opening+'<urlset'+ns+imageNs+'>'+paths.map(path=>'<url><loc>'+xml(origin+path)+'</loc>'+
  (imagesByPath?.get(path)||[]).map(url=>'<image:image><image:loc>'+xml(url)+'</image:loc></image:image>').join('')+'</url>').join('')+'</urlset>';
 if(Buffer.byteLength(body)>4000000)throw Error('Sitemap response exceeds transport budget');
 return body;
}

export function sitemapRoute(raw){
 if(['index','home','marketing','robots','directories'].includes(raw))return {kind:raw,prefix:null,page:1};
 const m=typeof raw==='string'&&raw.match(/^catalogue-([a-f0-9]{2})-([1-9][0-9]{0,5})$/);
 if(!m||Number(m[2])>maxPages)return null;
 return {kind:'catalogue',prefix:m[1],page:Number(m[2])};
}

export function sitemapBusinessSlice(paths,start,end){
 if(!Array.isArray(paths)||paths.length>inventoryPageSize||new Set(paths).size!==paths.length||
  paths.some(path=>typeof path!=='string'||!/^\/[a-z0-9-]{1,63}$/.test(path)))throw Error('Invalid business shard');
 return paths.slice(start,end).filter(path=>brochureRouteKind(path)==='brochure');
}
