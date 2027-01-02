const directory='https://brosura.md';
const marketing='https://business.brosura.md';

export function indexingSite(host,{env=process.env,preview=null}={}){
 const hostname=String(host||'').toLowerCase().split(':')[0];
 if(preview&&(hostname===new URL(preview.origin).hostname||hostname===preview.branchHost))return {kind:'preview',origin:preview.origin,released:false};
 const kind=hostname==='brosura.md'?'directory':hostname==='business.brosura.md'?'marketing':null;
 return {
  kind,
  origin:kind==='marketing'?marketing:directory,
  released:!!kind&&!preview&&env.VERCEL_ENV==='production'&&env.VERCEL_GIT_COMMIT_REF==='main'&&env.BROSURA_PUBLIC_INDEXING==='enabled'
 };
}

export function robotsText(site,{includeSitemap=true,blockTraining=false}={}){
 if(!site.released)return 'User-agent: *\nDisallow: /\n';
 return 'User-agent: *\nAllow: /\nDisallow: /api/\nAllow: /api/media\nAllow: /api/business-og\n'+
  (includeSitemap?'Sitemap: '+site.origin+'/sitemap.xml\n':'')+
  (blockTraining?'\nUser-agent: GPTBot\nUser-agent: ClaudeBot\nDisallow: /\n':'');
}
