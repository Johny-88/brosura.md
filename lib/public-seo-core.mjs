// Shared pure public SEO model. No network, DOM, private data or framework dependency.
const SITE='Broșura.md';
const clean=(v,max=160)=>Array.from(String(v??'').replace(/\s+/g,' ').trim()).slice(0,max).join('');
const publicLanguages=['ro','ru','en'];
const localeCodes={ro:'ro_MD',ru:'ru_MD',en:'en_GB'};
const copy={
 ro:{homeTitle:'Broșura.md — Descoperă ce îți place',homeDescription:'Descoperă broșuri digitale, produse, servicii și oferte de la afaceri din Moldova.',discovery:'Descoperă produsele și serviciile.',product:'Produs',service:'Serviciu'},
 ru:{homeTitle:'Broșura.md — Открывайте то, что вам нравится',homeDescription:'Цифровые брошюры, товары, услуги и предложения компаний Молдовы.',discovery:'Откройте товары и услуги.',product:'Товар',service:'Услуга'},
 en:{homeTitle:'Broșura.md — Discover what you love',homeDescription:'Discover digital brochures, products, services and offers from businesses in Moldova.',discovery:'Discover products and services.',product:'Product',service:'Service'}
};
export function publicLocale(v){return publicLanguages.includes(v)?v:'ro'}
export function localeUrl(url,locale){return url+(publicLocale(locale)==='ro'?'':'?lang='+locale)}
const mediaFilePattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|gif|mp4|webm)$/;
export function mediaKey(value,origin,backendOrigin){
 try{
  const u=new URL(value),site=new URL(origin).origin,backend=backendOrigin|| (new URL(site).hostname.endsWith('.vercel.app')?'https://qynruylnpbfahlswarbe.supabase.co':'https://eyzcrtrnpngixcpdvzlg.supabase.co');
  if(u.protocol!=='https:'||u.username||u.password||u.hash)return '';
  const prefix='/storage/v1/object/public/brochure-images/';
  const key=u.origin===backend&&u.pathname.startsWith(prefix)&&!u.search?u.pathname.slice(prefix.length):u.origin===site&&u.pathname==='/api/media'&&Array.from(u.searchParams.keys()).join(',')==='key'?u.searchParams.get('key'):'';
  return mediaFilePattern.test(key||'')?key:'';
 }catch{return ''}
}
export function mediaDisplayUrl(value,origin,backendOrigin){
 try{
  const u=new URL(value);if(!['https:','http:'].includes(u.protocol)||u.username||u.password)return '';
  const key=mediaKey(value,origin,backendOrigin);return key?new URL('/api/media?key='+encodeURIComponent(key),origin).href:u.href;
 }catch{return ''}
}
function webImage(v,origin){try{const u=new URL(v);return u.protocol==='https:'?mediaDisplayUrl(u.href,origin):''}catch{return ''}}
function seoBusinessDescription(b,l){
 const about=b.brochure_content?.about;
 return about?.[l]||b['description_'+l];
}
function seoContentFallback(read,locale){
 return [locale,'ro','ru','en'].map(read).find(value=>typeof value==='string'&&value.trim())||'';
}
function distinctText(a,b){const x=clean(a,10000),y=clean(b,10000);return !!x&&x.toLocaleLowerCase()!==y.toLocaleLowerCase()}
function itemTranslated(i,l){return !!clean(i['title_'+l],200)&&(distinctText(i['title_'+l],i.title_ro)||distinctText(i['description_'+l],i.description_ro))}
function businessTranslated(b,items,l){return distinctText(b['headline_'+l],b.headline_ro)||distinctText(seoBusinessDescription(b,l),seoBusinessDescription(b,'ro'))||items.some(i=>itemTranslated(i,l))}
function alternates(url,eligible,locale){
 if(eligible.length<2||!eligible.includes(locale))return [];
 return [...eligible.map(l=>({lang:l,url:localeUrl(url,l)})),{lang:'x-default',url}];
}
// Only owner-selected public addresses and actual opening hours. Never invent contact details.
function businessSchema(b,root,name,origin){
 const c=b.contact_details||{},address=c.addressPublic===true&&typeof c.address==='string'?clean(c.address,300):'';
 const types={restaurants:'Restaurant',hair:'HairSalon',nails:'NailSalon',spa:'DaySpa',dental:'Dentist',fashion:'ClothingStore',jewellery:'JewelryStore',flowers:'Florist'};
 const entity={'@type':address?(types[b.category_key]||'LocalBusiness'):'Organization','@id':root+'#business',name,url:root};
 if(address)entity.address={'@type':'PostalAddress',streetAddress:address};
 const phone=(Array.isArray(c.phones)?c.phones:[b.contact_phone]).find(x=>typeof x==='string'&&/^\+?[0-9 ()-]{5,25}$/.test(x));
 if(phone)entity.telephone=phone;
 if(typeof c.email==='string'&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email)&&c.email.length<=254)entity.email=c.email;
 const logo=webImage(b.logo_url,origin);if(logo)entity.logo=logo;
 const days=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'],time=/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/;
 if(address&&Array.isArray(b.brochure_content?.hours)){
  const specs=b.brochure_content.hours.slice(0,7).flatMap((d,i)=>d?.open===true&&time.test(d.from||'')&&time.test(d.to||'')?[{'@type':'OpeningHoursSpecification',dayOfWeek:'https://schema.org/'+days[i],opens:d.from,closes:d.to}]:[]);
  if(specs.length)entity.openingHoursSpecification=specs;
 }
 return entity;
}
export function publicSeo({origin,path,business,items=[],rendered,locale='ro',now=Date.now()}){
 if(!rendered?.found||!business||!business.published||business.access_status!=='active')return null;
 locale=publicLocale(locale);const words=copy[locale];
 const slug=business.custom_slug||business.slug,parts=path.split('/').filter(Boolean);
 if(!/^[a-z0-9-]{1,63}$/.test(slug)||parts[0]!==slug)return null;
 const root=origin+'/'+slug,baseName=clean(business.name,100)||SITE;
 const visible=items.filter(i=>i.published&&!i.moderation_hidden&&!i.deleted_at&&i.business_id===business.id);
 const item=parts.length===2?visible.find(i=>i.id===parts[1]):null;
 const category=parts.length===3&&parts[1]==='category';
 const categoryItems=category&&Array.isArray(rendered.categoryItemIds)?rendered.categoryItemIds.map(id=>visible.find(i=>i.id===id)).filter(Boolean):[];
 const base=item?root+'/'+item.id:category?root+'/category/'+encodeURIComponent(parts[2]):root;
 const eligible=['ro',...['ru','en'].filter(l=>item?itemTranslated(item,l):category?categoryItems.some(i=>itemTranslated(i,l)):businessTranslated(business,visible,l))];
 const canonical=localeUrl(base,eligible.includes(locale)?locale:'ro');
 const pageName=clean(rendered.pageName,120);
 const name=item?(pageName||clean(seoContentFallback(l=>item['title_'+l],locale),120)||(item.kind==='service'?words.service:words.product)):baseName;
 const title=clean(item?name+' · '+baseName+' | '+SITE:category?rendered.title:baseName+' | '+SITE,180);
 const description=clean(item?seoContentFallback(l=>item['description_'+l],locale)||name+' — '+baseName:category?(pageName||rendered.title)+' — '+baseName:seoContentFallback(l=>seoBusinessDescription(business,l),locale)||baseName+(business.city?' · '+business.city:'')+' — '+words.discovery,200);
 const image=item?webImage(item.image_url,origin)||webImage(business.logo_url,origin)||webImage(business.cover_url,origin):webImage(business.design?.coverImage,origin)||webImage(business.cover_url,origin)||webImage(business.logo_url,origin);
 const organization=businessSchema(business,root,baseName,origin);
 const page={'@type':category?'CollectionPage':'WebPage','@id':canonical+'#page',url:canonical,name:title,description,inLanguage:locale};
 let entity=organization;
 if(item){
  entity={'@type':item.kind==='service'?'Service':'Product','@id':base+'#item',name,description,url:canonical};
  if(item.kind==='service')entity.provider={'@id':organization['@id']};
  if(image&&webImage(item.image_url,origin))entity.image=[webImage(item.image_url,origin)];
  const normal=item.price==null?null:Number(item.price),sale=item.offer_price==null?null:Number(item.offer_price);
  const active=normal!==null&&sale!==null&&Number.isFinite(sale)&&sale>=0&&sale<normal&&(!item.offer_ends_at||Date.parse(item.offer_ends_at)>now);
  const price=active?sale:normal;
  if(price!==null&&Number.isFinite(price)&&price>=0)entity.offers={'@type':'Offer',price,priceCurrency:'MDL',url:canonical,seller:{'@id':organization['@id']}};
 }
 if(category&&categoryItems.length){
  entity={'@type':'ItemList','@id':canonical+'#list',itemListElement:categoryItems.map((i,index)=>({'@type':'ListItem',position:index+1,url:localeUrl(root+'/'+i.id,itemTranslated(i,locale)?locale:'ro'),name:clean(rendered.categoryItemNames?.[i.id]||seoContentFallback(l=>i['title_'+l],locale)||(i.kind==='service'?words.service:words.product),120)}))};
 }
 page.mainEntity={'@id':entity['@id']};
 const crumb=(position,name,id)=>({'@type':'ListItem',position,name,item:id});
 const breadcrumbs={'@type':'BreadcrumbList','@id':canonical+'#breadcrumbs',itemListElement:[crumb(1,SITE,localeUrl(origin+'/',locale)),crumb(2,baseName,localeUrl(root,businessTranslated(business,visible,locale)?locale:'ro')),...(item||category?[crumb(3,item?name:pageName||clean(rendered.title,120),canonical)]:[])]};
 page.breadcrumb={'@id':breadcrumbs['@id']};
 const graph=[page,organization,...(entity===organization?[]:[entity]),breadcrumbs];
 return {title,description,canonical,image,type:'website',locale,ogLocale:localeCodes[locale],alternates:alternates(base,eligible,locale),graph:{'@context':'https://schema.org','@graph':graph}};
}
export function homeSeo(origin,locale='ro'){
 locale=publicLocale(locale);const words=copy[locale],url=origin+'/',canonical=localeUrl(url,locale);
 return {title:words.homeTitle,description:words.homeDescription,canonical,image:origin+'/assets/share-directory-v1.jpg',type:'website',locale,ogLocale:localeCodes[locale],alternates:alternates(url,publicLanguages,locale),graph:{'@context':'https://schema.org','@graph':[{'@type':'WebSite','@id':url+'#website',name:SITE,url:canonical,inLanguage:locale,publisher:{'@id':url+'#organization'}},{'@type':'Organization','@id':url+'#organization',name:SITE,url,logo:origin+'/assets/brand-icon-512-v1.png'}]}};
}
export function seoHead(seo){
 if(!seo)return [];
 const meta=(name,content,property=false)=>({tag:'meta',attrs:{[property?'property':'name']:name,content}});
 return [
  {tag:'link',attrs:{rel:'canonical',href:seo.canonical}},
  ...seo.alternates.map(a=>({tag:'link',attrs:{rel:'alternate',hreflang:a.lang,href:a.url}})),
  meta('description',seo.description),meta('og:type',seo.type,true),meta('og:site_name',SITE,true),meta('og:locale',seo.ogLocale,true),meta('og:title',seo.title,true),meta('og:description',seo.description,true),meta('og:url',seo.canonical,true),
  ...(seo.image?[meta('og:image',seo.image,true)]:[]),meta('twitter:card',seo.image?'summary_large_image':'summary'),meta('twitter:title',seo.title),meta('twitter:description',seo.description),...(seo.image?[meta('twitter:image',seo.image)]:[]),
  {tag:'script',attrs:{type:'application/ld+json'},json:seo.graph}
 ];
}
