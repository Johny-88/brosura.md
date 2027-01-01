import {applyMetadataRule,brochureRouteKind,homeSeo,publicBusinessText,searchableBusinessName,seoRoutePolicy} from './public-seo-core.mjs';

const scope='/director';
const listingPageSize=48;
const roots={category:scope+'/categorii',city:scope+'/localitati'};
const categories=[
 {key:'beauty',slug:'frumusete',name:'Saloane de frumusețe',aliases:['saloane-de-frumusete','beauty'],
  copy:'Consultă serviciile de înfrumusețare, fotografiile și tarifele publicate de saloane.'},
 {key:'hair',slug:'coafura-si-frizerie',name:'Coafură și frizerie',aliases:['coafura','frizerii','barbershop','hair'],
  copy:'Compară tunsorile, serviciile de coafură și tarifele afișate în broșurile saloanelor.'},
 {key:'nails',slug:'manichiura-si-pedichiura',name:'Manichiură și pedichiură',aliases:['manichiura','pedichiura','nails'],
  copy:'Vezi tipurile de manichiură și pedichiură, lucrările fotografiate și prețurile publicate.'},
 {key:'restaurants',slug:'restaurante',name:'Restaurante',aliases:['restaurants'],
  copy:'Descoperă ce servesc restaurantele și deschide broșurile lor pentru meniu și detalii.'},
 {key:'cafes',slug:'cafenele',name:'Cafenele și ceainării',aliases:['cafenele-si-ceainarii','cafes','cafenea'],
  copy:'Vezi ce găsești în cafenele și ceainării, de la băuturi la deserturi și oferte.'},
 {key:'dental',slug:'stomatologie',name:'Clinici stomatologice',aliases:['clinici-stomatologice','dentisti','dental'],
  copy:'Consultă serviciile pe care cabinetele și clinicile le prezintă în broșurile lor.'}
];
const cities=[
 {slug:'chisinau',name:'Chișinău',aliases:['Chişinău','Chisinau','Kishinev','Кишинёв','Кишинев','mun. Chișinău','Mun. Chişinău','municipiul Chișinău','Chișinău, Moldova']},
 {slug:'balti',name:'Bălți',aliases:['Bălţi','Balti','Бельцы','mun. Bălți','municipiul Bălți','Bălți, Moldova']},
 {slug:'cahul',name:'Cahul',aliases:['Кагул','mun. Cahul','municipiul Cahul','Cahul, Moldova']}
];
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const slugify=value=>typeof value==='string'?value.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-|-$/g,''):'';
const tidy=(value,max)=>typeof value==='string'?Array.from(value.trim().replace(/\s+/g,' ')).slice(0,max).join(''):'';
const formatPath=(kind,category,city)=>roots[kind]+(category?'/'+category.slug:'')+(city?'/'+city.slug:'');
const categoryByKey=new Map(categories.map(category=>[category.key,category]));
const categoryAliases=new Map(categories.flatMap(category=>[category.slug,...category.aliases].map(alias=>[slugify(alias),category])));
const cityAliases=new Map(cities.flatMap(city=>[city.slug,city.name,...city.aliases].map(alias=>[slugify(alias),city])));
export const directoryQueryFilters={categoryKeys:[...categoryByKey.keys()],cityNames:[...new Set(cities.flatMap(city=>[city.name,...city.aliases]))]};
export const directoryRoots=roots;
export const directoryCityKey=city=>cityAliases.get(slugify(city))?.slug||slugify(city);

export function directoryRoute(path){
 if(typeof path!=='string'||path.length>250)return null;
 const parts=path.replace(/\/$/,'').split('/');
 if(parts[0]!==''||parts[1]!=='director'||parts.length<3||parts.length>5)return null;
 const kind=parts[2]==='categorii'?'category':parts[2]==='localitati'?'city':null;
 if(!kind||kind==='city'&&parts.length>4)return null;
 let keys;
 try{keys=parts.slice(3).map(part=>slugify(decodeURIComponent(part)));}catch{return null}
 if(keys.some(key=>!key))return null;
 const category=kind==='category'&&keys.length?categoryAliases.get(keys[0]):null;
 const city=kind==='city'&&keys.length?cityAliases.get(keys[0]):kind==='category'&&keys.length===2?cityAliases.get(keys[1]):null;
 if(kind==='category'&&keys.length&&!category||kind==='city'&&keys.length&&!city||keys.length===2&&!city)return null;
 return {kind,category,city,path:formatPath(kind,category,city)};
}

export function directoryPageNumber(query,params){
 const values=params.getAll('page');
 if(values.length>1)return null;
 const value=query??values[0];
 return value===undefined?1:typeof value==='string'&&/^[1-9][0-9]{0,4}$/.test(value)?Number(value):null;
}

export const directoryPagePath=(base,page)=>base+(page>1?'?page='+page:'');

export function directoryPagination(base,page,more){
 return {previous:page>1?directoryPagePath(base,page-1):null,next:more&&page<99999?directoryPagePath(base,page+1):null};
}

function descriptionFor(row){
 for(const source of [row.about_ro,row.description_ro,row.headline_ro]){
  const value=publicBusinessText(source,180);
  const words=slugify(value).split('-');
  if(value.length>=42&&new Set(words).size>=6&&!/(?:lorem\s+ipsum|descriere de test|https?:\/\/|<[^>]*>)/i.test(value)&&slugify(row.name)!==slugify(value))return value;
 }
 return '';
}
export function directoryListings(rows){
 const seenSlugs=new Set(),seenBrands=new Set(),listings=[];
 for(const row of rows){
  if(!row||row.published!==true||row.access_status!=='active'||!uuid.test(row.id||''))continue;
  const slug=row.custom_slug||row.slug,path='/'+slug,name=searchableBusinessName(row.name);
  const category=categoryByKey.get(row.category_key),city=cityAliases.get(slugify(row.city));
  if(!slug||brochureRouteKind(path)!=='brochure'||!name||(!category&&!city))continue;
  const brand=slugify(name)+'@'+(city?.slug||slugify(row.city));
  if(seenSlugs.has(path)||seenBrands.has(brand))continue;
  seenSlugs.add(path);seenBrands.add(brand);
  listings.push({id:row.id,path,name,category,city,cityName:city?.name||tidy(row.city,70),description:descriptionFor(row)});
 }
 return listings;
}

function qualify(rows){
 return rows.length>=3&&new Set(rows.filter(row=>row.description).map(row=>slugify(row.description))).size>=2;
}

export function directoryCatalogue(rows){
 const listings=directoryListings(rows),groups=new Map();
 const byCategory=new Map(categories.map(category=>[category.slug,listings.filter(row=>row.category===category)]));
 const byCity=new Map(cities.map(city=>[city.slug,listings.filter(row=>row.city===city)]));
 for(const category of categories){
  const categoryRows=byCategory.get(category.slug);
  if(qualify(categoryRows))groups.set(formatPath('category',category),categoryRows);
  for(const city of cities){
   const cityRows=byCity.get(city.slug),matching=categoryRows.filter(row=>row.city===city);
   if(qualify(matching)&&matching.length<categoryRows.length&&matching.length<cityRows.length){
    groups.set(formatPath('category',category,city),matching);
   }
  }
 }
 for(const city of cities){
  const candidates=byCity.get(city.slug);
  if(qualify(candidates))groups.set(formatPath('city',null,city),candidates);
 }
 const rootsEligible={category:categories.some(category=>groups.has(formatPath('category',category))),city:cities.some(city=>groups.has(formatPath('city',null,city)))};
 return {groups,rootsEligible,paths:[...Object.keys(roots).filter(kind=>rootsEligible[kind]).map(kind=>roots[kind]),...groups.keys()]};
}

export function directoryPageModel(route,catalogue,page=1){
 const {path,category,city,kind}=route;
 const isHub=!category&&!city;
 const listings=catalogue.groups.get(path)||[],offset=(page-1)*listingPageSize;
 const rows=listings.slice(offset,offset+listingPageSize);
 if(!rows.length&&(!isHub||page>1))return null;
 const name=category?category.name+(city?' în '+city.name:' în Moldova'):
  city?'Afaceri și servicii în '+city.name:kind==='category'?'Categorii de afaceri în Moldova':'Afaceri locale după oraș';
 const heading=name+(page>1?' · Pagina '+page:'');
 const description=category?(city?category.name+' în '+city.name+'. ':'')+category.copy:
  city?'Descoperă afacerile din '+city.name+'. Deschide broșurile pentru servicii, produse, tarife publicate și date de contact.':
  kind==='category'?'Explorează categoriile cu broșuri publicate. Găsește afaceri locale și consultă serviciile, produsele și ofertele disponibile.':
  'Alege un oraș din Moldova pentru a descoperi afacerile locale și broșurile lor cu servicii, produse și oferte.';
 const related=[];
 const link=(target,label)=>{if(catalogue.groups.has(target)&&target!==path)related.push({path:target,label});};
 if(kind==='category'&&isHub)for(const term of categories)link(formatPath('category',term),term.name);
 if(kind==='city'&&isHub)for(const term of cities)link(formatPath('city',null,term),term.name);
 if(category&&!city)for(const term of cities)link(formatPath('category',category,term),category.name+' în '+term.name);
 if(city&&!category)for(const term of categories)link(formatPath('category',term,city),term.name+' în '+city.name);
 if(category&&city){link(formatPath('category',category),category.name+' în Moldova');link(formatPath('city',null,city),'Toate afacerile din '+city.name);}
 const breadcrumbs=[{path:'/',label:'Broșura.md'}];
 if(!isHub)breadcrumbs.push({path:roots[kind],label:kind==='category'?'Categorii':'Localități'});
 if(category&&city)breadcrumbs.push({path:formatPath('category',category),label:category.name});
 const pagePath=directoryPagePath(path,page);
 if(page>1)breadcrumbs.push({path,label:name});
 breadcrumbs.push({path:pagePath,label:page>1?'Pagina '+page:heading});
 return {...route,path:pagePath,heading,description,eligible:isHub?catalogue.rootsEligible[kind]:true,rows,related,breadcrumbs,
  pagination:directoryPagination(path,page,offset+rows.length<listings.length)};
}

export function directoryLandingSeo(origin,model,indexing,queryVariant=false,rules){
 const pageNoindex=!model.eligible||queryVariant||!!rules?.ro?.noindex;
 const policy=seoRoutePolicy({kind:'directory-landing',origin,path:model.path,canonicalPath:model.canonicalPath??model.path,pageNoindex,indexing});
 const url=policy.canonical,title=model.heading+' | Broșura.md',description=model.description;
 const platform=homeSeo(origin);
 const breadcrumbs={'@type':'BreadcrumbList','@id':url+'#breadcrumbs',itemListElement:model.breadcrumbs.map(({path,label},i)=>({
  '@type':'ListItem',position:i+1,name:label,item:{'@id':origin+path}
 }))};
 const page={'@type':'CollectionPage','@id':url+'#page',url,name:model.heading,description,inLanguage:'ro',isPartOf:{'@id':origin+'/#website'},breadcrumb:{'@id':breadcrumbs['@id']}};
 const entries=model.rows.length?model.rows.map(row=>({url:origin+row.path,name:row.name,id:origin+'/#business-'+row.id})):model.related.map(link=>({url:origin+link.path,name:link.label,id:origin+link.path+'#page'}));
 const list={'@type':'ItemList','@id':url+'#list',itemListElement:entries.map(({url,name,id},i)=>({
  '@type':'ListItem',position:i+1,url,name,item:{'@id':id,url,name}
 }))};
 const graph={'@context':'https://schema.org','@graph':[page,breadcrumbs,...(entries.length?[list]:[])]};
 if(entries.length)page.mainEntity={'@id':list['@id']};
 return applyMetadataRule({...platform,...policy,alternates:[],ogLocaleAlternates:[],graph,title,description,pageNoindex},rules,'ro');
}
