const businessTabKeys=['overview','details','images','products','sections','social','design','translations','audience','campaigns'];let businessTab=businessTabKeys.includes(sessionStorage.getItem('brosura-business-tab'))?sessionStorage.getItem('brosura-business-tab'):'details',editingItem=null,businessMessage='',businessBusy=false;
const bizTabs=[['details',()=>tr('Profil și contacte','Профиль и контакты','Profile & contacts')],['images',()=>tr('Imagini și logo','Фото и логотип','Images & logo')],['products',()=>tr('Catalog','Каталог','Catalogue')],['sections',()=>tr('Editare secțiuni','Разделы','Edit sections')],['social',()=>tr('Rețele sociale','Соцсети','Social links')],['design',()=>tr('Design','Дизайн','Design')],['audience',()=>tr('Audiență','Аудитория','Audience')],['campaigns',()=>tr('Campanii SMS','SMS-кампании','SMS campaigns')]];
function workspaceFieldHint(name,type){if(name==='name')return tr('Numele afacerii tale','Название вашей компании','Your business name');if(name==='city')return tr('Localitatea afacerii','Город компании','Business location');if(name.startsWith('title_'))return tr('Denumirea produsului sau serviciului','Название товара или услуги','Product or service name');if(name==='email')return 'contact@example.com';if(name==='price')return '0.00';if(type==='url')return 'https://';if(type==='tel')return '+373';return ''}
const field=(label,name,value='',type='text',attr='')=>'<label class="field">'+esc(label)+'<input type="'+type+'" name="'+name+'" value="'+esc(String(value??''))+'" '+(workspaceFieldHint(name,type)&&!attr.includes('placeholder=')?'placeholder="'+esc(workspaceFieldHint(name,type))+'" ':'')+attr+'></label>';
const area=(label,name,value='')=>'<label class="field">'+esc(label)+'<textarea name="'+name+'" rows="4" maxlength="5000" placeholder="'+esc(name.startsWith('about_')?tr('Povestește clienților despre afacerea ta…','Расскажите клиентам о своей компании…','Tell customers about your business…'):tr('Adaugă o descriere…','Добавьте описание…','Add a description…'))+'">'+esc(String(value??''))+'</textarea></label>';
const saveCaption=()=>tr('Salvează','Сохранить','Save');
function translatedFields(label,key,values,multiline=false){return multiline?area(label,key+'_'+lang,values?.[lang]||''):field(label,key+'_'+lang,values?.[lang]||'','text','maxlength="200"')}
function readTranslated(f,k,previous={}){return {ro:previous.ro||'',ru:previous.ru||'',en:previous.en||'',[lang]:String(f.get(k+'_'+lang)||'').trim()}}
const contentText=o=>[o?.[lang],o?.ro,o?.ru,o?.en].find(v=>typeof v==='string'&&v.trim())||'';
function bizButton(tab,label){return '<button type="button" class="btn secondary" data-action="biz-tab" data-key="'+tab+'">'+label+'</button>'}
function saveNotice(){return '<p class="biz-save-note">'+tr('Modificările se salvează în schiță. Apasă Publică pentru a le afișa vizitatorilor.','Изменения сохраняются в черновике. Нажмите «Опубликовать», чтобы показать их посетителям.','Changes are saved as a draft. Press Publish to make them visible to visitors.')+'</p>'}
function messagingNumbers(c,kind){const key=kind==='whatsapp'?'whatsappNumbers':'viberNumbers';if(Array.isArray(c?.[key]))return [...new Set(c[key].map(normalizePhone).filter(Boolean))];const values=Array.isArray(c?.[kind])?c[kind]:splitPhones(c?.[kind]);return [...new Set(values.map(normalizePhone).filter(Boolean))]}
function messagingPhoneRow(kind,value=''){const label=kind==='whatsapp'?'WhatsApp':'Viber';return '<div class="biz-phone-row"><input name="'+kind+'_numbers" type="tel" inputmode="tel" autocomplete="tel" aria-label="'+label+' '+tr('număr','номер','number')+'" placeholder="079123456" value="'+esc(displayPhone(value))+'"><button type="button" class="iconbtn" data-action="biz-phone-remove" aria-label="'+tr('Elimină numărul','Удалить номер','Remove number')+'">×</button></div>'}
function messagingPhoneField(c,kind){const label=kind==='whatsapp'?'WhatsApp':'Viber',numbers=messagingNumbers(c,kind);return '<div class="field biz-phone-field messaging-phone-field"><span>'+label+'</span><div class="messaging-phone-list" id="biz-'+kind+'-list">'+(numbers.length?numbers:['']).map(p=>messagingPhoneRow(kind,p)).join('')+'</div><button type="button" class="btn secondary" data-action="biz-messaging-add" data-key="'+kind+'">+ '+tr('Adaugă număr','Добавить номер','Add number')+'</button></div>'}
function phoneRow(value=''){return '<div class="biz-phone-row"><input name="phones" type="tel" inputmode="tel" autocomplete="tel" aria-label="'+tr('Număr de telefon','Номер телефона','Phone number')+'" value="'+esc(displayPhone(value))+'"><button type="button" class="iconbtn" data-action="biz-phone-remove" aria-label="'+tr('Elimină numărul','Удалить номер','Remove number')+'">×</button></div>'}
function businessImagesPanel(b){return '<section class="sheet biz-panel business-images-panel"><h2>'+tr('Imagini și logo','Фото и логотип','Images & logo')+'</h2><p>'+tr('Personalizează coperta și profilul afacerii. Imaginile sunt păstrate când schimbi șablonul.','Настройте обложку и профиль компании. Изображения сохраняются при смене шаблона.','Personalise your cover and business profile. Images are retained when switching templates.')+'</p><div class="business-cover-heading" style="display:flex;align-items:center;gap:8px;min-width:0;margin:18px 0 10px"><h3 style="margin:0;flex:none">'+tr('Copertă','Обложка','Cover')+'</h3>'+coverHelpButton()+'</div><div class="business-image-grid">'+imageUploadField('coverImage',tr('Imaginea copertei','Изображение обложки','Cover image'))+'</div><h3>'+tr('Profilul din broșură','Профиль в брошюре','Brochure profile')+'</h3><div class="business-image-grid">'+imageUploadField('logo',tr('Logo sau fotografie de profil','Логотип или фото профиля','Logo or profile photo'))+imageUploadField('banner',tr('Imagine de antet','Изображение в шапке','Header photograph'))+'</div>'+(preset(designDraft.inside).banner?'<label class="media-banner-switch"><span><strong>'+tr('Afișează imaginea de antet','Показывать изображение в шапке','Show header photograph')+'</strong><small>'+tr('Poți ascunde imaginea fără să o elimini.','Скрывайте изображение без удаления.','Hide the image without deleting it.')+'</small></span><input type="checkbox" role="switch" data-design-banner '+(designDraft.showBanner!==false?'checked':'')+'><span class="media-switch-track" aria-hidden="true"></span></label>':'<p class="muted">'+tr('Șablonul actual nu afișează antetul. Imaginea rămâne salvată.','Текущий шаблон не показывает шапку. Изображение сохраняется.','The current template has no header banner. Your image remains saved.')+'</p>')+'<button type="button" class="btn secondary" data-action="design-save">'+saveCaption()+'</button></section>'}

function publicBrochurePath(p,force=false){
 if(!force&&(businessHost||previewContext))return p;
 const m=String(p).match(/^\/([a-z0-9-]+)(\/.*)?$/);if(!m)return p;
 const pool=force&&previewContext?[previewContext.business,...catalog]:(path()==='/'&&usePagedDiscovery()?discoveryState.rows:catalog);
 const b=pool.find(x=>x.slug===m[1]||x.customSlug===m[1]||x.slugAliases?.includes(m[1]));
 return b?.customSlug?'/'+b.customSlug+(m[2]||''):b&&b.slug!==m[1]?'/'+b.slug+(m[2]||''):p;
}
function brochureUrlPanel(b){
 const value=b.customSlug||b.slug;
 return '<form id="biz-brochure-url" class="brochure-url-form"><h3>'+tr('Linkul broșurii tale','Ссылка на вашу брошюру','Your brochure link')+' <button type="button" class="brochure-url-info" data-brochure-url-info aria-label="'+tr('Informații importante despre link','Важная информация о ссылке','Important link information')+'"><svg viewBox="0 0 24 24" class="icon" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg></button></h3><p>'+tr('Linkul este creat automat din numele afacerii. Îl poți personaliza oricând.','Ссылка создаётся автоматически из названия компании. Вы можете её изменить.','Your link is automatically created from your business name. You can customise it at any time.')+'</p><label class="field"><span>'+tr('Adresă personalizată','Персональный адрес','Personalised address')+'</span><div class="brochure-url-input"><span>brosura.md/</span><input name="slug" value="'+esc(value)+'" maxlength="63" autocomplete="off" autocapitalize="none" spellcheck="false" required></div></label><p class="brochure-url-status" data-url-status aria-live="polite"></p><div class="brochure-url-actions"><button type="submit" class="btn">'+tr('Salvează linkul','Сохранить ссылку','Save link')+'</button><button type="button" class="btn secondary" data-copy-brochure-url>'+tr('Copiază linkul','Копировать ссылку','Copy link')+'</button></div></form>';
}

function showBrochureUrlWarning(form=null,value=''){
 modalKey='brochure-url-warning';
 const title=tr('Important: modificarea linkului','Важно: изменение ссылки','Important: changing your link');
 const body=tr('Poți schimba linkul broșurii oricând. După publicarea unui link nou, adresele vechi vor redirecționa către broșura publică. Îți recomandăm să actualizezi linkurile distribuite cu noua adresă.','Вы можете изменить ссылку в любое время. После публикации новой ссылки старые адреса будут перенаправлять на публичную брошюру. Рекомендуем обновить ранее опубликованные ссылки.','You can change your brochure link at any time. After a new link is published, old addresses will redirect to the public brochure. We recommend updating previously shared links to the new address.');
 popupHost().innerHTML='<div class="overlay" data-overlay><section class="modal brochure-url-warning" role="dialog" aria-modal="true" aria-labelledby="brochure-url-warning-title"><div class="top"><h2 id="brochure-url-warning-title">'+title+'</h2><button type="button" class="iconbtn" data-action="close" aria-label="'+tr('Închide','Закрыть','Close')+'">'+icon('close')+'</button></div><p>'+body+'</p>'+(form?'<div class="brochure-url-warning-change"><small>'+tr('Link nou','Новая ссылка','New link')+'</small><strong>brosura.md/'+esc(value)+'</strong></div><div class="brochure-url-warning-actions"><button type="button" class="btn secondary" data-action="close">'+tr('Păstrează linkul actual','Сохранить текущую ссылку','Keep current link')+'</button><button type="button" class="btn" data-confirm-brochure-url>'+tr('Înțeleg, schimb linkul','Понимаю, изменить ссылку','I understand, change link')+'</button></div>':'<button type="button" class="btn" data-action="close">'+tr('Am înțeles','Понятно','Got it')+'</button>')+'</section></div>';
 if(form){const button=document.querySelector('[data-confirm-brochure-url]');button?.addEventListener('click',()=>{closeModal();if(form.isConnected&&form.elements.slug.value.trim().toLowerCase()===value){form.dataset.confirmedUrl=value;form.requestSubmit()}})}
 lockPopup();
}
document.addEventListener('click',e=>{if(e.target.closest('[data-brochure-url-info]'))showBrochureUrlWarning()});

let brochureUrlTimer,brochureUrlRequest=0;
function validCustomBrochureUrl(v,b){return v===b.slug||(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v)&&v.length>=3&&v.length<=60)}
function brochureUrlStatus(form,message,type=''){const el=form.querySelector('[data-url-status]');if(el){el.textContent=message;el.dataset.status=type}}
async function checkBrochureUrl(form,b,v,serial){
 if(!validCustomBrochureUrl(v,b)){brochureUrlStatus(form,tr('Folosește 3–60 de caractere: litere mici, cifre și cratime.','Используйте 3–60 символов: строчные латинские буквы, цифры и дефисы.','Use 3–60 characters: lowercase letters, numbers and hyphens.'),'error');return false}
 if(v===(b.customSlug||b.slug)){brochureUrlStatus(form,tr('Acesta este linkul tău actual.','Это ваша текущая ссылка.','This is your current link.'),'ok');return true}
 brochureUrlStatus(form,tr('Se verifică disponibilitatea…','Проверяем доступность…','Checking availability…'));
 try{const ok=await designApi('rpc/brochure_url_available','POST','',{p_business_id:b.id,p_slug:v},true,'return=representation',10000);
 if(serial!==brochureUrlRequest||!form.isConnected||designBusiness?.id!==b.id)return false;
 brochureUrlStatus(form,ok===true?tr('Link disponibil.','Ссылка доступна.','Link available.'):tr('Acest link nu este disponibil. Alege altul.','Эта ссылка недоступна. Выберите другую.','This link is unavailable. Choose another.'),ok===true?'ok':'error');return ok===true
 }catch{if(serial===brochureUrlRequest&&form.isConnected)brochureUrlStatus(form,tr('Nu am putut verifica. Încearcă din nou.','Не удалось проверить. Повторите попытку.','Could not check availability. Try again.'),'error');return false}
}
document.addEventListener('input',e=>{const form=e.target.closest('#biz-brochure-url');if(!form||!designBusiness||e.target.name!=='slug')return;clearTimeout(brochureUrlTimer);const b=designBusiness,v=e.target.value.trim().toLowerCase(),serial=++brochureUrlRequest;e.target.value=v;brochureUrlStatus(form,'');brochureUrlTimer=setTimeout(()=>checkBrochureUrl(form,b,v,serial),350)});
document.addEventListener('submit',async e=>{const form=e.target;if(form.id!=='biz-brochure-url')return;e.preventDefault();if(!session||!businessHost||!designBusiness||businessBusy||form.dataset.saving)return;const b=designBusiness,input=form.elements.slug,v=input.value.trim().toLowerCase(),btn=form.querySelector('[type=submit]'),serial=++brochureUrlRequest;clearTimeout(brochureUrlTimer);form.dataset.saving='1';btn.disabled=true;input.disabled=true;
 try{if(!await checkBrochureUrl(form,b,v,serial)||!form.isConnected||designBusiness?.id!==b.id)return;
 if(v===(b.customSlug||b.slug))return;
 if(form.dataset.confirmedUrl!==v){showBrochureUrlWarning(form,v);return}delete form.dataset.confirmedUrl;
 const saved=await workspaceDraftApi('business',{custom_slug:v===b.slug?null:v},b.id);
 if(!saved||saved.id!==b.id)throw Error('save');b.customSlug=saved.custom_slug||'';b.slugAliases=saved.slug_aliases||[];
 if(designBusiness?.id!==b.id||!form.isConnected)return;
 input.value=b.customSlug||b.slug;
 brochureUrlStatus(form,tr('Link salvat în schiță. Devine activ după publicare.','Ссылка сохранена в черновике. Активируется после публикации.','Link saved to draft. It becomes active after publication.'),'ok');
 }catch(err){if(form.isConnected)brochureUrlStatus(form,err.code==='23505'?tr('Acest link nu mai este disponibil.','Эта ссылка уже занята.','This link is no longer available.'):tr('Nu am putut salva linkul. Încearcă din nou.','Не удалось сохранить ссылку. Повторите попытку.','Could not save the link. Try again.'),'error')}
 finally{delete form.dataset.saving;btn.disabled=false;input.disabled=false}
});
document.addEventListener('click',async e=>{const btn=e.target.closest('[data-copy-brochure-url]');if(!btn||!designBusiness)return;const url='https://brosura.md/'+(designBusiness.customSlug||designBusiness.slug);try{await navigator.clipboard.writeText(url);toast(tr('Link copiat','Ссылка скопирована','Link copied'))}catch{const form=btn.closest('form');if(form)brochureUrlStatus(form,url)}});


const addressTitle=()=>tr('Adresă','Адрес','Address');
function publicAddress(b){const c=b?.contacts;return c?.addressPublic===true&&typeof c.address==='string'?c.address.trim():''}
function addressEditor(b){
 const c=b.contacts||{},enabled=!!publicAddress(b);
 return '<section class="address-editor"><div class="address-editor-heading"><div><h3>'+addressTitle()+'</h3><p>'+tr('Opțional. Afișează adresa numai dacă dorești ca vizitatorii să o poată vedea.','Необязательно. Показывайте адрес, только если хотите сделать его доступным посетителям.','Optional. Show your address only if you want visitors to see it.')+'</p></div><label class="address-toggle"><input type="checkbox" name="address_public" role="switch" aria-label="'+tr('Afișează adresa public','Показывать адрес публично','Show public address')+'" '+(enabled?'checked':'')+'><span aria-hidden="true"></span></label></div><div data-address-fields '+(enabled?'':'hidden')+'><label class="field">'+tr('Adresa completă','Полный адрес','Full address')+'<textarea name="address" rows="2" maxlength="300" placeholder="'+esc(tr('Strada, numărul, localitatea, țara','Улица, номер, город, страна','Street, number, town or city, country'))+'" '+(enabled?'required':'disabled')+'>'+esc(enabled?c.address:'')+'</textarea></label><p class="muted">'+tr('Adresa va apărea în broșură, cu un buton pentru indicații de orientare.','Адрес появится в брошюре с кнопкой для построения маршрута.','The address will appear in your brochure with a directions button.')+'</p></div></section>';
}
document.addEventListener('change',e=>{if(!e.target.matches('#biz-details [name=address_public]'))return;const box=e.target.closest('.address-editor'),fields=box.querySelector('[data-address-fields]'),input=fields.querySelector('textarea');fields.hidden=!e.target.checked;input.disabled=!e.target.checked;input.required=e.target.checked;if(e.target.checked)input.focus()});
function readPublicAddress(f){const enabled=f.has('address_public'),address=enabled?String(f.get('address')||'').trim().slice(0,300):'';if(enabled&&!address)throw Error('address_required');return {addressPublic:enabled,address}}
function addressContent(b){const address=publicAddress(b);if(!address)return '';
 const query=encodeURIComponent(address),apple=/iPad|iPhone|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1||/Macintosh/.test(navigator.userAgent);
 const url=apple?'https://maps.apple.com/?q='+query:'https://www.google.com/maps/search/?api=1&query='+query;
 const name=apple?'Apple Maps':'Google Maps';
 return '<div class="brochure-address-content"><p class="brochure-address-text">'+esc(address)+'</p><a class="btn brochure-address-directions" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 3 3 10l8 3 3 8 7-18Z"/></svg>'+tr('Deschide în ','Открыть в ','Open in ')+name+'</a></div>';
}
function addressProfileButton(b){return publicAddress(b)?profilePopupButton(b,'address',addressTitle()):''}


const sloganMax=50;
function cleanBusinessSlogan(value){return typeof value==='string'?Array.from(value.replace(/\s+/gu,' ').trim()).slice(0,sloganMax).join(''):''}
function businessSlogan(b){return cleanBusinessSlogan(contentText(b?.contacts?.slogan))}
function businessAbout(b){const old=b?.desc||{},current=b?.content?.about||{};return {...old,...current}}
function sloganMarkup(b){const value=businessSlogan(b);return value?'<div class="brochure-slogan"><span class="brochure-slogan-text">'+esc(value)+'</span></div>':''}
function sloganEditor(b){const value=cleanBusinessSlogan(b?.contacts?.slogan?.[lang]);return '<div class="business-slogan-editor"><label class="field">'+tr('Slogan (opțional)','Слоган (необязательно)','Slogan (optional)')+'<input type="text" name="slogan_'+lang+'" maxlength="'+sloganMax+'" value="'+esc(value)+'" placeholder="'+esc(tr('De exemplu: Frumusețe în fiecare zi','Например: Красота каждый день','For example: Beauty in every day'))+'" aria-describedby="business-slogan-help" data-business-slogan></label><div class="business-slogan-hint" id="business-slogan-help"><small>'+tr('O frază scurtă, reprezentativă pentru afacerea ta. Lasă câmpul gol dacă nu dorești un slogan.','Короткая фраза о вашей компании. Оставьте поле пустым, если слоган не нужен.','A short phrase that represents your business. Leave blank if you do not want a slogan.')+'</small><small data-business-slogan-count>'+Array.from(value).length+' / '+sloganMax+'</small></div></div>'}
function readBusinessSlogan(f,b){const out={};for(const l of ['ro','ru','en'])out[l]=cleanBusinessSlogan(l===lang?String(f.get('slogan_'+l)||''):b?.contacts?.slogan?.[l]);return out}
document.addEventListener('input',e=>{const input=e.target;if(!input.matches('[data-business-slogan]'))return;const count=input.closest('.business-slogan-editor')?.querySelector('[data-business-slogan-count]');if(count)count.textContent=Math.min(sloganMax,Array.from(input.value).length)+' / '+sloganMax});
const demoSlogans={
 'nordic-linen':['Frumusețe în lucrurile simple','Красота в простых вещах','Beauty in simple things'],
 'atelier-noir':['Eleganță care durează','Элегантность вне времени','Elegance that lasts'],
 'botanica-apothecary':['Un moment doar pentru tine','Мгновение только для вас','A moment just for you'],
 'espresso-crumb':['Începe ziua cu ceva bun','Начните день с чего-то хорошего','Start the day with something good'],
 'medica-pure':['Grijă pentru o viață sănătoasă','Забота о здоровой жизни','Care for a healthier life'],
 'kinetic-studio':['Mișcare cu bucurie','Движение с удовольствием','Move with joy'],
 'brutalist-press':['Stilul începe cu tine','Стиль начинается с вас','Style starts with you'],
 'velvet-bistro':['Gusturi de neuitat','Незабываемые вкусы','Flavours to remember'],
 'estate-arch':['Spații care inspiră','Пространства, которые вдохновляют','Spaces that inspire'],
 'chroma-pop':['Frumusețe în fiecare zi','Красота каждый день','Beauty in every day']
};
function demoBusinessSlogan(industry){const values=demoSlogans[industry]||demoSlogans['nordic-linen'];return Object.fromEntries(['ro','ru','en'].map((l,i)=>[l,values[i]]))}

function detailsPanel(b){const c=b.contacts||{};return '<section class="sheet biz-panel"><h2>'+tr('Profil și contacte','Профиль и контакты','Profile & contacts')+'</h2><button type="button" class="btn secondary" data-action="biz-tab" data-key="translations">'+tr('Traduceri','Переводы','Translations')+'</button>'+brochureUrlPanel(b)+'<hr>'+saveNotice()+'<form id="biz-details" class="biz-form"><div class="details-profile-group"><h3 class="details-desktop-heading">'+tr('Profilul afacerii','Профиль компании','Business profile')+'</h3>'+field(tr('Numele afacerii','Название компании','Business name'),'name',b.name,'text','required maxlength="100"')+field(tr('Localitate','Город','Location'),'city',b.city,'text','required maxlength="100"')+'<label class="field">'+tr('Categorie','Категория','Category')+'<select name="category" required>'+Object.entries(categories).map(([k,v])=>'<option value="'+k+'" '+(b.cat===k?'selected':'')+'>'+esc(text(v))+'</option>').join('')+'</select></label>'+sloganEditor(b)+translatedFields(tr('Text pe copertă','Текст обложки','Cover subtitle'),'headline',b.headline)+'</div><div class="details-contacts-group"><h3>'+tr('Contacte','Контакты','Contacts')+'</h3>'+'<div class="field biz-phone-field"><span>'+tr('Numere de telefon','Номера телефонов','Phone numbers')+'</span><div id="biz-phone-list">'+(c.phones?.length?c.phones:['']).map(phoneRow).join('')+'</div><button type="button" class="btn secondary" data-action="biz-phone-add">+ '+tr('Adaugă număr','Добавить номер','Add number')+'</button></div>'+field('Email','email',c.email,'email')+messagingPhoneField(c,'whatsapp')+messagingPhoneField(c,'viber')+'</div>'+addressEditor(b)+'<button class="btn">'+saveCaption()+'</button></form><hr>'+hoursEditor(b)+'</section>'}
function localDateTime(value){if(!value)return '';const d=new Date(value);if(!Number.isFinite(d.getTime()))return '';return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16)}

function categoryNameKey(value){return String(value||'').trim().normalize('NFKC').toLocaleLowerCase()}
function registeredItemCategories(content,rows=[]){
 const result=new Map();
 for(const i of rows){const key=typeof i.category==='string'?i.category:'';if(key&&!i.deleted_at)result.set(key,{key,label:key})}
 for(const x of Array.isArray(content?.itemCategories)?content.itemCategories:[]){if(typeof x?.key==='string'&&x.key&&x.key.length<=100&&typeof x.label==='string'&&x.label.trim()&&x.label.length<=100)result.set(x.key,{key:x.key,label:x.label.trim()})}
 return [...result.values()].sort((a,b)=>a.label.localeCompare(b.label,lang==='ru'?'ru':lang==='ro'?'ro':'en'));
}
function itemCategoryLabel(b,key){if(!key)return '';const translated=b?.translatedCategories?.get(key);if(translated)return translated;return (Array.isArray(b?.content?.itemCategories)?b.content.itemCategories.find(x=>x?.key===key&&typeof x.label==='string'):null)?.label||key}
function itemCategoryRows(b){return registeredItemCategories(b.content,ownedItemRows.filter(i=>i.business_id===b.id))}
function categoryPicker(selected=''){
 const rows=itemCategoryRows(designBusiness),label=rows.find(x=>x.key===selected)?.label||selected||tr('Alege categoria','Выберите категорию','Choose a category'),pencil='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m14 5 5 5M4 20l4-.8L20 7a2 2 0 0 0-3-3L5 16z"/></svg>';
 return '<div class="field item-category-field"><span id="item-category-label">'+tr('Categorie','Категория','Category')+'</span><input type="hidden" name="category" value="'+esc(selected)+'"><details class="item-category-picker"><summary aria-labelledby="item-category-label"><span data-category-caption>'+esc(label)+'</span><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m6 9 6 6 6-6"/></svg></summary><div class="item-category-menu"><div class="item-category-options"><button type="button" class="category-select-option" data-category-select="" '+(!selected?'aria-current="true"':'')+'>'+tr('Fără categorie','Без категории','No category')+'</button>'+rows.map(x=>'<div class="item-category-option-row"><button type="button" class="category-select-option" data-category-select="'+esc(x.key)+'" '+(selected===x.key?'aria-current="true"':'')+'>'+esc(x.label)+(selected===x.key?'<span aria-hidden="true">✓</span>':'')+'</button><button type="button" class="category-rename-option" data-category-rename="'+esc(x.key)+'" aria-label="'+esc(tr('Editează categoria: ','Изменить категорию: ','Edit category: ')+x.label)+'" title="'+tr('Editează','Изменить','Edit')+'">'+pencil+'</button></div>').join('')+'</div><button type="button" class="category-add-option" data-category-add>+ '+tr('Adaugă categorie nouă','Добавить категорию','Add new category')+'</button><div class="category-inline-editor" hidden></div></div></details></div>';
}
function openCategoryEditor(picker,key=null){if(businessBusy)return;const target=picker.querySelector('.category-inline-editor'),row=key===null?null:itemCategoryRows(designBusiness).find(x=>x.key===key);if(key!==null&&!row)return;target.hidden=false;target.innerHTML='<label class="field">'+(row?tr('Editează numele categoriei','Изменить название категории','Rename category'):tr('Nume categorie nouă','Название новой категории','New category name'))+'<input type="text" maxlength="100" data-category-name value="'+esc(row?.label||'')+'" autocomplete="off"></label>'+(row?'<small>'+tr('Numele se schimbă pentru toate articolele din categorie.','Название изменится для всех позиций категории.','The name changes for all items in this category.')+'</small>':'')+'<div class="category-inline-actions"><button type="button" class="btn secondary" data-category-cancel>'+tr('Anulează','Отмена','Cancel')+'</button><button type="button" class="btn" data-category-save="'+esc(row?.key||'')+'">'+(row?tr('Salvează','Сохранить','Save'):tr('Adaugă','Добавить','Add'))+'</button></div><p role="alert" data-category-error></p>';target.querySelector('input').focus();target.querySelector('input').select()}
function changeCategoryRegistry(rows,key,label,makeKey){const name=String(label||'').trim();if(!name||name.length>100)return {error:'invalid'};if(rows.some(x=>x.key!==key&&categoryNameKey(x.label)===categoryNameKey(name)))return {error:'duplicate'};if(key&&!rows.some(x=>x.key===key))return {error:'missing'};const nextKey=key||(rows.some(x=>x.key===name)?makeKey():name);return {key:nextKey,rows:[...rows.filter(x=>x.key!==nextKey),{key:nextKey,label:name}]}}
async function saveItemCategory(picker,key){
 if(businessBusy||!session||!businessHost||!designBusiness)return;
 const editor=picker.querySelector('.category-inline-editor'),input=editor.querySelector('[data-category-name]'),error=editor.querySelector('[data-category-error]'),label=input.value.trim(),business=designBusiness,selected=picker.closest('.item-category-field').querySelector('[name="category"]').value,controls=[...picker.querySelectorAll('button,input')];
 const showError=code=>{error.textContent=code==='duplicate'?tr('Această categorie există deja.','Такая категория уже существует.','This category already exists.'):code==='invalid'?tr('Introdu un nume de maximum 100 de caractere.','Введите название до 100 символов.','Enter a name of up to 100 characters.'):tr('Nu am putut salva categoria. Încearcă din nou.','Не удалось сохранить категорию. Повторите попытку.','Could not save the category. Please retry.')};
 const freshKey=()=> 'category-'+crypto.randomUUID();
 const initial=changeCategoryRegistry(itemCategoryRows(business),key,label,freshKey);if(initial.error){showError(initial.error);return}
 businessBusy=true;controls.forEach(x=>x.disabled=true);
 try{const data=await workspaceDraftApi('get',{},business.id);if(!data?.business||designBusiness?.id!==business.id)throw Error('permission');const content=data.business.brochure_content||{},rows=registeredItemCategories(content,ownedItemRows.filter(i=>i.business_id===business.id)),next=changeCategoryRegistry(rows,key,label,freshKey);if(next.error){showError(next.error);return}await patchBusiness({brochure_content:{...content,itemCategories:next.rows}});
  for(const b of [...ownedBusinesses,designBusiness])if(b?.id===business.id){b.content=designBusiness.content;for(const i of b.items||[])i[15]=itemCategoryLabel(b,i[8])}
  if(picker.isConnected){const field=picker.closest('.item-category-field');field.outerHTML=categoryPicker(key?selected:next.key);const replacement=$('.item-category-picker');if(replacement)replacement.querySelector('summary')?.focus({preventScroll:true})}
  refreshDesignPreview();toast(key?tr('Categoria a fost redenumită.','Категория переименована.','Category renamed.'):tr('Categoria a fost adăugată.','Категория добавлена.','Category added.'))
 }catch{showError('save')}finally{businessBusy=false;controls.forEach(x=>x.disabled=false)}
}
document.addEventListener('click',e=>{const picker=e.target.closest('.item-category-picker');if(!picker){for(const p of document.querySelectorAll('.item-category-picker[open]'))if(!p.querySelector('.category-inline-editor:not([hidden])'))p.open=false;return}const button=e.target.closest('button');if(!button||businessBusy)return;if(button.hasAttribute('data-category-select')){const field=picker.closest('.item-category-field'),key=button.dataset.categorySelect;field.outerHTML=categoryPicker(key);$('.item-category-picker summary')?.focus({preventScroll:true})}else if(button.hasAttribute('data-category-add'))openCategoryEditor(picker);else if(button.hasAttribute('data-category-rename'))openCategoryEditor(picker,button.dataset.categoryRename);else if(button.hasAttribute('data-category-cancel')){picker.querySelector('.category-inline-editor').hidden=true;picker.querySelector('.category-inline-editor').innerHTML='';picker.querySelector('summary').focus({preventScroll:true})}else if(button.hasAttribute('data-category-save'))void saveItemCategory(picker,button.dataset.categorySave)});
document.addEventListener('keydown',e=>{const picker=e.target.closest?.('.item-category-picker');if(!picker)return;if(e.key==='Enter'&&e.target.matches('[data-category-name]')){e.preventDefault();picker.querySelector('[data-category-save]')?.click()}if(e.key==='Escape'){e.preventDefault();e.stopPropagation();if(!businessBusy){picker.open=false;picker.querySelector('summary').focus({preventScroll:true})}}},true);



const MAX_ITEM_NOTES=10;
function cleanSingleItemNote(value){if(!value||typeof value!=='object'||typeof value.text!=='string')return null;const text=value.text.trim().slice(0,300),label=typeof value.label==='string'?value.label.trim().slice(0,40):'';return text?{label,text}:null}
function itemNotes(value){const rows=Array.isArray(value)?value:[...(value?.allergensOnly===true?[]:[value]),...(Array.isArray(value?.additionalNotes)?value.additionalNotes:[])];return rows.slice(0,MAX_ITEM_NOTES).map(cleanSingleItemNote).filter(Boolean)}
function itemAllergens(value){return typeof value?.allergens==='string'?value.allergens.trim().slice(0,300):''}
function allergensTitle(){return tr('Alergeni','Аллергены','Allergens')}
function packItemNotes(rows,allergens=''){const notes=itemNotes(rows),allergy=typeof allergens==='string'?allergens.trim().slice(0,300):'';if(!notes.length)return allergy?{label:'Alergeni',text:allergy,allergens:allergy,allergensOnly:true}:null;const [first,...rest]=notes;return {...first,...(rest.length?{additionalNotes:rest}:{}),...(allergy?{allergens:allergy}:{})}}
function cleanItemNote(value){return packItemNotes(itemNotes(value),itemAllergens(value))}
function defaultItemNoteLabel(){return tr('Note','Примечание','Notes')}
function itemNotesTitle(){return tr('Note suplimentare','Дополнительная информация','Additional information')}
function allergenNoteMarkup(i){const allergy=itemAllergens(i[16]);return allergy?'<p class="item-extra-note item-allergen-note"><strong>'+esc(allergensTitle())+':</strong> '+esc(allergy)+'</p>':''}
function itemNoteMarkup(i){return allergenNoteMarkup(i)+itemNotes(i[16]).map(note=>'<p class="item-extra-note"><strong>'+esc(note.label||defaultItemNoteLabel())+':</strong> '+esc(note.text)+'</p>').join('')}
function itemNoteIndicator(b,i){if(!itemAllergens(i[16]))return '';const title=tr('Vezi alergenii','Посмотреть аллергены','View allergens');return '<button type="button" class="item-allergen-indicator" data-action="item-notes-open" data-key="'+esc(b.slug+'/'+i[0])+'" aria-label="'+esc(title)+'" title="'+esc(title)+'" aria-haspopup="dialog"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.8" fill="currentColor" stroke="none"/></svg></button>'}
function showItemNotes(key){const {b,i}=get(key);if(!b||!i||!itemAllergens(i[16]))return;modalKey=key;popupHost().innerHTML='<div class="overlay" data-overlay><section class="modal item-notes-modal" role="dialog" aria-modal="true" aria-labelledby="item-notes-title"><div class="top"><h2 id="item-notes-title">'+esc(allergensTitle())+'</h2><button type="button" class="iconbtn" data-action="close" aria-label="'+tr('Închide','Закрыть','Close')+'">'+icon('close')+'</button></div><p class="item-notes-product">'+esc(itemName(i))+'</p><div class="item-notes-body">'+allergenNoteMarkup(i)+'</div></section></div>';lockPopup()}
function itemNoteEditorRow(note={},n=0){return '<div class="item-note-editor-row" data-item-note-row><div class="item-note-row-header"><strong>'+tr('Nota','Примечание','Note')+' <span data-item-note-number>'+String(n+1)+'</span></strong><button type="button" class="iconbtn" data-action="item-note-remove" aria-label="'+tr('Elimină nota','Удалить примечание','Remove note')+'" title="'+tr('Elimină nota','Удалить примечание','Remove note')+'">'+icon('close')+'</button></div><label class="field">'+tr('Titlul notei','Название примечания','Note heading')+'<input type="text" name="item_note_label" maxlength="40" placeholder="'+esc(defaultItemNoteLabel())+'" value="'+esc(note.label||'')+'"></label><label class="field">'+tr('Textul notei (max. 300 caractere)','Текст примечания (до 300 символов)','Note text (max. 300 characters)')+'<textarea name="item_note_text" maxlength="300" rows="3" required>'+esc(note.text||'')+'</textarea></label></div>'}
function itemAllergensEditor(value){const allergy=itemAllergens(value);return '<section class="item-allergens-editor"><label class="checkline"><input type="checkbox" role="switch" name="item_allergens_enabled" data-item-allergens-toggle aria-controls="item-allergens-fields" '+(allergy?'checked':'')+'>'+esc(allergensTitle())+'</label><fieldset id="item-allergens-fields" '+(allergy?'':'hidden disabled')+'><label class="field">'+tr('Informații despre alergeni','Информация об аллергенах','Allergen information')+'<textarea name="item_allergens_text" maxlength="300" rows="3" required>'+esc(allergy)+'</textarea></label><small>'+tr('Această informație va fi accesibilă direct din broșură prin simbolul ochiului.','Эта информация будет доступна прямо в брошюре по значку глаза.','This information is accessible directly from the brochure via the eye icon.')+'</small></fieldset></section>'}
function itemNoteEditor(value){const notes=itemNotes(value);return itemAllergensEditor(value)+'<div class="biz-item-note"><h3>'+esc(itemNotesTitle())+'</h3><p class="muted">'+tr('Opțional. Adaugă ingrediente, compoziție, instrucțiuni sau alte detalii.','Необязательно. Добавьте ингредиенты, состав, инструкции или другие сведения.','Optional. Add ingredients, materials, instructions or other details.')+'</p><div data-item-notes-list>'+notes.map(itemNoteEditorRow).join('')+'</div><button type="button" class="btn secondary" data-action="item-note-add" '+(notes.length>=MAX_ITEM_NOTES?'disabled':'')+'>+ '+tr('Adaugă o notă suplimentară','Добавить примечание','Add an extra note')+'</button><small class="item-note-limit">'+tr('Maximum '+MAX_ITEM_NOTES+' note.','До '+MAX_ITEM_NOTES+' примечаний.','Up to '+MAX_ITEM_NOTES+' notes.')+'</small></div>'}
function syncItemNoteRows(editor){const rows=[...editor.querySelectorAll('[data-item-note-row]')];rows.forEach((row,n)=>{row.querySelector('[data-item-note-number]').textContent=String(n+1)});editor.querySelector('[data-action="item-note-add"]').disabled=rows.length>=MAX_ITEM_NOTES;const form=editor.closest('form.biz-form');if(form)form.dataset.workspaceDirty='true'}
function editItemNoteAction(t,a){const editor=a.closest('.biz-item-note');if(!editor||businessBusy)return;const list=editor.querySelector('[data-item-notes-list]');if(t==='item-note-add'){const n=list.children.length;if(n>=MAX_ITEM_NOTES)return;list.insertAdjacentHTML('beforeend',itemNoteEditorRow({},n));list.lastElementChild.querySelector('input')?.focus({preventScroll:true})}else{a.closest('[data-item-note-row]')?.remove()}syncItemNoteRows(editor)}
function readItemNote(f){const labels=f.getAll('item_note_label'),texts=f.getAll('item_note_text');return packItemNotes(texts.slice(0,MAX_ITEM_NOTES).map((v,n)=>({label:String(labels[n]||''),text:String(v||'')})),f.has('item_allergens_enabled')?String(f.get('item_allergens_text')||''):'')}
function packageConflict(){return tr('Alege fie o promoție individuală, fie pachete. Dezactivează opțiunea curentă pentru a schimba oferta.','Выберите скидку на одну единицу или пакеты. Чтобы сменить предложение, отключите текущий вариант.','Choose an individual promotion or packages. Turn off the current option to switch.')}
function packageHelp(){
 modalKey='package-help';beginPreviewHistory('popup');
 packageDialog(packageLabel(),packageHelpText());
}
function packageHelpText(){
 return '<p>'+tr('Stabilește un preț total pentru mai multe bucăți sau ședințe. Adaugă până la 5 pachete, fiecare cu o cantitate diferită.','Укажите общую цену за несколько единиц или сеансов. Добавьте до 5 пакетов с разным количеством.','Set one total price for several items or sessions. Add up to 5 packages with different quantities.')+'</p><div class="pkg-option"><strong>'+tr('Exemplu · 100 lei pe ședință','Пример · 100 леев за сеанс','Example · 100 lei per session')+'</strong><small>'+tr('4 ședințe la 320 lei · Economie 80 lei (20%)','4 сеанса за 320 леев · Экономия 80 леев (20%)','4 sessions for 320 lei · Save 80 lei (20%)')+'</small></div><p>'+tr('Economiile se calculează automat. Toate pachetele expiră împreună la data aleasă. Fiecare poate avea propriul link către pagina ta de plată.','Экономия рассчитывается автоматически. Все пакеты действуют до выбранной даты. Для каждого можно указать свою ссылку на оплату.','Savings are calculated automatically. All packages share one optional end time. Each can link to its own checkout page.')+'</p><p>'+packageConflict()+'</p>';
}
function packageRow(r={}){
 return '<div class="pkg-row"><label class="field">'+tr('Cantitate','Количество','Quantity')+'<input name="pack_qty" type="number" min="2" max="9999" required inputmode="numeric" value="'+esc(r.qty??'')+'"></label><label class="field">'+tr('Total (MDL)','Итого (MDL)','Total (MDL)')+'<input name="pack_total" type="number" min="0.01" step="0.01" inputmode="decimal" required value="'+esc(r.total??'')+'"></label><button class="iconbtn" type="button" data-pack-remove aria-label="'+tr('Elimină pachetul','Удалить пакет','Remove package')+'">'+icon('close')+'</button><small data-pack-saving aria-live="polite"></small><label class="field" data-pack-link>'+tr('Link de plată (opțional)','Ссылка на оплату (необязательно)','Payment link (optional)')+'<input type="url" name="pack_url" maxlength="2048" placeholder="https://" value="'+esc(r.url||'')+'"></label></div>';
}
function packageEditor(v,quick=false){
 const p=v.packages,links=p?.rows.some(r=>r.url),timed=!!p?.end,expired=timed&&Date.parse(p.end)<=Date.now();
 return '<div class="pkg-editor">'+(quick?'<input type="hidden" name="pack_enabled" value="on"><details><summary>'+tr('Cum funcționează pachetele?','Как работают пакеты?','How do packages work?')+'</summary>'+packageHelpText()+'</details>':'<div class="pkg-heading"><label class="checkline"><input type="checkbox" name="pack_enabled" '+(p?'checked ':'')+(v.offer_price!=null?'disabled':'')+'>'+tr('Adaugă pachete','Добавить пакеты','Add packages')+'</label><button type="button" data-action="package-help" class="iconbtn" aria-label="'+tr('Cum funcționează pachetele?','Как работают пакеты?','How do packages work?')+'"><span aria-hidden="true">ⓘ</span></button></div><small data-pack-conflict '+(p||v.offer_price!=null?'':'hidden')+'>'+packageConflict()+'</small>')+'<fieldset data-pack-fields '+(p?'':'hidden disabled')+'><label class="field">'+tr('Unitate de măsură','Единица измерения','Unit')+'<select name="pack_unit">'+Object.entries(packageUnits()).map(([key,label])=>'<option value="'+key+'" '+(key===(p?.unit||(v.kind==='service'?'session':'piece'))?'selected':'')+'>'+label+'</option>').join('')+'</select></label><div data-pack-rows>'+(p?.rows||[{qty:2}]).map(packageRow).join('')+'</div><button type="button" class="btn secondary" data-pack-add>+ '+tr('Adaugă un pachet','Добавить пакет','Add a package')+'</button><label class="checkline"><input type="checkbox" name="pack_links" '+(links?'checked':'')+'>'+tr('Adaugă linkuri de plată','Добавить ссылки на оплату','Add payment links')+'</label><label class="checkline"><input type="checkbox" name="pack_timed" '+(timed?'checked':'')+'>'+tr('Ofertă limitată în timp','Ограничить срок действия','Set an end time')+'</label><label class="field" data-pack-time>'+tr('Toate pachetele expiră la','Все пакеты действуют до','All packages end at')+'<input name="pack_end" type="datetime-local" required value="'+esc(localDateTime(p?.end))+'"></label>'+(expired?'<small>'+tr('Pachete expirate. Alege o dată nouă pentru a le reactiva.','Срок истёк. Выберите новую дату для продления.','Packages expired. Choose a new date to reactivate them.')+'</small>':'')+'</fieldset></div>';
}
function syncPackageForm(form){
 const e=form?.elements;if(!e?.pack_enabled)return;
 const on=!e.promotion||e.pack_enabled.checked,fields=form.querySelector('[data-pack-fields]');
 fields.disabled=fields.hidden=!on;
 if(e.promotion){
 e.promotion.disabled=on;e.pack_enabled.disabled=e.promotion.checked;
 form.querySelector('[data-pack-conflict]').hidden=!on&&!e.promotion.checked;
 }
 e.pack_end.disabled=e.pack_end.parentElement.hidden=!e.pack_timed.checked;
 const rows=form.querySelectorAll('.pkg-row'),seen=new Set();
 form.querySelector('[data-pack-add]').disabled=rows.length>=5;
 for(const row of rows){
  const url=row.querySelector('[name="pack_url"]'),qty=Number(row.querySelector('[name="pack_qty"]').value),total=Number(row.querySelector('[name="pack_total"]').value);
  url.disabled=url.parentElement.hidden=!e.pack_links.checked;
  row.querySelector('[data-pack-remove]').disabled=rows.length===1;
  const deal=packageDeal(Number(e.price.value),qty,total);
  row.querySelector('[data-pack-saving]').textContent=seen.has(qty)?tr('Cantitate duplicată','Количество повторяется','Duplicate quantity'):deal?tr('Economie','Экономия','Savings')+' '+money(deal.saving)+' · '+deal.percent:packageError();
  seen.add(qty);
 }
}
function packageError(){return tr('Introdu prețul individual și un total mai mic decât prețul pentru aceeași cantitate cumpărată separat.','Укажите цену за единицу и сумму ниже стоимости покупки по отдельности.','Enter the individual price and a total below the cost of buying separately.')}
function readPackages(f,preview=false){
 if(!f.has('pack_enabled'))return null;
 try{
  const price=readItemPrice(f.get('price')),unit=f.get('pack_unit'),totals=f.getAll('pack_total'),links=f.getAll('pack_url');
  if(f.has('promotion')||!Object.hasOwn(packageUnits(),unit)||price!==Math.round(price*100)/100)throw Error('packages');
  const rows=f.getAll('pack_qty').map((v,n)=>{
   const qty=Number(v),total=readItemPrice(totals[n]),url=String(links[n]||'').trim();
   if(!packageDeal(price,qty,total)||total!==Math.round(total*100)/100)throw Error('packages');
   if(url&&!paymentDestination(url))throw Error('BROSURA_INVALID_CHECKOUT_URL');
   return {qty,total,...(url?{url}:{})};
  }).sort((a,b)=>a.qty-b.qty);
  if(!rows.length||rows.length>5||new Set(rows.map(r=>r.qty)).size!==rows.length)throw Error('package_qty');
  const p={unit,rows};
  if(f.has('pack_timed')){
   const end=Date.parse(f.get('pack_end'));
   if(!Number.isFinite(end))throw Error('offer_expiry');
   p.end=new Date(end).toISOString();
  }
  return p;
 }catch(err){if(preview)return null;throw err}
}
document.addEventListener('click',event=>{
 const button=event.target.closest?.('[data-pack-add],[data-pack-remove]');
 if(!button)return;
 const form=button.form,list=form.querySelector('[data-pack-rows]');
 if(button.hasAttribute('data-pack-add')&&list.children.length<5)list.insertAdjacentHTML('beforeend',packageRow());
 else if(button.hasAttribute('data-pack-remove')&&list.children.length>1)button.closest('.pkg-row').remove();
 form.dataset.workspaceDirty='true';syncPackageForm(form);
});
function packageInput(event){
 const el=event.target,form=el.form;
 if(!['biz-item','quick-packages'].includes(form?.id)||!form.elements.pack_enabled)return;
 if(el.name==='kind'&&!form.elements.pack_enabled.checked)form.elements.pack_unit.value=el.value==='service'?'session':'piece';
 if(el.name==='price'||el.name==='kind'||el.name?.startsWith('pack_'))syncPackageForm(form);
}
document.addEventListener('input',packageInput);
document.addEventListener('change',packageInput);
const photoEdits=new WeakMap();
function photoPosition(n){return n===0?tr('Principală','Главное фото','Cover'):String(n+1)}
function photoRemoveLabel(n){return tr('Șterge','Удалить','Remove')+' '+(n+1)}
function photoRows(rows){
 return rows.map((r,n)=>'<div class="photo-row" data-section-key="'+n+'"><img class="biz-thumb" alt="" '+(r.url?'src="'+esc(r.url)+'"':'')+'><span>'+photoPosition(n)+'</span>'
  +(rows.length>1?catalogDrag({},n):'')
  +'<button type="button" class="iconbtn" data-action="photo-edit" data-index="'+n+'" aria-label="'+photoRemoveLabel(n)+'">×</button></div>').join('');
}
function syncPhotoOrder(list){
 const form=list.closest('form'),nodes=[...list.children],entries=photoEntries(form);
 const ordered=nodes.map(node=>entries[Number(node.dataset.sectionKey)]);
 if(ordered.every((entry,n)=>entry===entries[n]))return;
 photoEdits.set(form,ordered);
 form.dataset.workspaceDirty='true';
 nodes.forEach((node,n)=>{
  node.dataset.sectionKey=n;
  node.querySelector('span').textContent=photoPosition(n);
  const remove=node.querySelector('[data-action="photo-edit"]'),handle=node.querySelector('[data-section-drag]');
  remove.dataset.index=n;remove.setAttribute('aria-label',photoRemoveLabel(n));
  handle.setAttribute('aria-label',handle.title+' · '+photoPosition(n));
 });
}
function photoPicker(v){
 const rows=itemPhotoUrls(v).map(url=>({url}));
 return '<div class="item-photo-picker"><strong>'+tr('Fotografii','Фотографии','Photos')+' <small data-photo-total>'+rows.length+' / 5</small></strong><div data-photo-rows>'+photoRows(rows)+'</div><label class="workspace-media-empty" '+(rows.length===5?'hidden':'')+'>'+workspaceIcon('images')+'<span id="item-photo-label">'+tr('Adaugă o fotografie','Добавить фотографию','Add a photo')+'</span><input type="file" multiple name="photo" aria-labelledby="item-photo-label" data-item-photo accept="image/jpeg,image/png,image/webp,image/gif"></label><small role="alert" data-photo-error></small></div>';
}
function photoEntries(form){
 if(!photoEdits.has(form))photoEdits.set(form,[...form.querySelectorAll('.photo-row')].sort((a,b)=>a.dataset.sectionKey-b.dataset.sectionKey).map(row=>({url:row.querySelector('img').src})));
 return photoEdits.get(form);
}
function updatePhotoRows(form){
 const rows=photoEntries(form),host=form.querySelector('[data-photo-rows]');
 form.dataset.workspaceDirty='true';host.innerHTML=photoRows(rows);
 form.querySelector('[data-photo-total]').textContent=rows.length+' / 5';
 form.querySelector('[data-item-photo]').closest('label').hidden=rows.length===5;
 form.querySelector('[data-photo-error]').textContent='';
 rows.forEach((r,n)=>{
  if(!r.file)return;
  const img=host.children[n].querySelector('img'),src=URL.createObjectURL(r.file);
  img.onload=img.onerror=()=>URL.revokeObjectURL(src);img.src=src;
 });
}
function selectItemPhotos(input){
 const form=input.form,rows=photoEntries(form),files=Array.from(input.files),error=form.querySelector('[data-photo-error]');
 input.value='';
 if(businessBusy||!files.length)return;
 if(rows.length+files.length>5){error.textContent=tr('Poți adăuga maximum 5 fotografii.','Можно добавить до 5 фотографий.','Add up to 5 photos.');return}
 if(files.some(f=>!f.size||f.size>MEDIA_IMAGE_INPUT_MAX||!['image/jpeg','image/png','image/webp','image/gif'].includes(f.type))){error.textContent=tr('Verifică formatul și dimensiunea fotografiilor.','Проверьте размер и формат фотографий.','Check the image formats and sizes.');return}
 rows.push(...files.map(file=>({file})));updatePhotoRows(form);
}
function editItemPhoto(button){
 if(businessBusy)return;
 const form=button.form;
 photoEntries(form).splice(Number(button.dataset.index),1);
 updatePhotoRows(form);
}
function photoFields(urls){return {image_url:urls[0]||null,extra_images:urls.length>1?urls.slice(1):null}}
async function uploadItemPhotos(form,status){
 const rows=photoEntries(form),urls=[],bid=designBusiness.id;
 for(const r of rows){
  if(!r.url){
   if(status)status.textContent=tr('Se încarcă fotografia','Загрузка фото','Uploading photo')+' '+(urls.length+1)+' / '+rows.length;
   r.url=await uploadBizFile(r.file);
  }
  if(designBusiness?.id!==bid)throw Error('Workspace changed');
  urls.push(r.url);
 }
 return photoFields(urls);
}
function itemForm(row){const v=row||{},editing=!!row,promotion=v.offer_price!=null,paymentUrl=paymentDestination(v.destination_url);return '<section class="sheet biz-panel"><div class="biz-panel-head"><h2>'+(editing?tr('Editează articolul','Редактировать позицию','Edit item'):tr('Adaugă produs sau serviciu','Добавить товар или услугу','Add product or service'))+'</h2>'+bizButton('products',tr('Înapoi','Назад','Back'))+'</div><form id="biz-item" class="biz-form"><input type="hidden" name="item_id" value="'+esc(v.id||'')+'"><label class="field">'+tr('Tip','Тип','Type')+'<select name="kind"><option value="product" '+(v.kind==='product'?'selected':'')+'>'+tr('Produs','Товар','Product')+'</option><option value="service" '+(v.kind==='service'?'selected':'')+'>'+tr('Serviciu','Услуга','Service')+'</option></select></label>'+field(tr('Denumire','Название','Title'),'title_'+lang,v['title_'+lang]||'','text','maxlength="200" required')+categoryPicker(v.category||'')+translatedFields(tr('Descriere','Описание','Description'),'desc',{ro:v.description_ro,ru:v.description_ru,en:v.description_en},true)+itemNoteEditor(v.item_note)+field(tr('Preț (MDL)','Цена (MDL)','Price (MDL)'),'price',v.price,'number','min="0" step="any" inputmode="decimal"')+'<label class="checkline"><input type="checkbox" name="promotion" data-promotion-toggle '+(promotion?'checked':'')+'>'+tr('Adaugă o promoție','Добавить акцию','Add a promotion')+'</label><fieldset class="biz-promotion" id="biz-promotion-fields" '+(promotion?'':'hidden disabled')+'>'+promotionEditorFields(v.offer_price,v.offer_ends_at)+'</fieldset>'+packageEditor(v)+photoPicker(v)+'<div class="inbox-controls payment-plus-setting"><div class="device-push-setting"><div class="inbox-setting-label"><span class="inbox-setting-icon">'+workspaceIcon('payments')+'</span><div><strong>'+tr('Adaugă buton de plată','Добавить кнопку оплаты','Add a payment button')+'</strong><small>'+tr('Opțional · linkul tău de plată','Необязательно · ваша ссылка на оплату','Optional · your own checkout link')+'</small></div></div><button type="button" class="inbox-switch" role="switch" aria-label="'+tr('Buton de plată','Кнопка оплаты','Payment Button')+'" aria-checked="'+(paymentUrl?'true':'false')+'" data-action="biz-payment-toggle" data-key="payments"><span aria-hidden="true"></span></button></div><fieldset '+(paymentUrl?'':'hidden disabled')+' data-payment-url-prepared><label class="field">'+tr('Adresa de plată sau cumpărare','Ссылка для оплаты или покупки','Payment or purchase URL')+'<input type="url" name="destination_url" value="'+esc(paymentUrl)+'" maxlength="2048" inputmode="url" placeholder="https://" required></label></fieldset></div>'+'<label class="checkline"><input type="checkbox" name="published" data-item-visibility '+(!editing||v.published?'checked':'')+'>'+tr('Vizibil în broșură','Виден в брошюре','Visible in brochure')+'</label><p class="item-save-status" role="alert"></p><button type="submit" class="btn">'+saveCaption()+'</button></form></section>'}
function catalogItemTitle(i){return i['title_'+lang]||i.title_ro||i.title_ru||i.title_en||tr('Denumire necompletată','Название не заполнено','Title not entered')}
function catalogAction(t,i,caption,symbol,extra=''){return '<button type="button" class="catalog-action '+extra+'" data-action="'+t+'" data-key="'+esc(i.id)+'" '+(i.moderation_hidden?'disabled':'')+'><svg class="icon" viewBox="0 0 24 24" aria-hidden="true">'+symbol+'</svg><span>'+caption+'</span></button>'}
function catalogDrag(i,position){const label=tr('Ține apăsat și trage pentru a schimba poziția','Удерживайте и перетаскивайте для изменения порядка','Hold and drag to change position');return '<button type="button" class="section-icon section-drag-handle catalog-drag-handle" data-section-drag aria-label="'+esc(label+(position==null?'':' · '+photoPosition(position)))+'" title="'+esc(label)+'" '+(i.moderation_hidden?'disabled':'')+'><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M5 12h14M5 17h14"/></svg></button>'}
function catalogEditorRow(i){const hidden=i.moderation_hidden||!i.published,visibility=i.moderation_hidden?tr('Ascuns de administrator','Скрыто администратором','Hidden by administrator'):i.published?tr('Vizibil','Виден','Visible'):tr('Ascuns','Скрыт','Hidden'),price=i.price!=null?money(Number(i.price)):'',offer=activeOffer(i)?' → '+money(Number(i.offer_price)):'',photo=safeWeb(i.image_url),edit=tr('Editează','Редактировать','Edit');return '<div class="biz-item-row catalog-editor-row '+(hidden?'catalog-item-hidden':'')+'" data-section-key="'+esc(i.id)+'" data-item-key="'+esc(i.id)+'"><div class="catalog-editor-main">'+(photo?'<img class="biz-thumb" src="'+esc(photo)+'" alt="">':'<div class="biz-thumb catalog-no-photo" aria-hidden="true"><svg class="icon" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="m3 16 6-6 4 4 3-3 5 5"/></svg></div>')+'<div class="biz-item-label"><strong>'+esc(catalogItemTitle(i))+'</strong><small>'+esc([itemCategoryLabel(designBusiness,i.category),price?price+offer:'',visibility].filter(Boolean).join(' · '))+'</small></div>'+catalogDrag(i)+'</div>'+recommendationControls(i)+'<div class="catalog-editor-actions">'+catalogAction('biz-item-edit',i,edit,'<path d="m14 5 5 5M4 20l4-.8L20 7a2 2 0 0 0-3-3L5 16z"/>')+catalogAction('biz-item-toggle',i,i.published?tr('Ascunde','Скрыть','Hide'):tr('Afișează','Показать','Show'),i.published?'<path d="M3 3l18 18M10.6 10.7a2 2 0 0 0 2.7 2.7M9.9 5.2A10.7 10.7 0 0 1 12 5c5 0 9 7 9 7a16 16 0 0 1-2.5 3.3M6.2 6.2C4.2 7.8 3 10 2 12c0 0 4 7 10 7 1.6 0 3-.5 4.3-1.2"/>':'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>')+catalogAction('biz-item-delete',i,tr('Șterge','Удалить','Delete'),'<path d="M3 6h18M8 6V4h8v2M5 6l1 14h12l1-14M10 10v6M14 10v6"/>','catalog-delete')+'</div>'+'</div>'}
function productsPanel(b){const rows=sortedCatalogRows(ownedItemRows.filter(i=>i.business_id===b.id)),editable=rows.filter(i=>!i.moderation_hidden),moderated=rows.filter(i=>i.moderation_hidden);return '<section class="sheet biz-panel"><div class="biz-panel-head"><h2>'+tr('Produse și servicii','Товары и услуги','Products & services')+'</h2><button class="btn" data-action="biz-item-new">+ '+tr('Adaugă','Добавить','Add')+'</button></div>'+saveNotice()+(rows.length?'<div class="catalog-order-list" data-item-sort-list>'+editable.map(i=>catalogEditorRow(i)).join('')+'</div>'+moderated.map(i=>catalogEditorRow(i)).join('')+(editable.length>1?'<small class="catalog-sort-hint">'+tr('Ține apăsat pe mâner și mută articolele. Ordinea se salvează automat.','Удерживайте ручку и перемещайте позиции. Порядок сохраняется автоматически.','Hold and drag the handle. Order saves automatically.')+'</small>':''):'<p>'+tr('Adaugă primul produs sau serviciu.','Добавьте первый товар или услугу.','Add your first product or service.')+'</p>')+'</section>'}
function showCatalogDelete(row){modalKey='catalog-delete';$('#modal-root').innerHTML='<div class="overlay" data-overlay><section class="modal catalog-delete-modal" role="dialog" aria-modal="true" aria-labelledby="catalog-delete-title"><div class="top"><h2 id="catalog-delete-title">'+tr('Ștergi articolul?','Удалить позицию?','Delete item?')+'</h2><button type="button" class="iconbtn" data-action="close" aria-label="'+tr('Închide','Закрыть','Close')+'">'+icon('close')+'</button></div><p><strong>'+esc(catalogItemTitle(row))+'</strong></p><p>'+tr('Articolul va fi eliminat din broșură și din lista ta. Pentru a-l păstra fără a-l afișa, folosește Ascunde.','Позиция будет удалена из брошюры и вашего списка. Чтобы сохранить её без публикации, выберите «Скрыть».','This item will be removed from the brochure and your list. To keep it without displaying it, use Hide.')+'</p><div class="catalog-delete-actions"><button type="button" class="btn secondary" data-action="close">'+tr('Anulează','Отмена','Cancel')+'</button><button type="button" class="btn catalog-delete-confirm" data-action="biz-item-delete-confirm" data-key="'+esc(row.id)+'">'+tr('Șterge','Удалить','Delete')+'</button></div></section></div>';lockPopup()}
async function saveCatalogOrder(list){if(businessBusy||!designBusiness)return;const ids=[...list.children].map(row=>row.dataset.itemKey);if(ids.length<2)return;const prior=sortedCatalogRows(ownedItemRows.filter(i=>i.business_id===designBusiness.id&&!i.moderation_hidden)).map(i=>i.id);if(ids.join(',')===prior.join(','))return;businessBusy=true;list.setAttribute('aria-busy','true');try{const result=await workspaceDraftApi('reorder',{ids});if(Number(result)!==ids.length)throw Error('order');await contentSaved()}catch{businessMessage=tr('Nu am putut salva ordinea. Încearcă din nou.','Не удалось сохранить порядок. Повторите попытку.','Could not save the order. Please try again.');render()}finally{businessBusy=false;list.removeAttribute('aria-busy')}}

function sectionControl(action,key,symbol,label,disabled=false){return '<button type="button" class="section-icon" data-action="'+action+'" data-key="'+esc(key)+'" aria-label="'+esc(label)+'" title="'+esc(label)+'" '+(disabled?'disabled':'')+'><svg class="icon" viewBox="0 0 24 24" aria-hidden="true">'+symbol+'</svg></button>'}
function sectionOrderRow(k,i){const dragLabel=tr('Ține apăsat și trage pentru a muta','Удерживайте и перетаскивайте','Hold and drag to reorder');return '<div class="design-section" data-section-key="'+esc(k)+'"><span>'+esc(isCustomTextKey(k)?customTextOrderLabel(designDraft,k):sectionNames[k]())+'</span>'+sectionControl('biz-section-edit',k,'<path d="m14 5 5 5M4 20l4-.8L20 7a2 2 0 0 0-3-3L5 16z"/>',tr('Editează','Редактировать','Edit'))+(!requiredSectionIds.includes(k)?sectionControl('design-remove',k,'<path d="m7 7 10 10M17 7 7 17"/>',tr('Elimină','Удалить','Remove')):'<span class="section-remove-space" aria-hidden="true"></span>')+(k==='profile'?'<span class="section-remove-space" aria-hidden="true"></span>':'<button type="button" class="section-icon section-drag-handle" data-section-drag aria-label="'+esc(dragLabel)+'" title="'+esc(dragLabel)+'"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M5 12h14M5 17h14"/></svg></button>')+'</div>'}
let sectionDrag=null;
function syncSectionOrder(list){if(list.hasAttribute('data-photo-rows'))return syncPhotoOrder(list);if(list.hasAttribute('data-item-sort-list')){void saveCatalogOrder(list);return}designDraft.sections=normalizeSectionOrder([...list.children].map(row=>row.dataset.sectionKey),designDraft.customTextBlocks);const header=[...list.children].find(row=>row.dataset.sectionKey==='profile');if(header&&list.firstElementChild!==header)list.prepend(header);refreshDesignPreview()}

function sortRowLayout(row,d){
 const rect=row.getBoundingClientRect();let dy=0;
 if(row===d.row)dy=d.shift||0;
 else if(d.animations.has(row)){const transform=getComputedStyle(row).transform;if(transform&&transform!=='none'){try{dy=new DOMMatrixReadOnly(transform).m42}catch{const m=transform.match(/^matrix\(([^)]+)\)$/);if(m)dy=Number(m[1].split(',')[5])||0}}}
 return {top:rect.top-dy,left:rect.left,width:rect.width,height:rect.height};
}
function sortAnimateRow(d,row,from){
 if(Math.abs(from)<.5||typeof row.animate!=='function'||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const animation=row.animate([{transform:'translate3d(0,'+from+'px,0)'},{transform:'translate3d(0,0,0)'}],{duration:180,easing:'cubic-bezier(.2,.75,.25,1)'});
 d.animations.set(row,animation);animation.onfinish=()=>{if(d.animations.get(row)===animation)d.animations.delete(row)};
}
function sortUpdateFloatingRow(d){
 const slot=sortRowLayout(d.row,d),parent=d.list.getBoundingClientRect();
 d.shift=d.y-d.grabOffset-slot.top;d.row.style.transform='translate3d(0,'+d.shift+'px,0)';
 for(const [k,v] of Object.entries({top:slot.top-parent.top+d.list.scrollTop-d.list.clientTop,left:slot.left-parent.left+d.list.scrollLeft-d.list.clientLeft,width:slot.width,height:slot.height}))d.list.style.setProperty('--sort-slot-'+k,v+'px');
}
function dragSectionTo(y){
 const d=sectionDrag;if(!d||!d.row.isConnected||d.row.parentElement!==d.list)return;d.y=y;
 const rows=[...d.list.children],others=rows.filter(row=>row!==d.row&&(d.list.hasAttribute('data-item-sort-list')||row.dataset.sectionKey!=='profile'));
 const next=others.find(row=>{const rect=sortRowLayout(row,d);return y<rect.top+rect.height/2})||null;
 if(next?d.row.nextElementSibling!==next:d.list.lastElementChild!==d.row){
  const before=new Map(rows.filter(row=>row!==d.row).map(row=>[row,row.getBoundingClientRect().top]));
  for(const animation of d.animations.values())animation.cancel();d.animations.clear();
  if(next)d.list.insertBefore(d.row,next);else d.list.appendChild(d.row);
  for(const [row,top] of before)sortAnimateRow(d,row,top-row.getBoundingClientRect().top);
 }
 sortUpdateFloatingRow(d);
}
function sectionDragTick(){
 const d=sectionDrag;if(!d)return;
 if(!d.row.isConnected||d.row.parentElement!==d.list){finishSectionDrag({pointerId:d.pointer},true);return}
 if(!d.moved){d.frame=requestAnimationFrame(sectionDragTick);return}
 const edge=80,bar=$('.workspace-action-bar'),limit=Math.min(window.innerHeight-72,(bar?.getBoundingClientRect().top??window.innerHeight)-16),dy=d.y<edge?-Math.min(16,(edge-d.y)/4):d.y>limit?Math.min(16,(d.y-limit)/4):0;
 if(dy)window.scrollBy({top:dy,left:0,behavior:'instant'});dragSectionTo(d.y);d.frame=requestAnimationFrame(sectionDragTick)
}
document.addEventListener('pointerdown',e=>{
 const surface=e.target.closest('[data-section-drag]');if(!surface||!designDraft||businessBusy||sectionDrag||e.button!==0||e.isPrimary===false)return;
 const row=surface.closest('[data-section-key]'),handle=row?.querySelector('[data-section-drag]'),list=row?.parentElement;if(!row||!list||!handle||surface!==handle||handle.disabled)return;
 const rect=row.getBoundingClientRect();sectionDrag={handle,row,list,pointer:e.pointerId,y:e.clientY,startY:e.clientY,moved:false,grabOffset:e.clientY-rect.top,shift:0,original:[...list.children],animations:new Map(),frame:null,oldTransform:row.style.transform};
 e.preventDefault();try{list.setPointerCapture?.(e.pointerId)}catch{}
 list.classList.add('section-sort-active');row.classList.add('section-dragging');handle.setAttribute('aria-pressed','true');document.body.classList.add('section-drag-active');sortUpdateFloatingRow(sectionDrag);sectionDrag.frame=requestAnimationFrame(sectionDragTick)
});
document.addEventListener('pointermove',e=>{if(!sectionDrag||e.pointerId!==sectionDrag.pointer)return;if(Math.abs(e.clientY-sectionDrag.startY)>=5)sectionDrag.moved=true;if(sectionDrag.moved)sectionDrag.y=e.clientY;e.preventDefault()},{passive:false});
function finishSectionDrag(e,cancel=false){
 const d=sectionDrag;if(!d||e.pointerId!==d.pointer)return;
 if(!cancel&&d.moved&&Number.isFinite(e.clientY))dragSectionTo(e.clientY);
 sectionDrag=null;cancelAnimationFrame(d.frame);
 const connected=d.row.isConnected&&d.row.parentElement===d.list,dropTop=connected?d.row.getBoundingClientRect().top:null;
 for(const animation of d.animations.values())animation.cancel();d.animations.clear();
 if(cancel&&connected)for(const row of d.original)d.list.appendChild(row);
 d.row.style.transform=d.oldTransform;d.row.classList.remove('section-dragging');d.handle.removeAttribute('aria-pressed');d.list.classList.remove('section-sort-active');
 for(const key of ['top','left','width','height'])d.list.style.removeProperty('--sort-slot-'+key);
 document.body.classList.remove('section-drag-active');if(d.list.hasPointerCapture?.(d.pointer))d.list.releasePointerCapture(d.pointer);
 if(connected&&dropTop!==null)sortAnimateRow(d,d.row,dropTop-d.row.getBoundingClientRect().top);
 if(!cancel&&connected&&d.original.some((row,n)=>d.list.children[n]!==row))syncSectionOrder(d.list)
}
document.addEventListener('pointerup',e=>finishSectionDrag(e));document.addEventListener('pointercancel',e=>finishSectionDrag(e,true));document.addEventListener('lostpointercapture',e=>{if(sectionDrag&&e.pointerId===sectionDrag.pointer)finishSectionDrag(e,true)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&sectionDrag){e.preventDefault();finishSectionDrag({pointerId:sectionDrag.pointer},true)}});
document.addEventListener('keydown',e=>{const h=e.target.closest('[data-section-drag]');if(!h||h.disabled||!designDraft||businessBusy||!['ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();const row=h.closest('[data-section-key]'),list=row.parentElement;if(e.key==='ArrowUp'&&row.previousElementSibling&&(list.hasAttribute('data-item-sort-list')||row.previousElementSibling.dataset.sectionKey!=='profile'))list.insertBefore(row,row.previousElementSibling);if(e.key==='ArrowDown'&&row.nextElementSibling)list.insertBefore(row.nextElementSibling,row);syncSectionOrder(list);h.focus({preventScroll:true})});
function stickyPreviewButton(){return '<div class="mobile-preview-bar workspace-action-bar"><div class="workspace-action-inner"><button type="button" class="btn secondary mobile-preview-button" data-action="biz-preview-workspace" '+(businessBusy?'disabled':'')+'><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg><span>'+tr('Previzualizare','Предпросмотр','Preview')+'</span></button><button type="button" class="btn workspace-save-button" data-action="biz-publish-workspace" '+(businessBusy?'disabled':'')+'><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg><span>'+tr('Publică','Опубликовать','Publish')+'</span></button></div></div>'}
const workspaceForms=new Map();
let workspaceFormOwner='';
function workspaceFormKey(f){return f.id==='biz-item'?f.id+':'+(f.elements.item_id?.value||'new'):f.id}
function workspaceFormScope(){
 const owner=businessHost&&session?.user?.id&&designBusiness?.access_status==='active'&&path()==='/business/cabinet'?session.user.id+':'+designBusiness.id+':'+lang:'';
 if(owner!==workspaceFormOwner){workspaceForms.clear();workspaceFormOwner=owner}
 return owner;
}
function retainWorkspaceForms(){
 if(!workspaceFormScope())return;
 for(const f of document.querySelectorAll('.biz-workspace form.biz-form[data-workspace-dirty="true"]'))if(f.dataset.workspaceLanguage===lang)workspaceForms.set(workspaceFormKey(f),f);
}
function restoreWorkspaceForms(){
 if(!workspaceFormScope())return;
 for(const f of document.querySelectorAll('.biz-workspace form.biz-form')){
  const kept=workspaceForms.get(workspaceFormKey(f));if(kept&&kept!==f)f.replaceWith(kept);else f.dataset.workspaceLanguage=lang;
 }
}
function dirtyWorkspaceForms(){retainWorkspaceForms();return [...workspaceForms.values()].filter(f=>f.dataset.workspaceDirty==='true')}
function forgetWorkspaceForm(f){delete f.dataset.workspaceDirty;workspaceForms.delete(workspaceFormKey(f))}
function revealWorkspaceForm(f){
 if(f.isConnected)return;
 businessTab=({'biz-details':'details','biz-hours':'details','biz-social':'social','biz-item':'products'})[f.id]||'sections';
 editingItem=f.id==='biz-item'?(f.elements.item_id.value||'new'):null;
 sessionStorage.setItem('brosura-business-tab',businessTab);render();f.scrollIntoView({block:'start'});
}
function workspaceFormDirty(e){const form=e.target.closest?.('form.biz-form');if(form)form.dataset.workspaceDirty='true'}
document.addEventListener('input',workspaceFormDirty);document.addEventListener('change',workspaceFormDirty);
function setWorkspaceBusy(on){for(const el of document.querySelectorAll('.workspace-action-bar button,[data-action="template-preview-publish"]'))el.disabled=on;const save=$('.workspace-save-button');if(save){save.setAttribute('aria-busy',String(on));save.querySelector('span').textContent=on?tr('Se procesează…','Обработка…','Processing…'):tr('Publică','Опубликовать','Publish')}}
function publicationSuccess(skipped=0){modalKey='brochure-published';$('#modal-root').innerHTML='<div class="overlay" data-overlay><section class="modal" role="dialog" aria-modal="true" aria-labelledby="brochure-published-title"><h2 id="brochure-published-title">'+tr('Broșura ta a fost publicată!','Ваша брошюра опубликована!','Your brochure has been published!')+'</h2>'+(skipped?'<p>'+tr('Articolele retrase de administrator nu au fost republicate.','Позиции, снятые администратором, не опубликованы повторно.','Items withdrawn by an administrator were not republished.')+'</p>':'')+'<div class="actions"><button type="button" class="btn" data-action="close">OK</button></div></section></div>';lockPopup()}
function finishWorkspacePublication(skipped){
 const owner=session?.user?.id,businessId=designBusiness?.id,show=()=>{if(!owner||session?.user?.id!==owner||designBusiness?.id!==businessId||path()!=='/business/cabinet')return;render();publicationSuccess(skipped)};
 if(previewContext)closeModal(true);
 const pending=previewHistoryPending;
 if(!pending||pending.depth!==0){show();return}
 // Do not put the success popup behind the full-screen dialog or show it while Back is still restoring the workspace.
 pending.onClosed=show;
 pending.closeTimer=setTimeout(()=>{
  if(previewHistoryPending!==pending)return;
  previewHistoryPending=null;
  if(previewHistoryMarker()?.token===pending.token){try{const state={...history.state};delete state.brosuraPreview;history.replaceState(state,'',location.href)}catch{}}
  show();
 },900);
}
function workspaceUrlDirty(){const input=$('#biz-brochure-url [name=slug]');return !!(input&&designBusiness&&input.value.trim().toLowerCase()!==(designBusiness.customSlug||designBusiness.slug))}
async function saveWorkspace(preview=null){
 if(businessBusy||!designBusiness||!designDraft)return;
 if(workspaceUrlDirty()){if(preview)closeModal(true);toast(tr('Salvează și confirmă mai întâi noul link al broșurii.','Сначала сохраните и подтвердите новый адрес брошюры.','Save and confirm your new brochure link first.'));$('#biz-brochure-url [name=slug]')?.focus();return false}
 businessMessage='';designStatus='';
 const dirty=dirtyWorkspaceForms(),current=businessTab==='products'&&editingItem!==null?$('#biz-item'):businessTab==='details'?$('#biz-details'):null,toSave=dirty.length?dirty:!preview&&current?[current]:[];
 const invalid=toSave.find(f=>!f.checkValidity());if(invalid){if(preview)closeModal(true);revealWorkspaceForm(invalid);invalid.reportValidity();return false}
 const selected=preview?normalizedDesign(preview.personalisation?.draft||selectedTemplateDraft(designDraft,preview.selectionSide,preview.templateId)):null;
 if(selected&&designHasForbiddenLink(selected)){toast(brochureLinkMessage());return false}
 if(selected)designDraft=selected;
 setWorkspaceBusy(true);
 try{
  for(const f of toSave){
   if(!await businessSubmit({preventDefault(){},target:f},{deferRefresh:true})){
    if(previewContext)closeModal(true);revealWorkspaceForm(f);toast(businessMessage||tr('Verifică datele.','Проверьте данные.','Check the form.'));return false
   }
  }
  const result=await designAction('design-publish');
  if(!result&&previewContext)toast(designStatus||tr('Nu am putut publica broșura.','Не удалось опубликовать брошюру.','Could not publish the brochure.'));
  return result;
 }finally{setWorkspaceBusy(false)}
}


/* Explicitly distinguish unsaved form changes from unpublished brochure drafts.
   Browser-controlled tab close/reload/address-bar navigation can show only a native warning. */
let workspaceExitAllowed=false,workspaceExitAfterPublish=null;
function workspaceExitState(ignorePath=false){
 if(!businessHost||!session||!designBusiness||!designDraft||(!ignorePath&&path()!=='/business/cabinet'))return null;
 const dirty=(ignorePath?[...workspaceForms.values(),...document.querySelectorAll('.biz-workspace form.biz-form')].some(f=>f.dataset.workspaceDirty==='true'):dirtyWorkspaceForms().length>0)||workspaceUrlDirty();
 const b=designBusiness,d=b.design||{};
 const published=normalizedDesign({...(!Object.hasOwn(d,'logo')?{logo:b.logo}:{}),...(!Object.hasOwn(d,'banner')?{banner:b.coverPhoto}:{}),...d});
 const designChanged=JSON.stringify(published)!==JSON.stringify(normalizedDesign(designDraft));
 return dirty||b.hasPendingDraft||designChanged||!b.published?{dirty,designChanged}:null;
}
function allowWorkspaceExit(leave){
 workspaceExitAllowed=true;workspaceExitAfterPublish=null;workspaceForms.clear();
 try{leave()}finally{setTimeout(()=>{workspaceExitAllowed=false},1500)}
}
function workspaceDiffLabels(){return {extra_images:tr('Fotografii suplimentare','Дополнительные фото','Additional photos'),packages:tr('Pachete','Пакеты','Packages'),rows:tr('Oferte','Предложения','Offers'),unit:tr('Unitate','Единица','Unit'),end:tr('Expirare','Окончание','End time'),name:tr('Numele afacerii','Название компании','Business name'),city:tr('Localitate','Город','City'),category_key:tr('Categoria afacerii','Категория компании','Business category'),custom_slug:tr('Linkul broșurii','Адрес брошюры','Brochure link'),contact_details:tr('Contacte','Контакты','Contacts'),contact_phone:tr('Telefon','Телефон','Phone'),phones:tr('Telefoane','Телефоны','Phone numbers'),email:'Email',slogan:tr('Slogan','Слоган','Tagline'),address:tr('Adresă','Адрес','Address'),socials:tr('Rețele sociale','Социальные сети','Social media'),brochure_content:tr('Conținut','Контент','Content'),about:tr('Despre noi','О нас','About us'),hours:tr('Program','График','Opening hours'),gallery:tr('Galerie foto','Фотогалерея','Photo gallery'),videos:tr('Videoclipuri','Видео','Videos'),comparisons:tr('Înainte și după','До и после','Before & after'),itemCategories:tr('Categorii','Категории','Categories'),announcement:tr('Anunț','Объявление','Announcement'),design:tr('Design','Дизайн','Design'),cover:tr('Șablon copertă','Шаблон обложки','Cover template'),inside:tr('Șablon interior','Внутренний шаблон','Interior template'),coverColors:tr('Culori copertă','Цвета обложки','Cover colours'),insideColors:tr('Culori interior','Цвета страниц','Interior colours'),sections:tr('Ordinea secțiunilor','Порядок разделов','Section order'),templateText:tr('Texte șablon','Тексты шаблона','Template text'),customTextBlocks:tr('Texte personalizate','Пользовательские тексты','Custom text'),logo:tr('Logo','Логотип','Logo'),logo_url:tr('Logo','Логотип','Logo'),banner:tr('Banner','Баннер','Banner'),cover_url:tr('Imagine copertă','Изображение обложки','Cover image'),coverImage:tr('Imagine copertă','Изображение обложки','Cover image'),image_url:tr('Fotografie','Фото','Photo'),price:tr('Preț','Цена','Price'),offer_price:tr('Preț promoțional','Цена по акции','Offer price'),offer_ends_at:tr('Expirarea ofertei','Окончание акции','Offer end'),item_note:tr('Note','Примечания','Notes'),kind:tr('Tip','Тип','Type'),category:tr('Categorie','Категория','Category'),published:tr('Vizibilitate','Видимость','Visibility'),sort_position:tr('Ordine','Порядок','Order'),deleted_at:tr('Eliminare articol','Удаление позиции','Item removal'),destination_url:tr('Link','Ссылка','Link'),ro:'RO',ru:'RU',en:'EN'}}
function workspaceDiffLabel(key){const labels=workspaceDiffLabels();if(Object.hasOwn(labels,key))return labels[key];const match=key.match(/^(title|description|headline)_(ro|ru|en)$/);if(match)return ({title:tr('Denumire','Название','Name'),description:tr('Descriere','Описание','Description'),headline:tr('Titlu','Заголовок','Headline')})[match[1]]+' · '+match[2].toUpperCase();return key.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/_/g,' ')}
function workspaceDiffEqual(a,b){if(a===b||a==null&&b==null)return true;if(Array.isArray(a)||Array.isArray(b))return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((x,i)=>workspaceDiffEqual(x,b[i]));if(a&&b&&typeof a==='object'&&typeof b==='object'){const keys=new Set([...Object.keys(a),...Object.keys(b)]);return [...keys].every(k=>workspaceDiffEqual(a[k],b[k]))}return false}
function workspaceDiffValue(value){if(Array.isArray(value)&&value.length&&value.every(r=>r?.qty&&r.total))return value.map(r=>r.qty+' → '+money(r.total)+(r.url?' · '+r.url:'')).join(', ');if(value==null||value==='')return '—';if(typeof value==='boolean')return value?tr('Da','Да','Yes'):tr('Nu','Нет','No');if(typeof value==='object')return Array.isArray(value)&&value.every(v=>typeof v==='string'||typeof v==='number')?value.join(', '):JSON.stringify(value);return String(value)}
function workspaceDiffCollect(out,before,after,prefix='',depth=0){if(workspaceDiffEqual(before,after))return;const obj=v=>v&&typeof v==='object'&&!Array.isArray(v);if(depth<5&&(obj(before)||obj(after))&&(before==null||obj(before))&&(after==null||obj(after))){for(const key of new Set([...Object.keys(before||{}),...Object.keys(after||{})])){const label=(prefix?prefix+' · ':'')+workspaceDiffLabel(key);if(/^(logo_url|cover_url|image_url|logo|banner|coverImage|gallery|videos|comparisons)$/.test(key)){if(!workspaceDiffEqual(before?.[key],after?.[key]))out.push({label,summary:true});}else workspaceDiffCollect(out,before?.[key],after?.[key],label,depth+1)}return}out.push({label:prefix,before:workspaceDiffValue(before),after:workspaceDiffValue(after)})}
function workspaceUnsavedChanges(){const rows=[];for(const form of [...new Set([...workspaceForms.values(),...document.querySelectorAll('.biz-workspace form.biz-form[data-workspace-dirty="true"]')])].filter(f=>f.dataset.workspaceDirty==='true')){const group=form.closest('.sheet')?.querySelector('h2')?.textContent||tr('Formular','Форма','Form');for(const el of form.elements){if(!el.name||el.disabled||el.type==='hidden'||el.type==='submit'||el.type==='button')continue;const label=el.closest('label')?.querySelector('span')?.textContent||workspaceDiffLabel(el.name),key=group+' · '+label;if(el.type==='file'){if(el.files?.length)rows.push({label:key,summary:true});continue}let before,after;if(el.type==='checkbox'||el.type==='radio'){before=el.defaultChecked;after=el.checked}else if(el.tagName==='SELECT'){before=[...el.options].filter(o=>o.defaultSelected).map(o=>o.value);if(!before.length&&!el.multiple&&el.options.length)before=[el.options[0].value];after=[...el.selectedOptions].map(o=>o.value)}else{before=el.defaultValue;after=el.value}if(!workspaceDiffEqual(before,after))rows.push({label:key,before:workspaceDiffValue(before),after:workspaceDiffValue(after)})}if(!rows.some(r=>r.label.startsWith(group+' · ')))rows.push({label:group,summary:true})}if(workspaceUrlDirty())rows.push({label:workspaceDiffLabel('custom_slug'),before:designBusiness.customSlug||designBusiness.slug,after:$('#biz-brochure-url [name=slug]').value.trim()});return rows}
function workspaceSavedChanges(base,draft,items,design){const rows=[],bp=draft?.business_patch||{},ip=draft?.item_patches||{};const before={},after={};for(const key of Object.keys(bp)){if(key==='design')continue;before[key]=base[key];after[key]=bp[key]}workspaceDiffCollect(rows,before,after);const oldDesign=base.design||{},published=normalizedDesign({...(!Object.hasOwn(oldDesign,'logo')?{logo:base.logo_url}:{}),...(!Object.hasOwn(oldDesign,'banner')?{banner:base.cover_url}:{}),...oldDesign});workspaceDiffCollect(rows,published,normalizedDesign(design),workspaceDiffLabel('design'));for(const [id,patch] of Object.entries(ip)){const item=items.find(i=>i.id===id);if(!item||item.moderation_hidden||item.deleted_at)continue;const title=patch['title_'+lang]||item['title_'+lang]||patch.title_ro||item.title_ro||item.title_en||tr('Articol','Позиция','Item'),prefix=tr('Articol','Позиция','Item')+' · '+title;if(patch.deleted_at){rows.push({label:prefix+' · '+workspaceDiffLabel('deleted_at'),summary:true});continue}const old={},next={};for(const key of Object.keys(patch)){old[key]=item[key];next[key]=patch[key]}const count=rows.length;workspaceDiffCollect(rows,old,next,prefix);if(rows.length===count&&!item.published)rows.push({label:prefix+' · '+tr('Articol nepublicat','Неопубликованная позиция','Unpublished item'),summary:true})}if(!base.published)rows.unshift({label:tr('Broșura nu a fost publicată','Брошюра не опубликована','Brochure has not been published'),summary:true});return rows}
function workspaceReviewValue(value,label,after=false){const empty=value==='—'||value==='';const price=label===workspaceDiffLabel('price')||label===workspaceDiffLabel('offer_price');if(empty)return price&&label===workspaceDiffLabel('offer_price')?tr('Fără promoție','Без акции','No promotion'):tr('Nespecificat','Не указано','Not set');if(price&&/^-?\d+(?:\.\d+)?$/.test(value))return Number(value).toLocaleString(lang==='ro'?'ro-MD':lang==='ru'?'ru-MD':'en-GB',{maximumFractionDigits:2})+' MDL';return value}
function workspaceChangeList(rows,unsaved=false){if(!rows.length)return '';const before=unsaved?tr('Înainte','До','Before'):tr('Publicat','Опубликовано','Published'),after=unsaved?tr('Acum','Сейчас','Now'):tr('În schiță','В черновике','Draft');return '<ul class="workspace-change-list">'+rows.map(r=>{const parts=r.label.split(' · '),field=parts.pop(),context=parts.join(' · ').replace(/^(Articol|Позиция|Item) · /,'');return '<li><div class="workspace-change-heading">'+(context?'<small>'+esc(context)+'</small>':'')+'<strong>'+esc(field)+'</strong></div>'+(r.summary?'<span class="workspace-change-summary">'+tr('Modificat','Изменено','Changed')+'</span>':'<div class="workspace-change-values"><div><small>'+before+'</small><span>'+esc(workspaceReviewValue(r.before,field))+'</span></div><span class="workspace-change-arrow" aria-hidden="true">→</span><div><small>'+after+'</small><b>'+esc(workspaceReviewValue(r.after,field,true))+'</b></div></div>')+'</li>'}).join('')+'</ul>'}
function workspaceReviewGroup(kind,rows){if(!rows.length)return '';const unsaved=kind==='unsaved';return '<section class="workspace-review-group '+(unsaved?'is-unsaved':'is-saved')+'"><div class="workspace-review-heading"><span class="workspace-review-dot" aria-hidden="true"></span><h3>'+(unsaved?tr('Ai modificări nesalvate','Несохранённые изменения','Unsaved edits'):tr('Salvate în schiță','Сохранено в черновике','Saved in draft'))+'</h3><span class="workspace-review-count">'+rows.length+'</span></div><p>'+(unsaved?tr('Se pot pierde dacă ieși.','Могут быть потеряны при выходе.','May be lost if you exit.'):tr('Rămân salvate, chiar dacă ieși.','Останутся сохранёнными при выходе.','Remain saved even if you exit.'))+'</p>'+workspaceChangeList(rows,unsaved)+'</section>'}
async function loadWorkspaceExitChanges(panel,id,uid,design){try{const [bases,drafts,designRows]=await Promise.all([designApi('businesses','GET','?select=*&id=eq.'+encodeURIComponent(id)+'&owner_id=eq.'+encodeURIComponent(uid)),designApi('brosura_workspace_drafts','GET','?select=business_patch,item_patches&business_id=eq.'+encodeURIComponent(id)),designApi('brochure_design_drafts','GET','?select=design&business_id=eq.'+encodeURIComponent(id))]);if(!Array.isArray(bases)||bases.length!==1||!Array.isArray(drafts))throw Error('draft');const draft=drafts[0]||{},ids=Object.keys(draft.item_patches||{}).filter(k=>/^[0-9a-f-]{36}$/i.test(k)),items=[];for(let i=0;i<ids.length;i+=50){const batch=await designApi('items','GET','?select=*&business_id=eq.'+encodeURIComponent(id)+'&id=in.('+ids.slice(i,i+50).join(',')+')');if(!Array.isArray(batch))throw Error('items');items.push(...batch)}if(!panel.isConnected||modalKey!=='workspace-exit'||session?.user?.id!==uid||designBusiness?.id!==id)return;const base=bases[0],raw=base.design||{},stored=normalizedDesign(designRows?.[0]?.design||draft.business_patch?.design||{...(!Object.hasOwn(raw,'logo')?{logo:base.logo_url}:{}),...(!Object.hasOwn(raw,'banner')?{banner:base.cover_url}:{}),...raw}),saved=workspaceSavedChanges(base,draft,items,stored),unsavedDesign=[];workspaceDiffCollect(unsavedDesign,stored,normalizedDesign(design),workspaceDiffLabel('design'));panel.innerHTML=workspaceReviewGroup('saved',saved);const unsavedPanel=panel.parentElement.querySelector('[data-workspace-exit-unsaved]');if(unsavedPanel){if(unsavedDesign.length){const list=unsavedPanel.querySelector('.workspace-change-list');if(list){const more=workspaceChangeList(unsavedDesign,true);list.insertAdjacentHTML('beforeend',more.replace(/^<ul[^>]*>|<\/ul>$/g,''));const count=unsavedPanel.querySelector('.workspace-review-count');count.textContent=String(list.children.length)}else unsavedPanel.innerHTML=workspaceReviewGroup('unsaved',unsavedDesign)}else if(!unsavedPanel.querySelector('.workspace-review-group'))unsavedPanel.innerHTML='';if(!saved.length&&!unsavedPanel.textContent.trim())panel.innerHTML='<p class="workspace-review-empty">'+tr('Nu există diferențe de conținut identificate.','Изменений содержания не найдено.','No content differences identified.')+'</p>'}}catch{if(panel.isConnected)panel.textContent=tr('Nu am putut verifica lista modificărilor. Schița ta rămâne salvată.','Не удалось проверить список изменений. Черновик сохранён.','Could not verify the change list. Your saved draft is unchanged.')}}
function workspaceExitDialog(leave,state){
 if(modalKey==='workspace-exit')return;
 const unsaved=workspaceUnsavedChanges(),id=designBusiness.id,uid=session.user.id,design=structuredClone(designDraft);
 workspaceExitAfterPublish=null;closeModalUI(true);modalKey='workspace-exit';
 $('#modal-root').innerHTML='<div class="overlay" data-overlay><section class="modal workspace-exit-modal" role="dialog" aria-modal="true" aria-labelledby="workspace-exit-title"><h2 id="workspace-exit-title">'+tr('Ai modificări nepublicate','У вас есть неопубликованные изменения','You have unpublished changes')+'</h2><p>'+tr('Verifică modificările înainte să ieși.','Проверьте изменения перед выходом.','Review your changes before leaving.')+'</p><div class="workspace-exit-review"><div data-workspace-exit-changes aria-live="polite"><p class="workspace-review-empty">'+tr('Se verifică…','Проверяем…','Checking…')+'</p></div><div data-workspace-exit-unsaved>'+(workspaceReviewGroup('unsaved',unsaved)||(state.designChanged?'<p class="workspace-review-empty">'+tr('Verificăm modificările de design. Editările nesalvate se pot pierde dacă ieși.','Проверяем дизайн. Несохранённые изменения могут быть потеряны.','Checking design changes. Unsaved edits may be lost if you exit.')+'</p>':''))+'</div></div><div class="actions workspace-exit-actions"><button type="button" class="btn secondary" data-workspace-exit="stay">'+tr('Rămâi','Остаться','Stay')+'</button><button type="button" class="btn secondary" data-workspace-exit="leave">'+tr('Ieși oricum','Выйти всё равно','Exit anyway')+'</button><button type="button" class="btn" data-workspace-exit="publish">'+tr('Publică','Опубликовать','Publish')+'</button></div></section></div>';
 lockPopup();
 const root=$('#modal-root');void loadWorkspaceExitChanges(root.querySelector('[data-workspace-exit-changes]'),id,uid,design);root.querySelector('[data-workspace-exit="stay"]').onclick=()=>closeModalUI(true);
 root.querySelector('[data-workspace-exit="leave"]').onclick=()=>{closeModalUI(true);allowWorkspaceExit(leave)};
 root.querySelector('[data-workspace-exit="publish"]').onclick=async()=>{if(businessBusy)return;closeModalUI(true);const ok=await saveWorkspace();if(ok===true&&modalKey==='brochure-published')workspaceExitAfterPublish=leave};
}
window.addEventListener('beforeunload',e=>{
 if(workspaceExitAllowed||!workspaceExitState())return;
 e.preventDefault();e.returnValue='';
});
document.addEventListener('click',e=>{
 if(workspaceExitAllowed)return;
 if(workspaceExitAfterPublish&&modalKey==='brochure-published'&&e.target.closest('#modal-root [data-action="close"]')){
  const leave=workspaceExitAfterPublish;workspaceExitAfterPublish=null;e.preventDefault();e.stopImmediatePropagation();closeModalUI(true);allowWorkspaceExit(leave);return;
 }
 const state=workspaceExitState();if(!state||e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||modalKey)return;
 const logout=e.target.closest('[data-action="logout"]'),link=e.target.closest('a[href]');
 let leave=null;
 if(logout)leave=()=>$('.workspace-signout')?.click();
 else if(link&&(!link.target||link.target==='_self')&&!link.hasAttribute('download')){
  let url;try{url=new URL(link.href,location.href)}catch{return}
  if(!['http:','https:'].includes(url.protocol)||url.origin===location.origin&&url.pathname.replace(/\/$/,'')==='/business/cabinet')return;
  leave=()=>location.assign(url.href);
 }
 if(leave){e.preventDefault();e.stopImmediatePropagation();workspaceExitDialog(leave,state)}
},true);
window.addEventListener('popstate',e=>{
 if(workspaceExitAllowed||previewContext||previewHistory||previewHistoryPending||!document.querySelector('.biz-workspace')||path()==='/business/cabinet')return;
 const state=workspaceExitState(true);if(!state)return;
 e.stopImmediatePropagation();const target=location.href;
 history.pushState({},'','/business/cabinet');
 if(modalKey==='workspace-exit')closeModalUI(true);
 workspaceExitDialog(()=>location.assign(target),state);
},true);

let previewContext=null,previewNested=null;

let previewHistory=null,previewHistoryPending=null,previewHistorySerial=0;
function queuePreviewOpen(options){const pending=previewHistoryPending;if(!pending)return;pending.openOptions=options;if(pending.openTimer)return;pending.openTimer=setTimeout(()=>{if(previewHistoryPending!==pending)return;previewHistoryPending=null;if(!previewContext&&pending.depth===0){const marker=previewHistoryMarker();if(marker?.token===pending.token){try{const state={...history.state};delete state.brosuraPreview;history.replaceState(state,'',location.href)}catch{}}}if(pending.openOptions&&!pending.next)openBrochurePreview(pending.openOptions)},800)}
function previewHistoryMarker(){return history.state?.brosuraPreview||null}
function previewHistorySnapshot(){
 const c=previewContext,scroll=$('.brochure-preview-scroll');
 return c?{context:{...c},scroll:scroll?.scrollTop||0}:null;
}
function savePreviewHistoryPage(){
 const h=previewHistory;if(h?.kind==='preview'&&!previewNested)h.pages.set(h.depth,previewHistorySnapshot());
}
function beginPreviewHistory(kind='preview'){
 if(previewHistory||previewHistoryPending)return;
 const token=String(Date.now())+'-'+(++previewHistorySerial),url=location.href;
 try{history.pushState({...history.state,brosuraPreview:{token,depth:1,kind,layer:'page'}},'',url);
 previewHistory={token,url,depth:1,kind,pages:new Map()};savePreviewHistoryPage()}catch{}
}
function pushPreviewHistoryPage(){
 const h=previewHistory,m=previewHistoryMarker();if(!h||h.kind!=='preview'||m?.token!==h.token||m.depth!==h.depth)return;
 const depth=h.depth+1;
 try{history.pushState({...history.state,brosuraPreview:{token:h.token,depth,kind:'preview',layer:'page'}},'',h.url);
 for(const key of h.pages.keys())if(key>=depth)h.pages.delete(key);h.depth=depth;h.pages.set(depth,previewHistorySnapshot())}catch{}
}
function addPreviewHistoryLayer(){
 const h=previewHistory,m=previewHistoryMarker();if(!h||h.kind!=='preview'||m?.token!==h.token||m.depth!==h.depth||m.layer==='nested')return;
 const depth=h.depth+1;try{history.pushState({...history.state,brosuraPreview:{token:h.token,depth,kind:'preview',layer:'nested'}},'',h.url);h.depth=depth}catch{}
}
function closePreviewHistory(force=false){
 const h=previewHistory,m=previewHistoryMarker();if(!h)return false;
 const nested=!force&&!!previewNested,depth=nested?h.depth-1:0,steps=h.depth-depth,scroll=depth===0&&popupLock?{x:popupLock.x,y:popupLock.y,anchor:popupLock.anchor}:null;
 if(nested)closePreviewNested();else closeModalUI(true);
 if(!nested)previewHistory=null;else h.depth=depth;
 if(m?.token===h.token&&m.depth>depth&&steps>0){
  previewHistoryPending={token:h.token,url:h.url,depth,scroll,next:null};
  try{history.go(-steps)}catch{previewHistoryPending=null}
 }return true
}
function restorePreviewHistoryPage(h,depth){
 const page=h.pages.get(depth);if(!page||!previewContext)return false;
 if(previewNested)closePreviewNested();
 previewContext={...page.context};h.depth=depth;modalKey='design-preview';
 if(previewContext.personalisation)previewContext.business=previewDesignBusiness(previewContext);renderBrochurePreview();syncPreviewPersonalisation(true);const scroll=$('.brochure-preview-scroll');if(scroll)scroll.scrollTop=page.scroll;
 return true;
}
function handlePreviewPopstate(e){
 const m=e.state?.brosuraPreview||null,p=previewHistoryPending;
 if(p){previewHistoryPending=null;if(p.openTimer)clearTimeout(p.openTimer);if(p.closeTimer)clearTimeout(p.closeTimer);if(location.href===p.url&&(p.depth===0?!m:m?.token===p.token&&m.depth===p.depth)){
  if(p.scroll&&!p.next&&!popupLock)restoreViewport(p.scroll);
  if(p.next)go(p.next);else if(p.onClosed)queueMicrotask(p.onClosed);else if(p.openOptions)queueMicrotask(()=>openBrochurePreview(p.openOptions));return true}}
 const h=previewHistory;
 if(h&&location.href===h.url){
  const depth=m?.token===h.token?m.depth:0;
  if(depth===0){const scroll=popupLock?{x:popupLock.x,y:popupLock.y,anchor:popupLock.anchor}:null;previewHistory=null;closeModalUI(true);if(scroll)requestAnimationFrame(()=>{if(!popupLock&&location.href===h.url)restoreViewport(scroll)});return true}
  if(depth===h.depth)return true;
  if(h.kind==='preview'){
   if(previewNested&&depth===h.depth-1&&m.layer==='page'){closePreviewNested();h.depth=depth;return true}
   savePreviewHistoryPage();
   if(m.layer==='page'&&restorePreviewHistoryPage(h,depth))return true;
   // A dismissed dialog is not reopened by Forward; keep its underlying page.
   if(m.layer==='nested'){const page=h.pages.get(depth-1);if(page&&restorePreviewHistoryPage(h,depth-1)){history.replaceState({...history.state,brosuraPreview:{...m,layer:'page'}},'',h.url);h.depth=depth;h.pages.set(depth,page);return true}}
  }
 }
 if(h){previewHistory=null;closeModalUI(true)}
 if(m){try{const state={...e.state};delete state.brosuraPreview;history.replaceState(state,'',location.href)}catch{}}
 return false
}
// Public routes use ordinary URL history, with a separate scroll position per entry.
let publicPageHistoryId=null,publicPageHistorySerial=0;
const publicPageScrolls=new Map();
function ensurePublicPageHistoryId(){
 if(local||businessHost)return;
 let id=history.state?.brosuraPageId;if(!id){id='page-'+Date.now()+'-'+(++publicPageHistorySerial);try{history.replaceState({...history.state,brosuraPageId:id},'',location.href)}catch{}}
 publicPageHistoryId=id;
}
function rememberPublicPageScroll(){
 if(!publicPageHistoryId)return;
 publicPageScrolls.set(publicPageHistoryId,popupLock?{x:popupLock.x,y:popupLock.y,anchor:popupLock.anchor}:{x:window.scrollX,y:window.scrollY});
 if(publicPageScrolls.size>200)publicPageScrolls.delete(publicPageScrolls.keys().next().value);
}
function restorePublicPageScroll(){
 ensurePublicPageHistoryId();const pos=publicPageScrolls.get(publicPageHistoryId)||{x:0,y:0},id=publicPageHistoryId;
 window.scrollTo({left:pos.x,top:pos.y,behavior:'instant'});
 requestAnimationFrame(()=>{if(id===publicPageHistoryId&&!popupLock)window.scrollTo({left:pos.x,top:pos.y,behavior:'instant'})});
}

let setupTemplateChoices={cover:null,inside:null},setupTemplateDesigns={cover:null,inside:null};
function availableTemplatePresets(side){
 const interiors=[...designPresets.filter(p=>agencyStyles.some(t=>t.id===p.id)),...designPresets.filter(p=>Object.hasOwn(premiumInteriorMap,p.id)),...designPresets.filter(p=>!agencyStyles.some(t=>t.id===p.id)&&!proTemplateIds.includes(p.id)&&!Object.hasOwn(premiumInteriorMap,p.id))];
 const retired=new Set(['haute-edition','vertigo','signature-edit','atelier-magazine','heritage-arch','nouveau-bento','alabaster-glass']);
 const ordered=[...interiors.filter(p=>!luxuryBatchIds.includes(p.id)),...luxuryBatchIds.filter(id=>!retired.has(id)).map(id=>interiors.find(p=>p.id===id)).filter(Boolean)];
 return side==='cover'?ordered.map(p=>coverPreset(interiorCoverPairs[p.id])):ordered;
}

/* Keep template selection cheap: mount only nearby thumbnails, cache rendered
   sample markup in memory, and keep full interactive previews on demand. */
const templateThumbnailCache=new Map();
let templateThumbnailCacheScope='',templateThumbnailObserver=null,templateThumbnailFrame=0,templateThumbnailPending=new Set();
function templateThumbnailSlot(side,p){
 const ratio=side==='cover'?(agencyCoverId(p.id)?'210/297':'1/1'):(agencyInteriorId(p.id)?'210/297':'120/166');
 return '<span class="template-thumbnail-slot" data-template-thumbnail="'+esc(side+':'+p.id)+'" style="--thumbnail-ratio:'+ratio+';--thumbnail-paper:'+esc(p.palette[0])+'" aria-hidden="true"><span class="template-thumbnail-placeholder"><i></i><i></i><i></i></span></span>';
}
function templateThumbnailHTML(side,id){
 const scope=lang+'|'+new Date().toISOString().slice(0,10);
 if(scope!==templateThumbnailCacheScope){templateThumbnailCache.clear();templateThumbnailCacheScope=scope}
 const key=side+':'+id;
 if(templateThumbnailCache.has(key))return templateThumbnailCache.get(key);
 const p=side==='cover'?coverPreset(id):preset(id);
 const html=(side==='cover'?coverThumbnail(p):interiorThumbnail(p)).replace(/<img\b[^>]*>/gi,tag=>tag.replace(/\sloading="[^"]*"/i,'').replace(/\sdecoding="[^"]*"/i,'').replace(/^<img\b/i,'<img loading="lazy" decoding="async"'));
 templateThumbnailCache.set(key,html);return html;
}
function queueTemplateThumbnailFrame(){
 if(!templateThumbnailFrame&&templateThumbnailPending.size)templateThumbnailFrame=requestAnimationFrame(hydrateTemplateThumbnailFrame);
}
function hydrateTemplateThumbnailFrame(){
 templateThumbnailFrame=0;
 const slots=[...templateThumbnailPending].filter(el=>el.isConnected&&el.dataset.thumbnailReady!=='true');
 templateThumbnailPending=new Set(slots);
 // Prioritise visible cards over the prefetch margin; cap heavy work per paint.
 const nearest=slots.map(el=>{const rect=el.getBoundingClientRect();return {el,distance:Math.max(0,-rect.bottom,rect.top-window.innerHeight)}}).sort((a,b)=>a.distance-b.distance).slice(0,2);
 const mounted=[],coverFrames=[];
 for(const {el} of nearest){
  templateThumbnailPending.delete(el);templateThumbnailObserver?.unobserve(el);
  const [side,id]=el.dataset.templateThumbnail.split(':');
  const html=templateThumbnailHTML(side,id);
  if(!html)continue;
  el.innerHTML=html;el.dataset.thumbnailReady='true';
  mounted.push(...el.querySelectorAll('.legacy-preview'));coverFrames.push(...el.querySelectorAll('.cover-picker-frame'));
 }
 registerLegacyPreviewNodes(mounted);registerCoverPickerFrames(coverFrames);
 queueTemplateThumbnailFrame();
}
function initTemplateThumbnails(){
 templateThumbnailObserver?.disconnect();
 if(templateThumbnailFrame){cancelAnimationFrame(templateThumbnailFrame);templateThumbnailFrame=0}
 templateThumbnailPending.clear();
 const slots=[...document.querySelectorAll('[data-template-thumbnail]:not([data-thumbnail-ready])')];
 if(!slots.length)return;
 if(typeof IntersectionObserver!=='undefined'){
  templateThumbnailObserver=new IntersectionObserver(entries=>{
   for(const entry of entries){if(entry.isIntersecting&&entry.target.isConnected)templateThumbnailPending.add(entry.target);else templateThumbnailPending.delete(entry.target)}
   queueTemplateThumbnailFrame();
  },{root:null,rootMargin:'240px 0px',threshold:0});
  slots.forEach(el=>templateThumbnailObserver.observe(el));
 }else{slots.forEach(el=>templateThumbnailPending.add(el));queueTemplateThumbnailFrame()}
}
function templatePicker(side,active,{excludeCurrent=false}={}){
 return '<div class="preset-grid '+(side==='inside'?'interior-presets':'')+'">'+availableTemplatePresets(side).filter(p=>!excludeCurrent||p.id!==active).map(p=>'<button type="button" class="preset-choice '+(p.id===active?'selected':'')+'" data-action="template-inspect" data-key="'+side+':'+p.id+'" aria-pressed="'+(p.id===active)+'">'+templateThumbnailSlot(side,p)+'<small>'+esc(p.name())+'</small>' +'</button>').join('')+'</div>';
}
function currentDesignTemplate(side,d){
 const p=(side==='cover'?coverPreset:preset)(d[side]),colors=d[side+'Colors'],label=side==='cover'?tr('Coperta ta actuală','Ваша текущая обложка','Your current cover'):tr('Interiorul tău actual','Ваш текущий интерьер','Your current interior');
 const thumbnail=templateThumbnailSlot(side,p);
 return '<section class="current-design-section"><h3>'+label+'</h3><button type="button" class="preset-choice current-design-card" data-action="template-inspect" data-key="'+esc(side+':'+p.id)+'" data-current-template="true" aria-label="'+esc(label+' · '+p.name())+'"><span class="current-design-thumb">'+thumbnail+'</span><small>'+esc(p.name())+'</small></button></section>';
}
function coverHelpButton(){return '<button type="button" class="setup-cover-help" style="appearance:none;display:inline-flex;align-items:center;justify-content:flex-end;gap:4px;min-height:44px;min-width:0;margin-inline-start:auto;padding:4px 0;border:0;background:transparent;color:var(--accent);font:inherit;font-size:12px;font-weight:600;line-height:1.25;text-align:start;cursor:pointer" data-action="template-cover-help" aria-haspopup="dialog"><span style="font-size:13px;line-height:1;flex:none" aria-hidden="true">ⓘ</span><span style="min-width:0;overflow-wrap:break-word">'+tr('Ce este coperta?','Что такое обложка?','What is a cover?')+'</span></button>'}
function setupCoverHelp(){if(!businessHost||designBusiness&&path()!=='/business/cabinet')return;modalKey='template-cover-help';popupHost().innerHTML='<div class="overlay" data-overlay><section class="modal billing-modal" role="dialog" aria-modal="true" aria-labelledby="setup-cover-title"><div class="top"><div class="bigicon"><span aria-hidden="true" style="font-size:21px">ⓘ</span></div><button type="button" class="iconbtn" data-action="close" aria-label="'+tr('Închide','Закрыть','Close')+'">'+icon('close')+'</button></div><h2 id="setup-cover-title">'+tr('Ce este coperta?','Что такое обложка?','What is a cover?')+'</h2><p>'+(designBusiness?tr('Când se lansează directorul public Broșura.md, coperta va fi cardul afacerii tale în catalog. Clienții apasă pe copertă ca să deschidă broșura și să vadă produsele, serviciile și datele tale de contact.','Когда откроется публичный каталог Broșura.md, обложка станет карточкой вашей компании. Нажав на неё, клиенты откроют брошюру и увидят ваши товары, услуги и контакты.','When the public Broșura.md directory launches, the cover will be your business’s card in the directory. Customers tap it to open your brochure and see your products, services and contact details.'):tr('Coperta este imaginea de prezentare a broșurii tale în directorul public Broșura.md, unde clienții pot descoperi afacerea ta. Este prima impresie pe care o creezi și ocazia de a atrage atenția, de a te diferenția de alte afaceri și de a invita clienții să deschidă broșura. Interiorul este pagina în care prezinți afacerea, produsele și serviciile tale.','Обложка — это карточка вашей брошюры в публичном каталоге Broșura.md, где клиенты могут найти вашу компанию. Она создаёт первое впечатление и помогает привлечь внимание, выделиться среди других компаний и заинтересовать клиентов вашей брошюрой. Внутри брошюры вы представляете свою компанию, товары и услуги.','The cover is your brochure’s display card in the public Broșura.md directory, where customers can discover your business. It creates the first impression and gives you the opportunity to attract attention, stand out from other businesses and invite customers to open your brochure. The interior is the page where you present your business, products and services.'))+'</p><div class="setup-cover-screenshot" style="width:100%;aspect-ratio:16/9;border:1px solid var(--line);border-radius:10px;background:var(--dash-subtle,var(--paper));overflow:hidden" data-cover-directory-screenshot aria-hidden="true"></div><button type="button" class="btn secondary" data-action="close">OK</button></section></div>';beginPreviewHistory('popup');lockPopup()}
function setupTemplateGallery(){
 const side=designSide==='cover'?'cover':'inside';
 return '<section class="studio-controls setup-template-gallery"><h2>'+tr('Explorează șabloanele','Посмотрите шаблоны','Explore templates')+'</h2><p>'+tr('Deschide un șablon complet cu exemple înainte să creezi broșura ta.','Откройте готовый пример до создания своей брошюры.','Explore a complete example before creating your own brochure.')+'</p><p>'+tr('Poți schimba șablonul oricând, fără să pierzi informațiile, produsele sau serviciile afacerii tale.','Шаблон можно изменить в любое время без потери информации, товаров или услуг.','Change your template anytime without losing your business information, products or services.')+'</p><div class="setup-template-toolbar" style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin:16px 0;min-width:0"><div class="studio-tabs" style="margin:0;flex:0 0 auto;flex-wrap:nowrap"><button type="button" class="btn '+(side==='cover'?'':'secondary')+'" style="white-space:nowrap;width:auto;padding-inline:9px" data-action="template-setup-side" data-key="cover">'+tr('Copertă','Обложка','Cover')+'</button><button type="button" class="btn '+(side==='inside'?'':'secondary')+'" style="white-space:nowrap;width:auto;padding-inline:9px" data-action="template-setup-side" data-key="inside">'+tr('Interior','Внутри','Interior')+'</button></div>'+(side==='cover'?coverHelpButton():'')+'</div>'+templatePicker(side,setupTemplateChoices[side])+'</section>';
}
function selectedTemplateDraft(d,side,id){
 const p=(side==='cover'?coverPreset:preset)(id),next=normalizedDesign(d||{});
 if(next[side]!==p.id){next[side]=p.id;next[side+'Colors']=[...p.palette];if(side==='inside'){next.layout=p.layout;next.showBanner=p.banner}}
 return next;
}
// Distinct fictional identities, shared by each interior/cover pair only.
const luxuryDemoBrands=Object.freeze({'eclipse':'Aurelle Joaillerie','opaline':'Serein Wellness','horizon':'Nocturne Dining','origami':'Nacre Nail Atelier','musee':'Studio Arven','elan':'Liora Rituals','atelier-magazine':"Atelier D’Or",'heritage-arch':'Domaine Emeraude','nouveau-bento':'Nouveau Studio','alabaster-glass':'Alabaster Clinique'});
// Independent fictional examples for the recent template collection. Stock photographs are illustrative; not customer businesses.
const distinctTemplateDemos=Object.freeze({"the-residence":["NORDHAUS MOBILIER","furniture",["Acasă începe cu detaliile.","Дом начинается с деталей.","Home begins with the details."],["Mobilier contemporan, realizat la comandă pentru locuințe.","Современная мебель на заказ для дома.","Contemporary made-to-order furniture for the home."],[8583594,7535028,25237143],[["product",12800,["Canapea modulară","Модульный диван","Modular sofa"],["Tapițerie la alegere · 3 module","Обивка на выбор · 3 модуля","Choice of upholstery · 3 modules"],1],["product",3400,["Măsuță de cafea","Журнальный столик","Coffee table"],["Lemn natural · finisaj mat","Натуральное дерево · матовая отделка","Natural wood · matte finish"],2],["service",450,["Consultație mobilier","Консультация по мебели","Furniture consultation"],["Măsurători și recomandări · 60 min","Замеры и рекомендации · 60 мин","Measurements and recommendations · 60 min"]],["service",850,["Montaj la domiciliu","Сборка на дому","Home assembly"],["Montaj și reglaje la fața locului","Сборка и регулировка на месте","On-site assembly and adjustment"]]]],"the-index":["CLARIS OPTIC","optics",["Vezi lumea cu claritate.","Смотрите на мир ясно.","See the world clearly."],["Rame de ochelari, lentile și ajustări personalizate.","Оправы, линзы и индивидуальная подгонка очков.","Eyewear, lenses and personalised frame fitting."],[5201933,5766564,5766531],[["product",890,["Rame Classic","Оправы Classic","Classic frames"],["Acetat ușor · culori variate","Лёгкий ацетат · разные цвета","Lightweight acetate · assorted colours"],1],["product",650,["Lentile monofocale","Однофокусные линзы","Single-vision lenses"],["Preț pentru o pereche","Цена за пару","Price per pair"]],["service",150,["Ajustare ramă","Подгонка оправы","Frame fitting"],["Reglare pentru confort","Регулировка для удобства","Adjustment for comfort"],2],["service",100,["Înlocuire plăcuțe nazale","Замена носоупоров","Nose pad replacement"],["Montaj inclus","Установка включена","Fitting included"]]]],"orbit-atelier":["PETAL & STEM","flowers",["Flori pentru fiecare poveste.","Цветы для каждой истории.","Flowers for every story."],["Florărie de atelier cu buchete sezoniere și decor floral.","Цветочная мастерская: сезонные букеты и декор.","Floristry studio with seasonal bouquets and floral styling."],[5410124,4612210,6912870],[["product",480,["Buchet de sezon","Сезонный букет","Seasonal bouquet"],["Selecție de flori proaspete","Подбор свежих цветов","Selection of fresh flowers"],1],["product",390,["Buchet cu floarea-soarelui","Букет подсолнухов","Sunflower bouquet"],["Flori luminoase, ambalaj natural","Яркие цветы, натуральная упаковка","Bright flowers, natural wrapping"],2],["service",900,["Decor floral pentru masă","Цветочный декор стола","Table floral styling"],["Compoziție adaptată evenimentului","Композиция для вашего события","Arrangement tailored to your occasion"]],["service",120,["Livrare buchet","Доставка букета","Bouquet delivery"],["În Chișinău, la ora stabilită","По Кишинёву, к назначенному времени","In Chișinău, at the agreed time"]]]],"the-fold":["FIL & AIGUILLE","tailoring",["Croială care te reprezintă.","Крой, который отражает вас.","Tailoring that feels like you."],["Atelier de croitorie, ajustări și piese vestimentare la comandă.","Ателье пошива, ремонта и одежды на заказ.","Tailoring atelier for alterations and made-to-measure clothing."],[5830695,5830692,6461161],[["service",180,["Scurtare pantaloni","Укорочение брюк","Trouser hemming"],["Finisaj adaptat materialului","Отделка по типу ткани","Finish matched to the fabric"],1],["service",350,["Ajustare sacou","Подгонка пиджака","Jacket alterations"],["Probă și ajustări de croială","Примерка и корректировка кроя","Fitting and cut adjustment"]],["service",950,["Fustă la comandă","Юбка на заказ","Made-to-measure skirt"],["Croială după măsurători","Пошив по меркам","Cut to your measurements"],2],["service",250,["Înlocuire fermoar","Замена молнии","Zip replacement"],["Pentru articole vestimentare","Для предметов одежды","For garments"]]]],"the-dossier":["BALANCE CONTABILITATE","accounting",["Ordine în cifre. Claritate în decizii.","Порядок в цифрах. Ясность в решениях.","Order in numbers. Clarity in decisions."],["Servicii contabile pentru antreprenori și întreprinderi mici.","Бухгалтерские услуги для предпринимателей и малого бизнеса.","Bookkeeping and accounting for entrepreneurs and small businesses."],[8297220,8296948,6694492],[["service",950,["Contabilitate lunară","Ежемесячный учёт","Monthly bookkeeping"],["Pachet pentru activități mici","Пакет для малого бизнеса","Package for small businesses"],1],["service",450,["Consultație contabilă","Бухгалтерская консультация","Accounting consultation"],["Analiza situației · 60 min","Разбор ситуации · 60 мин","Review of your situation · 60 min"],2],["service",600,["Raport financiar","Финансовый отчёт","Financial report"],["Pregătire pe baza documentelor","Подготовка по документам","Preparation from your records"]],["service",350,["Organizarea documentelor","Систематизация документов","Document organisation"],["Verificare și clasificare","Проверка и классификация","Review and classification"]]]],"marquee-studio":["FRAMEWORK PHOTO","photography",["Păstrăm momente, nu doar imagini.","Сохраняем моменты, а не только кадры.","We preserve moments, not just images."],["Studio foto independent pentru portrete și producție vizuală.","Независимая фотостудия: портреты и визуальный контент.","Independent studio for portraits and visual production."],[17094508,32092180,36697258],[["service",950,["Portret de studio","Студийный портрет","Studio portrait"],["60 min · 8 imagini editate","60 мин · 8 обработанных фото","60 min · 8 edited photos"],1],["service",1600,["Ședință de brand personal","Съёмка личного бренда","Personal branding session"],["Plan vizual și selecție de imagini","Визуальный план и подбор кадров","Visual planning and image selection"],2],["service",1200,["Fotografie de produs","Предметная съёмка","Product photography"],["Pachet de 10 cadre","Пакет из 10 кадров","Package of 10 shots"]],["service",350,["Retuș suplimentar","Дополнительная ретушь","Additional retouching"],["Pachet de 5 imagini","Пакет из 5 изображений","Pack of 5 images"]]]],"quadrant-house":["LUMEN OBJECTS","lighting",["Lumina schimbă atmosfera.","Свет меняет атмосферу.","Light changes the atmosphere."],["Corpuri de iluminat decorative și consultanță pentru spații.","Декоративные светильники и консультации по освещению.","Decorative lighting and lighting consultations."],[10508622,15857173,15258325],[["product",1450,["Pendul minimalist","Минималистичный подвесной светильник","Minimal pendant"],["Lumină caldă · finisaj metalic","Тёплый свет · металлическая отделка","Warm light · metal finish"],1],["product",1980,["Pendul din sticlă","Стеклянный подвесной светильник","Glass pendant"],["Sticlă decorativă","Декоративное стекло","Decorative glass"],2],["service",420,["Plan de iluminat","План освещения","Lighting plan"],["Consultație pentru o cameră","Консультация для одной комнаты","Consultation for one room"]],["service",250,["Montaj corp iluminat","Монтаж светильника","Light fitting installation"],["Montaj standard, un corp","Стандартный монтаж одного светильника","Standard installation, one fixture"]]]],"the-letter":["PAPYR & INK","books",["Gânduri care merită păstrate.","Мысли, которые стоит сохранить.","Thoughts worth keeping."],["Papetărie de design, agende și cadouri pentru scris.","Дизайнерская канцелярия, ежедневники и подарки.","Designer stationery, planners and writing gifts."],[7718715,7718820,15422290],[["product",240,["Set de papetărie","Канцелярский набор","Stationery set"],["Accesorii pentru birou","Аксессуары для рабочего стола","Desk accessories"],1],["product",320,["Agendă de planificare","Ежедневник-планер","Daily planner"],["Format A5 · pagini nedatate","Формат A5 · недатированные страницы","A5 · undated pages"],2],["service",90,["Personalizare copertă","Персонализация обложки","Cover personalisation"],["Inițiale sau nume","Инициалы или имя","Initials or name"]],["service",160,["Ambalare set cadou","Упаковка подарочного набора","Gift set wrapping"],["Hârtie decorativă și mesaj","Декоративная бумага и послание","Decorative paper and message"]]]],"capsule-studio":["PAWS & BUBBLES","pet-grooming",["Îngrijire blândă pentru prietenul tău.","Бережный уход за вашим другом.","Gentle care for your best friend."],["Salon de grooming pentru câini, cu servicii adaptate blănii.","Салон груминга для собак с учётом типа шерсти.","Dog grooming salon with coat-specific care."],[6131568,6816850,6130995],[["service",480,["Grooming complet","Комплексный груминг","Full groom"],["Spălare, uscare și tuns","Мытьё, сушка и стрижка","Wash, dry and trim"],2],["service",260,["Periaj și descurcare","Расчёсывание и распутывание","Brushing and detangling"],["Îngrijire delicată a blănii","Бережный уход за шерстью","Gentle coat care"],1],["service",100,["Tăiere unghii","Стрижка когтей","Nail trimming"],["Programare scurtă","Короткая процедура","Short appointment"]],["product",180,["Perie pentru blană","Щётка для шерсти","Coat brush"],["Model pentru îngrijire acasă","Для домашнего ухода","For home grooming"]]]]});
function applyDistinctTemplateDemo(b,id){
 const demo=distinctTemplateDemos[id];if(!demo)return b;
 const [brand,cat,slogan,overview,photos,rows]=demo,localize=values=>Object.fromEntries(['ro','ru','en'].map((l,n)=>[l,values[n]])),pic=(n,w=900)=>'https://images.pexels.com/photos/'+photos[n]+'/pexels-photo-'+photos[n]+'.jpeg?auto=compress&cs=tinysrgb&w='+w;
 b.name=brand;b.cat=cat;b.headline=localize(slogan);b.desc=localize(overview);b.contacts={...b.contacts,slogan:localize(slogan)};b.logo='';b.coverPhoto=pic(0);b.coverExampleCategory=categories[cat];
 b.items=rows.map(([type,price,title,description,photo],n)=>['sample-'+id+'-'+n,title[0],title[1],price,cat,title[2],Number.isInteger(photo)?pic(photo,600):'',false,tr(type==='product'?'Produse':'Servicii',type==='product'?'Товары':'Услуги',type==='product'?'Products':'Services'),localize(description),price,true,false,type,null,undefined,null]);
 const features=demoItemFeatures(b.items,id);b.design={...b.design,...features,logo:'',banner:b.coverPhoto,coverImage:b.coverPhoto,showBanner:true,templateText:{announcement:localize(['Descoperă ofertele și noutățile noastre din această săptămână.','Узнайте о наших предложениях и новинках этой недели.','Discover our offers and updates this week.'])}};
 b.content={...b.content,about:b.desc,comparisons:demoComparison({photos:{p1:pic(1,900)}}),gallery:photos.map((_,n)=>pic(n,900))};
 return b;
}
function templateExampleBusiness(side,id){
 const p=(side==='cover'?coverPreset:preset)(id),agencyId=side==='cover'?agencyCoverId(p.id):agencyInteriorId(p.id),industry=agencyId||legacyInteriorExamples[side==='cover'?coverInteriorPairs[p.id]:p.id]||'nordic-linen',source=agencySamples[industry],b=legacyExampleBusiness(p,side,industry);
 if(!b||!source)return null;
 const matchingInside=side==='inside'?p.id:(coverInteriorPairs[p.id]||agencyId||'editorial');
 const matchingCover=side==='cover'?p.id:(interiorCoverPairs[matchingInside]||'left-split');
 const cp=coverPreset(matchingCover),ip=preset(matchingInside);
 if(Object.hasOwn(luxuryDemoBrands,matchingInside))b.name=luxuryDemoBrands[matchingInside];
 if(matchingInside==='the-residence')b.name='CASA FORMA';
 if(matchingInside==='the-index')b.name='LINEA STUDIO';
 if(matchingInside==='orbit-atelier')b.name='LUNA RITUAL';
 if(matchingInside==='the-fold')b.name='FORMA & FIL';
 if(matchingInside==='the-dossier')b.name='CLINICA NOVA';
 if(matchingInside==='marquee-studio')b.name='MOTION LAB';
 
 
 
 if(matchingInside==='quadrant-house')b.name='FORM OBJECTS';
 
 if(matchingInside==='the-letter')b.name='CAFÉ ÉCRIT';
 if(matchingInside==='capsule-studio')b.name='FLOW LAB';
 
 // Horizon demonstration only: match each course to its own photograph.
 if(matchingInside==='horizon'){
  const coursePhotos=[
   'https://images.unsplash.com/photo-1769638913675-49d0fc2ca54c',
   'https://images.unsplash.com/photo-1715227909815-9370f4f404b0',
   'https://images.unsplash.com/photo-1582391123232-6130296f1fcd',
   source.photos.p1.split('?')[0],
   'https://images.unsplash.com/photo-1633964913295-ceb43826e7c9',
   'https://images.unsplash.com/photo-1762631176801-76ceba0814ab'
  ];
  const order=legacyExampleIndustries[industry].order;
  b.items=b.items.map((item,n)=>{const url=coursePhotos[order[n]];return url?item.map((value,index)=>index===6?url+'?auto=format&fit=crop&w=900&q=85':value):item});
 }
 if(['atelier-magazine','heritage-arch','nouveau-bento','alabaster-glass'].includes(matchingInside)){
  const data={
   'atelier-magazine':{intro:['Bijuterii de atelier și creații personalizate.','Ювелирные изделия и индивидуальные заказы.','Fine jewellery and bespoke atelier pieces.'],announce:['Vizite exclusiv pe bază de programare privată.','Посещения только по предварительной записи.','Private appointments by reservation only.'],photos:{0:source.photos.p1,1:source.photos.p2,2:source.photos.cover}},
   'heritage-arch':{intro:['Reședință de patrimoniu și experiențe private.','Историческая резиденция и частные мероприятия.','Heritage residence and private experiences.'],announce:['Vizite ghidate la domeniu în fiecare weekend.','Экскурсии по поместью каждые выходные.','Guided estate visits every weekend.'],entries:[['Tur privat al domeniului','Частная экскурсия','Private estate tour',450,source.photos.cover],['Vizită arhitecturală','Архитектурная экскурсия','Architectural visit',650,source.photos.p1],['Eveniment privat','Частное мероприятие','Private event',null,'']]},
   'nouveau-bento':{intro:['Design interior contemporan și amenajări personalizate.','Современный дизайн интерьеров.','Contemporary interiors and bespoke design.'],announce:['Acceptăm proiecte noi de amenajare pentru 2027.','Принимаем новые проекты на 2027 год.','Accepting new interior projects for 2027.'],photos:{0:source.photos.p1,1:source.photos.p2,2:source.photos.cover}},
   'alabaster-glass':{intro:['Estetică, wellness și ritualuri de îngrijire.','Эстетика, велнес и уход.','Aesthetics, wellness and restorative care.'],announce:['Consultații estetice gratuite în luna decembrie.','Бесплатные эстетические консультации в декабре.','Complimentary aesthetic consultations in December.'],photos:{}}
  }[matchingInside];
  b.headline=Object.fromEntries(['ro','ru','en'].map((l,n)=>[l,data.intro[n]]));b.desc={...b.headline};
  if(data.entries){b.items=data.entries.map((x,n)=>['sample-'+matchingInside+'-'+n,x[0],x[1],x[3],b.cat,x[2],x[4],false,tr('Experiențe','Впечатления','Experiences'),{},x[3],true,false,'service']);}
  else {const order=legacyExampleIndustries[industry].order;b.items=b.items.map((item,n)=>item.map((v,k)=>k===6?(data.photos[order[n]]||''):v));}
  b.referenceAnnouncement=data.announce;
 }
 if(agencyId){b.name=source.copy[lang]?.brand||source.copy.ro.brand;b.headline=Object.fromEntries(['ro','ru','en'].map(l=>[l,source.copy[l].tagline]));b.desc={...b.headline}}
 b.design=normalizedDesign({inside:ip.id,cover:cp.id,insideColors:ip.palette,coverColors:cp.palette,coverImage:b.coverPhoto||source.photos.cover,banner:source.photos.cover,featuredIds:b.design.featuredIds,popularIds:b.design.popularIds,customTextBlocks:{'custom-text-demo':{title:'',text:tr('Ai întrebări sau dorești mai multe detalii? Contactează-ne direct. Suntem aici să te ajutăm.','Есть вопросы или нужны подробности? Свяжитесь с нами напрямую. Мы будем рады помочь.','Have questions or need more details? Contact us directly. We are happy to help.'),align:'center',style:'outline'}},sections:['profile','social','announcement','products','services','custom-text-demo','comparison','about','gallery']});
 b.bg=b.design.insideColors[0];b.fg=b.design.insideColors[1];b.slug='template-preview-'+p.id;b.published=false;b.demoContacts=true;b.contacts={...b.contacts,phones:['+37379123456'],email:'contact@example.com',whatsappNumbers:['+37379123456'],viberNumbers:['+37379123456']};
 b.design.templateText={announcement:Object.fromEntries(['ro','ru','en'].map((l,n)=>[l,(b.referenceAnnouncement||templateDemoAnnouncements[industry])[n]])),...(industry==='kinetic-studio'?{coverBadge:{ro:'6 REFORMERE MAX.',ru:'ДО 6 РЕФОРМЕРОВ',en:'6 REFORMERS MAX'}}:{}),...(industry==='espresso-crumb'?{stampTop:{ro:'PROASPĂT',ru:'СВЕЖИЙ',en:'FRESH'},stampMiddle:{ro:'100%',ru:'100%',en:'100%'},stampBottom:{ro:'ARABICA',ru:'АРАБИКА',en:'ARABICA'}}:{})};b.content={about:b.desc,comparisons:demoComparison(source),gallery:[...new Set(Object.values(source.photos))],hours:Array.from({length:7},(_,i)=>({open:i<6,from:'09:00',to:'18:00'}))};
 if(Object.hasOwn(premiumInteriorMap,matchingInside)){b.design.logo=source.photos.p1||source.photos.cover;b.logo=b.design.logo;b.contacts={...b.contacts,addressPublic:true,address:tr('Adresă demonstrativă · Chișinău, Moldova','Пример адреса · Кишинёв, Молдова','Sample address · Chișinău, Moldova'),socials:{Instagram:'https://www.instagram.com/',Facebook:'https://www.facebook.com/'}};}
 if(b.referenceAnnouncement||bespokeFourIds.has(matchingInside)||shapeFourIds.has(matchingInside)||sculpturalFourIds.has(matchingInside)){b.design.logo='';b.logo='';}
 if(matchingInside==='pearl-studio')return pearlLandingDemo(b);
 if(matchingInside==='ticket')return roasteryLandingDemo(b);
 if(matchingInside==='pinboard'||matchingInside==='splitview')return kilnLandingDemo(b,matchingInside);
 if(matchingInside==='poster')return posterStudioDemo(b);
 if(matchingInside==='kinetic-studio')return kineticStudioDemo(b);
 if(matchingInside==='darkroom')return darkroomDemo(b);
 if(matchingInside==='lightwell')return lightwellDemo(b);
 if(matchingInside==='ink-current')return inkCurrentDemo(b);
 if(matchingInside==='paralel')return modoDemo(b);
 if(matchingInside==='carte')return carteDemo(b);
 if(matchingInside==='counterpoint')return counterpointDemo(b);
 if(matchingInside==='ratecard')return ratecardDemo(b);
 if(matchingInside==='ledger-list')return ledgerDemo(b);
 if(matchingInside==='classic-pricelist')return classicPriceDemo(b);
 if(matchingInside==='kilometru')return kilometruDemo(b);
 if(matchingInside==='vitrine')return vitrineDemo(b);
 return applyDistinctTemplateDemo(b,matchingInside);
}
// The homepage phones and all normal previews use the same fictional catalogues.
// Illustrative photography: Unsplash (1509042239860-f550ce710b93, 1495474472287-4d71bcdd2085,
// 1511920170033-f8396924c348, 1555507036-ab1f4038808a, 1509440159596-0249088772ff,
// 1484723091739-30a097e8f929, 1610701596007-11502861dcfa, 1578749556568-bc2c40e68b61,
// 1603199506016-b9a594b593c0); Pexels (4042775, 19924906, 6611403, 8066078).
function expandedLandingCatalogue(b,id,rows){
 const localized=([ro,ru,en])=>({ro,ru,en}),image=key=>key?location.origin+'/assets/'+key+'.webp':'';
 b.items=rows.map(([key,kind,title,desc,group,price,old,photo,pack,note],index)=>{
  const info=note?cleanItemNote({label:tr('Ingrediente','Ингредиенты','Ingredients'),text:tr(...note)}):null;
  const offer=Number.isFinite(old)&&price<old,deadline=offer&&rows.findIndex(r=>Number.isFinite(r[6])&&r[5]<r[6])===index;
  // Demo discounts may have a deadline; packages never stack with discounts.
  return ['sample-'+id+'-'+key,title[0],title[1],price,b.cat,title[2],image(photo),offer,tr(...group),localized(desc),offer?old:price,true,false,kind,deadline?new Date(Math.floor(Date.now()/86400000)*86400000+7*86400000).toISOString():null,undefined,info,null,pack||null];
 });
 const sections=b.design.sections, catalog=sections.filter(k=>k==='products'||k==='services');
 // The three landing examples show announcements directly below the profile, then the catalogue.
 // Preserve the section arrangement of the other template examples.
 const leading=['profile',...(['ticket','pearl-studio','darkroom','splitview'].includes(id)?['announcement']:[]),...catalog];
 b.design={...b.design,featuredIds:[],popularIds:[],sections:[...leading,...sections.filter(k=>!leading.includes(k))]};
 b.contacts={...b.contacts,addressPublic:true,address:tr('Adresă demonstrativă · Chișinău, Moldova','Пример адреса · Кишинёв, Молдова','Sample address · Chișinău, Moldova'),socials:{Instagram:'https://www.instagram.com/',Facebook:'https://www.facebook.com/'}};
 b.content={...b.content,gallery:[...new Set([b.coverPhoto,...b.items.map(i=>i[6])].filter(Boolean))]};
 return b;
}
// Pearl Studio: original template and matched cover share this illustrative, photo-verified wellness catalogue.
// Pexels sources: 6899538 (studio), 3985323 (facial), 5240809 (mask), 6663574 (gua sha),
// 5619457 (equipment), 6629609 (aroma massage), 6560266 (hot stones), 6663376 (head),
// 5240640 (feet), 16038186 (serum), 8015873 (cream), 40557468 (essential oil).
function pearlLandingDemo(b){
 const face=['Îngrijire facială','Уход за лицом','Facial care'],body=['Masaj & corp','Массаж и уход за телом','Massage & body'],relax=['Ritualuri de relaxare','Ритуалы расслабления','Relaxation rituals'],home=['Îngrijire acasă','Домашний уход','Home care'];
 const rows=[
  ['hydration','service',['Ritual facial hidratant','Увлажняющий уход за лицом','Hydrating facial ritual'],['60 min · îngrijire delicată și hidratare adaptată tipului de ten.','60 мин · деликатный уход и увлажнение по типу кожи.','60 min · gentle care and hydration tailored to your skin type.'],face,650,650,'pearl-hydration',{unit:'procedure',rows:[{qty:3,total:1750},{qty:5,total:2750}]}],
  ['mask','service',['Mască facială calmantă','Успокаивающая маска для лица','Soothing facial mask'],['45 min · curățare blândă, aplicarea unei măști și îngrijire finală.','45 мин · мягкое очищение, нанесение маски и завершающий уход.','45 min · gentle cleansing, mask application and finishing care.'],face,390,480,'pearl-mask'],
  ['gua-sha','service',['Masaj facial Gua Sha','Массаж лица гуаша','Gua Sha facial massage'],['40 min · masaj cu piatră Gua Sha și ulei facial.','40 мин · массаж камнем гуаша и маслом для лица.','40 min · Gua Sha stone massage with facial oil.'],face,480,480,'pearl-gua-sha'],
  ['facial','service',['Îngrijire facială cu aparatură','Аппаратный уход за лицом','Device-assisted facial treatment'],['50 min · evaluarea pielii și procedură cosmetică adaptată tenului.','50 мин · оценка кожи и косметическая процедура по её типу.','50 min · skin assessment and a tailored cosmetic treatment.'],face,790,790,'pearl-facial'],
  ['aroma','service',['Masaj aromaterapeutic','Ароматерапевтический массаж','Aromatherapy massage'],['60 min · masaj de relaxare cu ulei aromatic și mișcări lente.','60 мин · расслабляющий массаж с ароматическим маслом и плавными движениями.','60 min · relaxing massage with aromatic oil and slow movements.'],body,750,750,'pearl-aroma',{unit:'session',rows:[{qty:3,total:2000},{qty:5,total:3150},{qty:10,total:5900}]}],
  ['stones','service',['Masaj cu pietre calde','Массаж горячими камнями','Hot stone massage'],['75 min · pietre de bazalt încălzite și masaj de relaxare.','75 мин · тёплые базальтовые камни и расслабляющий массаж.','75 min · warmed basalt stones and a relaxing massage.'],body,850,1000,'pearl-stones'],
  ['scalp','service',['Masaj capilar','Массаж головы','Scalp massage'],['30 min · masaj delicat al scalpului într-o atmosferă liniștită.','30 мин · мягкий массаж головы в спокойной обстановке.','30 min · gentle scalp massage in a tranquil setting.'],relax,330,330,'pearl-scalp'],
  ['feet','service',['Masaj de relaxare pentru picioare','Расслабляющий массаж стоп','Relaxing foot massage'],['30 min · masaj al tălpilor cu cremă hidratantă.','30 мин · массаж стоп с увлажняющим кремом.','30 min · foot massage with moisturising cream.'],relax,300,300,'pearl-feet'],
  ['serum','product',['Ser facial hidratant','Увлажняющая сыворотка для лица','Hydrating facial serum'],['30 ml · ser lejer pentru rutina zilnică de îngrijire a tenului.','30 мл · лёгкая сыворотка для ежедневного ухода за кожей лица.','30 ml · lightweight serum for daily facial care.'],home,340,420,'pearl-serum'],
  ['cream','product',['Cremă hidratantă','Увлажняющий крем','Moisturising cream'],['50 ml · cremă de îngrijire zilnică a pielii.','50 мл · крем для ежедневного ухода за кожей.','50 ml · daily moisturising skin cream.'],home,310,310,'pearl-cream'],
  ['oil','product',['Ulei esențial aromatic','Ароматическое эфирное масло','Aromatic essential oil'],['10 ml · pentru difuzorul de aromaterapie; a nu se aplica nediluat pe piele.','10 мл · для аромадиффузора; не наносить на кожу в неразбавленном виде.','10 ml · for an aromatherapy diffuser; do not apply undiluted to skin.'],home,180,180,'pearl-oil']
 ];
 b.coverPhoto=location.origin+'/assets/pearl-hero.webp';b.logo='';b.headline={ro:'Ritualuri de relaxare și îngrijire personală',ru:'Ритуалы расслабления и ухода за собой',en:'Relaxation and personal care rituals'};
 b.desc={ro:'Un spa dedicat îngrijirii faciale, masajului și momentelor de relaxare. Alege ritualul potrivit sau un pachet de ședințe.',ru:'Спа для ухода за лицом, массажа и расслабления. Выберите подходящий ритуал или пакет сеансов.',en:'A spa dedicated to facial care, massage and relaxation. Choose your ritual or a session package.'};
 b.contacts={...b.contacts,slogan:b.headline};
 b.design={...b.design,logo:'',banner:b.coverPhoto,coverImage:b.coverPhoto,sections:['profile','social','announcement','services','products',...b.design.sections.filter(k=>!['profile','social','announcement','services','products'].includes(k))]};
 b.design.templateText={...b.design.templateText,announcement:{ro:'Programări deschise pentru ritualurile faciale și pachetele de masaj.',ru:'Открыта запись на уход за лицом и пакеты массажа.',en:'Bookings open for facial rituals and massage packages.'}};
 // Keep the explicitly labelled slider demonstration without inventing a cosmetic result.
 b.content={...b.content,about:b.desc,comparisons:demoComparison({photos:{p1:location.origin+'/assets/pearl-hydration.webp'}})};
 return expandedLandingCatalogue(b,'pearl-studio',rows);
}
function roasteryLandingDemo(b){
 const coffee=['Cafea','Кофе','Coffee'],pastries=['Patiserie & brunch','Выпечка и бранч','Pastries & brunch'],shop=['Pentru acasă','Для дома','For home'],workshops=['Ateliere & degustări','Мастер-классы и дегустации','Workshops & tastings'];
 const rows=[
  ['flat','product',['Flat White House Blend','Флэт уайт House Blend','Flat White House Blend'],['Espresso dublu, lapte texturat; note de caramel și ciocolată.','Двойной эспрессо, взбитое молоко; ноты карамели и шоколада.','Double espresso with textured milk; caramel and chocolate notes.'],coffee,55,55,'cafe-flat',null,['Cafea, lapte. Lapte vegetal disponibil la cerere.','Кофе, молоко. Растительное молоко по запросу.','Coffee, milk. Plant milk available on request.']],
  ['espresso','product',['Espresso de origine','Эспрессо моносорт','Single-origin espresso'],['Boabe atent selectate, prăjire în loturi mici, extracție proaspătă.','Отборные зёрна, обжарка малыми партиями, свежая экстракция.','Carefully selected small-batch beans, freshly extracted.'],coffee,42,42,'cafe-filter'],
  ['filter','product',['Cafea filtru de sezon','Сезонный фильтр-кофе','Seasonal filter coffee'],['Arome fructate și corp delicat; întreabă barista despre originea zilei.','Фруктовые ноты и мягкое тело; уточните сорт дня у бариста.','Fruity notes and a delicate body; ask the barista about today’s origin.'],coffee,65,65,''],
  ['croissant','product',['Croissant cu unt','Круассан со сливочным маслом','Butter croissant'],['Foietaj auriu, copt în fiecare dimineață.','Золотистое слоёное тесто, свежая выпечка каждое утро.','Golden laminated pastry, baked every morning.'],pastries,48,60,'cafe-croissant',null,['Făină de grâu, unt, lapte.','Пшеничная мука, масло, молоко.','Wheat flour, butter, milk.']],
  ['toast','product',['French toast cu fructe','Французский тост с фруктами','French toast with fruit'],['Pâine brioche, banane, afine și sirop.','Бриошь, бананы, черника и сироп.','Brioche, banana, blueberries and syrup.'],pastries,125,125,'cafe-toast',null,['Grâu, ouă, lapte, fructe.','Пшеница, яйца, молоко, фрукты.','Wheat, eggs, milk, fruit.']],
  ['tart','product',['Tartă cu espresso','Тарт с эспрессо','Espresso tart'],['Cremă fină cu espresso și cacao; porție individuală.','Нежный крем с эспрессо и какао; индивидуальная порция.','Smooth espresso and cocoa cream; individual portion.'],pastries,78,78,''],
  ['bread','product',['Pâine cu maia','Хлеб на закваске','Sourdough loaf'],['Crustă crocantă, fermentare lentă; aproximativ 500 g.','Хрустящая корочка, медленная ферментация; около 500 г.','Crisp crust, slow fermentation; approximately 500 g.'],shop,65,65,'cafe-bread',null,['Făină de grâu, apă, sare.','Пшеничная мука, вода, соль.','Wheat flour, water, salt.']],
  ['beans','product',['Boabe House Blend · 250 g','Зёрна House Blend · 250 г','House Blend beans · 250 g'],['Cafea de specialitate pentru prepararea acasă; prăjire medie.','Спешелти-кофе для дома; средняя обжарка.','Specialty coffee for home brewing; medium roast.'],shop,220,220,''],
  ['tasting','service',['Degustare de cafea','Дегустация кофе','Coffee tasting'],['60 min · degustare ghidată a trei origini și explicații despre aromă.','60 мин · дегустация трёх сортов с гидом и объяснение вкусов.','60 min · guided tasting of three origins and their flavour profiles.'],workshops,180,180,'cafe-v60',{unit:'session',rows:[{qty:3,total:490},{qty:5,total:750}]}],
  ['barista','service',['Atelier Barista','Мастер-класс бариста','Barista workshop'],['90 min · tehnica espresso, texturarea laptelui și bazele preparării cafelei.','90 мин · техника эспрессо, текстура молока и основы приготовления кофе.','90 min · espresso technique, milk texturing and coffee basics.'],workshops,350,350,'',{unit:'lesson',rows:[{qty:3,total:950},{qty:5,total:1450}]}]
 ];
 b.coverPhoto=location.origin+'/assets/cafe-flat.webp';b.design={...b.design,banner:b.coverPhoto,coverImage:b.coverPhoto};
 b.design.templateText={...b.design.templateText,announcement:{ro:'Atelierele de cafea sunt deschise pentru rezervări.',ru:'Открыта запись на кофейные мастер-классы.',en:'Coffee workshops are open for reservations.'}};
 b.content={...b.content,comparisons:demoComparison({photos:{p1:b.coverPhoto}})};
 return expandedLandingCatalogue(b,'ticket',rows);
}
function kilnLandingDemo(b,id){
 const ceramic=['Ceramică','Керамика','Ceramics'],decor=['Textile & decor','Текстиль и декор','Textiles & décor'],workshops=['Ateliere creative','Творческие мастер-классы','Creative workshops'];
 const rows=[
  ['cups','product',['Set 2 căni Espresso „Fika”','Набор 2 чашек эспрессо Fika','Fika espresso cup set (2)'],['Ceramică în tonuri naturale, interior glazurat; fiecare piesă are o textură unică.','Керамика в природных тонах, глазурь внутри; у каждой чашки своя фактура.','Natural-toned ceramics, glazed inside; each cup has its own texture.'],ceramic,540,540,'kiln-cups'],
  ['plates','product',['Set farfurii „Nord”','Набор тарелок Nord','Nord plate set'],['Glazură minerală albastră, margini finisate manual. Set de 4 piese.','Голубая минеральная глазурь, края ручной отделки. Набор из 4 предметов.','Blue mineral glaze, hand-finished edges. Set of four.'],ceramic,740,890,'kiln-plates'],
  ['bowl','product',['Bol de servire „Sienna”','Сервировочная чаша Sienna','Sienna serving bowl'],['Exterior texturat și interior glazurat; fiecare bol este lucrat individual.','Фактурная внешняя поверхность и глазурь внутри; каждая чаша сделана вручную.','Textured exterior and glazed interior; each bowl is individually made.'],ceramic,890,890,'kiln-bowl'],
  ['vase','product',['Vază amforă „Oslo”','Ваза-амфора Oslo','Oslo amphora vase'],['32 cm · gresie mată și nuanțe naturale. Produs la comandă.','32 см · матовая керамика в природных оттенках. Изготовление на заказ.','32 cm · matte stoneware in natural shades. Made to order.'],ceramic,1280,1280,''],
  ['linen','product',['Față de masă din in','Льняная скатерть','Linen tablecloth'],['150 × 240 cm · in natural prespălat, nuanță ecru.','150 × 240 см · постиранный лён, оттенок экрю.','150 × 240 cm · prewashed natural linen in ecru.'],decor,1650,1650,''],
  ['candle','product',['Suport lumânare „Monolith”','Подсвечник Monolith','Monolith candle holder'],['Formă sculpturală din lut ars, finisaj mat.','Скульптурная форма из обожжённой глины, матовая отделка.','Sculptural fired clay with a matte finish.'],decor,420,420,''],
  ['pottery','service',['Modelare la roata olarului','Лепка на гончарном круге','Pottery wheel workshop'],['90 min · înveți să modelezi un vas. Lutul și instrumentele sunt incluse.','90 мин · научитесь формовать сосуд. Глина и инструменты включены.','90 min · learn to shape a vessel. Clay and tools included.'],workshops,450,450,'kiln-workshop',{unit:'session',rows:[{qty:3,total:1200},{qty:5,total:1850}]}],
  ['glaze','service',['Decor și glazurare','Декор и глазурование','Decoration & glazing'],['60 min · personalizează piesa cu motive și glazuri alese.','60 мин · украсьте изделие выбранными узорами и глазурью.','60 min · personalise your piece with selected patterns and glazes.'],workshops,320,320,'kiln-glaze',{unit:'session',rows:[{qty:3,total:850},{qty:5,total:1350}]}],
  ['bespoke','service',['Ceramică la comandă','Керамика на заказ','Bespoke ceramics'],['Consultație pentru o piesă personalizată; stabilim forma și finisajul împreună.','Консультация по индивидуальному изделию; согласуем форму и отделку.','Consultation for a bespoke piece; agree the shape and finish together.'],workshops,250,250,'']
 ];
 b.coverPhoto=location.origin+'/assets/kiln-cups.webp';b.logo=location.origin+'/assets/kiln-plates.webp';
 b.design={...b.design,logo:b.logo,banner:b.coverPhoto,coverImage:b.coverPhoto};
 b.design.templateText={...b.design.templateText,announcement:{ro:'Locuri disponibile la atelierele de ceramică. Rezervă o ședință.',ru:'Есть места на мастер-классы по керамике. Запишитесь на занятие.',en:'Places available at our ceramics workshops. Reserve a session.'}};
 b.content={...b.content,comparisons:demoComparison({photos:{p1:b.coverPhoto}})};
 return expandedLandingCatalogue(b,id,rows);
}
function enrichDarkroomLandingDemo(b){
 const repair=['Restaurare','Восстановление','Restoration'],workshops=['Laborator & ateliere','Лаборатория и мастер-классы','Lab & workshops'],equipment=['Accesorii','Аксессуары','Accessories'];
 const rows=[
  ['0','service',['Revizie aparat de 35 mm','Обслуживание камеры 35 мм','35 mm camera service'],['Curățare, verificarea obturatorului și schimbarea garniturilor.','Чистка, проверка затвора и замена уплотнителей.','Cleaning, shutter testing and new light seals.'],repair,620,750,'darkroom-camera-v2'],
  ['1','service',['Curățare obiectiv manual','Чистка ручного объектива','Manual lens cleaning'],['Curățare optică și verificarea mecanismului de focalizare.','Чистка оптики и проверка механизма фокусировки.','Optical cleaning and focus mechanism check.'],repair,420,420,''],
  ['meter','service',['Verificare expunere','Проверка экспозиции','Exposure meter check'],['Verificarea fotometrului și a măsurării luminii.','Проверка экспонометра и замера света.','Light meter and exposure measurement check.'],repair,180,180,''],
  ['film-lab','service',['Developare film alb-negru','Проявка чёрно-белой плёнки','Black-and-white film development'],['Developare manuală a unei role de 35 mm; scanare disponibilă separat.','Ручная проявка одной катушки 35 мм; сканирование отдельно.','Hand development of one 35 mm roll; scanning available separately.'],workshops,200,200,'',{unit:'session',rows:[{qty:3,total:540},{qty:5,total:850}]}],
  ['class','service',['Atelier fotografie analog','Мастер-класс по аналоговой фотографии','Analogue photography workshop'],['90 min · alegerea filmului, expunere, focalizare și exerciții practice.','90 мин · выбор плёнки, экспозиция, фокусировка и практика.','90 min · film selection, exposure, focusing and practical exercises.'],workshops,350,350,'darkroom-workshop',{unit:'lesson',rows:[{qty:3,total:950},{qty:5,total:1450}]}],
  ['scan','service',['Scanare negative 35 mm','Сканирование негативов 35 мм','35 mm negative scanning'],['Fișiere digitale de înaltă rezoluție; tarif per rolă.','Цифровые файлы высокого разрешения; цена за катушку.','High-resolution digital files; price per roll.'],workshops,150,150,''],
  ['2','product',['Obiectiv 50 mm f/1.8','Объектив 50 мм f/1.8','50 mm f/1.8 lens'],['Obiectiv manual verificat și pregătit pentru un nou aparat.','Проверенный объектив с ручной фокусировкой.','A tested manual lens ready for another camera.'],equipment,950,950,'darkroom-lens-v2'],
  ['roll','product',['Film foto 35 mm','Фотоплёнка 35 мм','35 mm film roll'],['O rolă de film pentru aparate analogice. Disponibilitatea depinde de stoc.','Одна катушка плёнки для аналоговых камер. Наличие зависит от запаса.','One film roll for analogue cameras. Availability depends on stock.'],equipment,180,210,'darkroom-film'],
  ['strap','product',['Curea pentru aparat foto','Ремень для фотоаппарата','Camera strap'],['Curea reglabilă pentru transport confortabil.','Регулируемый ремень для удобной переноски.','Adjustable strap for comfortable carrying.'],equipment,220,220,'']
 ];
 return expandedLandingCatalogue(b,'darkroom',rows);
}
function posterStudioDemo(b){
 // Afiș uses this one catalogue in the landing phone, gallery, and owner template picker.
 // Illustrative sample photos (Pexels): 25599825, 8769173, 35341644, 6111580, 8769166,
 // 18075031, 7928341, 6339398, 6339645, 4028197, 8033043. Original hero: Unsplash 1518611012118-696072aa579a.
 const image=id=>location.origin+'/assets/poster-'+id+'.webp';
 b.coverPhoto=image('hero');b.design={...b.design,banner:b.coverPhoto,coverImage:b.coverPhoto};
 const photoByItem=['starter','regular','dropin','private','combined','duo'];
 const existing=b.items.map((row,index)=>{const item=[...row];item[6]=image(photoByItem[index]);return item});
 const session=existing.find(i=>i[5]==='Private Reformer Coaching');
 if(session)session[18]={unit:'session',rows:[{qty:3,total:1800},{qty:5,total:2850},{qty:10,total:5400}]};
 const group=(ro,ru,en)=>tr(ro,ru,en);
 const service=(id,[ro,ru,en],price,category,[rdesc,rudesc,edesc],photo,pack=null)=>['sample-poster-'+id,ro,ru,price,b.cat,en,image(photo),false,category,{ro:rdesc,ru:rudesc,en:edesc},price,true,false,'service',null,undefined,null,null,pack];
 const pilates=service('mat-session',['Pilates în grup','Групповой пилатес','Group mat Pilates'],250,group('Pilates la saltea','Пилатес на коврике','Mat Pilates'),['50 de minute · grup restrâns. Exerciții pentru postură, echilibru și tonus.','50 минут · небольшая группа. Упражнения для осанки, равновесия и тонуса.','50 minutes · small group. Exercises for posture, balance and strength.'],'mat',{unit:'session',rows:[{qty:3,total:690},{qty:5,total:1050},{qty:10,total:1900}]});
 const mobility=service('mobility',['Stretching și mobilitate','Растяжка и мобильность','Stretching & mobility'],200,group('Mobilitate','Мобильность','Mobility'),['45 de minute de stretching ghidat și mobilitate articulară.','45 минут растяжки и упражнений на подвижность суставов.','45 minutes of guided stretching and joint mobility exercises.'],'mobility');
 const accessories=group('Accesorii Pilates','Аксессуары для пилатеса','Pilates accessories');
 const products=[
  ['band',['Bandă elastică','Эластичная лента','Resistance band'],150,120,['Bandă pentru exerciții de rezistență și tonifiere.','Лента для упражнений с сопротивлением.','Band for resistance and toning exercises.'],'band'],
  ['mat',['Saltea Pilates','Коврик для пилатеса','Pilates mat'],590,590,['Saltea confortabilă pentru antrenamente la sol.','Удобный коврик для тренировок на полу.','Comfortable mat for floor workouts.'],'mat-product'],
  ['bottle',['Sticlă pentru apă','Бутылка для воды','Water bottle'],180,180,['Sticlă reutilizabilă pentru antrenamente.','Многоразовая бутылка для тренировок.','Reusable bottle for training.'],'bottle']
 ].map(([id,[ro,ru,en],old,price,[rdesc,rudesc,edesc],photo])=>['sample-poster-product-'+id,ro,ru,price,b.cat,en,image(photo),price<old,accessories,{ro:rdesc,ru:rudesc,en:edesc},old,true,false,'product',null,undefined,null,null,null]);
 b.items=[pilates,...(session?[session]:[]),...existing.filter(i=>i!==session),mobility,...products];
 b.design={...b.design,sections:b.design.sections.filter(k=>k!=='announcement').map(k=>k==='products'?'services':k==='services'?'products':k)};
 return b;
}
function kineticStudioDemo(b){
 const accessories=tr('Accesorii Pilates','Аксессуары для пилатеса','Pilates accessories');
 const products=[
  ['band',150,['Bandă elastică','Эластичная лента','Resistance band'],['Rezistență medie, lungime 150 cm.','Среднее сопротивление, длина 150 см.','Medium resistance, 150 cm long.']],
  ['ring',390,['Inel Pilates','Кольцо для пилатеса','Pilates ring'],['Diametru de 38 cm, cu mânere moi.','Диаметр 38 см, мягкие ручки.','38 cm diameter with padded grips.']],
  ['mat',590,['Saltea Pilates','Коврик для пилатеса','Pilates mat'],['Grosime de 10 mm, cu curea de transport.','Толщина 10 мм, в комплекте ремень для переноски.','10 mm thick with a carry strap.']],
  ['ball',180,['Minge Pilates','Мяч для пилатеса','Pilates ball'],['Minge moale de 25 cm pentru exerciții de echilibru.','Мягкий мяч диаметром 25 см для упражнений на равновесие.','Soft 25 cm ball for balance exercises.']]
 ];
 const privateSession=b.items.find(i=>i[5]==='Private Reformer Coaching');
 if(privateSession)privateSession[18]={unit:'session',rows:[{qty:4,total:2400},{qty:8,total:4400}]};
 const matPilates=tr('Pilates la saltea','Пилатес на коврике','Mat Pilates');
 b.items.unshift(['sample-kinetic-mat-session','Pilates în grup','Групповой пилатес',250,b.cat,'Group mat Pilates','',false,matPilates,{ro:'50 de minute într-un grup mic. Mobilitate, echilibru și exerciții pentru întregul corp.',ru:'50 минут в небольшой группе. Подвижность, баланс и упражнения для всего тела.',en:'50 minutes in a small group. Mobility, balance and full-body exercises.'},250,true,false,'service',null,undefined,null,null,{unit:'session',rows:[{qty:3,total:690},{qty:5,total:1050},{qty:10,total:1900}]}]);
 for(const [id,price,title,[ro,ru,en]] of products){
  const discount=id==='band',current=discount?120:price;
  b.items.push(['sample-kinetic-'+id,title[0],title[1],current,b.cat,title[2],'',discount,accessories,{ro,ru,en},price,true,false,'product',null,undefined,null,null,null]);
 }
 const sections=b.design.sections;
 b.design.sections=sections.map(k=>k==='products'?'services':k==='services'?'products':k);
 return b;
}
function modoDemo(b){
 // Pexels sample photos: 18809788, 5178009, 6135629, 7446922, 5128235.
 const L=([ro,ru,en])=>({ro,ru,en}),img=k=>location.origin+'/assets/modo-'+k+'.webp';
 const brow=['Sprâncene','Брови','Brows'],lash=['Gene','Ресницы','Lashes'];
 const rows=[
  [['Pensat și stilizare','Коррекция и укладка бровей','Brow shaping'],['30 min · formă adaptată fizionomiei, pensat și finisare.','30 мин · форма по типу лица, коррекция и укладка.','30 min · brow shaping and finishing tailored to your face.'],180,180,'brow',brow,{unit:'session',rows:[{qty:3,total:480},{qty:5,total:750}]}],
  [['Vopsire sprâncene','Окрашивание бровей','Brow tint'],['35 min · nuanță personalizată pentru un rezultat natural.','35 мин · индивидуальный оттенок для естественного результата.','35 min · customised tint for a natural finish.'],220,250,'tint',brow,null],
  [['Extensii gene clasic 1D','Классическое наращивание 1D','Classic lash extensions'],['90 min · extensii individuale pentru un efect delicat și natural.','90 мин · индивидуальное наращивание с естественным эффектом.','90 min · individual extensions for a subtle, natural effect.'],550,550,'lashes',lash,null],
  [['Întreținere extensii','Коррекция наращённых ресниц','Lash refill'],['60 min · completarea extensiilor și refacerea formei.','60 мин · заполнение и восстановление формы ресниц.','60 min · refill and reshape existing lash extensions.'],350,350,'refill',lash,null]
 ];
 b.name='ARC Brow Studio';b.cat='beauty';b.city='Chișinău';b.logo='';b.coverPhoto=img('hero');
 b.headline=L(['Frumusețe în fiecare detaliu.','Красота в каждой детали.','Beauty in every detail.']);
 b.desc=L(['Exemplu de studio independent pentru sprâncene și gene. Serviciile și tarifele sunt demonstrative.','Пример независимой студии бровей и ресниц. Услуги и цены приведены для примера.','Example of an independent brow and lash studio. Services and prices are illustrative.']);
 b.coverExampleCategory=L(['Sprâncene & gene','Брови и ресницы','Brows & lashes']);b.contacts={...b.contacts,slogan:b.headline,addressPublic:true,address:tr('Adresă demonstrativă · Chișinău, Moldova','Пример адреса · Кишинёв, Молдова','Sample address · Chișinău, Moldova')};
 b.items=rows.map(([title,desc,price,old,photo,group,pack],n)=>['sample-modo-'+n,title[0],title[1],price,b.cat,title[2],img(photo),price<old,tr(...group),L(desc),old,true,false,'service',null,undefined,null,null,pack]);
 b.design={...b.design,logo:'',banner:b.coverPhoto,coverImage:b.coverPhoto,showBanner:true,featuredIds:[],popularIds:[],sections:['profile','services','comparison','about','social','gallery']};
 b.content={...b.content,about:b.desc,gallery:['hero','brow','tint','lashes','refill'].map(img),comparisons:[{before:img('brow'),after:img('brow'),demo:true,demoMonochrome:true}]};
 return b;
}
function carteDemo(b){
 const L=([ro,ru,en])=>({ro,ru,en}),img=k=>location.origin+'/assets/carte-'+k+'.webp';
 const teas=['Ceaiuri de origine','Чай по сортам','Single-origin teas'],rituals=['Degustări','Дегустации','Tastings'],wares=['Accesorii','Аксессуары','Accessories'];
 const rows=[
  [['Sencha de primăvară','Весенняя сенча','Spring sencha'],['Ceai verde, note vegetale delicate. Pachet de 50 g.','Зелёный чай с нежными растительными нотами. Упаковка 50 г.','Green tea with delicate vegetal notes. 50 g pack.'],170,170,'leaves','product',teas],
  [['Oolong de munte','Горный улун','Mountain oolong'],['Aromă florală și final catifelat. Pachet de 50 g.','Цветочный аромат и мягкое послевкусие. Упаковка 50 г.','Floral aroma and a velvety finish. 50 g pack.'],190,220,'','product',teas],
  [['Ceai negru Assam','Чёрный чай Ассам','Assam black tea'],['Corp bogat și note de malț. Pachet de 50 g.','Насыщенный вкус и солодовые ноты. Упаковка 50 г.','Rich body and malty notes. 50 g pack.'],125,125,'','product',teas],
  [['Ceainic ceramic','Керамический чайник','Ceramic teapot'],['Ceainic pentru infuzii lente, 250 ml.','Чайник для медленного заваривания, 250 мл.','Teapot for slow infusions, 250 ml.'],490,490,'pot','product',wares],
  [['Degustare ghidată','Дегустация с ведущим','Guided tasting'],['Trei sortimente, 45 de minute. Descoperă metode de infuzare și arome diferite, cu ghid.','Три сорта, 45 минут. Познакомьтесь со способами заваривания и разными ароматами с ведущим.','Three teas over 45 minutes. Discover different brewing methods and aromas with a guide.'],180,180,'hero','service',rituals],
  [['Atelier de infuzare','Мастер-класс по завариванию','Brewing workshop'],['O sesiune practică pentru a învăța temperatura, dozarea și timpul de infuzare.','Практическое занятие по температуре, дозированию и времени заваривания.','A practical session on temperature, dosage and steeping time.'],260,260,'','service',rituals]
 ];
 b.name='Miez de Ceai';b.cat='cafes';b.city='Chișinău';b.logo='';b.coverPhoto=img('hero');
 b.headline=L(['Un moment pentru fiecare infuzie.','Мгновение для каждой чашки.','A moment for every infusion.']);
 b.desc=L(['Ceainărie demonstrativă cu ceaiuri și degustări. Produsele, serviciile și prețurile sunt exemple.','Демонстрационная чайная с чаем и дегустациями. Товары, услуги и цены приведены для примера.','A fictional tea room with teas and tastings. Products, services and prices are examples.']);
 b.coverExampleCategory=L(['Ceainărie de specialitate','Чайная','Specialty tea room']);b.contacts={...b.contacts,slogan:b.headline};
 b.items=rows.map(([title,desc,price,old,photo,kind,group],n)=>['sample-carte-'+n,title[0],title[1],price,b.cat,title[2],photo?img(photo):'',price<old,tr(...group),L(desc),old,true,false,kind,null,undefined,null,null,n===4?{unit:'session',rows:[{qty:2,total:320},{qty:4,total:600}]}:null]);
 b.design={...b.design,logo:'',banner:b.coverPhoto,coverImage:b.coverPhoto,showBanner:true,featuredIds:[],popularIds:[],sections:['profile','products','services','comparison','about','social','gallery']};
 b.content={...b.content,about:b.desc,gallery:[img('hero'),img('leaves'),img('pot')],comparisons:[{before:img('hero'),after:img('hero'),demo:true,demoMonochrome:true}]};
 return b;
}
function counterpointDemo(b){
 const L=([ro,ru,en])=>({ro,ru,en}),img=k=>location.origin+'/assets/counterpoint-'+k+'.webp';
 const craft=['Reglaje și întreținere','Настройка и уход','Setup and maintenance'],instruments=['Instrumente','Инструменты','Instruments'];
 const rows=[
  [['Evaluare instrument','Осмотр инструмента','Instrument assessment'],['Verificăm starea lemnului, corzile și sonoritatea.','Проверим состояние дерева, струн и звучание.','An assessment of wood, strings and tone.'],250,250,'hero','service',craft],
  [['Reglaj căluș și corzi','Настройка подставки и струн','Bridge and string setup'],['Reglaj individual pentru un răspuns echilibrat.','Индивидуальная настройка для сбалансированного звука.','Individual setup for a balanced response.'],550,650,'bridge','service',craft],
  [['Întreținere arcuș','Уход за смычком','Bow maintenance'],['Verificare și curățare.','Осмотр и чистка.','Inspection and cleaning.'],300,300,'','service',craft],
  [['Vioară de studiu','Учебная скрипка','Student violin'],['Instrument atent pregătit pentru studiu.','Инструмент, подготовленный для занятий.','A carefully set-up instrument for practice.'],3400,3400,'violins','product',instruments],
  [['Set de corzi','Комплект струн','String set'],['Alegem tensiunea potrivită instrumentului.','Подберём натяжение для инструмента.','We choose tension to suit the instrument.'],450,450,'strings','product',instruments]
 ];
 b.name='Atelier Arcuș';b.cat='arts';b.city='Chișinău';b.logo='';b.coverPhoto=img('hero');
 b.headline=L(['Fiecare notă începe cu grijă.','Каждая нота начинается с заботы.','Every note begins with care.']);
 b.desc=L(['Atelier demonstrativ de lutierie. Serviciile și prețurile sunt exemple.','Демонстрационная мастерская струнных инструментов. Услуги и цены приведены для примера.','A fictional luthier studio. Services and prices are illustrative.']);
 b.coverExampleCategory=L(['Atelier de lutierie','Мастерская скрипок','Luthier studio']);b.contacts={...b.contacts,slogan:b.headline};
 b.items=rows.map(([title,desc,price,old,photo,kind,group],n)=>['sample-counterpoint-'+n,title[0],title[1],price,b.cat,title[2],photo?img(photo):'',price<old,tr(...group),L(desc),old,true,false,kind,null,undefined,null]);
 b.design={...b.design,logo:'',banner:b.coverPhoto,coverImage:b.coverPhoto,showBanner:true,featuredIds:[],popularIds:[],templateText:{...b.design.templateText,insideCategory:b.coverExampleCategory},sections:['profile','services','products','comparison','about','social','gallery']};
 b.content={...b.content,about:b.desc,gallery:[img('hero'),img('bridge'),img('strings'),img('violins')],comparisons:[{before:img('hero-mono'),after:img('hero'),demo:true,demoMonochrome:true}]};
 return b;
}
function ratecardDemo(b){
 const L=([ro,ru,en])=>({ro,ru,en}),groom=['Tuns & îngrijire','Стрижка и уход','Groom & care'],wash=['Baie & periaj','Купание и вычёсывание','Bath & brushing'],add=['Servicii suplimentare','Дополнительные услуги','Additional services'];
 const rows=[
  ['small','service',['Tuns talie mică','Стрижка маленьких собак','Small dog groom'],['Tuns, baie și uscare.','Стрижка, купание и сушка.','Groom, bath and dry.'],groom,420,420,'',{unit:'session',rows:[{qty:3,total:1120},{qty:5,total:1750}]}],
  ['medium','service',['Tuns talie medie','Стрижка средних собак','Medium dog groom'],['Tuns și aranjarea blănii.','Стрижка и укладка шерсти.','Groom and coat styling.'],groom,580,580,''],
  ['large','service',['Tuns talie mare','Стрижка крупных собак','Large dog groom'],['Tarif adaptat blănii și taliei.','Цена зависит от размера и шерсти.','Price depends on size and coat.'],groom,null,null,''],
  ['bath','service',['Baie și uscare','Купание и сушка','Bath and dry'],['Șampon potrivit tipului de blană.','Шампунь по типу шерсти.','Shampoo suited to coat type.'],wash,290,340,''],
  ['brush','service',['Periaj profesional','Профессиональное вычёсывание','Professional brushing'],['Îndepărtarea blănii moarte.','Удаление отмершей шерсти.','Removal of loose undercoat.'],wash,220,220,''],
  ['nails','service',['Tăiere gheare','Стрижка когтей','Nail trim'],['Îngrijire delicată și atentă.','Бережный и аккуратный уход.','Gentle, careful care.'],add,90,90,''],
  ['ears','service',['Curățare urechi','Чистка ушей','Ear cleaning'],['Igienă delicată, externă.','Бережная наружная гигиена.','Gentle external cleaning.'],add,80,80,''],
  ['paw','service',['Îngrijire lăbuțe','Уход за лапами','Paw care'],['Curățare și balsam pentru pernuțe.','Очистка и бальзам для подушечек.','Cleaning and paw-pad balm.'],add,120,120,'']
 ];
 b.name='MILO PAWS';b.cat='pet-grooming';b.city='Chișinău';b.logo='';b.coverPhoto='';b.headline=L(['Salon de îngrijire pentru câini','Груминг-салон для собак','Dog grooming salon']);b.desc=L(['Îngrijire atentă, adaptată fiecărui câine. Tarife demonstrative.','Бережный уход с учётом особенностей каждой собаки. Примерные цены.','Thoughtful care tailored to each dog. Example prices.']);b.coverExampleCategory=b.headline;
 b.contacts={...b.contacts,slogan:L(['Cu blândețe, de la nas la coadă.','С заботой, от носа до хвоста.','Gentle care, nose to tail.'])};
 // Illustrative cover-only photo: Yaroslav Shuraev, Pexels 8498547.
 b.design={...b.design,logo:'',banner:'',coverImage:location.origin+'/assets/ratecard-grooming-cover.webp',showBanner:false,templateText:{...b.design.templateText,coverSubtitle:b.contacts.slogan},customTextBlocks:{},sections:['profile','services','products','about','social']};
 b.content={...b.content,about:b.desc,gallery:[],comparisons:[]};
 const result=expandedLandingCatalogue(b,'ratecard',rows);result.design.sections=['profile','services','products','about','social'];return result;
}
function ledgerDemo(b){
 const L=([ro,ru,en])=>({ro,ru,en}),individual=['Lecții individuale','Индивидуальные уроки','Individual lessons'],group=['Lecții în grup','Групповые уроки','Group lessons'],exam=['Pregătire pentru examene','Подготовка к экзаменам','Exam preparation'];
 const rows=[
  ['english','service',['Engleză individual','Английский индивидуально','Individual English'],['60 min · program adaptat nivelului tău.','60 мин · программа под ваш уровень.','60 min · tailored to your level.'],individual,280,280,'',{unit:'lesson',rows:[{qty:5,total:1250},{qty:10,total:2300}]}],
  ['french','service',['Franceză individual','Французский индивидуально','Individual French'],['60 min · gramatică și conversație.','60 мин · грамматика и разговор.','60 min · grammar and conversation.'],individual,300,350,''],
  ['conversation','service',['Conversație liberă','Разговорная практика','Conversation practice'],['45 min · dialog și vocabular practic.','45 мин · диалог и практическая лексика.','45 min · dialogue and practical vocabulary.'],individual,230,230,''],
  ['starter','service',['Engleză A1–A2','Английский A1–A2','English A1–A2'],['90 min · grup de maximum 6 cursanți.','90 мин · группа до 6 учеников.','90 min · up to 6 learners.'],group,150,150,'',{unit:'lesson',rows:[{qty:8,total:1040},{qty:12,total:1440}]}],
  ['intermediate','service',['Engleză B1–B2','Английский B1–B2','English B1–B2'],['90 min · comunicare de zi cu zi.','90 мин · повседневное общение.','90 min · everyday communication.'],group,180,180,''],
  ['club','service',['Club de conversație','Разговорный клуб','Conversation club'],['60 min · practică în grup restrâns.','60 мин · практика в малой группе.','60 min · small group practice.'],group,120,120,''],
  ['ielts','service',['Pregătire IELTS','Подготовка к IELTS','IELTS preparation'],['90 min · exerciții și simulări de examen.','90 мин · задания и пробные тесты.','90 min · practice tasks and mock exams.'],exam,420,420,''],
  ['baccalaureate','service',['Pregătire BAC','Подготовка к BAC','BAC exam preparation'],['60 min · recapitulare și teste.','60 мин · повторение и тесты.','60 min · review and practice tests.'],exam,300,300,'']
 ];
 b.name='PARLÉ';b.cat='languages';b.city='Chișinău';b.logo='';b.coverPhoto='';b.headline=L(['Cursuri de limbi străine','Языковые курсы','Language courses']);b.desc=L(['Lecții pentru copii și adulți, la toate nivelurile. Tarife demonstrative.','Уроки для детей и взрослых всех уровней. Примерные цены.','Lessons for all ages and levels. Example prices.']);b.coverExampleCategory=b.headline;
 b.contacts={...b.contacts,slogan:L(['Vorbește cu încredere.','Говорите уверенно.','Speak with confidence.'])};
 b.design={...b.design,logo:'',banner:'',coverImage:location.origin+'/assets/ledger-learning-cover.webp',showBanner:false,templateText:{...b.design.templateText,coverSubtitle:b.contacts.slogan},customTextBlocks:{},sections:['profile','services','products','about','social']};
 // Cover-only illustrative photography: Polina Tankilevitch, Pexels 8553892.
 b.content={...b.content,about:b.desc,gallery:[],comparisons:[]};
 const result=expandedLandingCatalogue(b,'ledger-list',rows);result.design.sections=['profile','services','products','about','social'];return result;
}
function classicPriceDemo(b){
 const L=([ro,ru,en])=>({ro,ru,en}),hem=['Scurtări','Укорачивание','Hems'],fit=['Ajustări','Подгонка','Alterations'],repair=['Reparații','Ремонт','Repairs'];
 const rows=[
  ['trousers','service',['Scurtare pantaloni','Укорачивание брюк','Trouser hemming'],['Tiv simplu, cu probă.','Простая подшивка с примеркой.','Simple hem with fitting.'],hem,110,110,'',{unit:'piece',rows:[{qty:3,total:290},{qty:5,total:450}]}],
  ['skirt','service',['Scurtare fustă','Укорачивание юбки','Skirt hemming'],['Tiv drept, un strat.','Прямой подол в один слой.','Straight single-layer hem.'],hem,130,130,''],
  ['jeans','service',['Scurtare blugi','Укорачивание джинсов','Jeans hemming'],['Cu păstrarea tivului original.','С сохранением оригинального подола.','Original hem retained.'],hem,150,180,''],
  ['waist','service',['Ajustare talie','Подгонка талии','Waist alteration'],['Pentru pantaloni sau fuste.','Для брюк или юбок.','For trousers or skirts.'],fit,220,220,''],
  ['sleeve','service',['Scurtare mâneci','Укорачивание рукавов','Sleeve shortening'],['Cămăși și bluze, fără căptușeală.','Рубашки и блузки без подкладки.','Unlined shirts and blouses.'],fit,160,160,''],
  ['dress','service',['Ajustare rochie la probă','Подгонка платья по фигуре','Dress fitting and alteration'],['Prețul final depinde de croi și complexitate.','Итоговая цена зависит от кроя и сложности.','The final price depends on construction and complexity.'],fit,null,null,''],
  ['zip','service',['Înlocuire fermoar','Замена молнии','Zip replacement'],['Manoperă pentru fermoar standard.','Работа по замене стандартной молнии.','Labour for a standard zip.'],repair,140,140,''],
  ['seam','service',['Reparație cusătură','Ремонт шва','Seam repair'],['Cusătură desfăcută sau întărită.','Восстановление или укрепление шва.','Restitch or reinforce a seam.'],repair,85,85,'']
 ];
 b.name='FIR DREPT';b.cat='tailoring';b.city='Chișinău';b.logo='';b.coverPhoto='';
 b.headline=L(['Croitorie și retușuri','Ателье и ремонт одежды','Tailoring & alterations']);
 b.desc=L(['Ajustări și reparații pentru hainele pe care le iubești. Tarifele sunt demonstrative.','Подгонка и ремонт любимой одежды. Цены приведены для примера.','Alterations and repairs for the clothes you love. Example prices.']);
 b.coverExampleCategory=b.headline;b.contacts={...b.contacts,slogan:L(['Detalii mici. Diferențe mari.','Маленькие детали. Большая разница.','Small details. A big difference.'])};
 // Cover-only illustrative photograph: Pavel Danilyuk, Pexels 6461151. The price list and gallery stay photo-free.
 b.design={...b.design,logo:'',banner:'',coverImage:location.origin+'/assets/classic-tailoring-cover.webp',showBanner:false,templateText:{...b.design.templateText,coverSubtitle:b.contacts.slogan},customTextBlocks:{},sections:['profile','services','products','about','social']};
 b.content={...b.content,about:b.desc,comparisons:[],gallery:[]};
 const result=expandedLandingCatalogue(b,'classic-pricelist',rows);
 result.design.sections=['profile','services','products','about','social'];return result;
}
function kilometruDemo(b){
 const L=([ro,ru,en])=>({ro,ru,en}),img=k=>location.origin+'/assets/kilometru-'+k+'.webp';
 const compact=['Compacte','Компактные','Compact'],long=['Sedan și SUV','Седаны и SUV','Saloon and SUV'],extras=['Opțiuni de preluare','Варианты выдачи','Pickup options'];
 const rows=[
  ['Volkswagen Golf',['Tarif pe zi. Compactă pentru oraș și escapade de weekend. Confirmăm perioada și punctul de preluare înainte de ridicare.','Цена за сутки. Компактный автомобиль для города и поездок на выходных. Срок и место выдачи согласовываются заранее.','Price per day. Compact for city drives and weekend trips. The rental dates and pickup point are agreed in advance.'],490,550,'golf',compact],
  ['Škoda Octavia',['Tarif pe zi. Sedan pentru drumuri mai lungi și bagaje.','Цена за сутки. Седан для дальних поездок и багажа.','Price per day. Saloon for longer drives and luggage.'],640,640,'octavia',long],
  ['Volkswagen SUV',['Tarif pe zi. Mai mult spațiu pentru pasageri și bagaje.','Цена за сутки. Больше места для пассажиров и багажа.','Price per day. Extra room for passengers and luggage.'],820,820,'suv',long],
  [['Preluare la aeroport','Выдача в аэропорту','Airport pickup'],['Stabilește punctul de întâlnire înainte de sosire. Tarif pe preluare.','Согласуйте место встречи до прилёта. Цена за выдачу.','Agree on a meeting point before arrival. Price per pickup.'],180,180,'',extras]
 ];
 b.name='LINIA 47';b.cat='car-rental';b.city='Chișinău';b.logo='';b.coverPhoto=img('golf');
 b.headline=L(['Închirieri auto, fără ocolișuri.','Прокат авто без лишних сложностей.','Car hire without the detours.']);
 b.desc=L(['Exemplu de broșură pentru închirieri auto. Tarifele și flota sunt demonstrative.','Пример брошюры проката автомобилей. Автопарк и цены приведены для примера.','A demo brochure for car hire. The fleet and rates are examples.']);
 b.coverExampleCategory=L(['Închirieri auto','Прокат автомобилей','Car hire']);b.contacts={...b.contacts,slogan:b.headline};
 b.items=rows.map(([t,desc,price,old,photo,group],n)=>{const title=Array.isArray(t)?t:[t,t,t];return ['sample-kilometru-'+n,title[0],title[1],price,b.cat,title[2],photo?img(photo):'',price<old,tr(...group),L(desc),old,true,false,'service',null,undefined,null]});
 b.demoRentalFleet=true;
 b.design={...b.design,logo:'',banner:b.coverPhoto,coverImage:b.coverPhoto,showBanner:true,sections:['profile','services','about','social','gallery']};
 b.content={...b.content,about:b.desc,gallery:[img('golf'),img('octavia'),img('suv'),img('angle')],comparisons:[]};
 return b;
}
function vitrineDemo(b){
 const L=([ro,ru,en])=>({ro,ru,en}),img=k=>location.origin+'/assets/vitrine-'+k+'.webp';
 const prints=['Reproduceri de artă','Репродукции','Art prints'],studio=['Înrămare','Оформление в раму','Framing'];
 const rows=[
  [['Iris și lăcustă','Ирис и кузнечик','Grasshopper and Iris'],['Reproducere după gravura lui Hokusai, pe hârtie mată.','Репродукция гравюры Хокусая на матовой бумаге.','A reproduction of Hokusai’s woodblock print on matte paper.'],320,380,'iris','product',prints],
  [['Flori de cireș la Yoshino','Цветение сакуры в Ёсино','Cherry Blossoms at Yoshino'],['Reproducere după gravura lui Hokusai, format A3.','Репродукция гравюры Хокусая формата A3.','An A3 reproduction of Hokusai’s woodblock print.'],390,390,'yoshino','product',prints],
  [['Înrămare la comandă','Рамы на заказ','Custom framing'],['Alege rama și passe-partout-ul potrivit lucrării tale.','Подберите раму и паспарту для вашей работы.','Choose a frame and mat that suit your artwork.'],650,650,'iris','service',studio],
  [['Consultanță pentru peretele-galerie','Консультация по оформлению стены','Gallery wall consultation'],['O schiță de amplasare pentru lucrările din colecția ta.','Схема размещения работ из вашей коллекции.','A layout plan for the artworks in your collection.'],470,470,'yoshino','service',studio]
 ];
 b.name='Ramă Botanică';b.cat='home';b.city='Chișinău';b.logo='';b.coverPhoto=img('iris');
 b.headline=L(['Artă pe hârtie. Rame pe măsură.','Искусство на бумаге. Рамы на заказ.','Art on paper. Frames made to fit.']);
 b.desc=L(['Atelier demonstrativ de înrămare și reproduceri. Imaginile sunt gravuri istorice din colecția The Met.','Демонстрационная мастерская рам и репродукций. На изображениях исторические гравюры из коллекции The Met.','A fictional framing and art print studio. The images are historical woodblock prints from The Met’s collection.']);
 b.coverExampleCategory=L(['Atelier de înrămare','Багетная мастерская','Framing studio']);
 b.contacts={...b.contacts,slogan:b.headline};
 b.items=rows.map(([title,desc,price,old,photo,kind,group],n)=>['sample-vitrine-'+n,title[0],title[1],price,b.cat,title[2],img(photo),price<old,tr(...group),L(desc),old,true,false,kind,null,undefined,null]);
 b.design={...b.design,logo:'',banner:b.coverPhoto,coverImage:b.coverPhoto,showBanner:true,sections:['profile','products','services','comparison','about','social','gallery']};
 b.content={...b.content,about:b.desc,gallery:[img('iris'),img('yoshino')],comparisons:[{before:img('iris-mono'),after:img('iris'),demo:true,demoMonochrome:true}]};
 return b;
}
function inkCurrentDemo(b){
 const L=([ro,ru,en])=>({ro,ru,en}),img=k=>location.origin+'/assets/ink-current-'+k+'.webp';
 const paper=['Hârtie decorativă','Декоративная бумага','Decorative paper'],studio=['Atelier','Мастерская','Workshop'];
 const rows=[
  [['Hârtie marmorată „Valuri”','Мраморная бумага «Волны»','Ripples marbled paper'],['Coală decorativă pentru legătorie, mape și felicitări.','Декоративный лист для переплёта, папок и открыток.','Decorative sheet for bookbinding, folders and cards.'],155,185,'flow','product',paper],
  [['Hârtie marmorată „Evantai”','Мраморная бумага «Веер»','Fan marbled paper'],['Un model fin, potrivit pentru forzațuri și coperte.','Тонкий орнамент для форзацев и обложек.','A fine pattern for endpapers and covers.'],175,175,'proof','product',paper],
  [['Atelier de marmorare pe apă','Мастер-класс по мраморированию','Paper marbling workshop'],['Alegi culorile și imprimi propriul model pe hârtie.','Выберите цвета и перенесите свой узор на бумагу.','Choose your colours and print your own pattern on paper.'],480,480,'flow','service',studio],
  [['Colecție la comandă','Коллекция на заказ','Custom paper collection'],['Propuneri de paletă și modele pentru invitații sau cărți.','Палитры и узоры для приглашений и книг.','Palette and pattern proposals for invitations or books.'],780,780,'proof','service',studio]
 ];
 b.name='Hârtie pe Apă';b.cat='home';b.city='Chișinău';b.logo='';b.coverPhoto=img('flow');
 b.headline=L(['Modele pictate pe apă, păstrate pe hârtie.','Узоры на воде, сохранённые на бумаге.','Patterns painted on water, captured on paper.']);
 b.desc=L(['Atelier demonstrativ de hârtie marmorată și legătorie. Imaginile prezintă mostre istorice, nu lucrări ale atelierului.','Демонстрационная мастерская мраморной бумаги и переплёта. На фото исторические образцы, а не работы мастерской.','A fictional paper marbling and bookbinding studio. Images show historic examples, not the studio’s work.']);
 b.coverExampleCategory=L(['Atelier de hârtie marmorată','Мастерская мраморной бумаги','Paper marbling studio']);
 b.contacts={...b.contacts,slogan:b.headline};
 b.items=rows.map(([title,desc,price,old,photo,kind,group],n)=>['sample-ink-current-'+n,title[0],title[1],price,b.cat,title[2],img(photo),price<old,tr(...group),L(desc),old,true,false,kind,null,undefined,null]);
 b.design={...b.design,logo:'',banner:b.coverPhoto,coverImage:b.coverPhoto,showBanner:true,sections:['profile','social','announcement','products','services','comparison','about','gallery'],templateText:{announcement:L(['Ateliere în grupuri mici. Întreabă-ne de următoarea sesiune.','Занятия в небольших группах. Узнайте дату следующей встречи.','Small-group workshops. Ask about the next session.'])}};
 b.content={...b.content,about:b.desc,gallery:[img('flow'),img('proof')],comparisons:[{before:img('flow-mono'),after:img('flow'),demo:true,demoMonochrome:true}]};
 return b;
}
function lightwellDemo(b){
 const L=([ro,ru,en])=>({ro,ru,en}),img=k=>location.origin+'/assets/lightwell-'+k+'.webp';
 const studio=['Atelier','Мастерская','Workshop'],home=['Obiecte','Предметы','Objects'];
 const rows=[
  [['Vitraliu la comandă','Витраж на заказ','Bespoke stained-glass panel'],['Alegem desenul și sticla în funcție de spațiul și lumina ta.','Подбираем рисунок и стекло под ваше пространство и освещение.','A design and glass selection tailored to the light in your space.'],1800,1800,'bloom','service',studio],
  [['Consultație pentru restaurare','Консультация по реставрации','Restoration consultation'],['Evaluăm sticla, îmbinările și rama înainte de a propune o intervenție.','Проверяем стекло, соединения и раму перед реставрацией.','We assess the glass, joints and frame before recommending repairs.'],350,450,'archive','service',studio],
  [['Panou decorativ pentru fereastră','Декоративное панно для окна','Decorative window panel'],['Un panou pentru interior, realizat manual, care filtrează lumina în culori calde.','Декоративная панель ручной работы окрашивает свет в тёплые тона.','A handmade interior panel that filters daylight into warm colours.'],690,690,'bloom','product',home]
 ];
 b.name='Sticla Vie';b.cat='home';b.city='Chișinău';b.logo='';b.coverPhoto=img('bloom');
 b.headline=L(['Lumină lucrată de mână.','Свет, созданный вручную.','Light, made by hand.']);
 b.desc=L(['Atelier demonstrativ de vitralii pentru locuințe și spații mici. Fotografiile din colecția The Met sunt repere vizuale, nu lucrări ale atelierului.','Демонстрационная витражная мастерская. Фотографии из коллекции The Met приведены для вдохновения и не являются работами мастерской.','A demo stained-glass studio for homes and small spaces. Photos from The Met are visual references, not the studio’s work.']);
 b.coverExampleCategory=L(['Vitralii de atelier','Витражная мастерская','Stained-glass studio']);
 b.contacts={...b.contacts,slogan:b.headline};
 b.items=rows.map(([name,desc,price,old,photo,kind,group],n)=>['sample-lightwell-'+n,name[0],name[1],price,b.cat,name[2],img(photo),price<old,tr(...group),L(desc),old,true,false,kind,null,undefined,null]);
 b.design={...b.design,logo:'',banner:b.coverPhoto,coverImage:b.coverPhoto,showBanner:true,sections:['profile','social','announcement','services','products','comparison','about','gallery'],templateText:{insideCategory:b.coverExampleCategory,announcement:L(['Programări deschise pentru consultări de vitraliu.','Открыта запись на консультации по витражам.','Consultation bookings for new stained-glass projects are open.'])}};
 b.content={...b.content,about:b.desc,gallery:[img('bloom'),img('archive')],comparisons:[{before:img('bloom-mono'),after:img('bloom'),demo:true,demoMonochrome:true}]};
 return b;
}
function darkroomDemo(b){
 const locale=([ro,ru,en])=>({ro,ru,en}),image=k=>location.origin+'/assets/darkroom-'+k+'-v2.webp';
 b.name='Cadru 36';b.cat='photography';b.city='Chișinău';b.logo='';b.coverPhoto=image('portrait');
 b.headline=locale(['O a doua viață pentru aparatele pe film.','Вторая жизнь плёночных камер.','A second life for film cameras.']);
 b.desc=locale(['Atelier demonstrativ pentru aparate analogice și obiective manuale.','Демонстрационная мастерская плёночных камер и ручных объективов.','A demo workshop for analogue cameras and manual lenses.']);
 b.coverExampleCategory=locale(['Atelier foto analog','Мастерская плёночной техники','Analogue camera workshop']);
 b.contacts={...b.contacts,slogan:b.headline};
 b.design={...b.design,logo:'',banner:b.coverPhoto,coverImage:b.coverPhoto,showBanner:true,sections:['profile','social','announcement','services','products','comparison','about','gallery'],templateText:{announcement:locale(['Adu aparatul la o verificare înainte de următoarea rolă.','Проверьте камеру перед следующей плёнкой.','Get your camera checked before your next roll.'])}};
 b.content={...b.content,about:b.desc,gallery:[image('camera'),image('lens')],comparisons:[{before:image('mono'),after:image('color'),demo:true,demoMonochrome:true}]};
 return enrichDarkroomLandingDemo(b);
}
// Build a temporary brochure from form controls. Do not call any save or upload API.
const previewFileUrls=new Map();
function previewFileUrl(file,prefix='image/'){
 if(!file?.size||!file.type.startsWith(prefix)||file.type==='image/svg+xml')return '';
 const existing=previewFileUrls.get(file);if(existing)return existing;
 const url=URL.createObjectURL(file);previewFileUrls.set(file,url);previewLocalMedia.add(url);return url;
}
function clearPreviewFiles(){for(const url of previewFileUrls.values()){URL.revokeObjectURL(url);previewLocalMedia.delete(url)}previewFileUrls.clear()}
function workspacePreviewBusiness(design){
 const b=editedBusiness();b.design=normalizedDesign(design);
 b.contacts={...b.contacts};b.content={...b.content};
 const itemRows=new Map(ownedItemRows.map(row=>[row.id,row]));
 for(const form of dirtyWorkspaceForms()){
  const f=new FormData(form);
  if(form.id==='biz-details'){
   const cat=String(f.get('category')),phone=k=>[...new Set(f.getAll(k).flatMap(splitPhones).map(normalizePhone).filter(Boolean))];
   const wa=phone('whatsapp_numbers'),vi=phone('viber_numbers'),publicAddress=f.has('address_public');
   b.name=String(f.get('name')||'').trim();b.city=String(f.get('city')||'').trim();
   if(Object.hasOwn(categories,cat))b.cat=cat;
   b.headline=readTranslated(f,'headline',b.headline);b.contacts={...b.contacts,slogan:readBusinessSlogan(f,b),phones:phone('phones'),email:String(f.get('email')||'').trim(),whatsapp:wa[0]||'',whatsappNumbers:wa,viber:vi[0]||'',viberNumbers:vi,addressPublic:publicAddress,address:publicAddress?String(f.get('address')||'').trim():''};
  }else if(form.id==='biz-social'){
   b.contacts.socials=Object.fromEntries(socialNetworks.map(([name])=>[name,safeWeb(String(f.get('social_'+name)||'').trim())]).filter(([,url])=>url));
  }else if(form.id==='biz-hours'){
   b.content.hours=hoursDays().map((_,i)=>{const from=String(f.get('from_'+i)||''),to=String(f.get('to_'+i)||'');return f.has('open_'+i)&&validTime(from)&&validTime(to)&&from!==to?{open:true,from,to}:{open:false}});
  }else if(form.id==='biz-about'){
   b.content.about=readTranslated(f,'about',businessAbout(b));
  }else if(form.id==='biz-gallery'){
   b.content.gallery=[...(Array.isArray(b.content.gallery)?b.content.gallery:[]),...f.getAll('photos').map(file=>previewFileUrl(file)).filter(Boolean)].slice(0,30);
   b.content.videos=[...videoUrls(b),...f.getAll('videos').map(file=>previewFileUrl(file,'video/')).filter(Boolean)].slice(0,10);
  }else if(form.id==='biz-comparison'){
   if(f.has('comparison_enabled')){
    const after=f.getAll('after_photo');
    b.content.comparisons=[...comparisons(b),...f.getAll('before_photo').map((file,i)=>({before:previewFileUrl(file),after:previewFileUrl(after[i])})).filter(p=>p.before&&p.after)].slice(0,MAX_COMPARISONS);
    if(!b.design.sections.includes('comparison'))b.design.sections.push('comparison');
   }else b.design.sections=b.design.sections.filter(k=>k!=='comparison');
  }else if(form.id==='biz-item'){
   const id=String(f.get('item_id')||''),row=itemRows.get(id);
   if(id&&(!row||row.moderation_hidden||row.deleted_at))continue;
   const title=readTranslated(f,'title',{ro:row?.title_ro,ru:row?.title_ru,en:row?.title_en}),desc=readTranslated(f,'desc',{ro:row?.description_ro,ru:row?.description_ru,en:row?.description_en});
   if(!id&&!title[lang])continue;
   const price=readItemPrice(f.get('price')),offer=f.has('promotion')?calculatePromotionPrice(price,String(f.get('promotion_kind')),readItemPrice(f.get('promotion_value'))):null,end=Date.parse(String(f.get('offer_end')||''));
   const key=id||'preview-new-item';
   itemRows.set(key,{...row,id:key,business_id:b.id,kind:f.get('kind'),category:String(f.get('category')||'').trim(),title_ro:title.ro,title_ru:title.ru,title_en:title.en,description_ro:desc.ro,description_ru:desc.ru,description_en:desc.en,item_note:readItemNote(f),packages:readPackages(f,true),price:Number.isFinite(price)&&price>=0?price:null,offer_price:offer,offer_ends_at:offer!==null&&Number.isFinite(end)?new Date(end).toISOString():null,...photoFields(photoEntries(form).map(r=>r.url||previewFileUrl(r.file))),destination_url:paymentDestination(String(f.get('destination_url')||'').trim())||null,published:f.has('published')});
  }
 }
 const translated=localizeBusiness({id:b.id,category_key:b.cat,brochure_content:b.content,design:b.design,contact_details:b.contacts,
  description_ro:b.desc?.ro,description_ru:b.desc?.ru,description_en:b.desc?.en,headline_ro:b.headline?.ro,headline_ru:b.headline?.ru,headline_en:b.headline?.en,
  translations:ownerPreviewTranslationRows()},[...itemRows.values()],{preview:true});
 Object.assign(b,{items:translated.items,content:translated.content,design:translated.design,contacts:translated.contacts,
  desc:translated.desc,headline:translated.headline,translatedCategories:translated.translatedCategories});
 return b;
}
function templatePreviewBusiness(side,id,mode){
 if(mode==='business'&&designBusiness&&designDraft)return workspacePreviewBusiness(selectedTemplateDraft(designDraft,side,id));
 return templateExampleBusiness(side,id);
}

function previewWorkingDesign(side,id){
 const base=designDraft||setupTemplateDesigns[side]||{};
 return {draft:selectedTemplateDraft(base,side,id),changed:new Set(),copyChanged:new Set(),open:false};
}
function previewDesignBusiness(c){
 const b=templatePreviewBusiness(c.selectionSide,c.templateId,c.mode);if(!b||!c.personalisation)return b;
 const w=c.personalisation,d=w.draft,side=c.selectionSide;
 if(c.mode==='business'&&designBusiness&&designDraft)return {...workspacePreviewBusiness(d),logo:d.logo,coverPhoto:d.coverImage||''};
 const next=normalizedDesign(b.design);next[side+'Colors']=[...d[side+'Colors']];
 if(side==='cover')next.coverTextAlignment=cleanCoverTextAlignment(d.coverTextAlignment);
 if(side==='inside'){next.announcementBackground=d.announcementBackground;next.announcementForeground=d.announcementForeground;if(w.changed.has('showBanner'))next.showBanner=d.showBanner}
 for(const key of ['coverImage','logo','banner'])if(w.changed.has(key)){next[key]=d[key];if(key==='coverImage')b.coverPhoto=d[key];if(key==='logo')b.logo=d[key]}
 for(const key of w.copyChanged){const v=d.templateText?.[key]?.[lang];if(typeof v==='string')(next.templateText[key]??={})[lang]=v;else if(next.templateText[key])delete next.templateText[key][lang]}
 return {...b,design:next};
}
function syncPreviewPersonalisation(rebuild=false){
 const c=previewContext,w=c?.personalisation,root=$('[data-preview-personalise]');if(!w||!root)return;
 root.hidden=!w.open;if(rebuild&&w.open){const y=w.panelScroll??root.scrollTop;root.innerHTML='<div class="preview-personalise-mobile-header"><strong>'+tr('Personalizează','Настроить','Personalise')+'</strong><button type="button" class="iconbtn preview-personalise-collapse" data-action="preview-personalise-collapse" aria-label="'+tr('Restrânge personalizarea','Свернуть настройки','Collapse personalisation')+'" title="'+tr('Restrânge personalizarea','Свернуть настройки','Collapse personalisation')+'"><svg viewBox="0 0 24 24" class="icon" aria-hidden="true"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button></div><div class="preview-personalisation-fields">'+designPersonalisationFields(designBusiness||c.business,w.draft,c.selectionSide,{media:!!designBusiness})+'</div>';root.scrollTop=y;w.panelScroll=undefined}
 const button=$('[data-action="preview-personalise-toggle"]');if(button)button.setAttribute('aria-expanded',String(w.open));
 if(w.open){const d=w.draft,colors=d[c.selectionSide+'Colors'];root.querySelectorAll('[data-color-index]').forEach(el=>el.value=colors[Number(el.dataset.colorIndex)]);root.querySelectorAll('.palette-option').forEach(el=>{const p=designPalettes.find(x=>x[0]===el.dataset.key);el.classList.toggle('selected',!!p&&p.slice(1).every((v,i)=>v===colors[i]))});if(c.selectionSide==='inside'){const {bg,fg}=announcementColors(d),a=root.querySelector('[data-announcement-color="announcementBackground"]'),f=root.querySelector('[data-announcement-color="announcementForeground"]'),sample=root.querySelector('.announcement-color-sample');if(a)a.value=bg;if(f)f.value=fg;if(sample){sample.style.backgroundColor=bg;sample.style.color=fg}}}
}
function refreshPersonalisedPreview(rebuild=false){
 const c=previewContext;if(!c?.personalisation)return;
 const scroll=$('.brochure-preview-scroll');if(scroll)c.scrolls[c.side+':'+c.route]=scroll.scrollTop;
 c.business=previewDesignBusiness(c);renderBrochurePreview();syncPreviewPersonalisation(rebuild);savePreviewHistoryPage();
}
function writePreviewCopy(el,reset=false){
 const c=previewContext,w=c?.personalisation,key=reset?el.dataset.templateReset:el.dataset.templateCopy;if(businessBusy||!w||c.selectionSide!=='cover'||!designCopyKeys.includes(key)||!(key.startsWith('cover')||key.startsWith('stamp')))return;
 const root=w.draft.templateText??={};if(reset){if(root[key]){delete root[key][lang];if(!Object.keys(root[key]).length)delete root[key]}const input=el.closest('.template-text-field')?.querySelector('[data-template-copy]');if(input)input.value=input.dataset.templateDefault||''}else (root[key]??={})[lang]=el.value.slice(0,1000);
 w.copyChanged.add(key);refreshPersonalisedPreview();
}
function previewPersonalisationAction(t,k,a){
 const c=previewContext;if(!c?.canApply)return false;
 if(t==='preview-personalise-toggle'||t==='preview-personalise-collapse'){if(businessBusy)return true;try{const w=c.personalisation??=previewWorkingDesign(c.selectionSide,c.templateId);const panel=$('[data-preview-personalise]');if(w.open&&panel)w.panelScroll=panel.scrollTop;w.open=t==='preview-personalise-collapse'?false:!w.open;syncPreviewPersonalisation(w.open);if(w.open)refreshPersonalisedPreview()}catch(err){console.error('Personalisation could not open',err);if(c.personalisation)c.personalisation.open=false;syncPreviewPersonalisation();toast(tr('Personalizarea nu s-a putut deschide.','Не удалось открыть настройки.','Could not open personalisation.'))}return true}
 const w=c.personalisation;if(!w||businessBusy)return false;
 if(!a.closest('[data-preview-personalise]'))return false;
 if(t==='cover-text-align'){
  const value=a.dataset.align;if(c.selectionSide!=='cover'||!coverTextKeys.includes(k)||!coverAlignments.includes(value))return true;
  const values=w.draft.coverTextAlignment??={};
  if(values[k]===value)delete values[k];else values[k]=value;
  a.closest('.cover-text-align').querySelectorAll('button').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.align===values[k])));
 }
 else if(t==='design-palette'){const p=designPalettes.find(x=>x[0]===k);if(p)w.draft[c.selectionSide+'Colors']=p.slice(1)}
 else if(t==='announcement-colors-reset'){resetDesignPalette(w.draft,c.selectionSide)}
 else if(t==='design-image-remove'&&['coverImage','logo','banner'].includes(k)){w.draft[k]='';w.changed.add(k);refreshPersonalisedPreview(true);return true}
 else return false;
 refreshPersonalisedPreview();return true;
}
function previewPersonalisationInput(el){const c=previewContext,w=c?.personalisation;if(!w||!el.closest('[data-preview-personalise]'))return false;
 if(businessBusy)return true;
 if(el.dataset.colorIndex!==undefined){const i=Number(el.dataset.colorIndex);if(i>=0&&i<4)w.draft[c.selectionSide+'Colors'][i]=hex(el.value,w.draft[c.selectionSide+'Colors'][i]);refreshPersonalisedPreview();return true}
 if(['announcementBackground','announcementForeground'].includes(el.dataset.announcementColor)){w.draft[el.dataset.announcementColor]=hex(el.value,null);refreshPersonalisedPreview();return true}return false;
}
async function previewPersonalisationChange(el){const c=previewContext,w=c?.personalisation;if(!w||!el.closest('[data-preview-personalise]'))return false;
 if(el.matches('[data-design-banner]')){if(!businessBusy){w.draft.showBanner=el.checked;w.changed.add('showBanner');refreshPersonalisedPreview(true)}return true}
 if(!el.matches('[data-upload-image]'))return false;
 const key=el.dataset.uploadImage,file=el.files?.[0];if(!file||!designBusiness||!session||businessBusy||!['coverImage','logo','banner'].includes(key))return true;
 businessBusy=true;setWorkspaceBusy(true);const apply=$('[data-action="template-preview-apply"]');if(apply)apply.disabled=true;el.disabled=true;
 try{const url=await uploadBizFile(file);if(previewContext?.personalisation===w){w.draft[key]=url;w.changed.add(key);refreshPersonalisedPreview(true)}}catch{toast(tr('Imaginea nu a putut fi încărcată.','Не удалось загрузить изображение.','Image upload failed.'));el.disabled=false}finally{businessBusy=false;setWorkspaceBusy(false);if(apply?.isConnected)apply.disabled=false}return true;
}
function templatePreviewModes(c){
 const sample=c.mode==='template';
 return '<div class="template-preview-modes" role="group" aria-label="'+tr('Comenzi de previzualizare','Управление предпросмотром','Preview controls')+'"><button type="button" class="btn secondary" data-action="template-preview-mode" data-key="template" aria-pressed="'+sample+'" aria-label="'+tr('Previzualizare șablon','Предпросмотр шаблона','Template preview')+'">'+tr('Șablon','Шаблон','Template')+'</button><button type="button" class="btn secondary" data-action="template-preview-mode" data-key="business" aria-pressed="'+!sample+'" aria-label="'+tr('Cu datele afacerii tale','С данными вашей компании','With your business details')+'">'+tr('Datele afacerii','Данные компании','Business details')+'</button><button type="button" class="btn" data-action="template-preview-publish" '+(businessBusy?'disabled':'')+'>'+tr('Publică','Опубликовать','Publish')+'</button></div>';
}
function templatePreviewControls(c){
 if(c.publicPreview)return '';
 if(c.canPublish)return templatePreviewModes(c);
 const p=(c.selectionSide==='cover'?coverPreset:preset)(c.templateId);
 const hasBusiness=!!(designBusiness&&designDraft);if(!hasBusiness&&c.canApply)return '<div class="template-preview-controls"><p>'+esc(p.name())+' · '+tr('Date demonstrative.','Демонстрационные данные.','Sample content.')+'</p></div>';
 return '';
}
async function publishTemplatePreview(){
 const c=previewContext;if(!c?.canPublish||c.publicPreview||!session||!designBusiness||path()!=='/business/cabinet')return;
 await saveWorkspace(c);
}
async function applyTemplatePreview(){
 const c=previewContext;if(!c?.templateId||!c.canApply||businessBusy)return;
 const side=c.selectionSide,id=c.templateId,w=c.personalisation;
 if(!designBusiness||!designDraft){
  setupTemplateChoices[side]=id;if(w)setupTemplateDesigns[side]=normalizedDesign(w.draft);closeModal(true);
  const gallery=$('.setup-template-gallery');if(gallery){gallery.outerHTML=setupTemplateGallery();fitLegacyPreviews()}
  toast(tr('Șablon ales pentru noua ta broșură.','Шаблон выбран для новой брошюры.','Template selected for your new brochure.'));return;
 }
 const old=designDraft,oldSide=designSide;
 businessMessage='';designStatus='';designDraft=normalizedDesign(w?.draft||selectedTemplateDraft(old,side,id));designSide=side;
 const button=$('[data-action="template-preview-apply"]');if(button){button.disabled=true;button.setAttribute('aria-busy','true');button.textContent=tr('Se aplică…','Применение…','Applying…')}
 const saved=await designAction('design-save');
 if(saved){sessionStorage.setItem('brosura-design-side',side);businessMessage=tr('Designul a fost salvat.','Дизайн сохранён.','Design saved.');closeModal(true);render();toast(businessMessage)}
 else{designDraft=old;designSide=oldSide;render();if(button?.isConnected){button.disabled=false;button.removeAttribute('aria-busy');button.textContent=tr('Aplică','Применить','Apply')}toast(designStatus||tr('Nu am putut aplica designul.','Не удалось применить дизайн.','Could not apply design.'))}
}
function switchTemplatePreview(mode){
 const c=previewContext;if(businessBusy||!c||!['template','business'].includes(mode)||mode===c.mode||(mode==='business'&&(c.publicPreview||!designBusiness||!designDraft)))return;
 savePreviewHistoryPage();c.mode=mode;const b=c.personalisation?previewDesignBusiness(c):templatePreviewBusiness(c.selectionSide,c.templateId,mode);if(!b)return;c.business=b;c.side=c.selectionSide;c.route='/'+b.slug;c.scrolls={};c.local={favorites:[],webFollows:[],alerts:[]};renderBrochurePreview();syncPreviewPersonalisation(true);pushPreviewHistoryPage();if(mode==='business')void refreshWorkspacePreviewTranslations(c);
}


function isDesktopBrochurePreview(){return matchMedia('(min-width: 761px) and (pointer: fine)').matches}
function promoteDesktopPreview(){
 if(!isDesktopBrochurePreview())return;
 const root=$('#modal-root'),overlay=root?.querySelector('.brochure-preview-overlay');if(!overlay||typeof HTMLDialogElement==='undefined')return;
 const host=document.createElement('dialog');host.className='desktop-brochure-preview-host';host.setAttribute('aria-label',overlay.getAttribute('aria-label')||'Brochure preview');
 const nodes=[...root.childNodes];root.append(host);for(const n of nodes)host.append(n);
 host.addEventListener('cancel',e=>{e.preventDefault();closeModal()});
 try{host.showModal()}catch(err){for(const n of nodes)root.insertBefore(n,host);host.remove();console.warn('Desktop preview top-layer unavailable',err)}
}
function releaseDesktopPreview(){
 const host=$('.desktop-brochure-preview-host');if(host?.open)host.close();
 const toastEl=$('#toast');if(toastEl&&host?.contains(toastEl))document.body.append(toastEl);
}
function openDesignTemplateCard(card){
 const [side,id]=String(card.dataset.key||'').split(':');
 const current=card.dataset.currentTemplate==='true'&&!!designBusiness&&designDraft?.[side]===id;
 if(!['cover','inside'].includes(side)||(!current&&!availableTemplatePresets(side).some(p=>p.id===id)))return false;
 openBrochurePreview({side,id,mode:current?'business':'template'});return true;
}
function desktopTemplateCardClick(e){
 if(!isDesktopBrochurePreview()||e.defaultPrevented||e.button!==0)return;
 const card=e.target instanceof Element?e.target.closest('button[data-action="template-inspect"]'):null;
 if(!card||card.disabled)return;
 e.preventDefault();e.stopImmediatePropagation();openDesignTemplateCard(card);
}
document.addEventListener('click',desktopTemplateCardClick,true);
function openBrochurePreview(options={}){if(previewHistoryPending){queuePreviewOpen(options);return}try{mountBrochurePreview(options);if(previewContext?.mode==='business')void refreshWorkspacePreviewTranslations(previewContext)}catch(err){console.error('Brochure preview failed',err);clearPreviewFiles();if(previewHistory)closeModal(true);else closeModalUI(true);toast(tr('Previzualizarea nu a putut fi deschisă. Încearcă din nou.','Не удалось открыть предпросмотр. Попробуйте снова.','Could not open preview. Please try again.'))}}
function mountBrochurePreview(options={}){const side=options.side||(businessTab==='design'?designSide:'inside'),id=options.id||designDraft?.[side]||setupTemplateChoices[side]||availableTemplatePresets(side)[0]?.id,mode=options.mode||(businessTab==='design'||!designBusiness?'template':'business');if(!id)return;const b=options.landingHero?landingHeroBusiness():templatePreviewBusiness(side,id,mode);if(!b){toast(tr('Șablonul nu a putut fi deschis.','Не удалось открыть шаблон.','Could not open template.'));return}previewContext={business:b,side,selectionSide:side,templateId:id,mode,publicPreview:options.publicPreview===true,canPublish:!options.publicPreview&&!!(session&&designBusiness&&designDraft&&designBusiness.access_status==='active')&&path()==='/business/cabinet',canApply:!options.publicPreview&&options.canApply!==false&&(!!options.id||!!designDraft&&businessTab==='design'),route:'/'+b.slug,local:mode==='template'?{favorites:[],webFollows:[],alerts:[]}:{favorites:[...state.favorites],webFollows:[...state.webFollows],alerts:[...state.alerts]},scrolls:{}};modalKey='design-preview';$('#modal-root').innerHTML='<section class="brochure-preview-overlay template-choice-preview" role="dialog" aria-modal="true" aria-label="'+tr('Previzualizare','Предпросмотр','Preview')+'"><div class="brochure-preview-top"><span data-preview-title></span><button type="button" class="iconbtn preview-close" data-action="close" aria-label="'+tr('Închide','Закрыть','Close')+'">'+icon('close')+'</button></div><div data-template-preview-controls></div><div class="brochure-preview-scroll"></div>'+(previewContext.canApply?'<aside class="preview-personalise-panel" data-preview-personalise hidden></aside><div class="template-preview-apply"><button type="button" class="btn secondary" data-action="preview-personalise-toggle" aria-expanded="false">'+tr('Personalizează','Настроить','Personalise')+'</button><button type="button" class="btn" data-action="template-preview-apply">'+tr('Aplică','Применить','Apply')+'</button></div>':options.landing&&side==='inside'?'<div class="template-preview-apply landing-preview-cta"><a class="btn" href="'+esc(landingTemplateStart(id))+'" data-landing-template-start>'+tr('Alege-l pentru afacerea ta','Выбрать для вашего бизнеса','Use for your business')+'</a></div>':'')+'</section><div id="preview-dialog-layer"></div>';renderBrochurePreview();promoteDesktopPreview();beginPreviewHistory();lockPopup()}
function renderBrochurePreview(){if(!previewContext)return;const c=previewContext,b=c.business,coverSide=c.side==='cover',overlay=$('.brochure-preview-overlay'),scroll=$('.brochure-preview-scroll');if(!overlay||!scroll)return;overlay.classList.toggle('show-cover',coverSide);overlay.classList.toggle('show-interior',!coverSide);const controls=$('[data-template-preview-controls]');if(controls){const html=templatePreviewControls(c);controls.hidden=!html;controls.innerHTML=html}$('[data-preview-title]').textContent=tr('Previzualizare','Предпросмотр','Preview')+' · '+(coverSide?tr('Copertă','Обложка','Cover'):tr('Interior','Внутри','Interior'));const parts=c.route.split('/').filter(Boolean),i=b.items.find(x=>x[0]===parts[1]),g=parts[1]==='category'?brochureCategoryGroup(b,parts[2]):null;scroll.innerHTML=coverSide?'<div class="brochure-preview-cover"><button type="button" class="preview-cover-open" data-action="preview-enter" aria-label="'+tr('Deschide broșura','Открыть брошюру','Open brochure')+'">'+cover(b,0)+'</button></div>':'<div class="brochure-preview-interior">'+(g?categoryPage(b,g,true):i?detail(b,i,true):brochure(b,false,true))+'</div>';scroll.scrollTop=c.scrolls[c.side+':'+c.route]||0}
function previewNavigate(p){
 if(!previewContext||previewHistoryPending)return;const c=previewContext,b=c.business;if(p!=='/'+b.slug&&!p.startsWith('/'+b.slug+'/'))return;
 if(c.side==='inside'&&c.route===p&&!previewNested)return;
 const h=previewHistory;
 if(previewNested){const target=h?.pages.get(h.depth-1);if(target&&target.context.side==='inside'&&target.context.route===p){closeModal();return}closePreviewNested();if(h){const marker=previewHistoryMarker();if(marker?.layer==='nested'){history.replaceState({...history.state,brosuraPreview:{...marker,layer:'page'}},'',h.url);h.pages.set(h.depth,previewHistorySnapshot())}}}
 savePreviewHistoryPage();
 if(h?.kind==='preview'){for(let depth=h.depth-1;depth>=1;depth--){const prior=h.pages.get(depth);if(prior?.context.mode===c.mode&&prior.context.side==='inside'&&prior.context.route===p){history.go(depth-h.depth);return}}}
 const scroll=$('.brochure-preview-scroll');if(scroll)c.scrolls[c.side+':'+c.route]=scroll.scrollTop;
 c.side='inside';c.route=p;renderBrochurePreview();pushPreviewHistoryPage()
}
function popupHost(){if(!previewContext)return $('#modal-root');const layer=$('#preview-dialog-layer'),overlay=$('.brochure-preview-overlay'),scroll=$('.brochure-preview-scroll');if(!layer||!overlay||!scroll)return $('#modal-root');if(!previewNested){previewNested={focus:document.activeElement,scrollTop:scroll.scrollTop,overflow:scroll.style.overflow};overlay.inert=true;scroll.style.overflow='hidden';addPreviewHistoryLayer()}return layer}
function closePreviewNested(){if(!previewNested)return false;const saved=previewNested;previewNested=null;const layer=$('#preview-dialog-layer'),overlay=$('.brochure-preview-overlay'),scroll=$('.brochure-preview-scroll');if(layer)layer.innerHTML='';if(overlay)overlay.inert=false;if(scroll){scroll.style.overflow=saved.overflow;scroll.scrollTop=saved.scrollTop}mediaViewer=null;modalKey='design-preview';if(saved.focus?.isConnected)saved.focus.focus({preventScroll:true});return true}
function previewToggle(type,key){if(!previewContext)return;const local=previewContext.local,list=local[type]||[];if(type!=='favorites'&&coveredAlert(key,list)){toast(coveredAlertMessage());return}const on=!list.includes(key);local[type]=on?(type!=='favorites'?addAlert(list,key):[...list,key]):list.filter(x=>x!==key);for(const button of document.querySelectorAll('.brochure-preview-overlay .selection-button'))button.outerHTML=selectionButtonMarkup(button.dataset.action,button.dataset.key,local)}

function recommendationLabel(key){return key==='popular'?tr('Popular','Популярное','Popular'):tr('Recomandat','Рекомендуем','Featured')}
function recommendationKinds(d,id){return ['featured','popular'].filter(k=>Array.isArray(d?.[k+'Ids'])&&d[k+'Ids'].includes(id))}
function recommendationBadges(d,id){const html=recommendationKinds(d,id).map(k=>{const label=templateCopy(d,k+'Badge',recommendationLabel(k)).trim();if(!label)return '';const shape=k==='featured'?'<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z"/>':'<path d="M12 22c4 0 7-3 7-7 0-3-2-5-3-6 0 3-2 3-2 3 1-5-2-8-4-10 0 4-2 6-4 9-1 2-1 3-1 4 0 4 3 7 7 7Z"/>';return '<span class="recommendation-badge recommendation-'+k+'"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round">'+shape+'</svg>'+esc(label)+'</span>'}).join('');return html?'<span class="recommendation-badges">'+html+'</span>':''}

function promotionChoiceLabel(){return tr('Promoție / Reducere','Акция / скидка','Promotion / discount')}
function promotionControl(i){
 if(i.moderation_hidden||i.deleted_at||!i.published)return '';
 const id=esc(i.id),expired=i.packages?.end&&Date.parse(i.packages.end)<=Date.now(),suffix=tr(' · Expirate',' · Истекли',' · Expired');
 const choice=(attr,label,checked,disabled)=>'<label class="recommendation-choice catalog-promo-choice" '+(disabled?'title="'+esc(packageConflict())+'"':'')+'><input type="checkbox" '+attr+'="'+id+'" '+(checked?'checked ':'')+(disabled?'disabled':'')+'><span>'+label+'</span></label>';
 return choice('data-quick-promotion',promotionChoiceLabel(),activeOffer(i),!!i.packages)
  +choice('data-quick-packages',packageLabel()+(expired?suffix:''),i.packages&&!expired,i.offer_price!=null)
  +(i.offer_price!=null?'<button type="button" class="catalog-promo-edit" data-action="biz-promo-open" data-key="'+id+'">'+tr('Editează reducerea','Изменить скидку','Edit discount')+'</button>':'')
  +(i.packages?'<button type="button" class="catalog-promo-edit" data-package-edit="'+id+'">'+tr('Editează pachetele','Изменить пакеты','Edit packages')+'</button>':'');
}
function openQuickPackages(id,remove=false){
 if(!session||!businessHost||businessBusy)return;
 const row=ownedItemRows.find(i=>i.id===id&&i.business_id===designBusiness?.id&&i.published&&!i.moderation_hidden&&!i.deleted_at&&i.offer_price==null);
 if(!row)return;
 if(dirtyWorkspaceForms().some(f=>workspaceFormKey(f)==='biz-item:'+id))return toast(tr('Salvează mai întâi modificările acestui articol.','Сначала сохраните изменения этой позиции.','Save your edits to this item first.'));
 if(!(Number(row.price)>0)&&!remove)return toast(tr('Adaugă mai întâi prețul individual.','Сначала укажите цену за единицу.','Add the unit price first.'));
 const businessId=row.business_id,del=tr('Elimină pachetele','Удалить пакеты','Remove packages');
 modalKey='quick-packages';beginPreviewHistory('popup');
 packageDialog(packageLabel(),'<p><strong>'+esc(catalogItemTitle(row))+' · '+esc(money(row.price))+'</strong></p><form id="quick-packages">'
  +'<input type="hidden" name="price" value="'+esc(row.price)+'">'
  +(remove?'<p>'+tr('Elimini toate pachetele pentru acest articol?','Удалить все пакеты этой позиции?','Remove all packages for this item?')+'</p>':packageEditor(row,true))
  +'<p class="item-save-status" role="alert"></p><div class="quick-promotion-actions"><button type="button" class="btn secondary" data-action="close">'+tr('Anulează','Отмена','Cancel')+'</button>'
  +(!remove&&row.packages?'<button type="button" class="btn secondary" data-remove-all>'+del+'</button>':'')
  +'<button type="submit" class="btn">'+(remove?del:tr('Salvează pachetele','Сохранить пакеты','Save packages'))+'</button></div></form>');
 const form=$('#quick-packages'),status=form.querySelector('[role=alert]');
 if(!remove)syncPackageForm(form);
 form.querySelector('[data-remove-all]')?.addEventListener('click',()=>{form.querySelector('.pkg-editor').remove();form.querySelector('[data-remove-all]').remove();form.querySelector('[type=submit]').textContent=del;status.textContent=tr('Confirmi eliminarea tuturor pachetelor?','Удалить все пакеты?','Remove all packages?');remove=true});
 form.onsubmit=async event=>{
  event.preventDefault();event.stopPropagation();
  if(businessBusy||designBusiness?.id!==businessId||!session)return;
  let packages;
  try{
   packages=remove?null:readPackages(new FormData(form));
   if(!remove&&!packages)throw Error('packages');
   if(packages?.end&&Date.parse(packages.end)<=Date.now())throw Error('offer_expiry');
  }catch(err){
   status.textContent=({package_qty:tr('Alege cantități diferite.','Выберите разные количества.','Choose different quantities.'),offer_expiry:tr('Alege o dată de expirare în viitor.','Выберите будущую дату окончания.','Choose a future expiry date.'),BROSURA_INVALID_CHECKOUT_URL:tr('Verifică linkul de plată.','Проверьте ссылку на оплату.','Check the payment link.')})[err.message]||packageError();return;
  }
  businessBusy=true;setWorkspaceBusy(true);
  const buttons=[...form.querySelectorAll('button:enabled')];buttons.forEach(b=>b.disabled=true);
  try{
   const result=await designApi('rpc/brosura_quick_packages_v1','POST','',{p_business_id:businessId,p_item_id:id,p_price:row.price,p_expected:row.packages??null,p_packages:packages},true,'return=representation',12000);
   if(result?.id!==id||typeof result.live!=='boolean')throw Error('permission');
   if(designBusiness?.id!==businessId)return;
   if(form.isConnected)closeModal(true);
   row.packages=packages;
   await loadOwnedDesign(true);
   if(designBusiness?.id!==businessId)return;
   businessMessage='';
   render();
   toast(designLoadError?tr('Salvat. Reîncarcă pagina.','Сохранено. Обновите страницу.','Saved. Reload the page.'):result.live?(remove?tr('Pachetele au fost eliminate.','Пакеты удалены.','Packages removed.'):tr('Pachetele sunt active.','Пакеты активны.','Packages are live.')):tr('Salvat în schiță. Apasă Publică pentru a afișa modificările.','Сохранено в черновике. Нажмите «Опубликовать».','Saved to draft. Select Publish to show the changes.'));
  }catch{
   const message=tr('Reîncarcă pagina pentru a verifica pachetele înainte de a reîncerca.','Обновите страницу и проверьте пакеты перед повтором.','Reload and check the packages before retrying.');
   if(form.isConnected)status.textContent=message;else toast(message);
  }finally{businessBusy=false;setWorkspaceBusy(false);buttons.forEach(b=>b.disabled=false)}
 };
}
document.addEventListener('change',e=>{
 const box=e.target.closest?.('[data-quick-packages]');
 if(!box)return;
 box.checked=!box.checked;
 openQuickPackages(box.dataset.quickPackages,box.checked);
});
document.addEventListener('click',e=>{
 const edit=e.target.closest?.('[data-package-edit]');
 if(edit)openQuickPackages(edit.dataset.packageEdit);
});
function promotionTypeOptions(){return [['percent',tr('Reducere procentuală (%)','Процентная скидка (%)','Percentage discount (%)')],['amount',tr('Reducere în lei','Скидка в леях','Fixed amount off (MDL)')],['price',tr('Preț promoțional','Акционная цена','Special offer price')]]}
function calculatePromotionPrice(regular,type,value){if(regular==null||value==null||!Number.isFinite(regular)||!Number.isFinite(value)||regular<=0||value<0)return null;let price;if(type==='percent'){if(value<=0||value>100)return null;price=regular*(1-value/100)}else if(type==='amount'){if(value<=0||value>regular)return null;price=regular-value}else if(type==='price'){price=value}else return null;price=Math.round((price+Number.EPSILON)*100)/100;return price>=0&&price<regular?price:null}
function promotionEditorFields(existing,end){return '<div class="promotion-editor" data-promotion-editor><label class="field">'+tr('Tipul reducerii','Тип скидки','Discount type')+'<select data-promotion-kind name="promotion_kind">'+promotionTypeOptions().map(([k,l])=>'<option value="'+k+'" '+(k==='price'?'selected':'')+'>'+esc(l)+'</option>').join('')+'</select></label><label class="field"><span data-promotion-value-label>'+tr('Preț promoțional (MDL)','Акционная цена (MDL)','Special offer price (MDL)')+'</span><input type="number" name="promotion_value" data-promotion-value min="0" step="0.01" inputmode="decimal" required value="'+esc(existing??'')+'"></label><div class="promotion-calculation" data-promotion-result aria-live="polite"></div>'+field(tr('Oferta expiră (opțional)','Окончание акции (необязательно)','Offer ends (optional)'),'offer_end',localDateTime(end),'datetime-local')+'</div>'}
function updatePromotionEditor(editor){if(!editor)return;const type=editor.querySelector('[data-promotion-kind]').value,input=editor.querySelector('[data-promotion-value]'),label=editor.querySelector('[data-promotion-value-label]'),regular=readItemPrice(editor.closest('form')?.elements.namedItem('price')?.value),value=readItemPrice(input.value),price=calculatePromotionPrice(regular,type,value);label.textContent=type==='percent'?tr('Reducere (%)','Скидка (%)','Discount (%)'):type==='amount'?tr('Reducere (MDL)','Скидка (MDL)','Amount off (MDL)'):tr('Preț promoțional (MDL)','Акционная цена (MDL)','Special offer price (MDL)');if(type==='percent')input.max='100';else if(regular!=null&&regular>=0)input.max=String(regular);else input.removeAttribute('max');editor.querySelector('[data-promotion-result]').innerHTML=price===null?'<small>'+tr('Introdu un preț normal și o reducere validă.','Укажите обычную цену и действительную скидку.','Enter a regular price and a valid discount.')+'</small>':'<del>'+esc(money(regular))+'</del><strong>'+esc(money(price))+'</strong><span class="discount-label">−'+esc(String(Math.round((regular-price)/regular*10000)/100))+'%</span>';return price}
function quickPromotionRow(id){return ownedItemRows.find(i=>!i.packages&&i.id===id&&i.business_id===designBusiness?.id&&i.published&&!i.moderation_hidden&&!i.deleted_at)}
function openQuickPromotion(id,remove=false){if(!session||!businessHost||businessBusy)return;const row=quickPromotionRow(id);if(!row)return;const active=activeOffer(row);modalKey='quick-promotion';$('#modal-root').innerHTML='<div class="overlay" data-overlay><section class="modal quick-promotion-modal" role="dialog" aria-modal="true" aria-labelledby="quick-promotion-title"><div class="top"><h2 id="quick-promotion-title">'+promotionChoiceLabel()+'</h2><button type="button" class="iconbtn" data-action="close" aria-label="'+tr('Închide','Закрыть','Close')+'">'+icon('close')+'</button></div><p><strong>'+esc(catalogItemTitle(row))+'</strong></p><form id="quick-promotion-form"><input type="hidden" name="item_id" value="'+esc(id)+'"><input type="hidden" name="price" value="'+esc(row.price??'')+'">'+(remove&&active?'<p>'+tr('Elimini promoția? Produsul va reveni la prețul normal.','Удалить акцию? Товар вернётся к обычной цене.','Remove the promotion? The product will return to its regular price.')+'</p>':row.price==null||Number(row.price)<=0?'<p>'+tr('Adaugă mai întâi un preț normal în editorul produsului.','Сначала добавьте обычную цену в редакторе товара.','Add a regular price in the product editor first.')+'</p>':promotionEditorFields(row.offer_price,active?row.offer_ends_at:null))+'<p class="item-save-status" role="alert"></p><div class="quick-promotion-actions"><button type="button" class="btn secondary" data-action="close">'+tr('Anulează','Отмена','Cancel')+'</button>'+(active||row.offer_price!=null?'<button type="button" class="btn secondary promo-remove-button" data-action="biz-promo-remove" data-key="'+esc(id)+'">'+tr('Elimină promoția','Удалить акцию','Remove promotion')+'</button>':'')+(!remove&&Number(row.price)>0?'<button type="submit" class="btn">'+tr('Aplică promoția','Применить акцию','Apply promotion')+'</button>':'')+'</div></form></section></div>';updatePromotionEditor($('#quick-promotion-form [data-promotion-editor]'));lockPopup()}
async function saveQuickPromotion(id,remove=false,form=null){if(!session||!businessHost||businessBusy)return;const row=quickPromotionRow(id);if(!row)return;const status=$('#quick-promotion-form .item-save-status');let offer=null,end=null;if(!remove){const f=new FormData(form),type=String(f.get('promotion_kind')),value=readItemPrice(f.get('promotion_value'));offer=calculatePromotionPrice(readItemPrice(row.price),type,value);const raw=f.get('offer_end');if(raw){const date=new Date(String(raw));if(!Number.isFinite(date.getTime())||date.getTime()<=Date.now()){if(status)status.textContent=tr('Alege o dată de expirare în viitor.','Выберите будущую дату окончания.','Choose a future expiry date.');return}end=date.toISOString()}if(offer===null){if(status)status.textContent=tr('Introdu o reducere validă.','Введите действительную скидку.','Enter a valid discount.');return}}
 const businessId=designBusiness.id,draft=normalizedDesign(designDraft);businessBusy=true;setWorkspaceBusy(true);const buttons=[...document.querySelectorAll('#quick-promotion-form button')];buttons.forEach(b=>b.disabled=true);
 try{const result=await patchDraftItem(row.id,{offer_price:offer,offer_ends_at:end});if(!result?.length||result[0].id!==row.id)throw Error('permission');const idx=ownedItemRows.findIndex(i=>i.id===row.id);if(idx>=0)ownedItemRows[idx]=result[0];designBusiness.items=localizeBusiness({id:businessId,category_key:designBusiness.cat,brochure_content:designBusiness.content},ownedItemRows).items;closeModal(true);await contentSaved();if(designBusiness?.id===businessId){designDraft=draft;render()}toast(remove?tr('Promoția a fost eliminată.','Акция удалена.','Promotion removed.'):tr('Promoția a fost aplicată.','Акция применена.','Promotion applied.'))}catch{if(status&&status.isConnected)status.textContent=tr('Nu am putut salva promoția. Încearcă din nou.','Не удалось сохранить акцию. Повторите попытку.','Could not save the promotion. Please retry.');else toast(tr('Verifică dacă promoția a fost salvată.','Проверьте, сохранена ли акция.','Check whether the promotion was saved.'))}finally{businessBusy=false;setWorkspaceBusy(false);buttons.forEach(b=>b.disabled=false)}}
document.addEventListener('change',e=>{const el=e.target.closest?.('[data-quick-promotion]');if(!el)return;const row=quickPromotionRow(el.dataset.quickPromotion);if(!row)return;const remove=!el.checked;el.checked=activeOffer(row);openQuickPromotion(row.id,remove)});
document.addEventListener('input',e=>{if(e.target.matches('[data-promotion-value],#biz-item input[name="price"]'))updatePromotionEditor(e.target.closest('form')?.querySelector('[data-promotion-editor]'))});
document.addEventListener('change',e=>{if(e.target.matches('[data-promotion-kind]')){const editor=e.target.closest('[data-promotion-editor]');editor.querySelector('[data-promotion-value]').value='';updatePromotionEditor(editor)}});

function recommendationControls(i){if(i.moderation_hidden||!i.published||i.deleted_at)return '';return '<div class="catalog-recommendation-controls">'+['featured','popular'].map(k=>'<label class="recommendation-choice"><input type="checkbox" data-pro-section="'+k+'" value="'+esc(i.id)+'" '+(recommendationKinds(designDraft,i.id).includes(k)?'checked':'')+'><span>'+recommendationLabel(k)+'</span></label>').join('')+promotionControl(i)+'</div>'}
function setSectionMembership(d,key,id,on){if(!['featured','popular'].includes(key)||!id)return;const field=key+'Ids',ids=new Set(designItemIds(d[field]));if(on)ids.add(id);else ids.delete(id);d[field]=[...ids];d.sections=normalizeSectionOrder(d.sections,d.customTextBlocks)}
document.addEventListener('change',e=>{const el=e.target.closest?.('[data-pro-section]');if(!el||!designDraft||businessBusy||!['featured','popular'].includes(el.dataset.proSection))return;if(!ownedItemRows.some(i=>i.id===el.value&&i.business_id===designBusiness?.id&&i.published&&!i.moderation_hidden&&!i.deleted_at))return;setSectionMembership(designDraft,el.dataset.proSection,el.value,el.checked);refreshDesignPreview();const list=$('.design-sections');if(list)list.innerHTML=designDraft.sections.map(sectionOrderRow).join('');const save=$('.workspace-save-button');if(save)save.classList.add('has-unsaved-changes')});
// Brand glyphs from Simple Icons (simple-icons/simple-icons); LinkedIn from v11.15.0.
const socialNetworks=[["Facebook","#0866FF","https://www.facebook.com/","M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z"],["Instagram","#E4405F","https://www.instagram.com/","M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077"],["TikTok","#111111","https://www.tiktok.com/@","M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"],["YouTube","#FF0033","https://www.youtube.com/@","M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"],["X","#111111","https://x.com/","M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z"],["Pinterest","#BD081C","https://www.pinterest.com/","M12.017 0C5.396 0 .029 5.367.029 11.987c0 5.079 3.158 9.417 7.618 11.162-.105-.949-.199-2.403.041-3.439.219-.937 1.406-5.957 1.406-5.957s-.359-.72-.359-1.781c0-1.663.967-2.911 2.168-2.911 1.024 0 1.518.769 1.518 1.688 0 1.029-.653 2.567-.992 3.992-.285 1.193.6 2.165 1.775 2.165 2.128 0 3.768-2.245 3.768-5.487 0-2.861-2.063-4.869-5.008-4.869-3.41 0-5.409 2.562-5.409 5.199 0 1.033.394 2.143.889 2.741.099.12.112.225.085.345-.09.375-.293 1.199-.334 1.363-.053.225-.172.271-.401.165-1.495-.69-2.433-2.878-2.433-4.646 0-3.776 2.748-7.252 7.92-7.252 4.158 0 7.392 2.967 7.392 6.923 0 4.135-2.607 7.462-6.233 7.462-1.214 0-2.354-.629-2.758-1.379l-.749 2.848c-.269 1.045-1.004 2.352-1.498 3.146 1.123.345 2.306.535 3.55.535 6.607 0 11.985-5.365 11.985-11.987C23.97 5.39 18.592.026 11.985.026L12.017 0z"],["LinkedIn","#0A66C2","https://www.linkedin.com/","M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"],["Telegram","#229ED9","https://t.me/","M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"],["Snapchat","#111111","https://www.snapchat.com/add/","M12.206.793c.99 0 4.347.276 5.93 3.821.529 1.193.403 3.219.299 4.847l-.003.06c-.012.18-.022.345-.03.51.075.045.203.09.401.09.3-.016.659-.12 1.033-.301.165-.088.344-.104.464-.104.182 0 .359.029.509.09.45.149.734.479.734.838.015.449-.39.839-1.213 1.168-.089.029-.209.075-.344.119-.45.135-1.139.36-1.333.81-.09.224-.061.524.12.868l.015.015c.06.136 1.526 3.475 4.791 4.014.255.044.435.27.42.509 0 .075-.015.149-.045.225-.24.569-1.273.988-3.146 1.271-.059.091-.12.375-.164.57-.029.179-.074.36-.134.553-.076.271-.27.405-.555.405h-.03c-.135 0-.313-.031-.538-.074-.36-.075-.765-.135-1.273-.135-.3 0-.599.015-.913.074-.6.104-1.123.464-1.723.884-.853.599-1.826 1.288-3.294 1.288-.06 0-.119-.015-.18-.015h-.149c-1.468 0-2.427-.675-3.279-1.288-.599-.42-1.107-.779-1.707-.884-.314-.045-.629-.074-.928-.074-.54 0-.958.089-1.272.149-.211.043-.391.074-.54.074-.374 0-.523-.224-.583-.42-.061-.192-.09-.389-.135-.567-.046-.181-.105-.494-.166-.57-1.918-.222-2.95-.642-3.189-1.226-.031-.063-.052-.15-.055-.225-.015-.243.165-.465.42-.509 3.264-.54 4.73-3.879 4.791-4.02l.016-.029c.18-.345.224-.645.119-.869-.195-.434-.884-.658-1.332-.809-.121-.029-.24-.074-.346-.119-1.107-.435-1.257-.93-1.197-1.273.09-.479.674-.793 1.168-.793.146 0 .27.029.383.074.42.194.789.3 1.104.3.234 0 .384-.06.465-.105l-.046-.569c-.098-1.626-.225-3.651.307-4.837C7.392 1.077 10.739.807 11.727.807l.419-.015h.06z"],["Threads","#111111","https://www.threads.com/@","M18.263 11.097c-.03-3.486-1.92-5.586-5.111-5.586-2.13 0-3.922.963-4.863 2.499l2.062 1.438c.535-.843 1.272-1.543 2.628-1.543 1.528 0 2.318.85 2.544 2.431a15 15 0 0 0-2.236-.173c-4.125 0-6.068 1.867-6.068 4.336s1.943 3.99 4.804 3.99c3.139 0 5.013-2.115 5.781-4.735.798.361 1.348 1.204 1.348 2.47 0 3.387-3.907 5.232-7.22 5.232-4.885 0-8.077-3.207-8.077-8.424 0-6.392 4.223-10.487 9.9-10.487 3.808 0 5.69 1.671 6.97 3.914l2.108-1.475C21.44 2.078 18.331 0 13.663 0 6.227 0 1.168 5.277 1.168 12.934c0 7 4.953 11.066 10.856 11.066 4.878 0 9.809-2.846 9.809-7.716 0-2.545-1.46-4.231-3.569-5.187m-6.33 4.855c-1.077 0-2.026-.512-2.026-1.453 0-1.483 1.822-1.934 3.606-1.934.678 0 1.34.045 1.927.173-.422 1.927-1.671 3.215-3.508 3.214Z"],["Reddit","#FF4500","https://www.reddit.com/","M12 0C5.373 0 0 5.373 0 12c0 3.314 1.343 6.314 3.515 8.485l-2.286 2.286C.775 23.225 1.097 24 1.738 24H12c6.627 0 12-5.373 12-12S18.627 0 12 0Zm4.388 3.199c1.104 0 1.999.895 1.999 1.999 0 1.105-.895 2-1.999 2-.946 0-1.739-.657-1.947-1.539v.002c-1.147.162-2.032 1.15-2.032 2.341v.007c1.776.067 3.4.567 4.686 1.363.473-.363 1.064-.58 1.707-.58 1.547 0 2.802 1.254 2.802 2.802 0 1.117-.655 2.081-1.601 2.531-.088 3.256-3.637 5.876-7.997 5.876-4.361 0-7.905-2.617-7.998-5.87-.954-.447-1.614-1.415-1.614-2.538 0-1.548 1.255-2.802 2.803-2.802.645 0 1.239.218 1.712.585 1.275-.79 2.881-1.291 4.64-1.365v-.01c0-1.663 1.263-3.034 2.88-3.207.188-.911.993-1.595 1.959-1.595Zm-8.085 8.376c-.784 0-1.459.78-1.506 1.797-.047 1.016.64 1.429 1.426 1.429.786 0 1.371-.369 1.418-1.385.047-1.017-.553-1.841-1.338-1.841Zm7.406 0c-.786 0-1.385.824-1.338 1.841.047 1.017.634 1.385 1.418 1.385.785 0 1.473-.413 1.426-1.429-.046-1.017-.721-1.797-1.506-1.797Zm-3.703 4.013c-.974 0-1.907.048-2.77.135-.147.015-.241.168-.183.305.483 1.154 1.622 1.964 2.953 1.964 1.33 0 2.47-.81 2.953-1.964.057-.137-.037-.29-.184-.305-.863-.087-1.795-.135-2.769-.135Z"],["Twitch","#9146FF","https://www.twitch.tv/","M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714Z"],["VK","#0077FF","https://vk.com/","m9.489.004.729-.003h3.564l.73.003.914.01.433.007.418.011.403.014.388.016.374.021.36.025.345.03.333.033c1.74.196 2.933.616 3.833 1.516.9.9 1.32 2.092 1.516 3.833l.034.333.029.346.025.36.02.373.025.588.012.41.013.644.009.915.004.98-.001 3.313-.003.73-.01.914-.007.433-.011.418-.014.403-.016.388-.021.374-.025.36-.03.345-.033.333c-.196 1.74-.616 2.933-1.516 3.833-.9.9-2.092 1.32-3.833 1.516l-.333.034-.346.029-.36.025-.373.02-.588.025-.41.012-.644.013-.915.009-.98.004-3.313-.001-.73-.003-.914-.01-.433-.007-.418-.011-.403-.014-.388-.016-.374-.021-.36-.025-.345-.03-.333-.033c-1.74-.196-2.933-.616-3.833-1.516-.9-.9-1.32-2.092-1.516-3.833l-.034-.333-.029-.346-.025-.36-.02-.373-.025-.588-.012-.41-.013-.644-.009-.915-.004-.98.001-3.313.003-.73.01-.914.007-.433.011-.418.014-.403.016-.388.021-.374.025-.36.03-.345.033-.333c.196-1.74.616-2.933 1.516-3.833.9-.9 2.092-1.32 3.833-1.516l.333-.034.346-.029.36-.025.373-.02.588-.025.41-.012.644-.013.915-.009ZM6.79 7.3H4.05c.13 6.24 3.25 9.99 8.72 9.99h.31v-3.57c2.01.2 3.53 1.67 4.14 3.57h2.84c-.78-2.84-2.83-4.41-4.11-5.01 1.28-.74 3.08-2.54 3.51-4.98h-2.58c-.56 1.98-2.22 3.78-3.8 3.95V7.3H10.5v6.92c-1.6-.4-3.62-2.34-3.71-6.92Z"],["Odnoklassniki","#EE8208","https://ok.ru/","M12 0a6.2 6.2 0 0 0-6.194 6.195 6.2 6.2 0 0 0 6.195 6.192 6.2 6.2 0 0 0 6.193-6.192A6.2 6.2 0 0 0 12.001 0zm0 3.63a2.567 2.567 0 0 1 2.565 2.565 2.568 2.568 0 0 1-2.564 2.564 2.568 2.568 0 0 1-2.565-2.564 2.567 2.567 0 0 1 2.565-2.564zM6.807 12.6a1.814 1.814 0 0 0-.91 3.35 11.611 11.611 0 0 0 3.597 1.49l-3.462 3.463a1.815 1.815 0 0 0 2.567 2.566L12 20.066l3.405 3.403a1.813 1.813 0 0 0 2.564 0c.71-.709.71-1.858 0-2.566l-3.462-3.462a11.593 11.593 0 0 0 3.596-1.49 1.814 1.814 0 1 0-1.932-3.073 7.867 7.867 0 0 1-8.34 0c-.318-.2-.674-.29-1.024-.278z"],["Discord","#5865F2","https://discord.gg/","M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z"]];
function socialBrandIcon(net){return '<svg class="social-brand-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="'+net[3]+'"/></svg>'}
function socialMediaSection(b){const links=b.contacts?.socials||{},active=socialNetworks.filter(([name])=>safeWeb(links[name]));if(!active.length)return '';return '<nav class="brochure-social-bar" aria-label="'+esc(sectionNames.social())+'">'+active.map(net=>'<a class="brochure-social-link" style="--social-brand:'+net[1]+'" href="'+esc(safeWeb(links[net[0]]))+'" target="_blank" rel="noopener noreferrer" aria-label="'+esc(net[0])+'" title="'+esc(net[0])+'">'+socialBrandIcon(net)+'</a>').join('')+'</nav>'}
function socialMediaEditor(b){const links=b.contacts?.socials||{};return '<form id="biz-social" class="biz-form section-editor social-media-editor"><h2 id="section-editor-social" tabindex="-1">'+sectionNames.social()+'</h2><p>'+tr('Adaugă linkurile dorite. Doar rețelele cu link vor apărea în broșură.','Добавьте нужные ссылки. В брошюре будут только сети со ссылками.','Add your links. Only networks with links will appear in the brochure.')+'</p><div class="social-editor-grid">'+socialNetworks.map(net=>'<label class="social-editor-field"><span class="social-editor-icon" style="--social-brand:'+net[1]+'">'+socialBrandIcon(net)+'</span><span class="social-editor-input"><strong>'+esc(net[0])+'</strong><input type="url" name="social_'+esc(net[0])+'" value="'+esc(links[net[0]]||'')+'" placeholder="'+esc(net[2])+'" autocomplete="url" inputmode="url"></span></label>').join('')+'</div><p class="item-save-status" role="alert"></p><button type="submit" class="btn">'+tr('Salvează','Сохранить','Save')+'</button></form>'}
function socialMediaPanel(b){return '<section class="sheet biz-panel" aria-labelledby="section-editor-social">'+socialMediaEditor(b)+'</section>'}
function sectionsPanel(b){const about=businessAbout(b);const photos=Array.isArray(b.content?.gallery)?b.content.gallery:[];const videos=videoUrls(b);return '<section class="sheet biz-panel"><h2>'+tr('Editare secțiuni','Редактирование разделов','Edit sections')+'</h2><h3>'+tr('Ordinea secțiunilor','Порядок разделов','Section order')+'</h3><p class="muted">'+tr('Mută secțiunile Produse și Servicii separat. Filtrele rămân întotdeauna sub antet. Secțiunile fără articole vizibile nu apar în broșura publicată.','Перемещайте разделы «Товары» и «Услуги» независимо. Фильтры всегда остаются под шапкой. Разделы без видимых позиций не отображаются в опубликованной брошюре.','Reorder Products and Services independently. Filters always stay below the header. Sections without visible items are hidden in the published brochure.')+'</p><div class="design-sections">'+designDraft.sections.map(sectionOrderRow).join('')+'</div><div class="add-sections">'+sectionIds.filter(k=>!designDraft.sections.includes(k)).map(k=>'<button class="btn secondary" data-action="design-add" data-key="'+k+'">+ '+sectionNames[k]()+'</button>').join('')+(Object.keys(designDraft.customTextBlocks||{}).length<customTextLimit?'<button type="button" class="btn secondary" data-action="design-add-custom-text">+ '+customTextLabel()+'</button>':'')+'</div>'+designDraft.sections.filter(isCustomTextKey).map(k=>customTextEditor(k,designDraft,b)).join('')+'<button class="btn secondary" data-action="design-save">'+tr('Salvează','Сохранить','Save')+'</button><hr>'+announcementEditor()+'<hr><form id="biz-about" class="biz-form section-editor"><h3 id="section-editor-about" tabindex="-1" class="section-editor">'+sectionNames.about()+'</h3>'+translatedFields(tr('Textul secțiunii','Текст раздела','Section text'),'about',about,true)+'<button type="submit" class="btn">'+tr('Salvează','Сохранить','Save')+'</button></form><hr><form id="biz-gallery" class="biz-form section-editor"><h3 id="section-editor-gallery" tabindex="-1" class="section-editor">'+sectionNames.gallery()+'</h3><div class="biz-gallery">'+photos.filter(safeWeb).map(u=>'<div><img src="'+esc(u)+'" alt=""><button type="button" class="btn secondary" data-action="biz-photo-remove" data-key="'+esc(u)+'">'+tr('Elimină','Удалить','Remove')+'</button></div>').join('')+'</div><label class="field">'+tr('Adaugă fotografii','Добавить фотографии','Add photos')+'<input type="file" name="photos" multiple accept="image/jpeg,image/png,image/webp,image/gif"></label><h3>'+tr('Videoclipuri','Видео','Videos')+'</h3><div class="biz-gallery">'+videos.map(u=>'<div><video src="'+esc(u)+'" controls preload="metadata" playsinline></video><button type="button" class="btn secondary" data-action="biz-video-remove" data-key="'+esc(u)+'">'+tr('Elimină','Удалить','Remove')+'</button></div>').join('')+'</div><label class="field">'+tr('Adaugă videoclipuri (max. 500 MB, 2 minute; optimizare automată)','Добавить видео (до 500 МБ, 2 минуты; автооптимизация)','Add videos (up to 500 MB, 2 minutes; automatically optimised)')+'<input type="file" name="videos" multiple accept="video/mp4,video/webm,video/quicktime,video/x-m4v,.mp4,.mov,.m4v,.webm"></label><p class="item-save-status" role="alert"></p><button type="submit" class="btn">'+tr('Salvează','Сохранить','Save')+'</button></form><hr>'+comparisonEditor(b)+'<hr><p>'+tr('Categoriile se creează din categoria fiecărui produs. Reducerile se configurează direct pe articole.','Категории создаются из категорий товаров. Скидки настраиваются для отдельных позиций.','Categories come from your item categories. Discounts are configured directly on items.')+'</p>'+bizButton('products',tr('Gestionează produsele și ofertele','Управлять товарами и акциями','Manage products and offers'))+'</section>'}
function workspaceHeader(b){
 const published=b.published&&b.access_status==='active',base=businessPreview?location.origin+'/':'https://brosura.md/';
 const status=published?tr('Broșură publicată','Брошюра опубликована','Brochure published'):tr('Broșură nepublicată','Брошюра не опубликована','Brochure unpublished');
 const plan=b.billing?'<div class="billing-plan-label"><span>'+tr('Planul tău','Ваш тариф','Your plan')+'</span><strong>'+esc(billingPlanName(b.billing))+'</strong></div>':'';
 const view=published?'<a class="btn secondary" target="_blank" rel="noopener" href="'+base+esc(b.publishedSlug||b.customSlug||b.slug)+'" data-brochure-public-link>'+tr('Vezi broșura','Открыть брошюру','View brochure')+workspaceIcon('external')+'</a>':'';
 const logout=tr('Ieșire','Выйти','Sign out');
 return '<section class="workspace-heading" aria-labelledby="workspace-business-name"><div class="workspace-heading-identity"><h1 id="workspace-business-name">'+esc(b.name)+'</h1><p class="workspace-publication '+(published?'is-published':'')+'"><span class="workspace-status-dot" aria-hidden="true"></span>'+status+'</p></div>'+plan+'<div class="biz-head-actions">'+view+'<button type="button" class="btn secondary workspace-signout" data-action="logout" aria-label="'+logout+'">'+workspaceIcon('logout')+'<span>'+logout+'</span></button></div></section>';
}
function businessWorkspace(){if(designLoading&&(!designBusiness||!designDraft))return accountLoading();if(designLoadError)return '<div class="account-loading" role="status"><p>'+esc(designStatus)+'</p><button class="btn secondary" data-action="biz-retry-load">'+tr('Încearcă din nou','Повторить','Try again')+'</button></div>';if(!designBusiness||!designDraft)return designStudio();const b=designBusiness;if(b.access_status!=='active')return '<section class="sheet billing-plan-banner"><h2>'+esc(b.name)+'</h2><p>'+tr('Contul este temporar indisponibil. Contactează administratorul pentru reactivare.','Аккаунт временно недоступен. Обратитесь к администратору для восстановления.','This account is temporarily unavailable. Contact the administrator to reactivate it.')+'</p><button class="btn secondary" data-action="biz-retry-load">'+tr('Actualizează','Обновить','Refresh')+'</button><button class="btn secondary" data-action="logout">'+tr('Ieșire','Выйти','Sign out')+'</button></section>';const heading=workspaceHeader(b);const tabs='<div class="workspace-navigation-shell">'+workspaceNavigation()+(workspaceArea()==='brochure'?workspaceBrochureNav():'')+'</div>';let content;if(businessTab==='overview')content=workspaceOverview(b);else if(businessTab==='details')content=detailsPanel(b);else if(businessTab==='images')content=businessImagesPanel(b);else if(businessTab==='products')content=editingItem!==null?itemForm(editingItem==='new'?null:ownedItemRows.find(i=>i.id===editingItem)):productsPanel(b);else if(businessTab==='sections')content=sectionsPanel(b);else if(businessTab==='social')content=socialMediaPanel(b);else if(businessTab==='design')content=designStudio();else if(businessTab==='translations')content=workspaceTranslationPanel(b);else if(businessTab==='audience')content=businessAudiencePanel(b);else if(businessTab==='campaigns')content=campaignHub(b);else content=detailsPanel(b);return '<div class="biz-workspace'+(businessTab==='design'?' design-workspace':'')+'">'+heading+tabs+'<p role="status" class="biz-status">'+esc(businessMessage||designStatus)+'</p>'+content+(workspaceArea()==='brochure'?stickyPreviewButton():'')+'</div>'}
function uploadImageDimensions(width,height,maxEdge=1600){if(!Number.isFinite(width)||!Number.isFinite(height)||width<1||height<1||width*height>60000000)throw Error('Invalid image dimensions');const scale=Math.min(1,maxEdge/Math.max(width,height));return {width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))}}
async function optimizeUploadImage(file){if(!file||file.type==='image/gif'||!['image/jpeg','image/png','image/webp'].includes(file.type))return file;let bitmap=null,url='';try{let source;if(typeof createImageBitmap==='function'){bitmap=await createImageBitmap(file);source=bitmap}else{url=URL.createObjectURL(file);source=new Image();source.src=url;await source.decode()}const w=source.width||source.naturalWidth,h=source.height||source.naturalHeight,dims=uploadImageDimensions(w,h);if(w===dims.width&&h===dims.height&&file.size<=180000)return file;const canvas=document.createElement('canvas');canvas.width=dims.width;canvas.height=dims.height;const context=canvas.getContext('2d');if(!context)return file;context.drawImage(source,0,0,dims.width,dims.height);const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.82));canvas.width=canvas.height=1;if(!blob||!['image/webp','image/jpeg','image/png'].includes(blob.type)||blob.size>=file.size)return file;return blob}catch{return file}finally{bitmap?.close();if(url)URL.revokeObjectURL(url)}}
// Input limits protect the device; the existing private bucket still caps stored objects at 20 MiB.
const MEDIA_VIDEO_INPUT_MAX=500*1024*1024,MEDIA_VIDEO_OUTPUT_MAX=20*1024*1024,MEDIA_VIDEO_SECONDS_MAX=120,MEDIA_IMAGE_INPUT_MAX=20*1024*1024,MEDIA_IMAGE_OUTPUT_MAX=5*1024*1024;
function videoInputType(file){const type=String(file?.type||'').toLowerCase().split(';')[0];if(['video/mp4','video/webm','video/quicktime','video/x-m4v'].includes(type))return type;if(!type||type==='application/octet-stream')return /\.(mp4|m4v)$/i.test(file?.name||'')?'video/mp4':/\.mov$/i.test(file?.name||'')?'video/quicktime':/\.webm$/i.test(file?.name||'')?'video/webm':'';return ''}
function videoEncodingPlan(w,h,duration){if(!Number.isFinite(duration)||duration<=0||duration>MEDIA_VIDEO_SECONDS_MAX+.05)throw Error('video_duration');if(!Number.isFinite(w)||!Number.isFinite(h)||w<2||h<2||w*h>40000000)throw Error('video_decode');const scale=Math.min(1,1280/Math.max(w,h),720/Math.min(w,h)),width=Math.max(2,Math.floor(w*scale/2)*2),height=Math.max(2,Math.floor(h*scale/2)*2);const audioBitsPerSecond=96000,videoBitsPerSecond=Math.max(150000,Math.min(1500000,Math.floor(17*1024*1024*8/duration*.9)-audioBitsPerSecond));return {width,height,videoBitsPerSecond,audioBitsPerSecond,goalBytes:Math.ceil((videoBitsPerSecond+audioBitsPerSecond)*duration/8*1.15)}}
function startVideoAudio(){try{const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return null;const context=new Audio();const ready=context.resume().then(()=>true,()=>false);return {context,ready}}catch{return null}}
/* BROSURA_DEFER_BEGIN:media */
function videoTimeout(promise,ms,error='video_decode'){let timer;return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(error)),ms)})]).finally(()=>clearTimeout(timer))}
function videoReady(video,event,ms=12000){const ready=event==='loadedmetadata'?video.readyState>=1:video.readyState>=2;if(ready)return Promise.resolve();return new Promise((resolve,reject)=>{let timer;const clean=()=>{clearTimeout(timer);video.removeEventListener(event,ok);video.removeEventListener('error',fail)};const ok=()=>{clean();resolve()};const fail=()=>{clean();reject(Error('video_decode'))};timer=setTimeout(fail,ms);video.addEventListener(event,ok,{once:true});video.addEventListener('error',fail,{once:true})})}
function makeLocalVideo(file){const video=document.createElement('video');video.preload='auto';video.playsInline=true;video.setAttribute('playsinline','');video.style.cssText='position:fixed;width:2px;height:2px;left:0;top:0;opacity:.01;pointer-events:none;z-index:-1';video.setAttribute('aria-hidden','true');const url=URL.createObjectURL(file);document.body.append(video);video.src=url;return {video,dispose(){video.pause();video.removeAttribute('src');video.load();video.remove();URL.revokeObjectURL(url)}}}
async function optimizeUploadVideo(file,audio,onProgress=()=>{}){const type=videoInputType(file);if(!type||!file.size||file.size>MEDIA_VIDEO_INPUT_MAX)throw Error('video');const local=makeLocalVideo(file),video=local.video;let source=null,destination=null,stream=null,canvas=null,recorder=null,frame=0,watchdog=0,hiddenHandler=null,abortRecording=null;
try{onProgress('prepare',0);await videoReady(video,'loadedmetadata');const duration=video.duration,plan=videoEncodingPlan(video.videoWidth,video.videoHeight,duration);const originalOK=['video/mp4','video/webm'].includes(type)&&file.size<=MEDIA_VIDEO_OUTPUT_MAX;const original=()=>file.type===type?file:new Blob([file],{type});if(originalOK&&file.size<=plan.goalBytes&&video.videoWidth<=plan.width&&video.videoHeight<=plan.height){onProgress('ready',100);return original()}
if(!audio||typeof MediaRecorder==='undefined'||typeof HTMLCanvasElement.prototype.captureStream!=='function'){if(originalOK){onProgress('ready',100);return original()}throw Error('video_unsupported')}
try{if(!await videoTimeout(audio.ready,3000,'video_unsupported')||audio.context.state!=='running')throw Error('video_unsupported');if(document.hidden)throw Error('video_background');await videoReady(video,'loadeddata');canvas=document.createElement('canvas');canvas.width=plan.width;canvas.height=plan.height;const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw Error('video_unsupported');ctx.drawImage(video,0,0,canvas.width,canvas.height);stream=canvas.captureStream(30);source=audio.context.createMediaElementSource(video);destination=audio.context.createMediaStreamDestination();source.connect(destination);for(const track of destination.stream.getAudioTracks())stream.addTrack(track);const options={videoBitsPerSecond:plan.videoBitsPerSecond,audioBitsPerSecond:plan.audioBitsPerSecond};for(const mimeType of ['video/mp4;codecs=avc1.42001f,mp4a.40.2','video/webm;codecs=vp8,opus','video/webm','video/mp4']){if(!video.canPlayType(mimeType)||!MediaRecorder.isTypeSupported(mimeType))continue;try{recorder=new MediaRecorder(stream,{...options,mimeType});break}catch{}}if(!recorder)throw Error('video_unsupported');const chunks=[];let bytes=0;const recorded=new Promise((resolve,reject)=>{let settled=false;const fail=(error)=>{if(settled)return;settled=true;reject(error instanceof Error?error:Error('video_encode'))};abortRecording=fail;recorder.ondataavailable=e=>{if(e.data.size){bytes+=e.data.size;if(bytes>MEDIA_VIDEO_OUTPUT_MAX){fail(Error('video_output'));return}chunks.push(e.data)}};recorder.onerror=()=>fail(Error('video_encode'));recorder.onstop=()=>{if(settled)return;settled=true;const mime=(recorder.mimeType||chunks[0]?.type||'').split(';')[0];resolve(new Blob(chunks,{type:mime}))};video.addEventListener('error',()=>fail(Error('video_decode')),{once:true});video.addEventListener('ended',()=>{if(recorder.state!=='inactive')recorder.stop()},{once:true});hiddenHandler=()=>{if(document.hidden)fail(Error('video_background'))};document.addEventListener('visibilitychange',hiddenHandler);watchdog=setTimeout(()=>fail(Error('video_encode')),(duration+35)*1000);recorder.start(500)});recorded.catch(()=>{});const draw=()=>{if(video.ended||recorder.state==='inactive')return;try{ctx.drawImage(video,0,0,canvas.width,canvas.height);onProgress('compress',Math.min(99,Math.floor(video.currentTime/duration*100)));frame=requestAnimationFrame(draw)}catch{abortRecording(Error('video_encode'))}};await videoTimeout(video.play(),8000,'video_unsupported');draw();const output=await recorded;if(!['video/mp4','video/webm'].includes(output.type)||!output.size||output.size>MEDIA_VIDEO_OUTPUT_MAX||video.currentTime<duration-.35)throw Error('video_output');const verification=makeLocalVideo(output);try{await videoReady(verification.video,'loadeddata');if(!verification.video.videoWidth||!verification.video.videoHeight)throw Error('video_output');const actual=verification.video.duration;if(Number.isFinite(actual)&&Math.abs(actual-duration)>Math.max(.8,duration*.08))throw Error('video_output')}finally{verification.dispose()}onProgress('ready',100);return originalOK&&output.size>=file.size?original():output
}catch(error){if(originalOK&&!['video_background'].includes(error.message)){onProgress('ready',100);return original()}throw error}
}finally{clearTimeout(watchdog);cancelAnimationFrame(frame);if(hiddenHandler)document.removeEventListener('visibilitychange',hiddenHandler);if(recorder&&recorder.state!=='inactive'){try{recorder.stop()}catch{}}stream?.getTracks().forEach(track=>track.stop());destination?.stream.getTracks().forEach(track=>track.stop());try{source?.disconnect()}catch{}try{destination?.disconnect()}catch{}if(canvas)canvas.width=canvas.height=1;local.dispose()}}
/* BROSURA_DEFER_END:media */
function mediaUploadProgress(status,index,total,phase,percent){if(!status)return;const label=phase==='prepare'?tr('Se pregătește videoclipul','Подготовка видео','Preparing video'):phase==='compress'?tr('Se optimizează videoclipul','Оптимизация видео','Optimising video'):phase==='upload'?tr('Se încarcă videoclipul','Загрузка видео','Uploading video'):tr('Videoclip pregătit','Видео готово','Video ready');status.textContent=label+' '+index+'/'+total+' · '+Math.round(percent)+'%'+(phase==='compress'?' · '+tr('Ține această pagină deschisă.','Не закрывайте эту страницу.','Keep this page open.'):'')}
function uploadMediaPayload(url,payload,headers,onProgress){if(!onProgress)return fetch(url,{method:'POST',headers,body:payload}).then(res=>{if(!res.ok){const err=Error('upload');err.status=res.status;throw err}});return new Promise((resolve,reject)=>{const xhr=new XMLHttpRequest();xhr.open('POST',url);xhr.timeout=180000;for(const [key,value] of Object.entries(headers))xhr.setRequestHeader(key,value);xhr.upload.onprogress=e=>{if(e.lengthComputable)onProgress('upload',Math.floor(e.loaded/e.total*100))};xhr.onload=()=>{if(xhr.status>=200&&xhr.status<300){onProgress('upload',100);resolve()}else{const err=Error('video_upload');err.status=xhr.status;reject(err)}};xhr.onerror=xhr.ontimeout=xhr.onabort=()=>reject(Error('video_upload'));onProgress('upload',0);xhr.send(payload)})}
async function uploadBizFile(file,video=false,{audio=null,onProgress,prepared=false}={}){const formats=video?{'video/mp4':'mp4','video/webm':'webm'}:{'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif'};if(!file?.size||(!video&&(!formats[file.type]||file.size>MEDIA_IMAGE_INPUT_MAX))||(video&&(!videoInputType(file)||file.size>MEDIA_VIDEO_INPUT_MAX)))throw Error(video?'video':'image');const owner=session?.user?.id,business=designBusiness?.id;if(!owner||!business)throw Error('Media session unavailable');if(video&&!prepared&&!await loadDeferredChunk('media',true))throw Error('video_unsupported');const payload=video?(prepared?file:await optimizeUploadVideo(file,audio,onProgress)):await optimizeUploadImage(file);if(!payload?.size||payload.size>(video?MEDIA_VIDEO_OUTPUT_MAX:MEDIA_IMAGE_OUTPUT_MAX))throw Error(video?'video_output':'image_output');if(session?.user?.id!==owner||designBusiness?.id!==business||!await ensureMediaSession())throw Error('Workspace changed');if(session?.user?.id!==owner||designBusiness?.id!==business)throw Error('Workspace changed');const ext=formats[payload.type];if(!ext)throw Error(video?'video_output':'image');const root=AUTH_URL.replace('/auth/v1','/storage/v1'),key=owner+'/'+business+'/'+crypto.randomUUID()+'.'+ext;await uploadMediaPayload(root+'/object/brochure-images/'+key,payload,{apikey:AUTH_KEY,Authorization:'Bearer '+session.access_token,'Content-Type':payload.type,'x-upsert':'false','cache-control':'60'},onProgress);return safeWeb(root+'/object/public/brochure-images/'+key)}
async function workspaceDraftApi(action,data={},id=designBusiness?.id){const result=await designApi('rpc/brosura_workspace_v1','POST','',{p_business_id:id,p_action:action,p_data:data},true,'return=representation',12000);if(designBusiness?.id===id&&['business','item','new_item','reorder'].includes(action))designBusiness.hasPendingDraft=true;return result}
async function patchDraftItem(id,body){if(forbiddenBrochureTree([body.title_ro,body.title_ru,body.title_en,body.description_ro,body.description_ru,body.description_en,body.item_note,body.category]))throw Error('external_link');if(body.destination_url&&!paymentDestination(body.destination_url))throw Error('BROSURA_INVALID_CHECKOUT_URL');const row=await workspaceDraftApi(id?'item':'new_item',{id:id||null,patch:body});if(!row?.id)throw Error('permission');return [row]}
async function patchBusiness(body){if(forbiddenBrochureTree([body.name,body.city,body.description_ro,body.description_ru,body.description_en,body.headline_ro,body.headline_ru,body.headline_en,body.contact_details?.slogan,body.contact_details?.address,body.brochure_content?.about,body.brochure_content?.announcement,body.brochure_content?.announcements,body.brochure_content?.itemCategories])||designHasForbiddenLink(body.design))throw Error('external_link');const row=await workspaceDraftApi('business',body);if(!row?.id)throw Error('permission');if(body.brochure_content)designBusiness.content=body.brochure_content;if(body.contact_details)designBusiness.contacts=body.contact_details;if(body.design)designBusiness.design=body.design}
async function contentSaved(){await loadOwnedDesign(true);businessMessage=!designLoadError?tr('Modificările au fost salvate în schiță.','Изменения сохранены в черновике.','Changes saved to draft.'):tr('Salvat, dar reîncărcarea datelor a eșuat.','Сохранено, но не удалось обновить данные.','Saved, but data could not be refreshed.');render()}
function scrollToSectionEditor(key){
 const heading=document.getElementById('section-editor-'+key);if(!heading)return;
 // Focus the actual heading, never the first input (which could open the mobile keyboard).
 heading.focus({preventScroll:true});
 const box=heading.parentElement?.closest('.section-editor')||heading;
 const header=document.querySelector('body > header'),rect=header?.getBoundingClientRect();
 const headerHeight=rect?Math.max(rect.height,rect.bottom,0):0;
 const gap=14,offset=Math.max(85,headerHeight+gap);
 // Align the top of the entire editing block below the sticky site header.
 // The scroll is intentional; ordinary re-renders continue to preserve their position.
 const top=Math.max(0,window.scrollY+box.getBoundingClientRect().top-offset);
 window.scrollTo({left:window.scrollX,top,behavior:'instant'});
}
async function businessAction(t,k){if(!session||!businessHost||!designBusiness||businessBusy)return;businessMessage='';if(t==='biz-payment-toggle'){const form=$('#biz-item'),control=form?.querySelector('[data-action="biz-payment-toggle"]'),fields=form?.querySelector('[data-payment-url-prepared]');if(!control||!fields)return;const enabled=control.getAttribute('aria-checked')!=='true';control.setAttribute('aria-checked',String(enabled));fields.hidden=!enabled;fields.disabled=!enabled;form.dataset.workspaceDirty='true';if(enabled)billingUpgradeModal('payments');return}if(t==='biz-billing-upgrade'){billingUpgradeModal(k);return}if(t==='biz-billing-request'){try{const b=designBusiness;await billingRpc('request_upgrade',b.id);await refreshBusinessBilling(b);billingUpgradeModal();toast(tr('Cerere de activare înregistrată.','Запрос на активацию зарегистрирован.','Activation request recorded.'))}catch{toast(tr('Nu am putut înregistra cererea.','Не удалось зарегистрировать запрос.','Could not record your request.'))}return}if(t==='biz-billing-refresh'){const data=await refreshBusinessBilling();if(data?.can_campaign){closeModal();render();toast(tr('Business Plus este activ.','Business Plus активен.','Business Plus is active.'))}else if(data)billingUpgradeModal();else toast(tr('Nu am putut verifica planul.','Не удалось проверить тариф.','Could not check plan.'));return}if(t==='biz-section-edit'){businessTab=k==='profile'?'details':k==='social'?'social':['catalog','categories','products','services'].includes(k)?'products':'sections';editingItem=null;sessionStorage.setItem('brosura-business-tab',businessTab);render();if(['about','gallery','comparison','announcement','social'].includes(k)||isCustomTextKey(k)){scrollToSectionEditor(k)}return}if(t==='biz-stat-refresh'||t==='biz-stat-period'){if(t==='biz-stat-period'){const days=Number(k);if(![0,7,30,90].includes(days))return;statisticsPeriod=days}statisticsError='';statisticsState=null;void loadStatistics(designBusiness);render();return}if(t.startsWith('biz-notice-')){await businessNoticeAction(t,k);return}if(t.startsWith('biz-audience-')||t.startsWith('biz-campaign-')){await audienceCampaignAction(t,k);return}if(t==='biz-tab'){businessTab=businessTabKeys.includes(k)?k:'details';if(k==='campaigns'){businessNoticeState=null;businessNoticeError='';await refreshBusinessBilling()}sessionStorage.setItem('brosura-business-tab',businessTab);editingItem=null;if(k==='overview'){statisticsState=null;statisticsError=''}if(['audience','campaigns'].includes(k)){audienceState=null;campaignEditor=null;campaignReach=null}if(k==='preview'){designSide='inside';sessionStorage.setItem('brosura-design-side',designSide)}render();return}if(t==='biz-promo-open'){openQuickPromotion(k);return}if(t==='biz-promo-remove'){await saveQuickPromotion(k,true);return}if(t==='biz-preview-workspace'){openBrochurePreview({mode:'business',canApply:false});return}if(t==='biz-publish-workspace'){await saveWorkspace();return}if(t==='biz-item-delete'){const row=ownedItemRows.find(i=>i.id===k&&i.business_id===designBusiness.id&&!i.moderation_hidden&&!i.deleted_at);if(row)showCatalogDelete(row);return}if(t==='biz-item-new'){editingItem='new';render();return}if(t==='biz-item-edit'){if(ownedItemRows.some(i=>i.id===k&&i.business_id===designBusiness.id&&!i.moderation_hidden)){editingItem=k;render()}return}businessBusy=true;try{if(t==='biz-item-delete-confirm'){const row=ownedItemRows.find(i=>i.id===k&&i.business_id===designBusiness.id&&!i.moderation_hidden&&!i.deleted_at);if(!row)return;closeModal();const result=await patchDraftItem(row.id,{published:false,deleted_at:new Date().toISOString()});if(!result?.length||!result[0].deleted_at)throw Error('permission');ownedItemRows=ownedItemRows.filter(i=>i.id!==row.id);designBusiness.items=designBusiness.items.filter(i=>i[0]!==row.id)}else if(t==='biz-item-toggle'){const row=ownedItemRows.find(i=>i.id===k&&i.business_id===designBusiness.id&&!i.moderation_hidden&&!i.deleted_at);if(!row)return;const result=await patchDraftItem(row.id,{published:!row.published});if(!result?.length)throw Error('permission')}else if(t==='biz-photo-remove'||t==='biz-video-remove'){const current=designBusiness.content||{},key=t==='biz-photo-remove'?'gallery':'videos';await patchBusiness({brochure_content:{...current,[key]:(current[key]||[]).filter(u=>u!==k)}})}else if(t==='biz-compare-remove'){const current=designBusiness.content||{};await patchBusiness({brochure_content:{...current,comparisons:comparisons(designBusiness).filter((_,i)=>i!==Number(k))}})}else return;await contentSaved()}catch{businessMessage=tr('Nu am putut salva modificarea.','Не удалось сохранить изменение.','Could not save the change.');render()}finally{businessBusy=false}}
function readItemPrice(value){if(value==null||String(value).trim()==='')return null;return Number(String(value).trim().replace(',','.'))}
async function businessSubmit(e,{deferRefresh=false}={}){e.preventDefault();if(!session||!businessHost||!designBusiness||businessBusy)return;const f=new FormData(e.target),btn=e.target.querySelector('button[type="submit"],button.btn'),topBtn=$('[data-form-save="'+e.target.getAttribute('id')+'"]');businessBusy=true;setWorkspaceBusy(true);if(btn)btn.disabled=true;if(topBtn)topBtn.disabled=true;const itemStatus=e.target.querySelector('.item-save-status'),videoAudio=e.target.id==='biz-gallery'&&f.getAll('videos').some(file=>file?.size)?startVideoAudio():null;if(itemStatus)itemStatus.textContent=tr('Se salvează…','Сохранение…','Saving…');try{const formId=e.target.id;if(['biz-details','biz-item','biz-about'].includes(formId)){for(const [name,value] of f.entries())if(typeof value==='string'&&/^(?:name|city|headline(?:_|$)|slogan(?:_|$)|address(?:_|$)|title(?:_|$)|desc(?:_|$)|about(?:_|$)|item_note(?:_|$)|item_allergens(?:_|$)|category$)/.test(name)&&forbiddenBrochureLink(value))throw Error('external_link')}if(e.target.getAttribute('id')==='biz-details'){const name=String(f.get('name')||'').trim(),category=String(f.get('category'));if(!name||!Object.hasOwn(categories,category))throw Error('validation');const slogan=readBusinessSlogan(f,designBusiness),headline=readTranslated(f,'headline',designBusiness.headline),phones=f.getAll('phones').flatMap(splitPhones);const invalid=phones.find(p=>!normalizePhone(p));if(invalid){const err=Error('phone');err.invalidPhone=invalid;throw err}const whatsappRaw=f.getAll('whatsapp_numbers').flatMap(splitPhones),viberRaw=f.getAll('viber_numbers').flatMap(splitPhones);if(whatsappRaw.some(p=>!normalizePhone(p)))throw Error('whatsapp');if(viberRaw.some(p=>!normalizePhone(p)))throw Error('viber');const whatsappNumbers=[...new Set(whatsappRaw.map(normalizePhone))],viberNumbers=[...new Set(viberRaw.map(normalizePhone))];const socials=designBusiness.contacts?.socials||{};await patchBusiness({name,city:String(f.get('city')).trim(),category_key:category,headline_ro:headline.ro,headline_ru:headline.ru,headline_en:headline.en,contact_phone:phones.length?normalizePhone(phones[0]):null,website:null,contact_details:{...designBusiness.contacts,slogan,...readPublicAddress(f),phones:[...new Set(phones.map(normalizePhone))],email:String(f.get('email')||'').trim(),whatsapp:whatsappNumbers[0]||'',whatsappNumbers,viber:viberNumbers[0]||'',viberNumbers,website:'',socials}})}else if(e.target.getAttribute('id')==='biz-social'){const socials={...(designBusiness.contacts?.socials||{})};for(const [name] of socialNetworks){const value=String(f.get('social_'+name)||'').trim();if(value&&!safeWeb(value))throw Error('social_url');if(value)socials[name]=safeWeb(value);else delete socials[name]}await patchBusiness({website:null,contact_details:{...designBusiness.contacts,website:'',socials}})}else if(e.target.getAttribute('id')==='biz-item'){const id=String(f.get('item_id')||''),row=ownedItemRows.find(i=>i.id===id&&i.business_id===designBusiness.id&&!i.moderation_hidden);if(id&&!row)throw Error('permission');const title=readTranslated(f,'title',{ro:row?.title_ro,ru:row?.title_ru,en:row?.title_en}),desc=readTranslated(f,'desc',{ro:row?.description_ro,ru:row?.description_ru,en:row?.description_en});if(!title[lang])throw Error('title');const rawDestination=f.get('destination_url'),destination=paymentDestination(String(rawDestination||'').trim());if(rawDestination!==null&&!destination)throw Error('BROSURA_INVALID_CHECKOUT_URL');const price=readItemPrice(f.get('price')),promo=f.has('promotion'),offer=promo?calculatePromotionPrice(price,String(f.get('promotion_kind')),readItemPrice(f.get('promotion_value'))):null;if(price!==null&&(!Number.isFinite(price)||price<0))throw Error('regular_price');if(promo&&offer===null)throw Error('price');if(promo&&f.get('offer_end')&&(!Number.isFinite(Date.parse(String(f.get('offer_end'))))||Date.parse(String(f.get('offer_end')))<=Date.now()))throw Error('offer_expiry');const packages=readPackages(f);if(packages?.end&&Date.parse(packages.end)<=Date.now()&&localDateTime(row?.packages?.end)!==f.get('pack_end'))throw Error('offer_expiry');const photos=await uploadItemPhotos(e.target,itemStatus);if(itemStatus)itemStatus.textContent=tr('Se salvează articolul…','Сохранение позиции…','Saving item…');const body={kind:f.get('kind'),category:String(f.get('category')||'').trim(),title_ro:title.ro,title_ru:title.ru,title_en:title.en,description_ro:desc.ro,description_ru:desc.ru,description_en:desc.en,item_note:readItemNote(f),packages,price,offer_price:offer,offer_ends_at:promo&&f.get('offer_end')?new Date(String(f.get('offer_end'))).toISOString():null,...photos,destination_url:destination||null,published:f.has('published')};if(forbiddenBrochureTree([title,desc,body.item_note,body.category]))throw Error('external_link');const result=await patchDraftItem(id,body);if(!result?.length||!result[0]?.id)throw Error('permission');const saved=result[0];const idx=ownedItemRows.findIndex(i=>i.id===saved.id);if(idx>=0)ownedItemRows[idx]=saved;else ownedItemRows.push(saved);designBusiness.items=localizeBusiness({id:designBusiness.id,category_key:designBusiness.cat,brochure_content:designBusiness.content},ownedItemRows).items;const sameEditor=editingItem===(id||'new');
 // An explicit Save finishes the item. Workspace publication handles its own navigation.
 if(sameEditor)editingItem=deferRefresh?saved.id:null;
 forgetWorkspaceForm(e.target);
 if(!deferRefresh)await contentSaved();
 if(sameEditor&&!deferRefresh&&businessTab==='products'&&editingItem===null){
  const add=$('.biz-workspace [data-action="biz-item-new"]');
  add?.focus({preventScroll:true});
  add?.scrollIntoView({block:'center',behavior:'instant'});
 }
 return true}else if(e.target.getAttribute('id')==='biz-hours'){const current=designBusiness.content||{},hours=hoursDays().map((_,i)=>{const open=f.has('open_'+i),from=String(f.get('from_'+i)||''),to=String(f.get('to_'+i)||'');if(open&&(!validTime(from)||!validTime(to)||from===to))throw Error('hours');return open?{open,from,to}:{open:false}});await patchBusiness({brochure_content:{...current,hours}})}else if(e.target.getAttribute('id')==='biz-comparison'){const current=designBusiness.content||{},pairs=comparisons(designBusiness),enabled=f.has('comparison_enabled'),before=f.getAll('before_photo'),after=f.getAll('after_photo');if(enabled){const pending=before.map((file,i)=>[file,after[i]]).filter(([a,b])=>a?.size||b?.size);if(pending.some(([a,b])=>!a?.size||!b?.size))throw Error('pair');if(pending.length&&pairs.length+pending.length>MAX_COMPARISONS)throw Error('pairlimit');for(const [a,b] of pending){if(itemStatus)itemStatus.textContent=tr('Se încarcă comparațiile…','Загрузка сравнений…','Uploading comparisons…');pairs.push({before:await uploadBizFile(a),after:await uploadBizFile(b)})}}const changeSections=list=>enabled?[...new Set([...list,'comparison'])]:list.filter(k=>k!=='comparison');const publishedDesign=normalizedDesign(designBusiness.design);publishedDesign.sections=changeSections(publishedDesign.sections);designDraft.sections=changeSections(designDraft.sections);await patchBusiness({brochure_content:{...current,comparisons:pairs},design:publishedDesign});await designApi('brochure_design_drafts','POST','?on_conflict=business_id',{business_id:designBusiness.id,design:normalizedDesign(designDraft)},true,'resolution=merge-duplicates,return=representation')}else if(e.target.getAttribute('id')==='biz-about'){const current=designBusiness.content||{};await patchBusiness({brochure_content:{...current,about:readTranslated(f,'about',businessAbout(designBusiness))}})}else if(e.target.getAttribute('id')==='biz-gallery'){const current=designBusiness.content||{},gallery=Array.isArray(current.gallery)?current.gallery.slice():[];const photos=f.getAll('photos').filter(file=>file?.size);if(gallery.length+photos.length>30)throw Error('gallery');const videos=videoUrls(designBusiness),files=f.getAll('videos').filter(file=>file?.size);if(videos.length+files.length>10)throw Error('videolimit');const owner=session.user.id,businessId=designBusiness.id,preparedVideos=[];if(files.length&&!await loadDeferredChunk('media',true))throw Error('video_unsupported');for(let i=0;i<files.length;i++){preparedVideos.push(await optimizeUploadVideo(files[i],videoAudio,(phase,percent)=>mediaUploadProgress(itemStatus,i+1,files.length,phase,percent)));if(session?.user?.id!==owner||designBusiness?.id!==businessId)throw Error('Workspace changed')}for(const file of photos)gallery.push(await uploadBizFile(file));for(let i=0;i<preparedVideos.length;i++){if(session?.user?.id!==owner||designBusiness?.id!==businessId)throw Error('Workspace changed');videos.push(await uploadBizFile(preparedVideos[i],true,{prepared:true,onProgress:(phase,percent)=>mediaUploadProgress(itemStatus,i+1,files.length,phase,percent)}))}await patchBusiness({brochure_content:{...current,gallery,videos}})}forgetWorkspaceForm(e.target);if(!deferRefresh)await contentSaved();return true}catch(err){const messages={packages:packageError(),package_qty:tr('Alege cantități diferite pentru fiecare pachet.','Выберите разные количества.','Choose different quantities for each package.'),external_link:brochureLinkMessage(),BROSURA_PAYMENT_NOT_AVAILABLE:tr('Linkurile de plată nu sunt disponibile momentan. Încearcă din nou mai târziu.','Ссылки на оплату сейчас недоступны. Повторите попытку позже.','Checkout links are temporarily unavailable. Try again later.'),BROSURA_INVALID_CHECKOUT_URL:tr('Introdu un link de plată valid care începe cu https://.','Введите действительную ссылку на оплату, начинающуюся с https://.','Enter a valid checkout link starting with https://.'),social_url:tr('Introdu un link valid, cu https://.','Введите действительную ссылку с https://.','Enter a valid link starting with https://.'),hours:tr('Verifică orele de lucru.','Проверьте часы работы.','Check opening hours.'),pair:tr('Adaugă ambele fotografii.','Добавьте обе фотографии.','Add both photos.'),pairlimit:tr('Maximum 10 comparații.','Максимум 10 сравнений.','Maximum 10 comparisons.'),video:tr('Alege un videoclip MP4, MOV, M4V sau WebM de maximum 500 MB.','Выберите видео MP4, MOV, M4V или WebM до 500 МБ.','Choose an MP4, MOV, M4V or WebM video up to 500 MB.'),video_duration:tr('Alege un videoclip de maximum 2 minute.','Выберите видео длительностью до 2 минут.','Choose a video up to 2 minutes long.'),video_decode:tr('Nu putem citi acest videoclip pe dispozitiv. Încearcă un MP4 compatibil.','Не удалось прочитать видео. Попробуйте совместимый MP4.','This device cannot read the video. Try a compatible MP4.'),video_unsupported:tr('Browserul nu poate optimiza acest videoclip. Încearcă un browser actualizat sau un MP4 mai mic.','Браузер не может оптимизировать это видео. Попробуйте обновлённый браузер или MP4 меньшего размера.','This browser cannot optimise this video. Try an updated browser or a smaller MP4.'),video_background:tr('Păstrează pagina deschisă în timpul optimizării și încearcă din nou.','Не сворачивайте страницу во время оптимизации и повторите попытку.','Keep this page open during optimisation and retry.'),video_encode:tr('Optimizarea nu a reușit. Încearcă din nou sau alege un videoclip mai scurt.','Оптимизация не удалась. Повторите попытку или выберите более короткое видео.','Optimisation failed. Retry or choose a shorter video.'),video_output:tr('Videoclipul optimizat este prea mare sau invalid. Alege un videoclip mai scurt.','Оптимизированное видео слишком большое или недействительное. Выберите более короткое видео.','The optimised video is too large or invalid. Choose a shorter clip.'),video_upload:tr('Încărcarea videoclipului nu a reușit. Încearcă din nou.','Не удалось загрузить видео. Повторите попытку.','Video upload failed. Please retry.'),videolimit:tr('Maximum 10 videoclipuri.','Максимум 10 видео.','Maximum 10 videos.'),title:tr('Introdu denumirea produsului.','Введите название товара.','Enter an item title.'),phone:tr('Număr de telefon nevalid: ','Неверный номер телефона: ','Invalid phone number: ')+(err.invalidPhone||'')+'. '+tr('Introdu 9 cifre, inclusiv 0, de exemplu 079123456.','Введите 9 цифр, включая 0, например 079123456.','Enter 9 digits including the initial 0, e.g. 079123456.'),whatsapp:tr('Verifică numerele WhatsApp.','Проверьте номера WhatsApp.','Check the WhatsApp numbers.'),viber:tr('Verifică numerele Viber.','Проверьте номера Viber.','Check the Viber numbers.'),offer_expiry:tr('Alege o dată de expirare în viitor.','Выберите будущую дату окончания.','Choose a future expiry date.'),regular_price:tr('Introdu un preț valid.','Введите корректную цену.','Enter a valid price.'),price:tr('Pentru promoție, introdu prețul normal și prețul promoțional, care nu poate fi mai mare decât prețul normal.','Для акции укажите обычную и акционную цену, не превышающую обычную.','Enter a regular price and a promotional price no higher than the regular price.'),upload:tr('Fotografia nu a putut fi încărcată. Încearcă din nou.','Не удалось загрузить фото. Повторите попытку.','Photo upload failed. Please retry.'),permission:tr('Salvarea nu este permisă pentru această afacere.','Сохранение для этой компании недоступно.','Saving is not permitted for this business.'),image:tr('Imagine JPG, PNG, WEBP sau GIF, maximum 20 MB.','JPG, PNG, WEBP или GIF до 20 МБ.','JPG, PNG, WebP or GIF, maximum 20 MB.'),image_output:tr('Imaginea optimizată trebuie să aibă maximum 5 MB. GIF-urile nu se comprimă automat.','Оптимизированное изображение должно быть до 5 МБ. GIF не сжимается автоматически.','The optimised image must be at most 5 MB. GIFs are not compressed automatically.'),gallery:tr('Maximum 30 fotografii.','Максимум 30 фото.','Maximum 30 photos.')};businessMessage=(err.message?.includes('BROSURA_EXTERNAL_LINK')?brochureLinkMessage():messages[err.message])||tr('Nu am putut salva. Verifică datele și încearcă din nou.','Не удалось сохранить. Проверьте данные.','Could not save. Check your details and try again.');if(err.status)businessMessage+=' ('+err.status+(err.code?' / '+err.code:'')+')';const status=e.target.querySelector('.item-save-status')||$('.biz-status');if(status)status.textContent=businessMessage;return false}finally{if(videoAudio)videoAudio.context.close().catch(()=>{});businessBusy=false;if(!deferRefresh)setWorkspaceBusy(false);if(btn)btn.disabled=false;if(topBtn)topBtn.disabled=false}}


const legacyInteriorExamples={"the-letter":"espresso-crumb","capsule-studio":"kinetic-studio","quadrant-house":"nordic-linen","orbit-atelier":"botanica-apothecary","the-fold":"estate-arch","the-dossier":"medica-pure","marquee-studio":"kinetic-studio","the-residence":"estate-arch","the-index":"medica-pure","editorial":"estate-arch","atelier":"atelier-noir","ticket":"espresso-crumb","industrial":"estate-arch","contrast":"nordic-linen","pricelist":"medica-pure","poster":"kinetic-studio","timeline":"estate-arch","splitview":"nordic-linen","dealbook":"chroma-pop","categoryindex":"espresso-crumb","bento":"kinetic-studio","reel":"atelier-noir","socialfeed":"chroma-pop","tabshop":"espresso-crumb","quickgrid":"brutalist-press","contactsheet":"estate-arch"};
Object.assign(legacyInteriorExamples,Object.fromEntries(premiumInteriorCollection.map(t=>[t[0],t[7]])));
const legacyCoverExamples={"left-split":"estate-arch","right-split":"brutalist-press","bottom-band":"espresso-crumb","corner-card":"chroma-pop","diagonal":"kinetic-studio","vertical-spine":"estate-arch","poster":"atelier-noir","round-badge":"espresso-crumb","label-stack":"chroma-pop","full-photo":"atelier-noir","two-card":"nordic-linen","masthead":"estate-arch","side-tab":"kinetic-studio","arch-panel":"botanica-apothecary"};
const legacyExampleIndustries={"nordic-linen":{"cat":"home","palette":"sand","name":"Kiln & Linen","intro":["Ceramică artizanală și obiecte pentru casă.","Авторская керамика и декор для дома.","Artisan ceramics and objects for the home."],"groups":[["Ceramică","Керамика","Ceramics"],["Textile & decor","Текстиль и декор","Textiles & décor"]],"order":[0,1,3,2,4,5],"photos":{"0":"p1","1":"p2"}},"atelier-noir":{"cat":"jewellery","palette":"black-gold","name":"Maison Véronique","intro":["Bijuterii fine și ceasuri de colecție.","Ювелирные изделия и коллекционные часы.","Fine jewellery and collectible watches."],"groups":[["Bijuterii","Украшения","Jewellery"],["Ceasuri","Часы","Watches"]],"order":[0,1,2,3,4,5],"photos":{"0":"p1","1":"p2"}},"botanica-apothecary":{"cat":"spa","palette":"sage","name":"Herbarium Spa","intro":["Ritualuri botanice și îngrijire personală.","Ботанические ритуалы и уход.","Botanical rituals and restorative care."],"groups":[["Facial","Уход за лицом","Facial"],["Masaj & corp","Массаж и тело","Massage & body"]],"order":[0,1,2,3,4,5],"photos":{"0":"p1","1":"cover"}},"espresso-crumb":{"cat":"cafes","palette":"coffee","name":"Roastery & Crumb","intro":["Cafea de specialitate și patiserie artizanală.","Спешелти-кофе и ремесленная выпечка.","Specialty coffee and artisan pastries."],"groups":[["Cafea","Кофе","Coffee"],["Patiserie","Выпечка","Pastries"]],"order":[1,3,0,4,2,5],"photos":{"0":"cover","1":"cover","3":"p1","4":"p1"}},"medica-pure":{"cat":"health","palette":"ice","name":"Clara Clinic","intro":["Îngrijire dermatologică și stomatologică.","Дерматология и стоматология.","Dermatology and dental care."],"groups":[["Dermatologie","Дерматология","Dermatology"],["Stomatologie","Стоматология","Dental care"]],"order":[0,3,2,1,4,5],"photos":{"0":"p1","3":"cover"}},"kinetic-studio":{"cat":"fitness","palette":"graphite","name":"Kinetic Studio","intro":["Pilates Reformer și antrenamente personale.","Реформер-пилатес и персональные тренировки.","Reformer Pilates and personal coaching."],"groups":[["Abonamente","Абонементы","Memberships"],["Antrenamente","Тренировки","Sessions"]],"order":[0,1,3,4,2,5],"photos":{"0":"cover","1":"p1","3":"p1","4":"cover"}},"brutalist-press":{"cat":"hair","palette":"monochrome","name":"Iron & Blade","intro":["Frizerie modernă, tuns și îngrijirea bărbii.","Современный барбершоп, стрижка и уход за бородой.","Modern barbering, haircuts and beard care."],"groups":[["Tuns","Стрижки","Haircuts"],["Barbă & îngrijire","Борода и уход","Beard & grooming"]],"order":[0,1,2,3,4,5],"photos":{"0":"p1","2":"cover"}},"velvet-bistro":{"cat":"restaurants","palette":"dark-wine","name":"Velvet Bistro","intro":["Bucătărie sezonieră și cine rafinate.","Сезонная кухня и изысканные ужины.","Seasonal cooking and refined dining."],"groups":[["Feluri principale","Основные блюда","Main courses"],["Deserturi","Десерты","Desserts"]],"order":[3,5,0,1,2,4],"photos":{"3":"p1"}},"estate-arch":{"cat":"interior-design","palette":"clay","name":"Modulor Studio","intro":["Design interior și proiecte de arhitectură.","Дизайн интерьеров и архитектурные проекты.","Interior design and architectural projects."],"groups":[["Design","Дизайн","Design"],["Consultanță","Консультации","Consultation"]],"order":[0,1,2,3],"photos":{"0":"p1","1":"p2","2":"cover"}},"chroma-pop":{"cat":"nails","palette":"peony","name":"Gloss & Bloom","intro":["Manichiură, pedichiură și nail art.","Маникюр, педикюр и нейл-арт.","Manicure, pedicure and nail art."],"groups":[["Manichiură","Маникюр","Manicure"],["Pedichiură & beauty","Педикюр и красота","Pedicure & beauty"]],"order":[0,2,1,3,4,5],"photos":{"0":"p1","1":"p2","3":"cover"}}};
function legacyExampleIndustry(id,side){const sample=side==='cover'?(legacyInteriorExamples[coverInteriorPairs[id]]||legacyCoverExamples[id]):legacyInteriorExamples[id];return legacyExampleIndustries[sample]||null}

const templateDemoAnnouncements={"nordic-linen":["Colecția de iarnă a sosit. Descoperă noile piese lucrate manual.","Зимняя коллекция уже здесь. Откройте новые изделия ручной работы.","Our winter collection is here. Discover new handmade pieces."],"atelier-noir":["Programări private pentru noua colecție, disponibile în această săptămână.","Индивидуальные встречи для знакомства с новой коллекцией на этой неделе.","Private appointments for the new collection are available this week."],"botanica-apothecary":["Rezervă un ritual de relaxare. Program extins în weekend.","Забронируйте ритуал релаксации. В выходные работаем дольше.","Book a relaxation ritual. Extended weekend opening hours."],"espresso-crumb":["Patiserie proaspătă în fiecare dimineață. În weekend deschidem la 08:00.","Свежая выпечка каждое утро. В выходные открываемся в 08:00.","Fresh pastries every morning. We open at 8am on weekends."],"medica-pure":["Sunt disponibile programări pentru consultații în această săptămână.","На этой неделе есть свободные записи на консультацию.","Consultation appointments are available this week."],"kinetic-studio":["Grupe noi de Pilates pentru începători. Înscrierile sunt deschise.","Новые группы пилатеса для начинающих. Запись открыта.","New beginner Pilates classes. Registration is open."],"brutalist-press":["Program prelungit vineri și sâmbătă. Rezervă locul din timp.","В пятницу и субботу работаем дольше. Запишитесь заранее.","Extended hours Friday and Saturday. Book your slot in advance."],"velvet-bistro":["Meniu sezonier nou în acest weekend. Rezervările sunt deschise.","Новое сезонное меню в эти выходные. Бронирование открыто.","New seasonal menu this weekend. Reservations are open."],"estate-arch":["Acceptăm proiecte noi de design interior pentru luna următoare.","Принимаем новые проекты дизайна интерьера на следующий месяц.","Now accepting new interior design projects for next month."],"chroma-pop":["Nuanțe noi pentru sezonul festiv. Programează vizita din timp.","Новые оттенки к праздничному сезону. Запишитесь заранее.","New shades for the festive season. Book your visit in advance."]};
function demoItemFeatures(items,industry){
 const eligible=items.filter(i=>Number.isFinite(i[10])&&i[10]>0),expiry=new Date(Date.now()+7*86400000).toISOString(),discounts=[15,20,25],variant=Object.keys(templateDemoAnnouncements).indexOf(industry);
 eligible.slice(1,3).forEach((i,n)=>{const percent=discounts[(Math.max(0,variant)+n)%discounts.length];i[3]=Math.round(i[10]*(1-percent/100)*100)/100;i[7]=true;i[14]=n===0?expiry:null});
 return {featuredIds:[items[0],items[2],items[3]].filter(Boolean).map(i=>i[0]),popularIds:[items[1],items[2],items[4]].filter(Boolean).map(i=>i[0])}
}
function demoComparison(source){const photo=safeWeb(source?.photos?.p1||source?.photos?.cover);return photo?[{before:photo,after:photo,demo:true}]:[]}

function legacyExampleBusiness(p,side,sampleOverride=''){
 const sample=sampleOverride||(side==='cover'?legacyCoverExamples:legacyInteriorExamples)[p.id],cfg=legacyExampleIndustries[sample],src=agencySamples[sample];
 if(!cfg||!src)return null;
 const langs=['ro','ru','en'],localized=values=>Object.fromEntries(langs.map((l,j)=>[l,values[j]])),palette=(side==='cover'?(designPalettes.find(x=>x[0]===cfg.palette)?.slice(1)||p.palette):p.palette);
 const items=cfg.order.slice(0,6).map((j,n)=>{
  const data=Object.fromEntries(langs.map(l=>[l,src.copy[l].items[j]])),base=data.en,priceMatch=String(base.price||'').match(/^[\d\s]+/),price=priceMatch?Number(priceMatch[0].replace(/\s/g,'')):null;
  let groupIndex=n%2;
  if(sample==='espresso-crumb')groupIndex=j>=3?1:0;
  else if(sample==='atelier-noir')groupIndex=j===1?1:0;
  else if(sample==='medica-pure')groupIndex=[3,5].includes(j)?1:0;
  else if(sample==='nordic-linen')groupIndex=[3,4].includes(j)?1:0;
  else if(sample==='velvet-bistro')groupIndex=j===5?1:0;
  else if(sample==='kinetic-studio')groupIndex=j>=3?1:0;
  else if(sample==='estate-arch')groupIndex=j===3?1:0;
  else if(sample==='chroma-pop')groupIndex=[2,4,5].includes(j)?1:0;
  else if(sample==='botanica-apothecary')groupIndex=j===0?0:1;
  const offer=false,description=Object.fromEntries(langs.map(l=>[l,data[l].desc||((sample==='espresso-crumb')?'':data[l].notes)||data[l].wine||''])),photo=src.photos[cfg.photos[j]]||Object.values(src.photos).filter(Boolean)[j%Object.values(src.photos).filter(Boolean).length]||src.photos.cover,extra=sample==='espresso-crumb'&&data[lang].notes?cleanItemNote({label:j<3?defaultItemNoteLabel():tr('Ingrediente','Ингредиенты','Ingredients'),text:data[lang].notes.replace(/^(?:Note|Notes|Ноты):\s*/i,'')}):null;
  return ['sample-'+p.id+'-'+n,data.ro.name,data.ru.name,offer?Math.round(price*.8):price,cfg.cat,base.name,photo,offer,cfg.groups[groupIndex][langs.indexOf(lang)]||cfg.groups[groupIndex][0],description,price,true,false,['home','jewellery','cafes','restaurants'].includes(cfg.cat)?'product':'service',null,undefined,extra]
 });
 const features=demoItemFeatures(items,sample);const design=normalizedDesign({...features,inside:side==='inside'?p.id:designPresets[0].id,cover:side==='cover'?p.id:coverPresets[0].id,insideColors:side==='inside'?palette:undefined,coverColors:side==='cover'?palette:undefined,coverImage:src.photos.cover,logo:'',banner:src.photos.cover,sections:['profile','products','services']});
 return {slug:'sample-'+p.id,name:cfg.name,cat:cfg.cat,city:'Chișinău',bg:palette[0],fg:palette[1],headline:localized(cfg.intro),desc:localized(cfg.intro),contacts:{phones:[],slogan:demoBusinessSlogan(sample)},content:{},design,logo:'',coverPhoto:src.photos.cover,items}
}
function legacyPreviewStatic(html){
 return html.replace(/<button\b([^>]*)>/gi,'<span$1 data-legacy-control="true">').replace(/<\/button>/gi,'</span>')
 .replace(/<a\b([^>]*)>/gi,'<span$1>').replace(/<\/a>/gi,'</span>')
 .replace(/<input\b[^>]*>/gi,m=>{const label=m.match(/placeholder="([^"]*)"/)?.[1]||'';return '<span class="legacy-search-placeholder">'+label+'</span>'})
 .replace(/\s(?:data-(?!legacy-control)[\w-]+|href|tabindex|aria-live|name|type|id)(?:="[^"]*")?/gi,'')
 .replace(/<details class="accordion-item">/,'<details class="accordion-item" open>');
}
function legacyInteriorThumbnail(p){
 const b=legacyExampleBusiness(p,'inside');if(!b)return '';
 const d=b.design;
 // Render the actual profile, catalogue and item layouts, not an abstract wireframe.
 const html='<div class="'+signatureClass(p)+'" style="'+styleVars(p,d.insideColors)+'"><div class="sig-section sig-section-profile">'+signatureProfile(b,d,p)+'</div>'+fixedBrochureFilters(b,true)+populatedCatalogueSections(d,b.items).map(k=>'<div class="sig-section sig-section-catalog sig-section-'+k+'">'+renderSignatureCatalogueSection(b,d,p,k)+'</div>').join('')+'</div>';
 return '<span class="legacy-preview" aria-hidden="true"><span class="legacy-preview-stage" inert>'+legacyPreviewStatic(html)+'</span></span>'
}
function legacyExampleCaption(p,side){const cfg=legacyExampleIndustry(p.id,side);return cfg?'<span class="legacy-example-caption">'+esc(text(categories[cfg.cat]))+' · '+tr('Exemplu','Пример','Sample')+'</span>':''}
let legacyPreviewObserver=null;
function resizeLegacyPreviewNodes(nodes){
 const measurements=[...nodes].map(el=>({el,w:el.clientWidth})).filter(x=>x.w>0);
 for(const {el,w} of measurements){const scale=String(w/400);if(el.style.getPropertyValue('--legacy-scale')!==scale)el.style.setProperty('--legacy-scale',scale)}
}
function registerLegacyPreviewNodes(nodes){
 if(!nodes.length)return;
 resizeLegacyPreviewNodes(nodes);
 if(typeof ResizeObserver!=='undefined'){
  if(!legacyPreviewObserver)legacyPreviewObserver=new ResizeObserver(entries=>resizeLegacyPreviewNodes(entries.map(e=>e.target)));
  nodes.forEach(el=>legacyPreviewObserver.observe(el));
 }
}
function fitLegacyPreviews(){
 legacyPreviewObserver?.disconnect();legacyPreviewObserver=null;coverPickerObserver?.disconnect();coverPickerObserver=null;
 registerCoverPickerFrames([...document.querySelectorAll('.cover-picker-frame')]);
 registerLegacyPreviewNodes([...document.querySelectorAll('.legacy-preview')]);
 initTemplateThumbnails();
}

function interiorThumbnail(p){
 const b=templateExampleBusiness('inside',p.id);if(!b)return '';
 // Render the same actual header as the opened preview, then the beginning of its content.
 // Never substitute a catalogue-only specimen or include navigation above the header.
 const sample={...b,design:{...b.design,sections:['profile','social','announcement','products','services']}};
 const html=signatureBrochure(sample,true),prefix=crumbs(sample,null,null,false,true);
 return '<span class="legacy-preview'+(agencyInteriorId(p.id)?' agency-preview-card':'')+'" aria-hidden="true"><span class="legacy-preview-stage" inert>'+legacyPreviewStatic(html.startsWith(prefix)?html.slice(prefix.length):html)+'</span></span>';
}
function designPersonalisationFields(b,draft,side,{media=true}={}){const colors=draft[side+'Colors'],active=draft[side];const colorLabels=[tr('Fundal','Фон','Background'),tr('Text','Текст','Text'),tr('Accente și linii','Акценты и линии','Accents and lines'),tr('Suprafețe','Поверхности','Surfaces')];return '<h3>'+tr(designPalettes.length+' de palete de culori',designPalettes.length+' цветовых палитр',designPalettes.length+' colour palettes')+'</h3><div class="palette-grid">'+designPalettes.map(p=>'<button class="palette-option '+(p.slice(1).every((v,i)=>v===colors[i])?'selected':'')+'" data-action="design-palette" data-key="'+p[0]+'" aria-label="'+esc(p[0])+'" title="'+esc(p[0])+'">'+p.slice(1).map(c=>'<i style="background:'+c+'"></i>').join('')+'</button>').join('')+'</div><h3>'+tr('Personalizează culorile','Настройте цвета','Custom colours')+'</h3><div class="color-fields">'+colors.map((v,i)=>'<label><input type="color" data-color-index="'+i+'" value="'+v+'"><span>'+colorLabels[i]+'</span></label>').join('')+'</div>'+(side==='inside'?announcementColorControls(draft):'<button type="button" class="btn secondary" data-action="announcement-colors-reset">'+tr('Revino la culorile paletei','Вернуть цвета палитры','Reset to palette colours')+'</button>')+templateTextEditor(b,side,draft)+(media?((side==='cover'?''+imageUploadField('coverImage',tr('Imaginea copertei','Изображение обложки','Cover image'),draft)+'':imageUploadField('logo',tr('Logo sau fotografie de profil','Логотип или фото профиля','Logo or profile photo'),draft)+(preset(active).banner?'<label class="checkline signature-banner-choice"><input type="checkbox" data-design-banner '+(draft.showBanner!==false?'checked':'')+'>'+tr('Afișează imaginea de antet','Показывать изображение в шапке','Show header photograph')+'</label>'+(draft.showBanner!==false?imageUploadField('banner',tr('Imagine de antet','Изображение в шапке','Header photograph'),draft):''):'<p class="signature-no-banner">'+tr('Acest stil nu folosește o imagine de antet.','В этом стиле нет фонового изображения в шапке.','This style has no header banner.')+'</p>'))):'')}
function prepareLandingTemplateChoice(){
 if(setupTemplateChoices.inside||setupTemplateChoices.cover)return;
 const id=landingTemplatePreference();
 if(!id||!availableTemplatePresets('inside').some(p=>p.id===id))return;
 setupTemplateChoices={inside:id,cover:interiorCoverPairs[id]||null};designSide='inside';
}
function designStudio(){if(designLoading)return '<p>'+tr('Se încarcă…','Загрузка…','Loading…')+'</p>';if(!designBusiness||!designDraft){prepareLandingTemplateChoice();return '<div class="login sheet"><h2>'+tr('Creează broșura afacerii','Создайте брошюру компании','Create your business brochure')+'</h2>'+(setupTemplateChoices.inside?'<p data-setup-template>'+tr('Șablon ales:','Выбранный шаблон:','Selected template:')+' <strong>'+esc(preset(setupTemplateChoices.inside).name())+'</strong></p>':'')+'<form id="new-business"><label class="field">'+tr('Numele afacerii','Название компании','Business name')+'<input name="name" value="'+esc(String(session?.user?.user_metadata?.business_name||'').slice(0,100))+'" required maxlength="100"></label><label class="field">'+tr('Categorie','Категория','Category')+'<select name="category" required>'+categoryOptions()+'</select></label><button class="btn">'+tr('Creează','Создать','Create')+'</button></form><p>'+esc(designStatus)+'</p></div><div class="biz-workspace setup-templates">'+setupTemplateGallery()+'</div>';}
const side=designSide,active=designDraft[side];return '<div class="studio-heading"><div><span class="eyebrow">'+esc(designBusiness.name)+'</span><h1>'+tr('Designul broșurii','Дизайн брошюры','Brochure design')+'</h1></div><button class="btn secondary" data-action="logout">'+tr('Ieșire','Выйти','Sign out')+'</button></div><div class="studio-grid"><section class="studio-controls"><div class="design-template-toolbar"><div class="studio-tabs"><button class="btn '+(side==='cover'?'':'secondary')+'" data-action="design-side" data-key="cover">'+tr('Copertă','Обложка','Cover')+'</button><button class="btn '+(side==='inside'?'':'secondary')+'" data-action="design-side" data-key="inside">'+tr('Interior','Внутри','Interior')+'</button></div>'+coverHelpButton()+'</div>'+currentDesignTemplate(side,designDraft)+'<h3>'+(side==='cover'?tr('Alte coperte','Другие обложки','Other covers'):tr('Alte stiluri de interior','Другие стили оформления','Other interior styles'))+'</h3>'+templatePicker(side,active,{excludeCurrent:true})+'<button type="button" class="btn secondary" data-action="design-save">'+saveCaption()+'</button></section></div>'}
async function designAction(t,k){if(!session||!businessHost||!designDraft||businessBusy)return;if(t==='design-side'){designSide=k==='inside'?'inside':'cover';sessionStorage.setItem('brosura-design-side',designSide)}else if(t==='design-preset'){const p=designSide==='cover'?coverPreset(k):preset(k);designDraft[designSide]=p.id;if(proCoverIds.includes(p.id)||proTemplateIds.includes(p.id)||agencyCoverMap[p.id]||agencyStyles.some(t=>t.id===p.id))designDraft[designSide+'Colors']=[...p.palette];if(designSide==='inside'){designDraft.layout=p.layout;designDraft.showBanner=p.banner}}else if(t==='design-palette'){const palette=designPalettes.find(p=>p[0]===k);if(palette)designDraft[designSide+'Colors']=palette.slice(1)}else if(t==='design-image-remove'){if(['coverImage','logo','banner'].includes(k))designDraft[k]=''}else if(t==='design-preview-full'){openBrochurePreview();return}else if(t==='design-move'){const [i,d]=k.split(':').map(Number),j=i+d;if(i>0&&j>0&&j<designDraft.sections.length)[designDraft.sections[i],designDraft.sections[j]]=[designDraft.sections[j],designDraft.sections[i]]}else if(t==='design-add-custom-text'){const blocks=designDraft.customTextBlocks??=Object.create(null);if(Object.keys(blocks).length>=customTextLimit){toast(tr('Maximum 12 blocuri de text.','Не более 12 текстовых блоков.','Maximum 12 text blocks.'));return}const key='custom-text-'+crypto.randomUUID();blocks[key]=cleanCustomTextBlock({});designDraft.sections.push(key);render();scrollToSectionEditor(key);return}else if(t==='design-remove'){if(!requiredSectionIds.includes(k)){designDraft.sections=designDraft.sections.filter(x=>x!==k);if(isCustomTextKey(k)&&designDraft.customTextBlocks)delete designDraft.customTextBlocks[k]}}else if(t==='design-add'){if(sectionIds.includes(k)&&!designDraft.sections.includes(k))designDraft.sections.push(k)}else if(t==='design-save'||t==='design-publish'){if(designHasForbiddenLink(designDraft)){designStatus=brochureLinkMessage();toast(designStatus);return false}businessBusy=true;setWorkspaceBusy(true);try{const storedDraft=await designApi('brochure_design_drafts','POST','?on_conflict=business_id',{business_id:designBusiness.id,design:normalizedDesign(designDraft)},true,'resolution=merge-duplicates,return=representation');if(!Array.isArray(storedDraft)||!storedDraft.length)throw Error('Design draft was not saved');if(t==='design-publish'){const result=await workspaceDraftApi('publish',{design:normalizedDesign(designDraft)});if(result?.published!==true)throw Error('Publication not permitted');designBusiness.published=true;designBusiness.publishedSlug=result.slug;designBusiness.hasPendingDraft=false;designBusiness.design=normalizedDesign(designDraft);await loadOwnedDesign(false);designStatus=tr('Broșura ta a fost publicată.','Ваша брошюра опубликована.','Your brochure has been published.');finishWorkspacePublication(result.skipped||0)}else designStatus=tr('Schiță salvată.','Черновик сохранён.','Draft saved.');return true}catch(err){designStatus=err.message?.includes('BROSURA_EXTERNAL_LINK')?brochureLinkMessage():tr('Nu am putut salva. Încearcă din nou.','Не удалось сохранить. Повторите попытку.','Could not save. Please try again.');if(err.message?.includes('BROSURA_EXTERNAL_LINK'))toast(designStatus);return false}finally{businessBusy=false;setWorkspaceBusy(false);render()}}render()}

function originalCover(b,index){return '<div class="cover" style="--bg:'+b.bg+';--fg:'+b.fg+'">'+art(b.cat)+'<div class="cover-copy"><small>'+text(categories[b.cat])+'</small><strong>'+esc(b.headline[lang])+'</strong></div><span class="edition">'+esc(b.name)+'</span><span class="cover-index">0'+(index+1)+'</span></div>'}
const legacyCoverPortraits={"left-split":{"brand":"FORMA","sample":"estate-arch","image":"p1","category":"interior-design","labels":["Design interior","Дизайн интерьера","Interior design"],"taglines":["Spații cu caracter","Пространства с характером","Spaces with character"],"colors":["#E7E0D4","#342D27","#AD8D67","#F7F2E9"],"font":"Cormorant Garamond,Georgia,serif","focal":"52% 50%"},"right-split":{"brand":"BLADE","sample":"brutalist-press","image":"p1","category":"hair","labels":["Barbershop","Барбершоп","Barbershop"],"taglines":["Tuns. Stil. Precizie.","Стрижка. Стиль. Точность.","Cut. Style. Precision."],"colors":["#151718","#F3F0E9","#C08B50","#202224"],"font":"Space Grotesk,Arial,sans-serif","focal":"50% 45%"},"bottom-band":{"brand":"MOKA","sample":"espresso-crumb","image":"cover","category":"cafes","labels":["Cafea de specialitate","Спешелти-кофе","Specialty coffee"],"taglines":["Prăjită cu grijă","Обжарено с заботой","Roasted with care"],"colors":["#3B241A","#FFF3E4","#D69055","#F9E8D2"],"font":"Space Grotesk,Arial,sans-serif","focal":"50% 55%"},"corner-card":{"brand":"GLOSS","sample":"chroma-pop","image":"p1","category":"nails","labels":["Nail studio","Нейл-студия","Nail studio"],"taglines":["Culoare & stil","Цвет и стиль","Colour & style"],"colors":["#F9DDE7","#592842","#D76D9C","#FFF5F9"],"font":"Inter,Arial,sans-serif","focal":"55% 50%"},"diagonal":{"brand":"PULSE","sample":"kinetic-studio","image":"cover","category":"fitness","labels":["Fitness","Фитнес","Fitness"],"taglines":["Mișcare zilnică","Движение каждый день","Move every day"],"colors":["#1B2328","#F1F1E8","#D5E65D","#333D43"],"font":"Space Grotesk,Arial,sans-serif","focal":"63% 50%"},"vertical-spine":{"brand":"MODULOR","sample":"estate-arch","image":"p2","category":"interior-design","labels":["Arhitectură","Архитектура","Architecture"],"taglines":["Linii curate","Чистые линии","Clean lines"],"colors":["#DFDCD5","#2F302E","#94836C","#F5F3EE"],"font":"Cormorant Garamond,Georgia,serif","focal":"48% 50%"},"poster":{"brand":"ÉTOILE","sample":"atelier-noir","image":"p1","category":"jewellery","labels":["Bijuterii fine","Ювелирный дом","Fine jewellery"],"taglines":["Detalii prețioase","Драгоценные детали","Precious details"],"colors":["#151312","#F5E8CB","#C5A16D","#25211C"],"font":"Cormorant Garamond,Georgia,serif","focal":"50% 50%"},"round-badge":{"brand":"CRUMB","sample":"espresso-crumb","image":"p1","category":"bakeries","labels":["Patiserie","Выпечка","Bakery"],"taglines":["Proaspăt în fiecare zi","Свежая выпечка каждый день","Fresh every day"],"colors":["#F0D7B7","#65422B","#B7793E","#FFF8EB"],"font":"Cormorant Garamond,Georgia,serif","focal":"50% 50%"},"label-stack":{"brand":"POP!","sample":"chroma-pop","image":"p2","category":"nails","labels":["Nail art","Нейл-арт","Nail art"],"taglines":["Stil fără limite","Стиль без границ","Style without limits"],"colors":["#E9E0FC","#3D2469","#ED81B3","#FFF5FF"],"font":"Space Grotesk,Arial,sans-serif","focal":"50% 50%"},"full-photo":{"brand":"NOIR","sample":"atelier-noir","image":"p2","category":"jewellery","labels":["Ceasuri & bijuterii","Часы и украшения","Watches & jewellery"],"taglines":["Frumusețe atemporală","Красота вне времени","Timeless beauty"],"colors":["#141719","#F7F1E5","#C2A473","#25292C"],"font":"Cormorant Garamond,Georgia,serif","focal":"50% 42%"},"two-card":{"brand":"FIKA","sample":"nordic-linen","image":"p2","category":"home","labels":["Obiecte pentru casă","Декор для дома","Homeware"],"taglines":["Ritualuri simple","Простые ритуалы","Simple rituals"],"colors":["#F1ECE2","#454D3B","#9A9B6F","#FAF9F3"],"font":"Inter,Arial,sans-serif","focal":"58% 42%"},"masthead":{"brand":"HABITAT","sample":"estate-arch","image":"cover","category":"real-estate","labels":["Locuințe","Недвижимость","Real estate"],"taglines":["Acasă începe aici","Дом начинается здесь","Home starts here"],"colors":["#F4EFE7","#303A34","#A57D51","#FBF8F1"],"font":"Playfair Display,Georgia,serif","focal":"50% 50%"},"side-tab":{"brand":"KINETIC","sample":"kinetic-studio","image":"p1","category":"fitness","labels":["Pilates","Пилатес","Pilates"],"taglines":["Echilibru & forță","Баланс и сила","Balance & strength"],"colors":["#E8E4DC","#242B33","#D17B43","#F8F4ED"],"font":"Space Grotesk,Arial,sans-serif","focal":"60% 48%"},"arch-panel":{"brand":"HERBARIUM","sample":"botanica-apothecary","image":"cover","category":"spa","labels":["Spa & wellness","Спа и велнес","Spa & wellness"],"taglines":["Ritualuri botanice","Ботанические ритуалы","Botanical rituals"],"colors":["#DCE6DA","#344D3D","#7C9679","#F5F5EA"],"font":"Cormorant Garamond,Georgia,serif","focal":"63% 45%"}};
function legacyCoverPortrait(p){
 const x=legacyCoverPortraits[p.id];if(!x)return '';
 const source=agencySamples[x.sample],photo=safeWeb(source?.photos?.[x.image]||source?.photos?.cover);
 const localized=v=>({ro:v[0],ru:v[1],en:v[2]});
 const b={name:x.brand,cat:x.category,city:'Chișinău',headline:localized(x.taglines),coverExampleCategory:localized(x.labels),design:{cover:p.id,coverImage:photo,coverColors:x.colors}};
 const html=cover(b,0,true).replace(/ cv-mini(?=")/,'').replace(/--design-font:[^;"]+/,'--design-font:'+x.font);
 const fallback='<span class="legacy-cover-fallback" aria-hidden="true">'+esc(x.brand.slice(0,1))+'</span>';
 const framed=html.replace('<span class="cv-photo">','<span class="cv-photo">'+fallback);
 return '<span class="cover-thumb legacy-cover-thumb legacy-portrait-'+p.id+'" style="--legacy-photo-focus:'+x.focal+'">'+framed+'</span>'
}
// The picker and the opened preview share the same business data and renderer.
function coverThumbnail(p){const b=templatePreviewBusiness('cover',p.id,'template');return b?'<span class="cover-picker-frame" aria-hidden="true"><span class="cover-picker-stage" inert>'+cover(b,0)+'</span></span>':''}
let coverPickerObserver=null;
function fitCoverPickerFrames(frames){
 for(const frame of frames){
  if(!frame.isConnected)continue;
  const stage=frame.querySelector('.cover-picker-stage');if(!stage)continue;
  const w=frame.clientWidth,h=frame.clientHeight,sw=stage.offsetWidth,sh=stage.offsetHeight;
  if(w&&h&&sw&&sh){const scale=String(Math.min(w/sw,h/sh));if(frame.style.getPropertyValue('--cover-picker-scale')!==scale)frame.style.setProperty('--cover-picker-scale',scale)}
 }
}
function registerCoverPickerFrames(frames){
 if(!frames.length)return;fitCoverPickerFrames(frames);
 if(typeof ResizeObserver!=='undefined'){
  if(!coverPickerObserver)coverPickerObserver=new ResizeObserver(entries=>{const frames=[...new Set(entries.map(e=>e.target.closest('.cover-picker-frame')).filter(Boolean))];fitCoverPickerFrames(frames)});
  for(const frame of frames){coverPickerObserver.observe(frame);const stage=frame.querySelector('.cover-picker-stage');if(stage)coverPickerObserver.observe(stage)}
 }
}

// Content flows in normal document layout, never in fixed-height text panels.
function matchedCoverRender(b,d,p,mini=false){
 ensureResidenceIndexStyles(p.id);
 const inside=coverInteriorPairs[p.id]||'',rawTitle=templateCopy(d,'coverTitle',b.name),rawSub=templateCopy(d,'coverSubtitle',contentText(b.headline)||''),category=templateCopy(d,'coverCategory',contentText(b.coverExampleCategory)||text(categories[b.cat]||categories.other)),city=templateCopy(d,'coverCity',b.city||'');
 const photo=d.coverImage||b.coverPhoto;
 const image='<span class="mc-photo">'+(photo?'<img src="'+esc(photo)+'" alt="" loading="lazy" decoding="async">':art(b.cat))+'</span>';
 const copy='<span class="mc-copy">'+(category?'<span class="mc-category"'+coverTextAttrs(d,'coverCategory')+'>'+esc(category)+'</span>':'')+'<strong class="mc-title"'+coverTextAttrs(d,'coverTitle')+'>'+esc(rawTitle)+'</strong>'+(rawSub&&rawSub!==rawTitle?'<span class="mc-sub"'+coverTextAttrs(d,'coverSubtitle')+'>'+esc(rawSub)+'</span>':'')+(city?'<span class="mc-city"'+coverTextAttrs(d,'coverCity')+'>'+esc(city)+'</span>':'')+'</span>';
 const eclipseLogo=p.id==='cv-eclipse'?'<span class="mc-eclipse-emblem">'+(profileImage(d.logo||b.logo,'mc-eclipse-logo',b.name)||'<span>'+esc(b.name.trim().split(/\s+/).slice(0,2).map(w=>w[0]).join(''))+'</span>')+'</span>':'';
 const refSeal='<span class="rc-seal">'+(profileImage(d.logo||b.logo,'rc-logo',b.name)||'<span>'+esc(b.name.trim().split(/\s+/).slice(0,2).map(w=>w[0]).join(''))+'</span>')+'</span>';
 const luxuryCover=({'ratecard':'<span class="rate-cover-letter">'+copy+'</span>'+(photo?image:''),'ledger-list':(photo?image:'')+'<span class="ledger-cover-copy">'+copy+'</span>','classic-pricelist':(photo?image:'')+'<span class="classic-cover-letterhead">'+copy+'</span>','paralel':image+copy,'carte':copy+image,'counterpoint':copy+image,'kilometru':'<span class="km-cover-view">'+image+'<span class="km-lane" aria-hidden="true"></span></span>'+copy,'vitrine':'<span class="vitrine-mat">'+image+'</span>'+copy,'ink-current':copy+'<span class="ink-panes">'+image+'</span>','lightwell':'<span class="lightwell-glazing">'+image+'</span>'+copy,'darkroom':image+(category?'<span class="darkroom-cover-label mc-category"'+coverTextAttrs(d,'coverCategory')+'>'+esc(category)+'</span>':'')+copy,'the-letter':image+copy,'capsule-studio':copy+image,'quadrant-house':copy+image,'orbit-atelier':image+copy,'the-fold':image+copy,'the-dossier':copy+image,'marquee-studio':copy+image,'the-residence':copy+image,'the-index':copy+image,'atelier-magazine':copy+image+refSeal,'heritage-arch':refSeal+copy+image,'nouveau-bento':copy+refSeal+image,'alabaster-glass':image+'<span class="rc-glass">'+refSeal+copy+'</span>','haute-edition':copy+image,'vertigo':image+copy,'opaline':image+copy,'signature-edit':copy+image,'horizon':image+copy,'origami':image+copy,'musee':image+copy,'elan':image+copy})[inside];
 return '<span class="cover-v3 matched-cover mc-'+esc(p.id)+(mini?' mc-mini':'')+'" data-matching-interior="'+esc(inside)+'" style="'+styleVars(p,d.coverColors)+';--bg:var(--design-bg);--fg:var(--design-ink)">'+(luxuryCover||image+eclipseLogo+copy)+'</span>';
}
function cover(b,index,mini=false){if(!b.design||!Object.keys(b.design).length)return originalCover(b,index);const d=normalizedDesign(b.design),p=coverPreset(d.cover);const agencyId=agencyCoverId(p.id);if(agencyId)return agencyCoverRender(b,d,p,agencyId);if(coverInteriorPairs[p.id])return matchedCoverRender(b,d,p,mini);const title=esc(templateCopy(d,'coverTitle',b.name)),category=esc(templateCopy(d,'coverCategory',contentText(b.coverExampleCategory)||text(categories[b.cat]||categories.other))),city=esc(templateCopy(d,'coverCity',b.city||''));const subtitle=templateCopy(d,'coverSubtitle',contentText(b.headline)||'');const sub=subtitle&&subtitle!==templateCopy(d,'coverTitle',b.name)?'<span class="cv-sub"'+coverTextAttrs(d,'coverSubtitle')+'>'+esc(subtitle)+'</span>':'';const name='<strong class="cv-name"'+coverTextAttrs(d,'coverTitle')+'>'+title+'</strong>',cat=category?'<span class="cv-category"'+coverTextAttrs(d,'coverCategory')+'>'+category+'</span>':'',place=city?'<span class="cv-city"'+coverTextAttrs(d,'coverCity')+'>'+city+'</span>':'';const photo='<span class="cv-photo">'+(d.coverImage?'<img src="'+esc(d.coverImage)+'" alt="" '+(mini?'':'loading="lazy"')+'>':art(b.cat))+'</span>';const panel=(parts,cls='')=>'<span class="cv-panel '+cls+'">'+parts+'</span>';let markup;
switch(p.id){
case 'left-split':markup=panel(cat+name+sub+place)+photo;break;
case 'right-split':markup=photo+panel(name+cat+place+sub);break;
case 'bottom-band':markup=photo+panel(name+cat+place);break;


case 'corner-card':markup=photo+panel(name+cat);break;
case 'diagonal':markup=photo+panel(cat+name+place);break;
case 'vertical-spine':markup=photo+panel(name,'cv-spine')+panel(cat+place,'cv-caption');break;
case 'poster':markup=panel(cat+name)+photo+panel(sub+place,'cv-caption');break;


case 'round-badge':markup=photo+panel(cat+name+place);break;
case 'label-stack':markup=photo+panel(cat,'cv-tag')+panel(name,'cv-title-tag')+(city?panel(place,'cv-city-tag'):'');break;

case 'full-photo':markup=photo+panel(name+cat+place);break;
case 'two-card':markup=photo+panel(cat,'cv-tag')+panel(name+sub,'cv-main-card')+(city?panel(place,'cv-city-tag'):'');break;
case 'masthead':markup=panel(cat+name)+photo+panel(place+sub,'cv-caption');break;
case 'side-tab':markup=photo+panel(cat,'cv-tab')+panel(name+place,'cv-main-card');break;

case 'arch-panel':markup=photo+panel(cat+name+place);break;


case 'cv-swiss-poster':markup=panel(cat+name+place)+photo;break;


case 'cv-botanical-arch':markup=photo+panel(cat+name+sub+place);break;


default:markup=photo+panel(cat+name);
}
return '<span class="cover-v3 cv-'+p.id+(mini?' cv-mini':'')+'" style="'+styleVars(p,d.coverColors)+';--bg:var(--design-bg);--fg:var(--design-ink)">'+markup+'</span>'}

