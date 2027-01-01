import {contentTranslationGroups,translatedContentRow} from "./content-translations.mjs";

// Shared pure public SEO model. No network, DOM, private data or framework dependency.
const SITE='Broșura.md';
const clean=(v,max=160)=>typeof v==='string'?Array.from(v.replace(/\s+/g,' ').trim()).slice(0,max).join(''):'';
const publicLanguages=['ro','ru','en'];
const localeCodes={ro:'ro_MD',ru:'ru_MD',en:'en_GB'};
const copy={
 ro:{homeTitle:'Afaceri, produse și servicii din Moldova | Broșura.md',homeDescription:'Găsește afaceri locale, produse, servicii și oferte din Moldova. Salvează broșurile preferate și urmărește afacerile care te interesează.',imageAlt:'Broșura.md. Găsește servicii, produse și oferte.',discovery:'Vezi informațiile publicate în broșură.',product:'Produs',service:'Serviciu'},
 ru:{homeTitle:'Компании, товары и услуги в Молдове | Broșura.md',homeDescription:'Находите местные компании, товары, услуги и предложения в Молдове. Сохраняйте любимые брошюры и следите за интересующими вас компаниями.',imageAlt:'Broșura.md. Находите услуги, товары и предложения.',discovery:'Посмотрите опубликованные сведения в брошюре.',product:'Товар',service:'Услуга'},
 en:{homeTitle:'Businesses, products and services in Moldova | Broșura.md',homeDescription:'Find local businesses, products, services and offers in Moldova. Save your favourite brochures and follow the businesses you’re interested in.',imageAlt:'Broșura.md. Find services, products and offers.',discovery:'See the information published in the brochure.',product:'Product',service:'Service'}
};
const marketingPlan=Object.freeze({trialDays:40,monthlyPrice:99,standardPrice:169,currency:'MDL'});
const marketingCopy={
 ro:{title:'Creează o broșură digitală pentru afacerea ta | Broșura.md',description:'Prezintă produse, servicii și oferte într-o broșură digitală pentru afacerea ta din Moldova. Distribuie un singur link. Încearcă gratuit '+marketingPlan.trialDays+' de zile.',imageAlt:'O broșură digitală realizată cu șablonul Duet, afișată pe telefon.'},
 ru:{title:'Создайте цифровую брошюру для бизнеса | Broșura.md',description:'Покажите товары, услуги и акции вашего бизнеса в Молдове в цифровой брошюре. Делитесь одной ссылкой. Попробуйте бесплатно '+marketingPlan.trialDays+' дней.',imageAlt:'Цифровая брошюра на телефоне, созданная по шаблону Duet.'},
 en:{title:'Create a digital brochure for your business | Broșura.md',description:'Showcase products, services and offers in a digital brochure for your business in Moldova. Share one link and try it free for '+marketingPlan.trialDays+' days.',imageAlt:'A digital brochure made with the Duet template, shown on a phone.'}
};
const holdingCopy={title:'Broșura.md — În curând',description:'Pregătim ceva special pentru tine. Ne vedem în curând!'};
const sitemapKinds=['directory','marketing','brochure','item','directory-landing'];
const reservedBrochureSlugs=new Set(['admin','login','cabinet','business','privacy','transparency','r','api','assets','affiliate-admin','all','robots','sitemap']);

export function businessLandingPlan(){return marketingPlan}

export function prelaunchRobots(){return 'noindex, nofollow'}

export function attributionParam(key){return /^(?:utm_[a-z0-9_]+|ref|subid[12]?|gclid|fbclid|dclid|msclkid|ttclid|gbraid|wbraid|srsltid|yclid)$/.test(key)}
export function directoryQueryVariant(search,allowed){
 return Array.from(new URLSearchParams(search).keys()).some(key=>!allowed.includes(key)&&!attributionParam(key));
}

export function isReservedBrochureSlug(slug){return reservedBrochureSlugs.has(slug)}

export function brochureRouteKind(path){
 const parts=typeof path==='string'?path.split('/'):[];
 if(parts[0]!==''||!/^[a-z0-9-]{1,63}$/.test(parts[1]||'')||(isReservedBrochureSlug(parts[1])||/^[0-9]{16}$/.test(parts[1])))return null;
 if(parts.length===2)return 'brochure';
 if(parts.length===3&&parts[2]==='profile')return 'profile';
 if(parts.length===3&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(parts[2]))return 'item';
 if(parts.length===4&&parts[2]==='category'&&/^[a-z0-9-]{1,512}$/.test(parts[3]))return 'category';
 return null;
}

export function seoRoutePolicy({kind,origin,path='/',canonicalPath=path,locale='ro',languages=['ro'],pageNoindex=false,indexing=false}){
 const status=kind==='missing'?404:kind==='unavailable'?503:200;
 const publicPage=sitemapKinds.includes(kind)||kind==='category'||kind==='profile';
 const url=origin&&(publicPage||kind==='holding')?origin+canonicalPath:null;
 const canonical=url?localeUrl(url,languages.includes(locale)?locale:languages[0]||'ro'):null;
 return {
  status,
  robots:indexing?(publicPage&&kind!=='category'&&!pageNoindex?'index, follow':'noindex, follow'):prelaunchRobots(),
  canonical,
  alternates:publicPage&&url&&!pageNoindex&&kind!=='category'&&path===canonicalPath?alternates(url,languages,locale):[],
  sitemapCandidate:!pageNoindex&&sitemapKinds.includes(kind)&&path===canonicalPath&&locale==='ro'
 };
}

/* BROSURA_SEO_SERVER_BEGIN */
export function sitemapCandidatePath(path){
 const kind=path==='/'?'directory':brochureRouteKind(path);
 return seoRoutePolicy({kind,path}).sitemapCandidate;
}

/* BROSURA_SEO_SERVER_END */
export function publicLocale(v){return publicLanguages.includes(v)?v:'ro'}
export function publicLocaleParam(search,fallback=null){
 const values=new URLSearchParams(search).getAll('lang'),value=values.length===1?values[0]:values.length?null:fallback;
 return publicLanguages.includes(value)?value:null;
}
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
export function businessOgCard(origin,business){
 const slug=business.custom_slug||business.slug;
 if(business.published!==true||business.access_status!=='active'||typeof slug!=='string'||brochureRouteKind('/'+slug)!=='brochure'
  ||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(business.id||''))return null;
 const name=clean(business.name,100)||slug,location=clean(business.city,60);
 const city=containsWords(name,location)?'':publicBusinessText(location,60);
 const design=business.design||{};
 const gallery=Array.isArray(design.sections)&&design.sections.includes('gallery')&&Array.isArray(business.brochure_content?.gallery)
  ?business.brochure_content.gallery:[];
 const ownerImages=values=>values.map(value=>mediaKey(value,origin))
  .filter(key=>key.split('/')[1]===business.id&&/\.(jpg|png|webp|gif)$/.test(key));
 const sources=[...new Set([...ownerImages([design.logo,business.logo_url,design.coverImage,business.cover_url]),...ownerImages(gallery).slice(0,4)])];
 // This fingerprint only versions public presentation data. Publication is checked separately.
 let hash=14695981039346656037n;
 const nonce=business.seo?.business?.ro?.og_nonce;
 const artworkRevision=[1,business.id,slug,name,city,sources];
 if(nonce)artworkRevision.push(nonce);
 for(const char of JSON.stringify(artworkRevision)){
  hash=BigInt.asUintN(64,(hash^BigInt(char.codePointAt(0)))*1099511628211n);
 }
 const version='1-'+hash.toString(16).padStart(16,'0');
 const url=new URL('/api/business-og',origin);
 url.search=new URLSearchParams({slug,v:version});
 return {name,city,sources,version,url:url.href,alt:name+(city?' · '+city:'')+' | '+SITE};
}

function webImage(v,origin){try{const u=new URL(v);return u.protocol==='https:'?mediaDisplayUrl(u.href,origin):''}catch{return ''}}
const foldCopy=value=>value.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();

function usefulBrochureText(value){
 const text=clean(value,650);
 if(!text||/<[^>]+>|&lt;\s*\/?[a-z]/i.test(text))return '';
 const normalized=foldCopy(text),words=normalized.split(' ');
 if(!/\p{L}/u.test(normalized))return '';
 const placeholder=/^(?:lorem ipsum\b|(?:test|testing|demo|placeholder|example|sample text|text personalizat|descriere(?: de test)?|test description|description|exemplu|тест|тестовое описание|описание|пример|unknown|necunoscut|неизвестно|n a|tbd)(?: \d+)?$|(?:produs|serviciu|product|service|товар|услуга) \d+$)/u;
 if(placeholder.test(normalized))return '';
 if(spamCopy(text))return '';
 // Reject long keyboard filler in descriptive fields while keeping normal words and names.
 if(/^[a-z]{30,}$/i.test(text)&&(text.match(/[aeiouy]/gi)?.length||0)<=text.length/10)return '';
 return text;
}

function spamCopy(value){
 const text=foldCopy(clean(value,5000)),words=text.split(' ');
 if(/(?:^| )(?:cistig garantat|castig garantat|profit garantat|guaranteed (?:profit|returns)|гарантированная прибыль|100 (?:vindecare|cure|исцеление))(?= |$)/u.test(text))return true;
 if(words.length<6)return false;
 if(new Set(words).size<=words.length/3)return true;
 const counts=new Map();
 for(const word of words){
  if(word.length<4)continue;
  const count=(counts.get(word)||0)+1;
  if(count>=4&&count*3>=words.length)return true;
  counts.set(word,count);
 }
 return false;
}

export function searchableBusinessName(value){
 const text=usefulBrochureText(value),name=foldCopy(text);
 return text.length>=2&&!/^(?:(?:demo|test|testing|testare|exemplu|placeholder|sample|тест|тестовый|демо|пример)(?:$|\s)|(?:untitled|unnamed business|afacere fara nume)$)/u.test(name)?text:'';
}

function brochureAbout(b,profile,locale){
 return profile?profile.about?.[locale]:b['description_'+locale];
}

function brochureMotto(b,profile,locale){
 return (profile?profile.motto:b.contact_details?.slogan)?.[locale];
}

export function brochureCopyValue(values,locale){
 if(!values)return '';
 // A published Romanian label remains the default even if it is too generic for indexing.
 if(locale==='ro'&&typeof values.ro==='string'&&values.ro.trim())return values.ro;
 const picks=[values?.[locale],...publicLanguages.map(l=>values?.[l])];
 return picks.find(usefulBrochureText)||picks.find(value=>typeof value==='string'&&value.trim())||'';
}

function fields(row,key){
 return Object.fromEntries(publicLanguages.map(l=>[l,row[key+'_'+l]]));
}

function genuineCopy(values,locale,check=usefulBrochureText){
 const current=check(values?.[locale]),initial=check(brochureCopyValue(values,'ro'));
 return !!current&&(locale==='ru'?/\p{Script=Cyrillic}/u:/\p{Script=Latin}/u).test(current)&&foldCopy(current)!==foldCopy(initial);
}

function itemTranslated(item,locale){
 const body=fields(item,'description'),names=fields(item,'title');
 return !!usefulItemTitle(brochureCopyValue(names,locale))&&(usefulBrochureText(brochureCopyValue(body,'ro'))?
  genuineCopy(body,locale):genuineCopy(names,locale,usefulItemTitle));
}

function customCopies(b,profile,patches){
 const keys=profile?.customKeys||[];
 if(!keys.length)return [];
 const localized=publicLanguages.map(l=>translatedContentRow(b,patches,l).row.design?.customTextBlocks);
 return keys.map(key=>Object.fromEntries(publicLanguages.map((l,i)=>[l,localized[i]?.[key]?.text||localized[i]?.[key]?.title])));
}

function businessTranslated(b,items,locale,profile,custom=[]){
 const about=Object.fromEntries(publicLanguages.map(l=>[l,brochureAbout(b,profile,l)]));
 if(usefulBrochureText(brochureCopyValue(about,'ro')))return genuineCopy(about,locale);
 const written=custom.filter(values=>usefulBrochureText(brochureCopyValue(values,'ro')));
 if(written.length)return written.every(values=>genuineCopy(values,locale));
 const catalogue=items.filter(i=>(!profile?.catalogueKinds||profile.catalogueKinds.includes(i.kind==='service'?'service':'product'))&&
  usefulItemTitle(brochureCopyValue(fields(i,'title'),'ro')));
 if(catalogue.length)return catalogue.every(i=>itemTranslated(i,locale));
 return genuineCopy(Object.fromEntries(publicLanguages.map(l=>[l,brochureMotto(b,profile,l)])),locale);
}

function containsWords(value,part){
 const label=foldCopy(part);
 return !!label&&(' '+foldCopy(value)+' ').includes(' '+label+' ');
}

function clipBrochureCopy(value,max){
 const chars=Array.from(value);
 if(chars.length<=max)return value;
 const clipped=chars.slice(0,max-1).join('');
 const boundary=clipped.lastIndexOf(' ');
 return (boundary>max/2?clipped.slice(0,boundary):clipped).replace(/[\s,.;:·—-]+$/u,'')+'…';
}

function businessTitleAndDescription(b,profile,items,locale,name){
 const city=publicBusinessText(b.city,60);
 const category=clean(profile?.category?.[locale],55);
 const titleParts=[name];
 for(const part of [category,city]){
  if(part&&!containsWords(titleParts.join(' '),part))titleParts.push(part);
 }
 const title=clipBrochureCopy(titleParts.join(' · '),69)+' | '+SITE;

 const choose=read=>usefulBrochureText(brochureCopyValue(Object.fromEntries(publicLanguages.map(l=>[l,read(b,profile,l)])),locale));
 const about=choose(brochureAbout);
 const custom=(profile?.customText||[]).map(usefulBrochureText).find(Boolean);
 const motto=choose(brochureMotto);
 let summary=about||custom||motto;
 if(!summary){
  // A stable public-item order gives the same fallback before and after browser hydration.
  const examples=items.slice().sort((a,b)=>String(a.id).localeCompare(String(b.id)));
  const names=[];
  for(const item of examples){
   const label=usefulBrochureText(brochureCopyValue(fields(item,'title'),locale));
   const description=usefulBrochureText(brochureCopyValue(fields(item,'description'),locale));
   if(description){
    summary=label&&!containsWords(description,label)?label+' — '+description:description;
    break;
   }
   if(label&&names.length<3&&!names.some(existing=>foldCopy(existing)===foldCopy(label)))names.push(label);
  }
  summary=summary||names.join(', ')||copy[locale].discovery;
 }

 const identity=[name];
 if(city&&!containsWords(name,city))identity.push(city);
 const prefix=identity.filter(part=>!containsWords(summary,part)).join(' · ');
 const description=clipBrochureCopy(prefix?prefix+' — '+summary:summary,170);
 return {title,description};
}
function alternates(url,eligible,locale){
 if(eligible.length<2||!eligible.includes(locale))return [];
 return [...eligible.map(l=>({lang:l,url:localeUrl(url,l)})),{lang:'x-default',url:localeUrl(url,eligible[0])}];
}
const entityUuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const schemaRef=id=>({'@id':id});
function entityId(origin,kind,id,url){
 return entityUuid.test(id||'')?origin+'/#'+kind+'-'+id:url+'#'+kind;
}

export function publicBusinessText(value,max){
 const text=usefulBrochureText(value);
 return /(?:https?:\/\/|\bwww\.)|^(?:adresă demonstrativă|sample address|demo address|пример адреса)(?:\W|$)/iu.test(text)?'':clean(text,max);
}

/* BROSURA_SEO_SERVER_BEGIN */
// Address visibility also applies to the public JSON payload used for hydration.
export function publicBusinessRow(business){
 const contacts=business.contact_details;
 if(!contacts||!Object.hasOwn(contacts,'address')||contacts.addressPublic===true&&publicBusinessText(contacts.address,300))return business;
 const {address,...contact_details}=contacts;
 return {...business,contact_details};
}

/* BROSURA_SEO_SERVER_END */
export function publicBusinessEmail(value){
 return typeof value==='string'&&value.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)?value:'';
}

export function publicBusinessHours(rows){
 if(!Array.isArray(rows)||rows.length!==7)return [];
 const time=/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/;
 return Array.from(rows,row=>{
  if(row?.open===false)return {open:false};
  if(row?.open!==true||typeof row.from!=='string'||typeof row.to!=='string'||!time.test(row.from)||!time.test(row.to)||row.from===row.to)return null;
  return {open:true,from:row.from,to:row.to};
 });
}

export function socialProfile(site,value){
 try{
  const u=new URL(value),platform=new URL(site).hostname.replace(/^www\./,'');
  const host=u.hostname.replace(/^(?:www|m)\./,'');
  if(typeof value!=='string'||/[\s\\\u0000-\u001f\u007f]/u.test(value)||u.protocol!=='https:'||u.port||u.username||u.password||!(host===platform||platform==='x.com'&&host==='twitter.com'))return '';
  const path=u.pathname.replace(/\/+$/,'');
  const decoded=decodeURIComponent(path);
  if(!path||/\\|%(?:2f|5c|25)/i.test(path)||/^\/(?:login|share|sharer|intent|redirect|signup|about|settings|account|watch|shorts|reel|reels|p|search|explore|l\.php)(?:[/._-]|$)/i.test(decoded))return '';
  const profileId=platform==='facebook.com'&&decoded.toLowerCase()==='/profile.php'?u.searchParams.get('id'):null;
  if(decoded.toLowerCase()==='/profile.php'&&!/^\d{4,24}$/.test(profileId||''))return '';
  u.search='';u.hash='';
  if(profileId)u.searchParams.set('id',profileId);
  return u.href;
 }catch{return ''}
}

const itemSchemaType=item=>item.kind==='service'?'Service':item.kind==='product'?'Product':'Thing';
const businessTypes={beauty:'BeautySalon',restaurants:'Restaurant',cafes:'CafeOrCoffeeShop',bakeries:'Bakery','fast-food':'FastFoodRestaurant',hair:'HairSalon',nails:'NailSalon',
 spa:'DaySpa',dental:'Dentist',fashion:'ClothingStore',jewellery:'JewelryStore',flowers:'Florist'};

function businessSchema(b,root,name,origin,brochureCopy,locale){
 const c=b.contact_details||{};
 const address=c.addressPublic===true?publicBusinessText(c.address,300):'';
 const id=entityId(origin,'business',b.id,root);
 const entity={'@type':address?(Object.hasOwn(businessTypes,b.category_key)?businessTypes[b.category_key]:'LocalBusiness'):'Organization','@id':id,name,url:root};
 if(address){
  entity.address={'@type':'PostalAddress',streetAddress:address};
  const city=publicBusinessText(b.city,100);
  if(city)entity.address.addressLocality=city;
 }
 const area=publicBusinessText(c.serviceArea,120);
 if(area)entity.areaServed=area;
 const category=publicBusinessText(brochureCopy?.category?.[locale],80);
 if(category)entity.keywords=category;
 const phone=brochureCopy?.telephone??(Array.isArray(c.phones)?c.phones:[b.contact_phone]).find(x=>typeof x==='string'&&/^\+[1-9]\d{7,14}$/.test(x));
 const email=publicBusinessEmail(c.email);
 if(phone)entity.telephone=phone;
 if(email)entity.email=email;
 const logo=webImage(brochureCopy?.logo??b.logo_url,origin);
 if(logo)entity.logo=logo;
 const images=(brochureCopy?.images||[]).map(url=>webImage(url,origin)).filter(Boolean);
 if(images.length||logo)entity.image=[...new Set(images.length?images:[logo])];
 const profiles=(brochureCopy?.socials||[]).map(([site,url])=>socialProfile(site,url)).filter(Boolean);
 if(profiles.length)entity.sameAs=[...new Set(profiles)];
 const about=usefulBrochureText(brochureCopyValue(brochureCopy?.about,locale));
 if(about)entity.description=about;
 const days=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
 const specs=publicBusinessHours(b.brochure_content?.hours).flatMap((row,i)=>row?[{
  '@type':'OpeningHoursSpecification',dayOfWeek:'https://schema.org/'+days[i],opens:row.from||'00:00',closes:row.to||'00:00'
 }]:[]);
 if(specs.length&&address)entity.openingHoursSpecification=specs;
 if(specs.length&&!address&&(phone||email))entity.contactPoint={'@type':'ContactPoint',...(phone?{telephone:phone}:{email}),hoursAvailable:specs};
 return entity;
}

function schemaList(pageUrl,entries){
 if(!entries.length)return null;
 return {'@type':'ItemList','@id':pageUrl+'#list',itemListElement:entries.map((item,index)=>({
  '@type':'ListItem',position:index+1,url:item.url,name:item.name,item
 }))};
}

function pageSchema(type,url,title,description,locale,siteId){
 return {'@type':type,'@id':url+'#page',url,name:title,description,inLanguage:locale,isPartOf:schemaRef(siteId)};
}

function directoryList(origin,canonical,businesses){
 const seen=new Set(),entries=[];
 for(const business of businesses.slice(0,24)){
  const slug=business.custom_slug||business.customSlug||business.slug,url=origin+'/'+slug;
  const name=searchableBusinessName(business.name);
  if(typeof slug!=='string'||!name||business.published!==true||business.access_status!=='active'||brochureRouteKind('/'+slug)!=='brochure'||!entityUuid.test(business.id||'')||seen.has(business.id))continue;
  seen.add(business.id);
  entries.push({'@type':'Organization','@id':entityId(origin,'business',business.id,url),name,url});
 }
 return schemaList(canonical,entries);
}

function usefulItemTitle(value){
 const title=usefulBrochureText(value);
 return publicLanguages.some(l=>[copy[l].product,copy[l].service].some(label=>foldCopy(label)===foldCopy(title)))?'':title;
}

function itemSeoImages(item,origin){
 const extras=Array.isArray(item.extra_images)?item.extra_images.slice(0,4):[];
 return [...new Set([item.image_url,...extras].map(value=>webImage(value,origin)).filter(Boolean))];
}

const itemCurrency='MDL';
const itemPackageUnits={
 ro:{piece:'bucăți',session:'ședințe',procedure:'proceduri',consultation:'consultații',hour:'ore',day:'zile',lesson:'lecții'},
 ru:{piece:'штуки',session:'сеансы',procedure:'процедуры',consultation:'консультации',hour:'часы',day:'дни',lesson:'уроки'},
 en:{piece:'items',session:'sessions',procedure:'procedures',consultation:'consultations',hour:'hours',day:'days',lesson:'lessons'}
};

export function publicPackageUnits(locale){
 return itemPackageUnits[publicLocale(locale)];
}

function itemAmount(value){
 if(typeof value==='string'&&/^\d+(?:\.\d+)?$/.test(value.trim()))value=Number(value);
 return typeof value==='number'&&Number.isFinite(value)&&value>=0?value:null;
}

export function publicItemPrice(item,now){
 const regular=itemAmount(item.price),sale=itemAmount(item.offer_price);
 if(regular===null)return null;
 const end=item.offer_ends_at?Date.parse(item.offer_ends_at):null;
 const active=sale!==null&&sale<regular&&(end===null||end>now);
 return {regular,price:active?sale:regular,endsAt:active?end:null};
}

export function publicPackagePrice(regular,qty,total){
 const base=Math.round(regular*100)*qty,cost=Math.round(total*100);
 if(!Number.isInteger(qty)||qty<2||qty>9999||!Number.isSafeInteger(base)||!Number.isSafeInteger(cost)||cost<=0||cost>=base)return null;
 return {original:base/100,saving:(base-cost)/100,ratio:(base-cost)/base};
}

export function publicItemPackages(pack,price,now){
 if(!pack||!price||price.price<price.regular||!Object.hasOwn(itemPackageUnits.en,pack.unit)
  ||!Array.isArray(pack.rows)||!pack.rows.length||pack.rows.length>5)return null;
 const endsAt=pack.end?Date.parse(pack.end):null;
 if(endsAt!==null&&!(endsAt>now))return null;
 const rows=[],quantities=new Set();
 for(const row of pack.rows){
  if(typeof row?.total!=='number'||Math.round(row.total*100)/100!==row.total||quantities.has(row.qty))return null;
  const amounts=publicPackagePrice(price.regular,row.qty,row.total);
  if(!amounts)return null;
  quantities.add(row.qty);
  rows.push({...row,...amounts});
 }
 return {unit:pack.unit,end:pack.end,endsAt,rows};
}

export function nextPublicOfferExpiry(items,now){
 let earliest=Infinity;
 for(const item of items){
  if(!item.offer_ends_at&&!item.packages?.end)continue;
  const price=publicItemPrice(item,now),pack=publicItemPackages(item.packages,price,now);
  earliest=Math.min(earliest,price?.endsAt??Infinity,pack?.endsAt??Infinity);
 }
 return earliest;
}

function itemOffers(item,details,canonical,seller,locale){
 const {price,pack}=details;
 if(!price)return;
 const target={'@id':item['@id']};
 const offer=(amount,original,endsAt)=>({
  '@type':'Offer',price:amount,priceCurrency:itemCurrency,url:canonical,seller:{'@id':seller},itemOffered:target,
  ...(original>amount?{priceSpecification:{'@type':'UnitPriceSpecification',priceType:'https://schema.org/StrikethroughPrice',price:original,priceCurrency:itemCurrency}}:{}),
  ...(endsAt!==null?{validThrough:new Date(endsAt).toISOString()}:{})
 });
 const single=offer(price.price,price.regular,price.endsAt);
 if(!pack)return single;
 return [single,...pack.rows.map(row=>({
  ...offer(row.total,row.original,pack.endsAt),
  includesObject:{'@type':'TypeAndQuantityNode',amountOfThisGood:row.qty,unitText:publicPackageUnits(locale)[pack.unit],typeOfGood:target}
 }))];
}

function itemNotesCopy(item){
 const notes=item.item_note;
 const rows=Array.isArray(notes)?notes:[notes,...(Array.isArray(notes?.additionalNotes)?notes.additionalNotes:[])];
 return rows.slice(0,10).map(note=>usefulBrochureText(note?.text)).find(Boolean)||usefulBrochureText(notes?.allergens);
}

function indexableItem(item,title,text,notes,images,price){
 const substantive=value=>value.length>=24&&new Set(foldCopy(value).split(' ')).size>=4&&foldCopy(value)!==foldCopy(title);
 return (item.kind==='product'||item.kind==='service')&&!!(title&&!publicLanguages.some(l=>spamCopy(item['title_'+l])||spamCopy(item['description_'+l]))&&(substantive(text)||substantive(notes)||(images.length&&price)));
}

function searchableBrochure(b,visible,profile,origin,now){
 if(!searchableBusinessName(b.name)||b.is_demo===true||b.design?.demo===true||b.searchDuplicate===true)return false;
 const sections=b.design?.sections,c=b.brochure_content||{},contacts=b.contact_details||{};
 const about=profile?profile.about||{}:Array.isArray(sections)&&!sections.includes('about')?{}:c.about||fields(b,'description');
 const authored=[...Object.values(about),...(profile?.customText||[])];
 if([...authored,...publicLanguages.map(l=>b['headline_'+l])].some(spamCopy))return false;
 if(authored.some(v=>usefulBrochureText(v).length>=24&&new Set(foldCopy(v).split(' ')).size>=4))return true;
 const kinds=profile?.catalogueKinds;
 return visible.some(item=>{
  if(kinds&&!kinds.includes(item.kind))return false;
  const title=usefulItemTitle(brochureCopyValue(fields(item,'title'),'ro'));
  const body=usefulBrochureText(brochureCopyValue(fields(item,'description'),'ro'));
  if(indexableItem(item,title,body,itemNotesCopy(item),itemSeoImages(item,origin),publicItemPrice(item,now)))return true;
  return !!(title&&publicBusinessText(b.city,60)&&
   (publicBusinessEmail(contacts.email)||[b.contact_phone,...(Array.isArray(contacts.phones)?contacts.phones:[])].some(phone=>/^\+?[\d ()-]{8,20}$/.test(phone||''))));
 });
}

function itemSeoDetails(item,origin,locale,businessName,now){
 const words=copy[locale],originalName=brochureCopyValue(fields(item,'title'),locale),itemTitle=usefulItemTitle(originalName);
 const name=clipBrochureCopy(itemTitle||clean(originalName,120)||(item.kind==='service'?words.service:words.product),120);
 const text=usefulBrochureText(brochureCopyValue(fields(item,'description'),locale)),notesText=itemNotesCopy(item);
 const images=itemSeoImages(item,origin),price=publicItemPrice(item,now),pack=publicItemPackages(item.packages,price,now);
 const includesBusiness=containsWords(name,businessName);
 const identity=includesBusiness?name:name+' — '+businessName;
 const priceText=price?new Intl.NumberFormat(locale==='en'?'en-GB':locale+'-MD',{maximumFractionDigits:2}).format(price.price)+' '+itemCurrency:'';
 const description=clipBrochureCopy(text||[identity,notesText,priceText].filter(Boolean).join(' · '),170);
 const pageNoindex=!indexableItem(item,itemTitle,text,notesText,images,price);
 const title=clipBrochureCopy(includesBusiness?name:name+' · '+businessName,69)+' | '+SITE;
 return {name,title,description,images,price,pack,pageNoindex};
}

function preferredItems(items,origin){
 const chosen=new Map(),signatures=new Map();
 const fields=['kind','category','offer_ends_at',...publicLanguages.flatMap(l=>['title_'+l,'description_'+l])];
 for(const item of items){
  // Additional notes, checkout links and packages distinguish otherwise similar listings.
  if(item.item_note||item.packages||item.destination_url)continue;
  const signature=JSON.stringify([...fields.map(key=>clean(item[key],10000)),
   itemAmount(item.price),itemAmount(item.offer_price),itemSeoImages(item,origin)]);
  const previous=chosen.get(signature);
  if(!previous||item.id<previous.id)chosen.set(signature,item);
  signatures.set(item.id,signature);
 }
 return item=>chosen.get(signatures.get(item.id))||item;
}

function publicBusinessItems(business,items){
 return items.filter(i=>i.published===true&&!i.moderation_hidden&&!i.deleted_at&&i.business_id===business.id&&entityUuid.test(i.id||''));
}

function projectedPublicItems(items,patches,locale){
 return patches.size?items.map(row=>translatedContentRow(row,patches.get(row.id),locale).row):items;
}

export function applyMetadataRule(seo,rules,locale){
 if(!rules)return seo;
 const rule=rules[locale];
 return {...seo,title:clean(rule?.title,90)||seo.title,description:clean(rule?.description,220)||seo.description};
}

/* BROSURA_SEO_SERVER_BEGIN */
export function sitemapBrochurePaths(origin,business,items,now=Date.now(),profile){
 const root='/'+(business.custom_slug||business.slug);
 if(business.published!==true||business.access_status!=='active'||brochureRouteKind(root)!=='brochure')return [];
 const visible=projectedPublicItems(publicBusinessItems(business,items),contentTranslationGroups(business.translations),'ro'),preferred=preferredItems(visible,origin);
 if(business.seo?.business?.ro?.noindex||!searchableBrochure(business,visible,profile,origin,now))return [];
 return [root,...visible.filter(item=>!business.seo?.items?.[item.id]?.ro?.noindex&&preferred(item).id===item.id&&indexableItem(item,
  usefulItemTitle(brochureCopyValue(fields(item,'title'),'ro')),usefulBrochureText(brochureCopyValue(fields(item,'description'),'ro')),itemNotesCopy(item),
  itemSeoImages(item,origin),publicItemPrice(item,now))).map(item=>root+'/'+item.id)];
}

/* BROSURA_SEO_SERVER_END */
export function publicSeo({origin,path,business,items=[],rendered,locale='ro',now=Date.now(),indexing=false}){
 if(!rendered?.found||!business||business.published!==true||business.access_status!=='active')return null;
 locale=publicLocale(locale);const words=copy[locale];
 const slug=business.custom_slug||business.slug,parts=path.split('/').filter(Boolean),kind=brochureRouteKind(path);
 if(!kind||!/^[a-z0-9-]{1,63}$/.test(slug)||parts[0]!==slug)return null;
 const root=origin+'/'+slug,baseName=clean(business.name,100)||slug;
 const brochureCopy=rendered.brochureCopy,patches=contentTranslationGroups(business.translations);
 const authored=business,custom=customCopies(authored,brochureCopy,patches.get(null));
 if(patches.size)business=translatedContentRow(authored,patches.get(null),locale).row;
 const originalItems=publicBusinessItems(business,items),visible=projectedPublicItems(originalItems,patches,locale);
 const item=kind==='item'?visible.find(i=>i.id===parts[1]):null;
 if(kind==='item'&&!item)return null;
 const category=kind==='category';
 const visibleById=category?new Map(visible.map(i=>[i.id,i])):null;
 const categoryItems=visibleById&&Array.isArray(rendered.categoryItemIds)?rendered.categoryItemIds.map(id=>visibleById.get(id)).filter(Boolean):[];
 const itemDetails=item?itemSeoDetails(item,origin,locale,baseName,now):null;
 const itemTitle=clean(item?.title_ro,10000);
 const candidates=item?visible.filter(i=>i.id<=item.id&&clean(i.title_ro,10000)===itemTitle):visible;
 const preferred=item||categoryItems.length?preferredItems(candidates,origin):null;
 const canonicalItem=item?preferred(item):null;
 const canonicalPath=item?'/'+slug+'/'+canonicalItem.id:kind==='profile'?'/'+slug:path;
 const brochureHas=l=>l==='ro'||businessTranslated(business,visible,l,brochureCopy,custom);
 const originalItem=item?originalItems.find(row=>row.id===canonicalItem.id):null;
 const eligible=publicLanguages.filter(l=>{
  if(originalItem){
   const version=translatedContentRow(originalItem,patches.get(originalItem.id),l).row;
   return (l==='ro'||itemTranslated(version,l))&&!itemSeoDetails(version,origin,l,baseName,now).pageNoindex;
  }
  return category?l==='ro'||categoryItems.some(i=>itemTranslated(i,l)):brochureHas(l);
 });
 const promotionFilter=category&&['filter-discount','filter-packages'].includes(parts[2]);
 const rules=item?authored.seo?.items?.[item.id]:kind==='brochure'?authored.seo?.business:null;
 const pageNoindex=!!(authored.seo?.business?.ro?.noindex||rules?.ro?.noindex||canonicalItem&&authored.seo?.items?.[canonicalItem.id]?.ro?.noindex||
  promotionFilter||itemDetails?.pageNoindex||!searchableBrochure(authored,visible,brochureCopy,origin,now));
 const policy=seoRoutePolicy({kind,origin,path,canonicalPath,locale,languages:eligible,pageNoindex,indexing});
 const {canonical}=policy;
 const pageName=clean(rendered.pageName,120);
 const name=itemDetails?.name||baseName;
 const details=itemDetails||(category?null:businessTitleAndDescription(business,brochureCopy,visible,locale,baseName));
 const title=details?.title||clean(rendered.title||pageName||baseName,180);
 const description=details?.description||clean((pageName||rendered.title||baseName)+' — '+baseName,200);
 const itemImage=itemDetails?.images[0];
 const coverImage=webImage(business.design?.coverImage,origin)||webImage(business.cover_url,origin);
 const logoImage=webImage(business.logo_url,origin);
 const card=!category&&!itemImage?businessOgCard(origin,business):null;
 const image=itemImage||card?.url||(item?logoImage||coverImage:coverImage||logoImage);
 const organization=businessSchema(business,root,baseName,origin,brochureCopy,locale);
 const page=pageSchema(category?'CollectionPage':'WebPage',canonical,title,description,locale,origin+'/#website');
 let entity=category?null:organization;
 if(item){
  const type=itemSchemaType(item);
  entity={'@type':type,'@id':entityId(origin,'item',canonicalItem.id,origin+canonicalPath),name,description,url:canonical,mainEntityOfPage:schemaRef(page['@id'])};
  if(type==='Service')entity.provider=schemaRef(organization['@id']);
  if(itemImage&&type!=='Thing')entity.image=itemDetails.images;
  if(itemDetails.price&&type!=='Thing')entity.offers=itemOffers(entity,itemDetails,canonical,organization['@id'],locale);
 }
 if(category){
  const seen=new Set(),entries=[];
  for(const i of categoryItems){
   const target=preferred(i),base=root+'/'+target.id,id=entityId(origin,'item',target.id,base);
   if(seen.has(id))continue;
   seen.add(id);
   const name=clean(rendered.categoryItemNames?.[i.id]||i['title_'+locale]||i.title_ro||(i.kind==='service'?words.service:words.product),120);
   entries.push({'@type':itemSchemaType(i),'@id':id,name,url:localeUrl(base,itemTranslated(target,locale)?locale:'ro')});
  }
  entity=schemaList(canonical,entries);
 }
 if(entity)page.mainEntity=schemaRef(entity['@id']);
 if(item||category)page.about=schemaRef(organization['@id']);
 const businessHasLocale=brochureHas(locale);
 const trail=[[SITE,localeUrl(origin+'/',locale)],[baseName,localeUrl(root,businessHasLocale?locale:'ro')]];
 const group=rendered.itemCategory;
 if(item&&clean(group?.name,120)&&brochureRouteKind('/'+slug+'/category/'+group.id)==='category'){
  const categoryLocale=locale==='ro'||visible.some(i=>i.category===item.category&&itemTranslated(i,locale))?locale:'ro';
  trail.push([clean(group.name,120),localeUrl(root+'/category/'+group.id,categoryLocale)]);
 }
 if(item||category)trail.push([item?name:pageName||clean(rendered.title,120),canonical]);
 const breadcrumbs={'@type':'BreadcrumbList','@id':canonical+'#breadcrumbs',itemListElement:trail.map(([name,url],index)=>({'@type':'ListItem',position:index+1,name,item:schemaRef(url)}))};
 page.breadcrumb=schemaRef(breadcrumbs['@id']);
 const graph=[page,organization,...(entity&&entity!==organization?[entity]:[]),breadcrumbs];
 const offerExpiresAt=promotionFilter?nextPublicOfferExpiry(categoryItems,now):itemDetails?.price?.endsAt??itemDetails?.pack?.endsAt??Infinity;
 return applyMetadataRule({...policy,pageNoindex,offerExpiresAt,title,description,image,type:'website',locale,ogLocale:localeCodes[locale],graph:{'@context':'https://schema.org','@graph':graph},
  ...(card?{imageType:'image/jpeg',imageWidth:1200,imageHeight:630,imageAlt:card.alt}:itemImage?{imageAlt:name}:{})},rules,locale);
}
export function homeSeo(origin,locale='ro',{kind='directory',path='/',restricted=false,businesses=[],pageNoindex=false,indexing=false,rules}={}){
 locale=kind==='holding'?'ro':publicLocale(locale);
 const home=copy[locale];
 const content=kind==='marketing'?marketingCopy[locale]:kind==='holding'?holdingCopy:{title:home.homeTitle,description:home.homeDescription};
 pageNoindex=pageNoindex||!!rules?.ro?.noindex;
 const policy=seoRoutePolicy({kind:restricted?'private':kind,origin,path,locale,languages:kind==='holding'?['ro']:publicLanguages,pageNoindex,indexing});
 const image=origin+'/assets/share-'+(kind==='marketing'?'business':'directory')+'-v1.jpg';
 const url=origin+path;
 const directory=kind==='directory',marketing=kind==='marketing';
 const publisherUrl=marketing&&path==='/'?'https://brosura.md/':origin+'/';
 const publisher=schemaRef(publisherUrl+'#organization');
 const siteId=url+'#website';
 const list=directory&&policy.canonical?directoryList(origin,policy.canonical,businesses):null;
 const software=marketing?{
  '@type':['SoftwareApplication','WebApplication'],'@id':url+'#app',name:SITE,url,description:content.description,inLanguage:locale,
  applicationCategory:'BusinessApplication',browserRequirements:'Requires JavaScript',publisher,
  offers:{'@type':'Offer',name:'Business',url,price:marketingPlan.monthlyPrice,priceCurrency:marketingPlan.currency,
   priceSpecification:{'@type':'UnitPriceSpecification',price:marketingPlan.monthlyPrice,priceCurrency:marketingPlan.currency,billingDuration:'P1M'}}
 }:null;
 const page=policy.canonical&&kind!=='holding'?pageSchema(directory?'CollectionPage':'WebPage',policy.canonical,content.title,content.description,locale,siteId):null;
 const main=software||list;
 if(page){
  page.publisher=publisher;
  if(main)page.mainEntity=schemaRef(main['@id']);
 }
 const graph=page?{'@context':'https://schema.org','@graph':[
  {'@type':'WebSite','@id':siteId,name:SITE,url,alternateName:'Brosura.md',inLanguage:publicLanguages,publisher},
  {'@type':'Organization',...publisher,name:SITE,url:publisherUrl,logo:publisherUrl+'assets/brand-icon-512-v1.png'},
  page,...(main?[main]:[])
 ]}:null;
 return applyMetadataRule({...policy,...content,pageNoindex,image,imageWidth:1200,imageHeight:630,type:'website',locale,ogLocale:localeCodes[locale],graph,
  imageAlt:content.imageAlt||home.imageAlt,imageType:'image/jpeg',
  ogLocaleAlternates:(directory||marketing)&&!restricted&&!pageNoindex?publicLanguages.filter(l=>l!==locale).map(l=>localeCodes[l]):[]},rules,locale);
}

export function seoHead(seo){
 if(!seo)return [];
 const meta=(name,content,property=false)=>({tag:'meta',attrs:{[property?'property':'name']:name,content}});
 return [
  ...(seo.canonical?[{tag:'link',attrs:{rel:'canonical',href:seo.canonical}}]:[]),
  ...seo.alternates.map(a=>({tag:'link',attrs:{rel:'alternate',hreflang:a.lang,href:a.url}})),
  ...(seo.pageNoindex?[meta('robots','noindex')]:[]),
  meta('description',seo.description),meta('og:type',seo.type,true),meta('og:site_name',SITE,true),meta('og:locale',seo.ogLocale,true),meta('og:title',seo.title,true),meta('og:description',seo.description,true),
  ...(seo.canonical?[meta('og:url',seo.canonical,true)]:[]),
  ...(seo.ogLocaleAlternates||[]).map(locale=>meta('og:locale:alternate',locale,true)),
  ...(seo.image?[meta('og:image',seo.image,true)]:[]),
  ...(seo.imageType?[meta('og:image:type',seo.imageType,true)]:[]),
  ...(seo.imageAlt?[meta('og:image:alt',seo.imageAlt,true)]:[]),
  ...(seo.imageWidth&&seo.imageHeight?[meta('og:image:width',seo.imageWidth,true),meta('og:image:height',seo.imageHeight,true)]:[]),
  meta('twitter:card',seo.image?'summary_large_image':'summary'),meta('twitter:title',seo.title),meta('twitter:description',seo.description),...(seo.image?[meta('twitter:image',seo.image)]:[]),
  ...(seo.imageAlt?[meta('twitter:image:alt',seo.imageAlt)]:[]),
  ...(seo.graph?[{tag:'script',attrs:{type:'application/ld+json'},json:seo.graph}]:[])
 ];
}
