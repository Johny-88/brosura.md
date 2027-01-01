const seoAdminLanguages=['ro','ru','en'];
const seoAdminCategories=['frumusete','coafura-si-frizerie','manichiura-si-pedichiura','restaurante','cafenele','stomatologie'];
const seoAdminCities=['chisinau','balti','cahul'];
const seoAdminLandings=[
 '/director/categorii','/director/localitati',
 ...seoAdminCities.map(city=>'/director/localitati/'+city),
 ...seoAdminCategories.flatMap(category=>[
  '/director/categorii/'+category,...seoAdminCities.map(city=>'/director/categorii/'+category+'/'+city)
 ])
];
const seoAdminPreview=()=>document.querySelector('meta[name="brosura-environment"]')!==null;
const seoAdminInitial=()=>({view:'platform',target:'directory',locale:'ro',business:'',query:'',offset:0,recordOffset:0,rows:null,records:null,entry:null,draft:null,inspection:null,health:null,busy:false,error:'',notice:''});
let seoAdmin=seoAdminInitial();
function resetAdminSeo(){seoAdmin=seoAdminInitial()}
async function seoAdminRpc(action,data={}){
 const result=await designApi('rpc/admin_seo','POST','',{p_action:action,p_data:data},true,'return=representation',8000);
 if(result?.unavailable===true)throw Error('SEO workflow unavailable');
 return result;
}
const seoAdminActive=()=>path()==='/admin'&&adminArea==='seo'&&adminAllowed&&!!session?.user?.id;
const seoAdminMessage=()=>ad('Operațiunea nu a reușit. Actualizează și încearcă din nou.','Действие не выполнено. Обновите страницу и повторите попытку.','The operation failed. Refresh and try again.');
async function seoAdminRun(work){
 if(!seoAdminActive()||seoAdmin.busy)return;
 const state=seoAdmin;
 state.busy=true;state.error='';state.notice='';render();
 try{await work(state)}
 catch(error){
  if(error?.code==='23505')state.error=ad('Adresa este deja folosită.','Адрес уже используется.','The address is already in use.');
  else if(error?.code==='22023')state.error=ad('Verifică adresa, starea publicării și lungimea textului.','Проверьте адрес, статус публикации и длину текста.','Check the address, publication status and text length.');
  else state.error=error?.code==='40001'?ad('Setările s-au schimbat. Actualizează înainte de a salva.','Настройки изменились. Обновите их перед сохранением.','Settings changed. Refresh before saving.'):seoAdminMessage();
 }
 finally{state.busy=false;if(seoAdmin===state&&seoAdminActive())render()}
}
const seoAdminParams=s=>({kind:s.view,target:s.target,locale:s.locale});
function seoAdminSetEntry(s,entry){
 s.entry=entry;s.draft=entry?{title:entry.title||'',description:entry.description||'',noindex:entry.noindex===true}:null;
 s.inspection=null;
}
async function seoAdminRead(s){
 seoAdminSetEntry(s,s.target?await seoAdminRpc('read',seoAdminParams(s)):null);
}
async function seoAdminList(s){
 const items=s.view==='item'&&s.business;
 s.rows=await seoAdminRpc('list',{kind:items?'item':'business',target:items?s.business:null,query:s.query,offset:s.offset});
}
async function seoAdminLoad(s){
 if(['business','item','redirects'].includes(s.view))await seoAdminList(s);
 if(['history','redirects'].includes(s.view))s.records=await seoAdminRpc(s.view,{offset:s.recordOffset});
 if(['platform','landing','business','item'].includes(s.view))await seoAdminRead(s);
}
function adminSeoReload(){return seoAdminRun(seoAdminLoad)}
function seoAdminUrl(s){
 if(!/^\/(?!\/)[a-z0-9/-]*$/.test(s.entry?.path||''))return null;
 const marketing=s.view==='platform'&&s.target==='marketing',preview=seoAdminPreview();
 const origin=marketing&&!preview?'https://business.brosura.md':location.origin;
 const path=marketing&&preview?'/business':s.entry.path;
 return new URL(path+(s.locale==='ro'?'':'?lang='+s.locale),origin);
}
const seoAdminLabel=(view)=>({
 platform:ad('Platformă','Платформа','Platform'),
 business:ad('Broșuri','Брошюры','Brochures'),
 item:ad('Produse și servicii','Товары и услуги','Products and services'),
 landing:ad('Categorii și localități','Категории и города','Categories and locations'),
 redirects:ad('Redirecționări','Перенаправления','Redirects'),
 health:ad('Sitemapuri','Карты сайта','Sitemaps'),
 history:ad('Istoric SEO','История SEO','SEO history')
})[view];
function seoAdminButton(action,label,value='',disabled=false){
 return '<button type="button" class="btn secondary" data-seo-action="'+action+'" data-seo-value="'+esc(value)+'" '+(disabled?'disabled':'')+'>'+esc(label)+'</button>';
}
function seoAdminOptions(rows,selected){
 return rows.map(([value,label])=>'<option value="'+esc(value)+'" '+(value===selected?'selected':'')+'>'+esc(label)+'</option>').join('');
}
function seoAdminPages(which,offset,total,busy){
 return '<div class="admin-seo-actions">'+
 seoAdminButton(which+'-previous',ad('Înapoi','Назад','Previous'),'',busy||offset===0)+
 seoAdminButton(which+'-next',ad('Mai departe','Далее','Next'),'',busy||total<=20)+'</div>';
}
function seoAdminSearch(s){
 const items=s.view==='item'&&s.business;
 const label=items?ad('Caută un produs sau serviciu','Поиск товара или услуги','Find a product or service'):ad('Caută o afacere','Поиск компании','Find a business');
 const rows=(s.rows||[]).slice(0,20).map(row=>{
  const active=row.published&&!row.moderation_hidden&&(!row.access_status||row.access_status==='active');
  const detail=row.city||row.kind||'';
  return '<li>'+seoAdminButton(items?'item':'business',row.name||row.slug,row.id,s.busy)+
   '<small>'+esc([detail,active?'':ad('Indisponibil public','Не опубликовано','Unavailable publicly')].filter(Boolean).join(' · '))+'</small></li>';
 });
 return (items?seoAdminButton('choose-business',ad('Schimbă afacerea','Сменить компанию','Change business'),'',s.busy):'')+
  '<form id="admin-seo-search" class="admin-seo-actions"><label>'+esc(label)+'<input name="query" type="search" maxlength="80" value="'+esc(s.query)+'"></label>'+
  '<button class="btn secondary" '+(s.busy?'disabled':'')+'>'+ad('Caută','Поиск','Search')+'</button></form>'+
  (rows.length?'<ul class="admin-seo-results">'+rows.join('')+'</ul>':s.rows?adminEmpty():'')+
  seoAdminPages('list',s.offset,s.rows?.length||0,s.busy);
}
function seoAdminValidImage(src){
 try{
  const url=new URL(src);
  const trusted=[location.origin,'https://brosura.md','https://business.brosura.md'];
  return trusted.includes(url.origin)&&url.protocol==='https:'&&!url.hash&&
   (/^\/assets\/[a-zA-Z0-9._-]+\.(?:jpg|png|webp|gif)$/.test(url.pathname)||['/api/media','/api/business-og'].includes(url.pathname))?url.href:null;
 }catch{return null}
}
function seoAdminPreviews(s){
 const current=s.inspection,heading=s.draft?.title||current?.title,description=s.draft?.description||current?.description;
 if(!current&&!heading&&!description)return '<p class="muted">'+ad('Verifică pagina pentru a vedea valorile automate.','Проверьте страницу, чтобы увидеть автоматические значения.','Inspect the page to see its automatic metadata.')+'</p>';
 const image=seoAdminValidImage(current?.image);
 const missing=current?.status===200?[!current.title&&'title',!current.description&&'description',!current.canonical&&'canonical',!current.image&&'og:image'].filter(Boolean):[];
 return (current?'<p role="status">HTTP '+current.status+(current.robots?' · '+esc(current.robots):'')+
   (missing.length?' · '+ad('Lipsesc','Отсутствуют','Missing')+' '+esc(missing.join(', ')):'')+
   (current.imageState==='broken'?' · '+ad('Imagine indisponibilă','Изображение недоступно','Image unavailable'):'')+
   (current.imageState==='unverified'?' · '+ad('Imagine neverificată','Изображение не проверено','Image unverified'):'')+'</p>':'')+
  '<div class="admin-seo-previews"><section><h3>'+ad('Previzualizare Google','Предпросмотр Google','Google search preview')+'</h3><small>'+esc(current?.canonical||seoAdminUrl(s)?.href||'')+'</small>'+
  '<strong class="admin-seo-search-title" data-seo-preview-text="searchTitle">'+esc(heading||'—')+'</strong><p data-seo-preview-text="searchDescription">'+esc(description||'')+'</p>'+
  '<small>'+ad('Google își poate alege propriul titlu și fragment.','Google может выбрать другой заголовок и фрагмент.','Google may choose its own title and snippet.')+'</small></section>'+
  '<section><h3>'+ad('Previzualizare distribuire','Предпросмотр публикации','Social sharing preview')+'</h3>'+
  (image&&current.imageState!=='broken'?'<img src="'+esc(image)+'" alt="" width="1200" height="630" loading="lazy">':'')+
  '<strong data-seo-preview-text="socialTitle">'+esc(s.draft?.title||current?.socialTitle||heading||'—')+'</strong><p data-seo-preview-text="socialDescription">'+esc(s.draft?.description||current?.socialDescription||description||'')+'</p></section></div>';
}
function seoAdminEditor(s){
 if(!s.entry||!s.draft)return '';
 const d=s.draft,u=seoAdminUrl(s);
 return '<form id="admin-seo-editor" class="admin-seo-editor">'+(u?'<p><a href="'+esc(u.href)+'" target="_blank" rel="noopener noreferrer">'+esc(u.href)+'</a></p>':'')+
  (s.view!=='landing'?'<label>'+ad('Limbă','Язык','Language')+'<select data-seo-select="locale" '+(s.busy?'disabled':'')+'>'+
   seoAdminOptions(seoAdminLanguages.map(l=>[l,l.toUpperCase()]),s.locale)+'</select></label>':'')+
  '<label>'+ad('Titlu SEO','Заголовок SEO','SEO title')+'<input name="title" maxlength="90" value="'+esc(d.title)+'"></label>'+
  '<label>'+ad('Descriere SEO','Описание SEO','SEO description')+'<textarea name="description" maxlength="220" rows="3">'+esc(d.description)+'</textarea></label>'+
  (s.locale==='ro'?'<label class="admin-seo-check"><input name="noindex" type="checkbox" '+(d.noindex?'checked':'')+'>'+
   ad('Exclude pagina din indexare în toate limbile','Исключить страницу из индекса на всех языках','Exclude the page from indexing in all languages')+'</label>':'')+
  '<small>'+ad('Câmpurile goale folosesc valorile automate.','Пустые поля используют автоматические значения.','Blank fields use automatic metadata.')+'</small>'+
  '<div class="admin-seo-actions"><button class="btn" '+(s.busy?'disabled':'')+'>'+ad('Salvează','Сохранить','Save')+'</button>'+
   seoAdminButton('reset',ad('Revino la automat','Сбросить к автоматическим','Reset to automatic'),'',s.busy)+
   seoAdminButton('inspect',ad('Verifică pagina','Проверить страницу','Inspect page'),'',s.busy)+
   (s.view==='business'&&s.locale==='ro'?seoAdminButton('regenerate',ad('Regenerează imaginea','Обновить изображение','Regenerate social image'),'',s.busy):'')+
  '</div></form><div id="admin-seo-previews">'+seoAdminPreviews(s)+'</div>';
}
function seoAdminRedirects(s){
 const selected=s.rows?.find(row=>row.id===s.business);
 const rows=(s.records||[]).slice(0,20);
 return '<p>'+ad('Redirecționează o adresă liberă către o broșură publicată.','Перенаправьте свободный адрес на опубликованную брошюру.','Redirect an unused address to a published brochure.')+'</p>'+seoAdminSearch(s)+
  (selected?'<form id="admin-seo-redirect" class="admin-seo-actions"><label>'+ad('Adresă veche','Старый адрес','Old address')+'<input name="source" required maxlength="64" placeholder="/adresă-veche"></label><p>→ /'+esc(selected.slug)+'</p><button class="btn" '+(s.busy?'disabled':'')+'>'+ad('Adaugă','Добавить','Add')+'</button></form>':'')+
  (rows.length?'<ul class="admin-seo-results">'+rows.map(row=>'<li><span>/'+esc(row.source)+' → /'+esc(row.destination)+
   (row.active?'':' · '+ad('Inactivă','Неактивно','Inactive'))+'</span>'+
   seoAdminButton('redirect-remove',ad('Elimină','Удалить','Remove'),row.source,s.busy)+'</li>').join('')+'</ul>':'')+
  seoAdminPages('records',s.recordOffset,s.records?.length||0,s.busy);
}
function seoAdminHistory(s){
 const headers=[ad('Dată','Дата','Date'),ad('Administrator','Администратор','Administrator'),ad('Țintă','Цель','Target'),ad('Acțiune','Действие','Action')];
 const actionLabel={
  save:ad('Salvat','Сохранено','Saved'),reset:ad('Resetat','Сброшено','Reset'),
  regenerate:ad('Imagine regenerată','Изображение обновлено','Image regenerated'),
  redirect_add:ad('Redirecționare adăugată','Перенаправление добавлено','Redirect added'),
  redirect_remove:ad('Redirecționare eliminată','Перенаправление удалено','Redirect removed')
 };
 return adminTable(headers,(s.records||[]).slice(0,20).map(row=>[
  adminDate(row.created_at),row.actor||'—',row.target+(row.locale?' · '+row.locale.toUpperCase():''),
  (actionLabel[row.action]||row.action)+(row.eligibility_before===row.eligibility_after?'':row.eligibility_after?
   ' · '+ad('Exclus','Исключено','Excluded'):' · '+ad('Eligibilitate automată','Автоматическая оценка','Automatic eligibility'))
 ]))+seoAdminPages('records',s.recordOffset,s.records?.length||0,s.busy);
}
function seoAdminHealth(s){
 return seoAdminButton('health',ad('Verifică sitemapurile','Проверить карты сайта','Check sitemaps'),'',s.busy)+
  (s.health?'<p>'+esc(adminDate(s.health.time))+'</p>'+adminTable(['URL','HTTP',ad('Intrări','Записи','Entries')],s.health.rows.map(row=>[row.url,row.status,row.count??'—'])):'');
}
function adminSeoPanel(){
 const s=seoAdmin;
 if(!s.busy&&!s.error&&!s.entry&&!s.rows&&!s.records&&s.view!=='health')queueMicrotask(()=>void adminSeoReload());
 const locales=[['directory',ad('Directorul Broșura.md','Каталог Broșura.md','Broșura.md directory')],['marketing',ad('Pagina pentru afaceri','Страница для бизнеса','Business landing page')]];
 const navigation='<nav class="admin-seo-actions" aria-label="SEO">'+['platform','business','item','landing','redirects','health','history'].map(view=>
  '<button type="button" class="btn secondary" data-seo-action="view" data-seo-value="'+view+'" aria-pressed="'+(s.view===view)+'" '+(s.busy?'disabled':'')+'>'+esc(seoAdminLabel(view))+'</button>').join('')+'</nav>';
 let body='';
 if(s.view==='redirects')body=seoAdminRedirects(s);
 else if(s.view==='history')body=seoAdminHistory(s);
 else if(s.view==='health')body=seoAdminHealth(s);
 else{
  if(['business','item'].includes(s.view))body=seoAdminSearch(s);
  else body='<label>'+ad('Pagină','Страница','Page')+'<select data-seo-select="target" '+(s.busy?'disabled':'')+'>'+
   seoAdminOptions(s.view==='platform'?locales:seoAdminLandings.map(p=>[p,p]),s.target)+'</select></label>';
  body+=seoAdminEditor(s);
 }
 return adminSection(seoAdminLabel(s.view),'<div class="admin-seo">'+navigation+
  (s.busy?'<p role="status">'+ad('Se încarcă…','Загрузка…','Loading…')+'</p>':'')+
  (s.error?'<p role="alert">'+esc(s.error)+'</p>':'')+(s.notice?'<p role="status">'+esc(s.notice)+'</p>':'')+body+'</div>');
}
async function seoAdminFetch(url,resource){
 const remote=url.origin!==location.origin;
 if(remote&&url.origin!=='https://business.brosura.md')throw Error('Invalid public page host');
 const destination=remote?'/api/seo-inspect?resource='+encodeURIComponent(resource)+'&lang='+encodeURIComponent(url.searchParams.get('lang')||'ro'):url.href;
 const response=await fetch(destination,{cache:'no-store',redirect:'manual',credentials:'same-origin',signal:AbortSignal.timeout(12000),
  ...(remote?{headers:{Authorization:'Bearer '+session.access_token}}:{})});
 if(remote){
  if(!response.ok)throw Error('Inspection unavailable');
  return response.json();
 }
 return {status:response.status,body:await response.text()};
}
async function seoAdminInspect(s){
 const url=seoAdminUrl(s);
 const {status,body}=await seoAdminFetch(url,'page');
 const doc=new DOMParser().parseFromString(body,'text/html');
 const meta=(key,attribute='name')=>doc.head.querySelector('meta['+attribute+'="'+key+'"]')?.content||'';
 const current={status,title:doc.title,description:meta('description'),canonical:doc.head.querySelector('link[rel=canonical]')?.getAttribute('href'),
  image:meta('og:image','property'),socialTitle:meta('og:title','property'),socialDescription:meta('og:description','property'),robots:meta('robots')};
 const image=seoAdminValidImage(current.image);
 if(image){
  if(new URL(image).origin===location.origin&&new URL(image).pathname!=='/api/business-og'){
   try{
    const r=await fetch(image,{method:'HEAD',cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(4500)});
    current.imageState=r.ok&&r.headers.get('content-type')?.startsWith('image/')?'healthy':'broken';
   }catch{current.imageState='unverified'}
  }else{
   current.imageState=await new Promise(resolve=>{
    const probe=new Image();
    const finish=result=>{clearTimeout(timeout);probe.onload=null;probe.onerror=null;resolve(result)};
    const timeout=setTimeout(()=>finish('unverified'),4500);
    probe.onload=()=>finish('healthy');probe.onerror=()=>finish('broken');probe.src=image;
   });
  }
 }else if(current.image)current.imageState='unverified';
 s.inspection=current;
}
async function seoAdminCheckSitemaps(s){
 const base=location.origin,marketing=seoAdminPreview()?base:'https://business.brosura.md';
 const checks=[
  [base+'/sitemap.xml','index'],[base+'/sitemap-home.xml','home'],[base+'/sitemap-directories.xml','directories'],
  [marketing+(seoAdminPreview()?'/sitemap-marketing.xml':'/sitemap.xml'),'index']
 ];
 if(marketing!==base)checks.push([marketing+'/sitemap-home.xml','home']);
 async function check(href,kind){
  try{
   const {status,body}=await seoAdminFetch(new URL(href),kind);
   const doc=status===200?new DOMParser().parseFromString(body,'application/xml'):null;
   const root=doc?.documentElement?.localName;
   const nodes=root==='urlset'?doc.getElementsByTagName('url'):root==='sitemapindex'?doc.getElementsByTagName('sitemap'):null;
   const child=root==='sitemapindex'?[...doc.getElementsByTagName('loc')].map(node=>node.textContent).find(loc=>
    loc.startsWith(base+'/sitemap-catalogue-')&&/^\/sitemap-catalogue-[a-f0-9]{2}-[1-9]\d*\.xml$/.test(new URL(loc).pathname)):null;
   return {url:href,status,count:nodes?.length,child};
  }catch{return {url:href,status:ad('Eroare','Ошибка','Error')}}
 }
 const rows=await Promise.all(checks.map(([href,kind])=>check(href,kind)));
 if(rows[0]?.child)rows.push(await check(rows[0].child,'catalogue'));
 s.health={time:new Date().toISOString(),rows};
}

document.addEventListener('submit',event=>{
 const form=event.target;
 if(!seoAdminActive()||!['admin-seo-search','admin-seo-editor','admin-seo-redirect'].includes(form.id))return;
 event.preventDefault();
 const payload=new FormData(form);
 void seoAdminRun(async s=>{
  if(form.id==='admin-seo-search'){
   s.query=String(payload.get('query')||'').trim();s.offset=0;await seoAdminList(s);
  }else if(form.id==='admin-seo-editor'){
   const draft={title:String(payload.get('title')||''),description:String(payload.get('description')||''),noindex:payload.has('noindex')};
   seoAdminSetEntry(s,await seoAdminRpc('save',{...seoAdminParams(s),...draft,revision:s.entry.revision}));
   s.notice=ad('Setările SEO au fost salvate.','Настройки SEO сохранены.','SEO settings saved.');
  }else{
   const source=String(payload.get('source')||'').trim().replace(/^\//,'');
   await seoAdminRpc('redirect_add',{source,target:s.business});
   s.records=await seoAdminRpc('redirects',{offset:s.recordOffset});
   s.notice=ad('Redirecționarea a fost adăugată.','Перенаправление добавлено.','Redirect added.');
  }
 });
});
document.addEventListener('change',event=>{
 const choice=event.target.dataset.seoSelect;
 if(!choice||!seoAdminActive())return;
 const value=event.target.value;
 void seoAdminRun(async s=>{
  if(choice==='target')s.target=value;
  if(choice==='locale')s.locale=value;
  await seoAdminRead(s);
 });
});
document.addEventListener('input',event=>{
 if(!seoAdminActive()||!event.target.closest('#admin-seo-editor')||!seoAdmin.draft)return;
 const {name,value,checked}=event.target;
 if(name==='title'||name==='description')seoAdmin.draft[name]=value;
 if(name==='noindex')seoAdmin.draft.noindex=checked;
 const previews=document.getElementById('admin-seo-previews'),searchTitle=previews?.querySelector('[data-seo-preview-text="searchTitle"]');
 if(!previews)return;
 if(!searchTitle){previews.innerHTML=seoAdminPreviews(seoAdmin);return}
 const {draft,inspection}=seoAdmin;
 searchTitle.textContent=draft.title||inspection?.title||'—';
 previews.querySelector('[data-seo-preview-text="searchDescription"]').textContent=draft.description||inspection?.description||'';
 previews.querySelector('[data-seo-preview-text="socialTitle"]').textContent=draft.title||inspection?.socialTitle||inspection?.title||'—';
 previews.querySelector('[data-seo-preview-text="socialDescription"]').textContent=draft.description||inspection?.socialDescription||inspection?.description||'';
});
document.addEventListener('click',event=>{
 const button=event.target.closest('[data-seo-action]');
 if(!button||!seoAdminActive())return;
 const {seoAction:action,seoValue:value}=button.dataset;
 void seoAdminRun(async s=>{
  switch(action){
   case 'view':
    Object.assign(s,seoAdminInitial(),{view:value,busy:true,target:value==='platform'?'directory':value==='landing'?seoAdminLandings[0]:''});
    await seoAdminLoad(s);break;
   case 'business':
    s.business=value;
    if(s.view==='business'){s.target=value;await seoAdminRead(s)}
    if(s.view==='item'){s.target='';s.offset=0;s.query='';seoAdminSetEntry(s,null);await seoAdminList(s)}
    break;
   case 'choose-business':
    s.business='';s.target='';s.offset=0;s.query='';seoAdminSetEntry(s,null);await seoAdminList(s);break;
   case 'item':
    s.target=value;await seoAdminRead(s);break;
   case 'list-next':
   case 'list-previous':
    s.offset+=action.endsWith('next')?20:-20;await seoAdminList(s);break;
   case 'records-next':
   case 'records-previous':
    s.recordOffset+=action.endsWith('next')?20:-20;
    s.records=await seoAdminRpc(s.view,{offset:s.recordOffset});break;
   case 'reset':
   case 'regenerate':
    seoAdminSetEntry(s,await seoAdminRpc(action,{...seoAdminParams(s),revision:s.entry.revision}));
    s.notice=action==='reset'?ad('Valorile automate au fost restabilite.','Автоматические значения восстановлены.','Automatic metadata restored.'):
     ad('Imaginea va fi regenerată la următoarea accesare.','Изображение будет создано при следующем запросе.','The image will be regenerated on its next request.');
    if(action==='regenerate')await seoAdminInspect(s);
    break;
   case 'inspect':
    await seoAdminInspect(s);break;
   case 'health':
    await seoAdminCheckSitemaps(s);break;
   case 'redirect-remove':{
    const row=s.records.find(item=>item.source===value);
    if(row)await seoAdminRpc(action.replace('-','_'),{source:row.source,revision:row.revision});
    s.records=await seoAdminRpc('redirects',{offset:s.recordOffset});break;
   }
  }
 });
});
