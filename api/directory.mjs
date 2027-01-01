import {previewConfig} from '../lib/preview-environment.mjs';
import {readClientSource} from '../lib/application-assets.mjs';
import {indexingSite} from '../lib/indexing-site.mjs';
import {prelaunchRobots,injectSeo} from '../lib/public-seo.mjs';
import {directoryRoute,directoryPageModel,directoryLandingSeo,directoryRoots,directoryPageNumber,directoryPagePath,directoryPagination} from '../lib/directory-landings.mjs';
import {loadDirectoryCatalogue} from '../lib/directory-inventory.mjs';
import {brochureArchivePath,loadBrochureArchive} from '../lib/public-linking.mjs';
import {attributionParam,directoryQueryVariant,publicLocaleParam} from '../lib/public-seo-core.mjs';
import {directoryAbout,directoryAboutPath} from '../lib/directory-about.mjs';
import {publicSeoSettings} from '../lib/seo-settings.mjs';

const preview=previewConfig();
const url=preview?.url||'https://eyzcrtrnpngixcpdvzlg.supabase.co';
const key=preview?.key||readClientSource().match(/const AUTH_KEY=["'](sb_publishable_[A-Za-z0-9_-]+)["']/)?.[1];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nav='<a href="'+brochureArchivePath+'">Toate broșurile</a><a href="'+directoryRoots.category+'">Categorii</a><a href="'+directoryRoots.city+'">Localități</a><a href="'+directoryAboutPath+'">Despre Broșura.md</a>';
const styles=`
:root{color-scheme:light;--ink:#28221b;--muted:#64584a;--line:#dfd4c2;--paper:#faf7f0;--accent:#785020}*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:1rem/1.65 system-ui,sans-serif}a{color:var(--accent);text-underline-offset:.18em}a:focus-visible{outline:2px solid var(--accent);outline-offset:4px}header{border-bottom:1px solid var(--line)}header nav,main,footer{max-width:66rem;margin:auto;padding:1rem clamp(1rem,4vw,2rem)}header nav{display:flex;align-items:center;gap:1rem;flex-wrap:wrap;font-size:.95rem}header nav a:first-child{font-family:Georgia,serif;font-size:1.4rem;font-weight:700;text-decoration:none;color:var(--ink);margin-right:auto}.trail ol{padding:0;list-style:none;display:flex;gap:.45rem;flex-wrap:wrap;font-size:.88rem;color:var(--muted)}.trail li+li:before{content:"/";padding-right:.45rem;color:var(--muted)}h1{font:500 clamp(2rem,5vw,3.75rem)/1.08 Georgia,serif;margin:2rem 0 .8rem}h2{font:500 1.55rem/1.25 Georgia,serif;margin:2rem 0 1rem}.intro{max-width:45rem;color:var(--muted)}.cards,.paths{list-style:none;margin:0;padding:0;display:grid;gap:1rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,17rem),1fr))}.cards li,.paths a{background:#fffdf9;border:1px solid var(--line);padding:1rem 1.2rem;border-radius:.75rem}.cards h3{margin:0 0 .2rem;font-size:1.12rem}.cards p{margin:.65rem 0 0}.cards .meta{font-size:.88rem;color:var(--muted);margin:0}.paths a{display:block}footer{font-size:.88rem;color:var(--muted);margin-top:2rem}.back{margin:2rem 0 0}.browse-pagination{display:flex;gap:1rem;flex-wrap:wrap;margin-top:1.5rem}`;
function shell(content,title,lang='ro',links=nav){
 return '<!doctype html><html lang="'+lang+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+
  '<meta name="robots" content="noindex,nofollow"><title>'+esc(title)+'</title><link rel="icon" href="/assets/brand-favicon-48-v2.png"><style>'+styles+'</style></head>'+
  '<body><header><nav><a href="/">Broșura.md</a>'+links+'</nav></header><main>'+content+'</main><footer>Broșura.md</footer></body></html>';
}
function render(model){
 const trail='<nav class="trail" aria-label="Localizarea paginii"><ol>'+model.breadcrumbs.map((crumb,i)=>'<li>'+
  (i===model.breadcrumbs.length-1?'<span aria-current="page">'+esc(crumb.label)+'</span>':'<a href="'+crumb.path+'">'+esc(crumb.label)+'</a>')+'</li>').join('')+'</ol></nav>';
 const cards=model.rows;
 const results=cards.length?'<section><h2>Broșuri publicate</h2><ul class="cards">'+cards.map(row=>{
  const meta=[row.category?.name,row.cityName].filter(Boolean).map(esc).join(' · ');
  return '<li><article><h3><a href="'+row.path+'">'+esc(row.name)+'</a></h3>'+(meta?'<p class="meta">'+meta+'</p>':'')+
   (row.description?'<p>'+esc(row.description)+'</p>':'')+'</article></li>';
 }).join('')+'</ul></section>':'';
 const related=model.related.length?'<section><h2>'+(!model.category&&!model.city?(model.kind==='category'?'Alege o categorie':'Alege un oraș'):'Explorează și')+'</h2><ul class="paths">'+
  model.related.map(link=>'<li><a href="'+link.path+'">'+esc(link.label)+'</a></li>').join('')+'</ul></section>':'';
 const pagination=model.pagination.previous||model.pagination.next?'<nav class="browse-pagination" aria-label="Paginile broșurilor">'+
  (model.pagination.previous?'<a href="'+model.pagination.previous+'">Pagina anterioară</a>':'')+
  (model.pagination.next?'<a href="'+model.pagination.next+'">Pagina următoare</a>':'')+'</nav>':'';
 const empty=!results&&!related?'<p>Momentan sunt prea puține broșuri publicate pentru a afișa această listă.</p>':'';
 return shell(trail+'<h1>'+esc(model.heading)+'</h1><p class="intro">'+esc(model.description)+'</p>'+results+pagination+related+empty+
  '<p class="back"><a href="/">Înapoi la directorul Broșura.md</a></p>',model.heading);
}
function archiveModel(page,{rows,more}){
 const at=number=>directoryPagePath(brochureArchivePath,number);
 const heading='Toate broșurile'+(page>1?' · Pagina '+page:'');
 return {path:at(page),canonicalPath:page===1?'/':at(page),heading,description:'Consultă broșurile publicate de afacerile din Moldova și descoperă ce produse și servicii oferă.',eligible:rows.length>0,
  rows,related:[],breadcrumbs:[{path:'/',label:'Broșura.md'},...(page>1?[{path:at(1),label:'Toate broșurile'}]:[]),{path:at(page),label:page>1?'Pagina '+page:heading}],
  pagination:directoryPagination(brochureArchivePath,page,more)};
}
function unavailable(heading){return shell('<h1>'+heading+'</h1><p><a href="/">Înapoi la directorul Broșura.md</a></p>',heading+' | Broșura.md');}

export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store, max-age=0');
 res.setHeader('X-Robots-Tag',prelaunchRobots());
 res.setHeader('Content-Type','text/html; charset=utf-8');
 const send=(status,body)=>req.method==='HEAD'?res.status(status).end():res.status(status).send(body);
 if(!['GET','HEAD'].includes(req.method)){res.setHeader('Allow','GET, HEAD');return res.status(405).end()}
 const site=indexingSite(req.headers.host,{preview});
 const requestUrl=new URL(req.url,site.origin);
 const segment=req.query?.route??requestUrl.searchParams.get('route');
 if(segment==='despre'&&['directory','preview'].includes(site.kind)){
  const model=directoryAbout(site,publicLocaleParam(requestUrl.searchParams,req.query?.lang),requestUrl.searchParams,process.env.BROSURA_LISTING_REPORT_EMAIL);
  res.setHeader('X-Robots-Tag',model.seo.robots);
  const links=model.links.map(([label,path])=>'<a href="'+path+'" hreflang="'+label.toLowerCase()+'">'+label+'</a>').join('');
  const body='<h1>'+esc(model.title)+'</h1><p class="intro">'+esc(model.description)+'</p>'+
   model.sections.map(([heading,copy],index)=>'<section'+(index===2?' id="semnaleaza"':'')+'><h2>'+esc(heading)+'</h2><p>'+esc(copy)+'</p>'+
   (index===2&&model.reportLink?'<p><a href="'+esc(model.reportLink)+'">'+esc(model.report)+'</a></p>':'')+'</section>').join('')+
   '<p><time datetime="2027-01-01">'+esc(model.reviewed)+'</time></p><p><a href="/director/brosuri">'+esc(model.directory)+'</a></p>';
  return send(200,injectSeo(shell(body,model.title,model.lang,links),model.seo));
 }
 const input=typeof segment==='string'?'/director/'+segment.replace(/\/$/,''):requestUrl.pathname.replace(/\/$/,'');
 const archive=input===brochureArchivePath,route=archive?null:directoryRoute(input);
 const page=directoryPageNumber(req.query?.page,requestUrl.searchParams);
 const missing=()=>send(404,unavailable('Pagina nu este disponibilă'));
 if(!page||(!archive&&!route)||!['directory','preview'].includes(site.kind))return missing();
 try{
  const response=await fetch(url+'/rest/v1/rpc/homepage_preview_status',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:'{"p_token":null}',signal:AbortSignal.timeout(4000),cache:'no-store',redirect:'error'});
  if(!response.ok)throw Error('Directory state unavailable');
  const state=await response.json();
  if(typeof state?.paused!=='boolean')throw Error('Invalid directory state');
  if(state.paused)return missing();
  let model;
  if(archive){
   const result=await loadBrochureArchive({url,key},page);
   if(!result.found)return missing();
   model=archiveModel(page,result);
  }else{
   model=directoryPageModel(route,await loadDirectoryCatalogue({url,key}),page);
   if(!model)return missing();
   if(input!==route.path){
    const target=new URL(model.path,site.origin);
    for(const [k,v] of requestUrl.searchParams)if(attributionParam(k))target.searchParams.append(k,v);
    res.setHeader('Location',target.href);return res.status(308).end();
   }
  }
  const variant=directoryQueryVariant(requestUrl.searchParams,['route','page','lang']);
  const rules=!archive&&(site.released||preview)?await publicSeoSettings({url,key},'landing',route.path).catch(()=>({ro:{noindex:true}})):null;
  const seo=directoryLandingSeo(site.origin,model,site.released,variant,rules);
  res.setHeader('X-Robots-Tag',seo.robots);
  res.setHeader('X-Brosura-Render','server-directory-landing');
  return send(200,injectSeo(render(model),seo));
 }catch{res.setHeader('Retry-After','30');return send(503,unavailable('Directorul este temporar indisponibil'))}
}
