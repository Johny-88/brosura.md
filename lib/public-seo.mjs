import {jsonForHtml} from './public-renderer.mjs';
const SITE='Broșura.md';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clean=(v,max=160)=>Array.from(String(v??'').replace(/\s+/g,' ').trim()).slice(0,max).join('');
function webImage(v){try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password?u.href:''}catch{return ''}}
export function publicSeo({origin,path,business,items=[],rendered,now=Date.now()}){
 if(!rendered?.found||!business||!business.published||business.access_status!=='active')return null;
 const slug=business.custom_slug||business.slug,parts=path.split('/').filter(Boolean);
 if(!/^[a-z0-9-]{1,63}$/.test(slug)||parts[0]!==slug)return null;
 const root=origin+'/'+slug,baseName=clean(business.name,100)||SITE;
 const item=parts.length===2?items.find(i=>i.id===parts[1]&&i.published&&!i.moderation_hidden&&!i.deleted_at&&i.business_id===business.id):null;
 const category=parts.length===3&&parts[1]==='category';
 const canonical=item?root+'/'+item.id:category?root+'/category/'+encodeURIComponent(parts[2]):root;
 const name=item?clean(item.title_ro|| (item.kind==='service'?'Serviciu':'Produs'),120):baseName;
 const title=clean(item?name+' · '+baseName+' | '+SITE:category?rendered.title:baseName+' | '+SITE,180);
 const description=clean(item?item.description_ro||name+' — '+baseName:category?rendered.title+' — '+baseName:business.description_ro||baseName+(business.city?' · '+business.city:'')+' — Descoperă produsele și serviciile.',200);
 const image=item?webImage(item.image_url)||webImage(business.logo_url)||webImage(business.cover_url):webImage(business.design?.coverImage)||webImage(business.cover_url)||webImage(business.logo_url);
 const organization={'@type':'Organization','@id':root+'#business',name:baseName,url:root};
 const page={'@type':'WebPage','@id':canonical+'#page',url:canonical,name:title,description,inLanguage:'ro'};
 let entity=organization;
 if(item){
  entity={'@type':item.kind==='service'?'Service':'Product','@id':canonical+'#item',name,description,url:canonical};
  if(item.kind==='service')entity.provider={'@id':organization['@id']};
  if(image&&webImage(item.image_url))entity.image=[webImage(item.image_url)];
  const normal=item.price==null?null:Number(item.price),sale=item.offer_price==null?null:Number(item.offer_price);
  const active=normal!==null&&sale!==null&&Number.isFinite(sale)&&sale>=0&&sale<normal&&(!item.offer_ends_at||Date.parse(item.offer_ends_at)>now);
  const price=active?sale:normal;
  if(price!==null&&Number.isFinite(price)&&price>=0)entity.offers={'@type':'Offer',price,priceCurrency:'MDL',url:canonical,seller:{'@id':organization['@id']}};
  // No invented reviews, stock status, checkout, delivery or merchant claims.
 }
 page.mainEntity={'@id':entity['@id']};
 const crumb=(position,name,id)=>({'@type':'ListItem',position,name,item:id});
 const breadcrumbs={'@type':'BreadcrumbList','@id':canonical+'#breadcrumbs',itemListElement:[crumb(1,SITE,origin+'/'),crumb(2,baseName,root),...(item||category?[crumb(3,item?name:clean(rendered.title,120),canonical)]:[])]};
 page.breadcrumb={'@id':breadcrumbs['@id']};
 if(category)page['@type']='CollectionPage';
 const graph=item?[page,organization,entity,breadcrumbs]:[page,organization,breadcrumbs];
 return {title,description,canonical,image,type:'website',graph:{'@context':'https://schema.org','@graph':graph}};
}
export function homeSeo(origin){
 return {title:'Broșura.md — Descoperă ce îți place',description:'Descoperă broșuri digitale, produse, servicii și oferte de la afaceri din Moldova.',canonical:origin+'/',image:'',type:'website',graph:{'@context':'https://schema.org','@graph':[{'@type':'WebSite','@id':origin+'/#website',name:SITE,url:origin+'/',inLanguage:'ro',publisher:{'@id':origin+'/#organization'}},{'@type':'Organization','@id':origin+'/#organization',name:SITE,url:origin+'/'}]}};
}
export function injectSeo(html,seo){
 if(!seo)return html;
 const meta=(name,value,property=false)=>'<meta '+(property?'property':'name')+'="'+name+'" content="'+esc(value)+'">';
 const tags='<link rel="canonical" href="'+esc(seo.canonical)+'">'+meta('description',seo.description)+meta('og:type',seo.type,true)+meta('og:site_name',SITE,true)+meta('og:locale','ro_MD',true)+meta('og:title',seo.title,true)+meta('og:description',seo.description,true)+meta('og:url',seo.canonical,true)+(seo.image?meta('og:image',seo.image,true):'')+meta('twitter:card',seo.image?'summary_large_image':'summary')+meta('twitter:title',seo.title)+meta('twitter:description',seo.description)+(seo.image?meta('twitter:image',seo.image):'')+'<script type="application/ld+json">'+jsonForHtml(seo.graph)+'</script>';
 if(!html.includes('</head>'))throw Error('Missing head');
 return html.replace(/<title>[^<]*<\/title>/,()=>'<title>'+esc(seo.title)+'</title>').replace('</head>',()=>tags+'</head>');
}
