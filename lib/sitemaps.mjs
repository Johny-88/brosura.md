import {sitemapCandidatePath} from './public-seo-core.mjs';

const validPrefix=/^[0-9a-f]{2}$/;
const validKind=k=>k==='business'||k==='item';
export const PAGE_SIZE=10000;
const xml=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const opening='<?xml version="1.0" encoding="UTF-8"?>';
const ns=' xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"';
export function sitemapIndex(origin,counts){
 if(!Array.isArray(counts)||counts.length>512)throw Error('Invalid sitemap inventory');
 const paths=new Set(['/sitemap-home.xml']);
 for(const r of counts){
  if(!validKind(r.kind)||!validPrefix.test(r.prefix)||!Number.isSafeInteger(r.count)||r.count<1)throw Error('Invalid sitemap count');
  for(let p=1;p<=Math.ceil(r.count/PAGE_SIZE);p++){
   paths.add('/sitemap-'+r.kind+'-'+r.prefix+'-'+p+'.xml');if(paths.size>50000||p>100000)throw Error('Sitemap index limit exceeded');
  }
 }
 return opening+'<sitemapindex'+ns+'>'+[...paths].map(p=>'<sitemap><loc>'+xml(origin+p)+'</loc></sitemap>').join('')+'</sitemapindex>';
}
export function sitemapPage(origin,paths){
 if(!Array.isArray(paths)||paths.length>PAGE_SIZE||new Set(paths).size!==paths.length)throw Error('Invalid sitemap page');
 if(paths.some(p=>!sitemapCandidatePath(p)))throw Error('Invalid sitemap URL');
 return opening+'<urlset'+ns+'>'+paths.map(p=>'<url><loc>'+xml(origin+p)+'</loc></url>').join('')+'</urlset>';
}
export function sitemapRoute(raw){
 if(raw==='index'||raw==='home'||raw==='robots')return {kind:raw,prefix:null,page:1};
 const m=typeof raw==='string'&&raw.match(/^(business|item)-([a-f0-9]{2})-([1-9][0-9]{0,5})$/);
 if(!m||Number(m[3])>100000)return null;
 return {kind:m[1],prefix:m[2],page:Number(m[3])};
}
