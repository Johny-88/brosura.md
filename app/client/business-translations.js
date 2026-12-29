/* BROSURA_DEFER_BEGIN:business */
let translationManager=null,workspaceTranslationPreview=null;
const translationNames={ro:'Română',ru:'Русский',en:'English'};
const translationLanguages=Object.keys(translationNames);
const translationsTitle=()=>tr('Traduceri','Переводы','Translations');
const translationSave=()=>tr('Salvează','Сохранить','Save');
const translationLoadError=()=>tr('Nu am putut încărca traducerile.','Не удалось загрузить переводы.','Could not load translations.');

function translationWorkspaceApi(business,action,data={}){
 return designApi('rpc/brosura_manage_translations','POST','',{p_business:business,p_action:action,p_data:data},true,'return=representation',10000);
}
function workspaceTranslationsCurrent(state){
 return translationManager===state&&state.owner===session?.user?.id&&state.business===designBusiness?.id;
}
function visibleTranslationPanel(){
 return businessTab==='translations'&&path()==='/business/cabinet';
}
function refreshTranslationPanel(){
 if(visibleTranslationPanel())render();
}
async function loadWorkspaceTranslations(state,{query=state.query,after=state.after,append=false}={}){
 if(state.loading||!workspaceTranslationsCurrent(state))return;
 state.loading=true;state.error='';refreshTranslationPanel();
 try{
  const result=await translationWorkspaceApi(state.business,'list',{query,after});
  if(!workspaceTranslationsCurrent(state))return;
  if(!Array.isArray(result?.rows)||!Array.isArray(result.terms))throw Error('Invalid translation list');
  const rows=result.rows.slice(0,20);
  state.rows=append?[...state.rows,...rows]:rows;
  state.more=result.rows.length>20;
  state.after=rows.at(-1)?.id||null;
  state.query=query;state.terms=result.terms;state.ready=true;
 }catch{if(workspaceTranslationsCurrent(state))state.error=translationLoadError();}
 finally{
  state.loading=false;
  if(workspaceTranslationsCurrent(state))refreshTranslationPanel();
 }
}

function translationFieldLabel(row){
 const path=row.path,key=path.at(-1);
 if(path[0]==='@category')return tr('Categorie personalizată','Пользовательская категория','Custom category');
 if(path[0]==='item_note')return key==='allergens'?tr('Alergeni','Аллергены','Allergens'):tr('Notă publică','Публичная заметка','Public note');
 if(path[1]==='customTextBlocks')return key==='title'?tr('Titlul blocului de text','Заголовок текстового блока','Text block title'):tr('Bloc de text','Текстовый блок','Text block');
 if(key==='description'||key==='about')return tr('Descriere','Описание','Description');
 if(key==='headline')return tr('Subtitlu pe copertă','Подзаголовок обложки','Cover subtitle');
 if(key==='title')return tr('Denumire','Название','Name');
 if(key==='slogan')return tr('Motto','Девиз','Motto');
 if(path[1]==='templateText')return templateTextLabel(key);
 if(path.includes('announcements')||key==='announcement')return tr('Anunț','Объявление','Announcement');
 if(path.includes('gallery'))return tr('Galerie','Галерея','Gallery');
 return tr('Înainte și după','До и после','Before & after');
}

function oneTranslation(row,language){
 const manual=row.manual?.[language],stale=!!manual&&manual.revision!==row.revision;
 const value=manual?.text||row.translations?.[language]||'';
 const mode=stale?tr('Necesită revizuire după modificarea originalului','Проверьте после изменения оригинала','Review after a source edit'):
  manual?.text?tr('Manuală','Ручной перевод','Manual'):
  row.automatic?.[language]===row.translations?.[language]&&value?tr('Automată','Автоматический перевод','Automatic'):
  value?tr('Text existent','Существующий текст','Existing copy'):tr('Se afișează originalul','Показывается оригинал','Showing original');
 const disabled=translationManager.busy?' disabled':'';
 return '<form class="biz-form translation-language-form" data-translation-action="manual" data-translation-field="'+esc(row.id)+'" data-translation-language="'+language+'">'+
  '<label class="field">'+translationNames[language]+'<small>'+mode+'</small><textarea name="text" lang="'+language+'" required maxlength="12000">'+esc(value)+'</textarea></label>'+
  '<div class="translation-actions"><button type="submit" class="btn secondary"'+disabled+'>'+translationSave()+'</button>'+
  (manual?'<button type="submit" name="mode" value="use_automatic" class="btn secondary" formnovalidate'+disabled+'>'+
   tr('Folosește traducerea automată','Использовать автоматический перевод','Use automatic translation')+'</button>':'')+'</div></form>';
}

function translationRow(row,state){
 const hint=row.language?translationNames[row.language]:tr('Detecție automată','Автоопределение','Auto-detect');
 const statuses={
  pending:tr('În așteptare','Ожидает обработки','Pending'),
  working:tr('În lucru','Обрабатывается','Processing'),
  failed:tr('Traducerea automată este indisponibilă','Автоматический перевод недоступен','Automatic translation unavailable'),
  ready:tr('Verifică traducerile','Проверьте переводы','Review translations')
 };
 return '<details class="translation-field" data-translation-row="'+esc(row.id)+'"'+(state.open.has(row.id)?' open':'')+'>'+
  '<summary><strong>'+esc(translationFieldLabel(row))+'</strong><span>'+esc([row.item_title,hint,statuses[row.state]].filter(Boolean).join(' · '))+
  '</span><span class="translation-source-excerpt">'+esc(row.source)+'</span></summary>'+
  '<div class="translation-field-body"><form class="biz-form translation-source-form" data-translation-action="source" data-translation-field="'+esc(row.id)+'">'+
  '<label class="field">'+tr('Limba originalului','Язык оригинала','Source language')+'<select name="language"><option value="">'+
  tr('Detecție automată','Автоопределение','Auto-detect')+'</option>'+translationLanguages.map(l=>'<option value="'+l+'"'+
  (row.source_language===l?' selected':'')+'>'+translationNames[l]+'</option>').join('')+'</select></label>'+
  '<button class="btn secondary"'+(state.busy?' disabled':'')+'>'+translationSave()+'</button></form>'+
  '<div class="translation-languages">'+translationLanguages.filter(l=>l!==row.language).map(l=>oneTranslation(row,l)).join('')+'</div>'+
  '<form data-translation-action="regenerate" data-translation-field="'+esc(row.id)+'"><button class="btn secondary"'+(state.busy?' disabled':'')+'>'+
  tr('Regenerează traducerile automate','Обновить автоматические переводы','Regenerate automatic translations')+'</button></form></div></details>';
}

function workspaceTranslationPanel(b){
 if(translationManager?.business!==b.id||translationManager?.owner!==session?.user?.id){
  translationManager={business:b.id,owner:session?.user?.id,rows:[],terms:[],query:'',after:null,open:new Set()};
  const state=translationManager;
  queueMicrotask(()=>void loadWorkspaceTranslations(state));
 }
 const state=translationManager;
 const status=state.error||state.message||'';
 return '<section class="sheet biz-panel translation-manager"><h2>'+translationsTitle()+'</h2>'+
  '<button class="btn secondary" type="button" data-action="biz-tab" data-key="details">'+
  tr('Înapoi la profil','Вернуться к профилю','Back to profile')+'</button><p>'+
  tr('Editează traducerile textului publicat. Dacă o traducere lipsește, vizitatorii văd textul original.',
   'Редактируйте переводы опубликованного текста. Если перевода нет, посетители увидят оригинал.',
   'Edit translations of published copy. Visitors see the original when a translation is missing.')+'</p>'+
  '<form class="biz-form translation-search" data-translation-action="search"><label class="field">'+
  tr('Caută în text','Поиск по тексту','Search copy')+'<input type="search" name="query" maxlength="120" value="'+esc(state.query)+'"></label>'+
  '<button type="submit" class="btn secondary">'+tr('Caută','Найти','Search')+'</button></form>'+
  '<p role="status">'+esc(status)+'</p>'+
  (state.loading?'<p role="status">'+tr('Se încarcă…','Загрузка…','Loading…')+'</p>':'')+
  (state.ready&&!state.rows.length?'<p>'+tr('Nu există texte publicate pentru această căutare.','Опубликованный текст не найден.','No published copy matches this search.')+'</p>':'')+
  state.rows.map(row=>translationRow(row,state)).join('')+
  (state.more?'<form data-translation-action="more"><button class="btn secondary">'+tr('Mai multe texte','Ещё тексты','More copy')+'</button></form>':'')+
  (state.ready?'<details class="translation-field"><summary>'+tr('Nume și termeni de păstrat','Названия и термины, которые нужно сохранить','Names and terms to preserve')+
   '</summary><form class="biz-form translation-field-body" data-translation-action="terms"><label class="field">'+
   tr('Scrie fiecare nume sau termen pe un rând separat.','Введите каждое название или термин с новой строки.',
    'Enter one name or term per line.')+'<textarea name="terms" maxlength="3030">'+esc(state.terms.join('\n'))+
   '</textarea></label><button class="btn secondary">'+translationSave()+'</button></form></details>':'')+'</section>';
}

document.addEventListener('toggle',event=>{
 const node=event.target;
 if(!node.matches?.('[data-translation-row]')||!translationManager)return;
 if(node.open)translationManager.open.add(node.dataset.translationRow);
 else translationManager.open.delete(node.dataset.translationRow);
},true);

document.addEventListener('submit',async event=>{
 const form=event.target,action=form.dataset?.translationAction,state=translationManager;
 if(!action||!state||!workspaceTranslationsCurrent(state)||!visibleTranslationPanel())return;
 event.preventDefault();
 if(state.busy||state.loading||businessBusy)return;
 const fields=new FormData(form);
 if(action==='search'||action==='more'){
  state.message='';
  await loadWorkspaceTranslations(state,action==='search'?{query:String(fields.get('query')||'').trim(),after:null}:{append:true});
  return;
 }
 const row=state.rows.find(r=>r.id===form.dataset.translationField);
 if(!row&&action!=='terms')return;
 const command=event.submitter?.value==='use_automatic'?'use_automatic':action;
 const data=action==='terms'?{terms:String(fields.get('terms')||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean)}:
  {id:row.id,version:row.edit_version,language:form.dataset.translationLanguage||fields.get('language')||null,text:fields.get('text')};
 if(action==='manual'&&command==='manual'&&forbiddenBrochureTree(data.text)){
  toast(tr('Linkurile externe nu sunt permise aici.','Внешние ссылки здесь запрещены.','External links are restricted in this field.'));return;
 }
 const controls=[...form.elements];
 state.busy=true;state.message='';state.error='';
 for(const el of controls)el.disabled=true;
 try{
  await translationWorkspaceApi(state.business,command,data);
  if(!workspaceTranslationsCurrent(state))return;
  state.message=tr('Modificarea a fost salvată.','Изменение сохранено.','Change saved.');
  workspaceTranslationPreview=null;
 }catch(err){
  if(!workspaceTranslationsCurrent(state))return;
  state.message=err.code==='40001'?tr('Textul a fost schimbat. Verifică versiunea actuală.',
   'Текст изменился. Проверьте текущую версию.','The copy changed. Review the current version.'):
   tr('Nu am putut salva modificarea.','Не удалось сохранить изменение.','Could not save the change.');
  if(err.code!=='40001'){toast(state.message);return;}
 }finally{
  state.busy=false;
  for(const el of controls)el.disabled=false;
 }
 if(workspaceTranslationsCurrent(state))await loadWorkspaceTranslations(state,{after:null});
});

function ownerPreviewTranslationRows(){
 const entry=workspaceTranslationPreview;
 return entry?.business===designBusiness?.id&&entry.owner===session?.user?.id?entry.rows:[];
}

async function refreshWorkspacePreviewTranslations(context){
 const b=designBusiness,owner=session?.user?.id;
 if(!b?.published||!owner||context?.mode!=='business')return;
 try{
  const rows=await translationWorkspaceApi(b.id,'preview');
  if(!Array.isArray(rows)||owner!==session?.user?.id||b.id!==designBusiness?.id)return;
  workspaceTranslationPreview={business:b.id,owner,rows};
  if(previewContext!==context||context.mode!=='business')return;
  const projected=context.personalisation?previewDesignBusiness(context):
   templatePreviewBusiness(context.selectionSide,context.templateId,context.mode);
  if(projected){context.business=projected;renderBrochurePreview();}
 }catch{/* Preview still shows the current workspace text. */}
}
/* BROSURA_DEFER_END:business */
