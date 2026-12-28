// Loaded with the other administrator tools only. Keep each review bound to one login.
// Keep the public catalogue's stylesheet unchanged.
function loadAccountStyles(){
 if(document.getElementById('account-panel-styles'))return;
 const styles=document.createElement('style');
 styles.id='account-panel-styles';
 styles.textContent=`
.account-panel {min-width:0;overflow-wrap:anywhere}
.account-panel .account-bar,.account-panel article,.account-counts{display:flex;align-items:center;flex-wrap:wrap;gap:10px;margin:14px 0}
.account-panel article{justify-content:space-between;padding:12px 0;border-bottom:1px solid var(--line)}
.account-panel article>div{min-width:0;flex:1 1 230px}
.account-panel article small{display:block;line-height:1.65}
.account-panel .account-bar input,.account-panel select,.account-panel .field input,.account-panel .field textarea{width:100%;min-width:0;max-width:100%;font:inherit;color:inherit;background:var(--paper,#fff);padding:12px;border:1px solid var(--line);border-radius:10px}
.account-panel .account-bar input{flex:1 1 200px}
.account-panel .btn{min-width:0;width:auto;min-height:32px;padding:6px 10px;font-size:12px;line-height:1.35;white-space:normal}
.account-panel .account-bar{gap:7px}.account-panel article>.account-row-actions{gap:6px}
.account-profile-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:12px;margin:12px 0}
.account-profile-grid .field{margin:0}.account-profile-grid input[readonly]{opacity:.8}.account-access-section{border-top:1px solid var(--line);margin-top:24px;padding-top:18px}
@media(pointer:coarse){.account-panel .btn{min-height:40px}}
.account-panel .btn[aria-pressed=true]{box-shadow:inset 0 -3px var(--accent);border-color:var(--accent)}
.account-counts span{border:1px solid var(--line);border-radius:10px;padding:10px}
.account-panel .account-permanent{border-top:1px solid var(--line);margin-top:24px;padding-top:18px}
.account-panel .account-danger{background:#a32132;color:#fff;border-color:#a32132}
.account-panel code{user-select:all;font-size:1rem;font-weight:bold;white-space:nowrap}
.account-panel article>.account-row-actions{flex:0 1 auto;display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.account-panel .account-danger{background:#a32132;color:#fff;border-color:#a32132}
.admin-status-mark{display:inline-grid;place-items:center;vertical-align:middle;margin-inline-start:7px;width:18px;height:18px;border-radius:50%;font:700 12px/1 system-ui;color:#fff;background:#64748b;flex-shrink:0}.admin-status-mark[data-status="active"]{background:#168047}.admin-status-mark[data-status="suspended"]{background:#b45309}.admin-status-mark[data-status="paused"]{background:#64748b}.admin-status-mark[data-status="blocked"]{background:#b42335}.admin-status-mark[data-status="pending"]{background:#8b6508}
.account-panel .btn:disabled{opacity:.55;cursor:default}
.account-menu{position:relative;text-align:start}
.account-menu summary{cursor:pointer;list-style:none}
.account-menu summary::-webkit-details-marker{display:none}
.account-menu[open]{z-index:2}
.account-menu-content{position:absolute;inset-inline-end:0;top:calc(100% + 6px);width:max-content;max-width:calc(100vw - 48px);min-width:160px;display:grid;gap:5px;padding:8px;background:var(--paper,#fff);border:1px solid var(--line);border-radius:12px;box-shadow:0 12px 30px #0002}
.account-menu-content button{text-align:start;justify-content:flex-start}
.account-menu-content hr{width:100%;border:0;border-top:1px solid var(--line);margin:4px 0}
.account-dialog{width:min(680px,calc(100% - 24px));max-height:calc(100dvh - 24px);margin:auto;padding:20px;border:1px solid var(--line);border-radius:16px;color:inherit;background:var(--paper,#fff)}
.account-dialog::backdrop{background:#11182790}
.account-dialog-heading{display:flex;align-items:start;justify-content:space-between;gap:10px;margin-bottom:12px}
.account-dialog-heading h2{margin:0}
.account-review{margin:0}
.account-panel .account-bar label{display:grid;gap:4px;flex:1 1 140px;font-size:13px}
.account-panel .account-bar select{width:auto}
.account-audience{margin-top:24px}
@media(min-width:800px){.admin-dashboard .admin-dashboard-nav{grid-template-columns:repeat(8,minmax(0,1fr))}}
`;
 document.head.append(styles);
}
let accountView;
let accountViews={};
function resetAccountPanel(){
 accountView=null;
 accountViews={};
}
function accountState(kind){
 const uid=session?.user?.id;
 if(accountViews[kind]?.uid!==uid||!accountViews[kind]){
  accountViews[kind]={uid,kind,offset:0,query:'',status:'',order:'',rows:null,review:null,busy:false,message:'',error:false,filters:{},draft:{}};
 }
 accountView=accountViews[kind];
 return accountView;
}
function rememberAccountDirectoryInput(event){
 const field=event.target;
 if(accountView&&field.form?.id==='account-directory-search'){
  accountView.draft[field.id.slice('account-'.length)]=field.value;
 }
}
document.addEventListener('input',rememberAccountDirectoryInput);
document.addEventListener('change',rememberAccountDirectoryInput);
function accountDirectoryValue(v,key){
 const applied=['query','status','order'].includes(key)?v[key]:v.filters[key];
 return v.draft[key]??applied??'';
}
const accountRpc=(p_action,p_data={})=>designApi('rpc/admin_accounts','POST','',{p_action,p_data},true,'return=representation',25000);
function accountText(key){
 const labels={
  business:ad('Afaceri','Компании','Businesses'),person:ad('Conturi personale','Личные аккаунты','Personal logins'),
  consumer:ad('Utilizatori','Пользователи','Users'),affiliate:ad('Afiliați','Партнёры','Affiliates'),
  notify:ad('Notifică','Уведомить','Notify'),inbox:ad('Notificări în cont','Уведомления в аккаунте','Account inbox'),
  history:ad('Istoric','Журнал','History'),view:ad('Vezi datele','Открыть данные','View details'),
  actions:ad('Acțiuni','Действия','Actions'),unblock:ad('Deblochează','Разблокировать','Unblock'),
  publish:ad('Publică','Опубликовать','Publish'),unpublish:ad('Retrage publicarea','Снять с публикации','Unpublish'),
  status:ad('Schimbare de stare','Изменение статуса','Status change'),deleted:ad('Șters','Удалён','Deleted'),
  edit:ad('Modificare date','Изменение данных','Profile edit'),save:ad('Salvează modificările','Сохранить изменения','Save changes'),preview:ad('Editează / gestionează','Управление / редактирование','Edit / manage'),block:ad('Blochează','Заблокировать','Block'),blocked:ad('Blocat','Заблокирован','Blocked'),suspend:ad('Suspendă','Приостановить','Suspend'),
  restore:ad('Anulează suspendarea','Снять приостановку','Unsuspend'),delete:ad('Șterge definitiv','Удалить навсегда','Permanently delete'),
  active:ad('Activ','Активен','Active'),suspended:ad('Suspendat','Приостановлен','Suspended'),
  pending:ad('În așteptare','Ожидание','Pending'),paused:ad('Pauză','Пауза','Paused'),
  failed:ad('Necesită intervenție','Нужна проверка','Needs attention'),working:ad('Se verifică','Проверка','Verifying'),
  complete:ad('Finalizat','Завершено','Complete'),retry:ad('Reîncearcă','Повторить','Retry'),
  request:ad('Cererea titularului','Запрос владельца','Owner request'),duplicate:ad('Duplicat','Дубликат','Duplicate'),
  policy:ad('Încălcare a regulilor','Нарушение правил','Policy violation'),testing:ad('Test','Тест','Testing'),
  other:ad('Alt motiv','Другая причина','Other'),self:ad('Ștergere proprie','Самостоятельно','Self-service'),
  items:ad('Articole','Позиции','Items'),drafts:ad('Schițe','Черновики','Drafts'),media:ad('Fișiere','Файлы','Files'),
  selections:ad('Favorite și alerte','Избранное и оповещения','Saved selections'),
  subscriptions:ad('Abonamente','Подписки','Subscriptions'),campaigns:ad('Campanii','Кампании','Campaigns'),
  referrals:ad('Recomandări','Рефералы','Referrals'),links:ad('Linkuri','Ссылки','Links'),
  clicks:ad('Clicuri','Переходы','Clicks'),payouts:ad('Plăți','Выплаты','Payouts'),
  devices:ad('Dispozitive','Устройства','Devices'),sessions:ad('Sesiuni','Сеансы','Sessions'),
  administrator:ad('Cont de administrator protejat.','Аккаунт администратора защищён.','Administrator login protected.'),
  identity_restricted:ad('Autentificarea are o restricție existentă.','Действует ограничение входа.','The login has an existing restriction.'),
  shared_login:ad('Gestionează mai întâi afacerile și rolurile de afiliat.','Сначала проверьте компании и партнёрские роли.','Resolve business and affiliate roles first.'),
  settlement:ad('Rezolvă soldul, plățile sau abonamentul extern înainte de ștergere.','Сначала урегулируйте баланс, выплаты или внешнюю подписку.','Resolve balances, payouts or external subscriptions before deletion.'),
  files:ad('Verifică fișierele contului.','Проверьте файлы аккаунта.','Resolve owned files before deletion.'),
  media_conflict:ad('Verifică proprietarul și utilizarea fișierelor.','Проверьте владельца и использование файлов.','Check media ownership and shared references.'),
  in_flight:ad('Livrare în curs. Reîncearcă mai târziu.','Идёт отправка. Повторите позже.','Delivery in progress. Check again later.'),
  storage:ad('Stocarea nu a confirmat ștergerea.','Хранилище не подтвердило удаление.','Storage deletion unconfirmed.'),
  verification:ad('Verificare eșuată.','Проверка не пройдена.','Verification failed.')
 };
 return labels[key]||key;
}
function adminStatusMark(status){
 loadAccountStyles();
 const shapes={active:'✓',suspended:'Ⅱ',paused:'Ⅱ',blocked:'⊘',pending:'◷'};
 const key=Object.hasOwn(shapes,status)?status:'unknown';
 const label=key==='unknown'?ad('Stare necunoscută','Неизвестный статус','Unknown status'):accountText(key);
 return '<span class="admin-status-mark" data-status="'+key+'" role="img" aria-label="'+esc(label)+'" title="'+esc(label)+'">'+(shapes[key]||'?')+'</span>';
}
function accountButton(action,key,label,disabled=false,selected=false){
 return '<button type="button" class="btn '+(['delete','block'].includes(action)?'account-danger':'secondary')+'" data-action="admin-account-'+action+'" data-key="'+esc(key)+'"'+
  (action==='tab'?' aria-pressed="'+selected+'"':'')+(disabled?' disabled':'')+'>'+esc(label)+'</button>';
}
function accountProfile(p){
 const v=accountView,d=p.details;if(!d)return '';
 const label=(ro,ru,en)=>ad(ro,ru,en);
 const field=(key,title,value,readonly=false,max=120)=>'<label class="field">'+esc(title)+'<input id="account-edit-'+key+'" value="'+esc(String(value??''))+'" maxlength="'+max+'"'+(readonly?' readonly':'')+'></label>';
 const editable=p.can_edit===true&&v.reviewMode==='edit';
 const name=field('name',p.kind==='business'?label('Numele afacerii','Название компании','Business name'):label('Nume','Имя','Name'),d.name,!editable,p.kind==='business'?100:120);
 const email=field('email',label('E-mail de autentificare (doar citire)','E-mail для входа (только чтение)','Login email (read only)'),d.email,true);
 const phone=field('phone',label('Telefon titular (doar citire)','Телефон владельца (только чтение)','Account phone (read only)'),d.phone,true);
 const langField=['person','consumer'].includes(p.kind)?'<label class="field">'+label('Limba','Язык','Language')+'<select id="account-edit-language" '+(editable?'':'disabled')+'>'+[['ro','Română'],['ru','Русский'],['en','English']].map(([k,l])=>'<option value="'+k+'" '+(d.language===k?'selected':'')+'>'+l+'</option>').join('')+'</select></label>':'';
 const business=p.kind==='business'?field('city',label('Localitate','Город','City'),d.city,!editable,100)+field('business-phone',label('Telefon public (doar citire)','Публичный телефон (только чтение)','Public phone (read only)'),d.business_phone,true)+field('slug',label('Adresă broșură','Адрес брошюры','Brochure address'),d.slug,true):'';
 const affiliate=p.kind==='affiliate'?field('referral-code',label('Cod de recomandare','Реферальный код','Referral code'),d.referral_code,true):'';
 return '<section class="account-profile"><h3>'+label('Informații cont','Данные аккаунта','Account information')+'</h3><div class="account-profile-grid">'+name+email+phone+langField+business+affiliate+field('created',label('Creat la','Дата создания','Created'),d.created_at?adminDate(d.created_at):'—',true)+field('confirmed',label('E-mail confirmat','E-mail подтверждён','Email confirmed'),d.confirmed?label('Da','Да','Yes'):label('Nu','Нет','No'),true)+'</div>'+
  (d.draft_conflict?'<p role="alert">'+label('Rezolvă mai întâi modificările de nume sau localitate din schița afacerii.','Сначала устраните конфликт с черновиком компании.','Resolve the business draft name or city changes first.')+'</p>':'')+
  (editable?accountButton('save',p.id,accountText('save'),v.busy):'')+'<p class="muted">'+label('Datele de autentificare, contactele verificate și plățile se gestionează separat.','Данные входа, проверенные контакты и платежи управляются отдельно.','Login credentials, verified contacts and billing are managed separately.')+'</p></section>';
}
function accountRowActions(id,status,extra=''){
 const text=accountText;
 const item=(action,label=text(action))=>accountButton(action,id,label,accountView.busy);
 return '<details class="account-menu"><summary class="btn secondary" aria-label="'+esc(text('actions'))+'">'+esc(text('actions'))+' ▾</summary><div class="account-menu-content">'+
  item('view')+item('edit')+item('history')+(accountView.kind==='consumer'&&status==='active'?item('open-notify',text('notify')):'')+extra+
  (status==='blocked'?item('open-unblock',text('unblock')):status==='suspended'?item('open-restore',text('restore')):'')+
  '<hr>'+(status==='blocked'?'':(status==='suspended'?'':item('open-suspend',text('suspend')))+item('open-block',text('block')))+
  item('open-delete',text('delete'))+'</div></details>';
}
function accountReview(p){
 const v=accountView,mode=v.reviewMode;
 if(mode==='view'||mode==='edit')return accountProfile(p);
 const protectedLogin=['administrator','identity_restricted'].includes(p.blocked);
 if(mode==='notify'){
  const notice=v.noticeDraft;
  if(!p.enabled||protectedLogin||p.kind!=='consumer'||p.status!=='active')return '<p role="status">'+ad('Notificarea nu este disponibilă.','Уведомление недоступно.','The inbox is unavailable for this account.')+'</p>';
  return '<p>'+ad('Mesajul va apărea în notificările din contul acestui utilizator.','Сообщение появится в уведомлениях этого пользователя.','The message will appear in this user’s account inbox.')+'</p>'+
   '<label class="field">'+ad('Titlu','Заголовок','Title')+'<input id="account-notice-title" maxlength="100" value="'+esc(notice?.title||'')+'"></label>'+
   '<label class="field">'+ad('Mesaj','Сообщение','Message')+'<textarea id="account-notice-message" maxlength="600">'+esc(notice?.message||'')+'</textarea></label>'+
   accountButton('notify',p.id,ad('Trimite notificarea','Отправить уведомление','Send notification'),v.busy);
 }
 const allowed=p.enabled&&!protectedLogin&&({
  suspend:!['suspended','blocked'].includes(p.status),restore:p.can_restore&&p.status==='suspended',
  block:p.can_block,unblock:p.can_unblock,delete:!p.blocked&&(p.kind!=='business'||p.worker)
 })[mode];
 const challenge=mode==='delete'?p.challenge:mode==='block'?p.block_challenge:'';
 const reasons=['request','duplicate','policy','testing','other'];
 return '<div class="account-review">'+
  (p.blocked?'<p role="status">'+esc(accountText(p.blocked))+'</p>':'')+
  (p.preserve_login?'<p>'+ad('Acțiunea se aplică acestui cont. Celelalte conturi rămân accesibile.','Действие применяется к выбранному аккаунту. Остальные аккаунты доступны.','This action applies to this account. Other accounts remain accessible.')+'</p>':'')+
  (mode==='delete'?'<p>'+ad('Ștergerea este ireversibilă.','Удаление необратимо.','Deletion is permanent.')+'</p><div class="account-counts">'+Object.entries(p.counts||{}).map(([k,n])=>'<span>'+esc(accountText(k))+' <b>'+adminNum(n)+'</b></span>').join('')+'</div>':'')+
  (allowed?'<label class="field">'+ad('Motiv','Причина','Reason')+'<select id="account-reason"><option value="">—</option>'+
   reasons.map(k=>'<option value="'+k+'">'+esc(accountText(k))+'</option>').join('')+'</select></label>'+
   (challenge?'<label class="field">'+ad('Pentru confirmare scrie','Для подтверждения введите','To confirm, type')+' <code>'+esc(challenge)+'</code><input id="account-confirm" autocomplete="off" spellcheck="false" autocapitalize="off"></label>':'')+
   accountButton(mode,p.id,accountText(mode),v.busy):
   '<p role="status">'+ad('Acțiunea nu este disponibilă pentru acest cont.','Действие недоступно для этого аккаунта.','This action is unavailable for this account.')+'</p>')+'</div>';
}
function accountOptions(items,value){
 return items.map(([key,label])=>'<option value="'+esc(key)+'"'+(key===value?' selected':'')+'>'+esc(label)+'</option>').join('');
}
function accountSortOptions(value){
 return accountOptions([['',ad('Nume A–Z','Имя А–Я','Name A–Z')],['name_desc',ad('Nume Z–A','Имя Я–А','Name Z–A')],['newest',ad('Cele mai noi','Сначала новые','Newest')]],value);
}
function accountHistoryRows(rows,compact=false){
 return rows.map(row=>{
  const kind=row.kind==='person'?'consumer':row.kind;
  const fields=value=>Object.entries(value||{}).filter(([k])=>k!=='name_changed'||!Object.hasOwn(value,'name')).map(([k,v])=>k==='status'||k==='channel'?accountText(v):k==='name_changed'?ad('Nume modificat','Имя изменено','Name changed'):
   k==='published'?(v?accountText('publish'):accountText('unpublish')):String(v)).join(' · ');
  let link='';
  if(!compact&&row.is_live&&row.target_id){
   const label=ad('Deschide contul','Открыть аккаунт','Open account');
   link=kind==='affiliate'?'<a class="btn secondary" href="/affiliate-admin?lang='+lang+'&account='+encodeURIComponent(row.target_id)+'">'+esc(label)+'</a>':
    accountButton(kind==='business'?'go-business':'go-consumer',row.target_id,label,accountView.busy);
  }
  return '<article><div><b>'+esc(accountText(kind)+' · '+accountText(row.action))+'</b><small>'+esc(row.account_name||row.target_id||row.id)+'</small>'+
   (row.account_name&&row.target_id?'<small>'+esc(row.target_id)+'</small>':'')+
   '<small>'+esc(adminDate(row.created_at))+' · '+esc(accountText(row.reason))+'</small>'+
   '<small>'+esc(ad('Administrator','Администратор','Administrator'))+' · '+esc(row.actor||'—')+'</small>'+
   (row.previous_value||row.new_value?'<small>'+esc([fields(row.previous_value),fields(row.new_value)].filter(Boolean).join(' → '))+'</small>':'')+
   '</div><div>'+esc(accountText(row.state))+(row.failure?'<small>'+esc(accountText(row.failure))+' ('+adminNum(row.attempts)+')</small>':'')+
   (row.state==='failed'?accountButton('retry',row.id,accountText('retry'),accountView.busy):'')+link+'</div></article>';
 }).join('');
}
function accountHistoryFilters(v){
 const all=ad('Toate','Все','All');
 const select=(name,label,keys)=>'<label>'+esc(label)+'<select id="account-'+name+'">'+accountOptions(keys.map(k=>[k,k?accountText(k):all]),accountDirectoryValue(v,name))+'</select></label>';
 const field=(name,label,type)=>'<label>'+esc(label)+'<input id="account-'+name+'" type="'+type+'" value="'+esc(accountDirectoryValue(v,name))+'"></label>';
 return select('kind',ad('Tip cont','Тип аккаунта','Account type'),['','business','consumer','affiliate'])+
  select('action',ad('Acțiune','Действие','Action'),['','edit','suspend','restore','block','unblock','delete','notify','publish','unpublish','status'])+
  field('actor',ad('ID administrator','ID администратора','Administrator ID'),'text')+
  field('from',ad('De la','С','From'),'date')+field('to',ad('Până la','По','To'),'date')+
  '<label>'+ad('Ordine','Порядок','Order')+'<select id="account-order">'+accountOptions([['',ad('Cele mai noi','Сначала новые','Newest first')],['oldest',ad('Cele mai vechi','Сначала старые','Oldest first')]],accountDirectoryValue(v,'order'))+'</select></label>';
}
function accountPanel(kind){
 loadAccountStyles();
 const v=accountState(kind),history=kind==='history';
 if(!v.rows&&!v.busy&&!v.error)queueMicrotask(()=>{if(v===accountView&&!v.rows&&!v.busy&&!v.error)void accountAction('reload')});
 const queryLabel=history?ad('Nume sau ID cont','Имя или ID аккаунта','Account name or ID'):ad('Nume, e-mail sau ID','Имя, почта или ID','Name, email or ID');
 const statusLabel=ad('Stare cont','Статус аккаунта','Account status');
 const filters=history?accountHistoryFilters(v):
  '<label>'+statusLabel+'<select id="account-status">'+accountOptions([['',ad('Toate','Все','All')],...['active','suspended','blocked'].map(k=>[k,accountText(k)])],accountDirectoryValue(v,'status'))+'</select></label>'+
  '<label>'+ad('Ordine','Порядок','Order')+'<select id="account-order">'+accountSortOptions(accountDirectoryValue(v,'order'))+'</select></label>';
 const cards=history?accountHistoryRows(v.rows||[]):(v.rows||[]).map(row=>
  '<article><div><b>'+esc(row.label)+adminStatusMark(row.status)+'</b><small>'+esc(row.email)+' · '+esc(accountText(row.status))+'</small><small>'+esc(row.id)+'</small></div>'+
  '<div class="account-row-actions">'+accountRowActions(row.id,row.status)+'</div></article>').join('');
 return '<div class="account-panel"><form id="account-directory-search" class="account-bar"><label>'+queryLabel+
  '<input id="account-query" type="search" maxlength="120" value="'+esc(accountDirectoryValue(v,'query'))+'"></label>'+filters+
  '<button class="btn"'+(v.busy?' disabled':'')+'>'+ad('Caută','Поиск','Search')+'</button></form>'+
  '<p role="status">'+esc(v.busy?ad('Se încarcă…','Загрузка…','Loading…'):v.message)+'</p>'+
  '<div class="sheet">'+(cards||(!v.busy&&!v.error?adminEmpty():''))+'</div><div class="account-bar">'+
  accountButton('previous','','← '+ad('Anterior','Назад','Previous'),v.busy||!v.offset)+
  accountButton('next','',ad('Următor','Далее','Next')+' →',v.busy||!v.more)+'</div></div>';
}
function accountOverlay(){
 const v=accountView;
 if(!v||!v.review&&!v.individual)return '';
 const p=v.review,h=v.individual;
 queueMicrotask(()=>{
  const dialog=document.getElementById('account-dialog');
  if(!dialog||dialog.open||v!==accountView)return;
  dialog.addEventListener('cancel',event=>{event.preventDefault();void accountAction('back')});
  dialog.showModal();
 });
 return '<dialog id="account-dialog" class="account-dialog account-panel" aria-labelledby="account-dialog-title"><div class="account-dialog-heading">'+
  '<div><h2 id="account-dialog-title">'+esc(accountText(v.reviewMode))+'</h2><small>'+esc(accountText(p?.kind||v.kind)+' · '+(p?.label||h?.name||h?.id))+'</small>'+
  (p?'<small> · '+esc(p.id)+' · '+esc(accountText(p.status))+'</small>':'')+'</div>'+
  accountButton('back','',ad('Închide','Закрыть','Close'),v.busy)+'</div>'+
  (v.message?'<p role="status">'+esc(v.message)+'</p>':'')+
  (p?accountReview(p):accountHistoryRows(h.rows,true)||adminEmpty())+
  (h?accountButton('full-history',h.id,ad('Istoric complet','Полная история','Full history'),v.busy):'')+'</dialog>';
}
async function accountAction(action,key){
 const v=accountView;
 if(!v||v.busy||!adminAllowed||session?.user?.id!==v.uid||path()!=='/admin')return;
 const current=()=>v===accountView&&session?.user?.id===v.uid&&adminAllowed&&path()==='/admin';
 const position=window.scrollY;
 const refresh=()=>{if(current()){render();window.scrollTo(0,position)}};
 if(action==='back'){v.review=null;v.individual=null;v.noticeDraft=null;v.message='';refresh();return}
 if(action==='go-business'){adminSearch=key;adminFilter='all';adminCatalogOffset=0;await adminDashboardAction('admin-area','businesses');return}
 if(action==='go-consumer'){
  const next=accountState('consumer');next.query=key;next.draft={};next.offset=0;next.status='';next.rows=null;next.error=false;
  await adminDashboardAction('admin-area','users');return;
 }
 if(action==='full-history'){
  const next=accountState('history');next.query=key;next.draft={};next.offset=0;next.filters={kind:v.kind};next.rows=null;next.error=false;
  await adminDashboardAction('admin-area','history');return;
 }
 if(action==='search'){
  v.query=$('#account-query')?.value.trim()||'';v.offset=0;v.order=$('#account-order')?.value||'';
  v.status=$('#account-status')?.value||'';
  for(const k of ['kind','action','actor','from','to'])v.filters[k]=$('#account-'+k)?.value.trim()||'';
  v.draft={};
 }
 if(action==='next'||action==='previous')v.offset=Math.max(0,v.offset+(action==='next'?20:-20));
 const mode=action.startsWith('open-')?action.slice(5):action;
 const opening=['view','edit'].includes(action)||action.startsWith('open-');
 const mutation=['suspend','restore','block','unblock','delete'].includes(action);
 const editing=action==='save', notifying=action==='notify';
 let body={kind:v.kind,id:key};
 const p=v.review;
 if(notifying){
  if(p?.kind!=='consumer'||p.id!==key||v.reviewMode!=='notify')return;
  const title=$('#account-notice-title')?.value.trim()||'',message=$('#account-notice-message')?.value.trim()||'';
  if(!title||!message){
   toast(ad('Completează titlul și mesajul.','Введите заголовок и сообщение.','Enter a title and message.'));
   return;
  }
  if(!confirm(ad('Trimiți notificarea către ','Отправить уведомление для ','Send this notification to ')+p.label+' ('+p.id+')?'))return;
  v.noticeDraft={title,message};
  body={...body,token:p.token,title,message};
 }
 if(editing){
  const name=$('#account-edit-name')?.value.trim();
  if(!p?.can_edit||p.id!==key||!name){toast(ad('Introdu numele.','Введите имя.','Enter a name.'));return}
  const fields={name};
  if(v.kind==='consumer')fields.language=$('#account-edit-language')?.value;
  if(v.kind==='business')fields.city=$('#account-edit-city')?.value.trim()||'';
  body={...body,token:p.token,fields};
 }
 if(mutation){
  const reason=$('#account-reason')?.value,confirmation=$('#account-confirm')?.value;
  if(p?.id!==key||!reason||(action==='delete'&&confirmation!==p.challenge)||(action==='block'&&confirmation!==p.block_challenge)){
   toast(ad('Alege motivul și verifică textul de confirmare.','Выберите причину и проверьте подтверждение.','Select a reason and check the confirmation text.'));return
  }
  if(!confirm(accountText(action)+' · '+accountText(v.kind)+' · '+p.label+' ('+p.id+')?'))return;
  body={...body,token:p.token,reason,confirmation};
 }
 v.busy=true;v.message='';v.error=false;refresh();
 try{
  if(opening){const result=await accountRpc('preview',body);if(current()){v.review=result;v.reviewMode=mode;v.noticeDraft=null}return}
  if(action==='history'){
   const result=await accountRpc('history',body);
   if(current()){v.individual={id:key,name:result.rows[0]?.account_name,rows:result.rows.slice(0,5)};v.reviewMode='history'}
   return;
  }
  if(mutation||editing||notifying||action==='retry'){
   const outcome=await accountRpc(editing?'edit':action,body);
   if(!current())return;
   v.review=null;v.individual=null;v.noticeDraft=null;
   v.message=notifying?ad('Notificarea a fost trimisă.','Уведомление отправлено.','Notification sent.'):outcome.state==='complete'?ad('Modificare salvată.','Изменение сохранено.','Change saved.'):
    ad('Cererea a fost acceptată. Consultă istoricul pentru starea curățării.','Запрос принят. Статус очистки доступен в журнале.','Request accepted. Check History for cleanup status.');
   if(notifying)return;
   if(v.kind==='business'){await loadAdminData(true);return}
  }
  const options={query:v.query,status:v.status,order:v.order,offset:v.offset,
   ...(v.kind==='history'?v.filters:{kind:v.kind})};
  const res=await accountRpc(v.kind==='history'?'history':'list',options);
  if(!current())return;
  if(v.offset>0&&!res.rows.length){
   v.offset=Math.max(0,v.offset-20);
   const prior=await accountRpc(v.kind==='history'?'history':'list',{...options,offset:v.offset});
   if(current()){v.rows=prior.rows;v.more=!!prior.more}
  }else{v.rows=res.rows.slice(0,20);v.more=!!res.more||res.rows.length>20}
 }catch{
  if(current()){
   v.error=true;
   if(!notifying){v.review=null;v.individual=null}
   v.message=ad('Nu s-a putut confirma rezultatul. Actualizează lista și verifică istoricul.','Результат не подтверждён. Обновите список и проверьте журнал.','Unable to confirm the result. Refresh the list and check History.');
  }
 }finally{v.busy=false;refresh()}
}

// Admin chunk only. One bounded snapshot on opening / explicit refresh; no polling.
let issueState=null;
function issueLabels(){return {
 push_failed:ad('Livrări push eșuate','Ошибки доставки push','Failed push deliveries'),
 push_queue:ad('Livrare push întârziată','Задержка push','Overdue push queue'),
 push_worker_error:ad('Eroare coadă push','Ошибка очереди push','Push queue error'),
 inbox_queue:ad('Notificări interne întârziate','Задержка уведомлений','Overdue inbox queue'),
 sms_failed:ad('SMS eșuate','Ошибки SMS','Failed SMS'),
 payout_overdue:ad('Retrageri restante peste 7 zile','Выплаты ожидают более 7 дней','Payouts pending over 7 days'),
 deletion_failed:ad('Ștergere incompletă','Удаление не завершено','Account cleanup failed'),
 deletion_stalled:ad('Ștergere întârziată','Задержка удаления','Account cleanup overdue'),
 media_cleanup_pending:ad('Fișiere în așteptarea ștergerii','Файлы ожидают удаления','Media deletion delayed'),
 cleanup_worker:ad('Serviciu media fără semnal','Нет сигнала очистки','Media cleanup heartbeat stale'),
 cleanup_disabled:ad('Ștergere dezactivată','Удаление отключено','Account deletion disabled'),
 scheduler_failures:ad('Erori planificator · 24h','Ошибки планировщика · 24ч','Scheduler failures · 24h'),
 notification_worker_off:ad('Worker notificări oprit','Обработчик отключён','Notification worker disabled'),
 expired_worker_lease:ad('Sarcină întreruptă','Задача прервана','Expired worker lease'),
 database_connections:ad('Conexiuni DB peste 80%','Соединения БД выше 80%','Database connections above 80%'),
 traffic_threshold:ad('Trafic aproape de limită','Трафик близок к лимиту','Brochure statistics near rate limit')
}}
function issueCategories(){return {
 push:ad('Push','Push','Push'),inbox:ad('Notificări interne','Уведомления','Internal notifications'),
 sms:'SMS',billing:ad('Facturare','Оплата','Billing'),affiliate:ad('Afiliați','Партнёры','Affiliates'),
 advertising:ad('Publicitate','Реклама','Advertising'),account:ad('Conturi','Аккаунты','Account deletion'),
 storage:ad('Stocare','Хранилище','Storage'),database:ad('Baza de date','База данных','Database'),
 infrastructure:ad('Infrastructură','Инфраструктура','Infrastructure'),security:ad('Securitate','Безопасность','Security'),
 traffic:ad('Trafic','Трафик','Traffic')
}}
function resetIssuePanel(){issueState={uid:session?.user?.id,data:null,busy:false,error:false,filter:'all'}}
async function issueLoad(){
 if(!adminAllowed||!session||path()!=='/admin'||adminArea!=='issues')return;
 if(!issueState||issueState.uid!==session.user.id)resetIssuePanel();
 const s=issueState;if(s.busy)return;s.busy=true;s.error=false;render();
 try{const d=await designApi('rpc/admin_issue_centre','POST','',{},true,'return=representation',15000);
 if(s===issueState&&session?.user?.id===s.uid)s.data=d;
 }catch{if(s===issueState){s.error=true;s.data=null}}
 finally{s.busy=false;if(s===issueState&&session?.user?.id===s.uid&&adminArea==='issues'&&path()==='/admin')render()}
}
function issuePanel(){
 loadAccountStyles();
 if(!issueState||issueState.uid!==session?.user?.id)resetIssuePanel();
 const s=issueState,labels=issueLabels(),cats=issueCategories(),rows=s.data?.issues||[];
 if(!s.data&&!s.busy&&!s.error)queueMicrotask(()=>{if(s===issueState&&!s.busy&&!s.data)void issueLoad()});
 const btn=(key,label)=>'<button class="btn secondary" type="button" data-action="admin-issue-filter" data-key="'+esc(key)+'" aria-pressed="'+(s.filter===key)+'">'+esc(label)+'</button>';
 const warning=ad('Indicatori din datele existente și erori raportate de servicii. SMS, plăți și publicitate necesită conectarea furnizorilor. Nu este o monitorizare completă a atacurilor sau a disponibilității externe.','Показатели из текущих данных и сообщения сервисов. SMS, платежи и реклама требуют интеграции. Это не полный мониторинг атак или внешней доступности.','Indicators from existing records and service-reported errors. SMS, payment and advertising providers require integration. This is not comprehensive attack or external availability monitoring.');
 const cards=rows.filter(r=>s.filter==='all'||r.category===s.filter).map(r=>'<article><div><b>'+esc(labels[r.code]||cats[r.category]+' · '+ad('Eroare raportată','Ошибка сервиса','Reported service error'))+'</b><small>'+esc(cats[r.category]||r.category)+' · '+esc(r.source==='reported'?ad('Raport istoric · fereastră de 30 zile','История · окно 30 дней','Historical report · 30-day window'):ad('Indicator curent / istoric disponibil','Текущий показатель / история','Current indicator / available history'))+'</small>'+(r.last_seen?'<small>'+esc(adminDate(r.last_seen))+'</small>':'')+(r.refs?.length?'<small>'+esc(r.refs.join(' · '))+'</small>':'')+'</div><div><b>'+esc(r.severity==='critical'?ad('Critic','Критично','Critical'):ad('Avertizare','Предупреждение','Warning'))+'</b><small>'+adminNum(r.count)+(r.count===501?'+':'')+'</small></div></article>').join('');
 return '<div class="account-panel"><p>'+esc(warning)+'</p><div class="account-counts"><span>'+ad('Critice','Критические','Critical')+' <b>'+rows.filter(r=>r.severity==='critical').length+'</b></span><span>'+ad('Avertizări','Предупреждения','Warnings')+' <b>'+rows.filter(r=>r.severity==='warning').length+'</b></span></div><div class="account-bar">'+btn('all',ad('Toate','Все','All'))+Object.entries(cats).map(([k,v])=>btn(k,v)).join('')+'</div><p role="status">'+esc(s.busy?ad('Se verifică…','Проверка…','Checking…'):s.error?ad('Verificarea a eșuat. Actualizează.','Проверка не удалась. Обновите.','Check failed. Refresh.'):s.data?ad('Verificat: ','Проверено: ','Checked: ')+adminDate(s.data.checked_at):'')+'</p><div class="sheet">'+(cards||(!s.busy&&!s.error?'<p>'+ad('Niciun indicator detectat în această categorie.','Нет обнаруженных показателей в этой категории.','No indicators detected in this category.')+'</p>':''))+'</div></div>';
}
function issueFilter(k){if(!issueState||!adminAllowed||adminArea!=='issues'||!['all',...Object.keys(issueCategories())].includes(k))return;issueState.filter=k;render()}

// Native administrator TOTP; setup secrets exist only in this admin chunk's transient state.
let adminMfaState=null;
const mfaWords=(ro,ru,en)=>ad(ro,ru,en);
function adminMfaReset(){adminMfaState={uid:session?.user?.id,token:session?.access_token,status:null,pending:null,setup:false,busy:false,error:''}}
function adminMfaCurrent(s){return s===adminMfaState&&s.uid===session?.user?.id&&s.token===session?.access_token&&path()==='/admin'&&adminAllowed}
async function adminMfaStatus(s){
 const d=await designApi('rpc/admin_mfa_status','POST','',{},true,'return=representation',12000);
 if(!d||d.is_admin!==true||typeof d.required!=='boolean'||typeof d.elevated!=='boolean'||!Array.isArray(d.factors))throw Error('MFA status unavailable');
 if(adminMfaCurrent(s))s.status=d;
 return d;
}
async function adminMfaAction(action){
 if(path()!=='/admin'||!adminAllowed||!session)return;
 if(!adminMfaState||adminMfaState.uid!==session.user.id||adminMfaState.token!==session.access_token)adminMfaReset();
 const s=adminMfaState;if(s.busy)return;
 if(action==='cancel'&&s.status&&!s.status.required){s.pending=null;s.setup=false;s.error='';render();return}
 const code=$('#admin-mfa-code')?.value.trim(),chosen=$('#admin-mfa-factor')?.value;
 if(action==='verify'&&!/^\d{6}$/.test(code||'')){s.error=mfaWords('Introdu codul de 6 cifre.','Введите шестизначный код.','Enter the six-digit code.');render();return}
 s.busy=true;s.error='';render();
 try{
  if(action==='status'){await adminMfaStatus(s);return}
  if(!s.status)await adminMfaStatus(s);
  if(!adminMfaCurrent(s))return;
  if(action==='begin'){
   s.setup=true;
   // Only abandon our own incomplete TOTP enrollments; never remove a verified factor.
   const incomplete=s.status.factors.filter(f=>f.status==='unverified');
   for(const f of incomplete.slice(0,10))if(/^[0-9a-f-]{36}$/i.test(f.id))await authRequest('/factors/'+f.id,null,s.token,'DELETE');
   if(!adminMfaCurrent(s))return;
   const d=await authRequest('/factors',{factor_type:'totp',friendly_name:'Brosura.md admin '+Date.now(),issuer:'Brosura.md'},s.token);
   if(!adminMfaCurrent(s))return;
   if(!/^[0-9a-f-]{36}$/i.test(d.id||'')||!d.totp?.secret)throw Error('Enrollment unavailable');
   s.pending={id:d.id,secret:d.totp.secret,qr:d.totp.qr_code||''};return;
  }
  if(action==='verify'){
   const id=s.pending?.id||s.status.factors.find(f=>f.status==='verified'&&f.id===chosen)?.id||s.status.factors.find(f=>f.status==='verified')?.id;
   if(!/^[0-9a-f-]{36}$/i.test(id||''))throw Error('Factor unavailable');
   const ch=await authRequest('/factors/'+id+'/challenge',{},s.token);
   if(!adminMfaCurrent(s))return;
   const result=await authRequest('/factors/'+id+'/verify',{challenge_id:ch.id,code},s.token);
   if(!adminMfaCurrent(s))return;
   if(!result.access_token||!result.refresh_token)throw Error('Verification unavailable');
   const user=result.user||await authRequest('/user',null,result.access_token,'GET');
   if(!adminMfaCurrent(s)||user?.id!==s.uid)return;
   s.pending=null;setSession({...result,user});adminMfaReset();
   const next=adminMfaState;next.busy=true;
   try{const status=await adminMfaStatus(next);if(status.elevated&&!status.activated){if(await designApi('rpc/admin_mfa_activate','POST','',{},true,'return=representation',12000)!==true)throw Error('Activation unavailable');await adminMfaStatus(next)}}
   catch{if(adminMfaCurrent(next))next.error=mfaWords('Verificarea a reușit, dar confirmarea protecției necesită reîncercare.','Проверка выполнена, повторите подтверждение защиты.','Verification succeeded, but protection confirmation needs a retry.')}
   finally{next.busy=false;if(adminMfaCurrent(next))render()}
   return;
  }
  if(action==='activate'&&s.status.elevated){
   if(await designApi('rpc/admin_mfa_activate','POST','',{},true,'return=representation',12000)!==true)throw Error('Activation unavailable');
   await adminMfaStatus(s);return;
  }
 }catch{if(adminMfaCurrent(s))s.error=mfaWords('Operațiunea MFA nu a reușit. Verifică codul sau reîncearcă.','Не удалось выполнить MFA. Проверьте код или повторите попытку.','MFA operation failed. Check your code or try again.')}
 finally{s.busy=false;if(adminMfaCurrent(s))render()}
}
function adminMfaGate(){
 if(!adminMfaState||adminMfaState.uid!==session?.user?.id||adminMfaState.token!==session?.access_token)adminMfaReset();
 const s=adminMfaState,d=s.status;
 const btn=(action,label)=>'<button type="button" class="btn secondary" data-action="admin-mfa-'+action+'" '+(s.busy?'disabled':'')+'>'+esc(label)+'</button>';
 const err=s.error?'<p role="alert" class="admin-auth-error">'+esc(s.error)+'</p>':'';
 if(!d){if(!s.busy&&!s.error)queueMicrotask(()=>{if(adminMfaCurrent(s)&&!s.status&&!s.busy)void adminMfaAction('status')});return '<section class="sheet admin-auth-card admin-auth-mfa">'+adminAuthHeading(mfaWords('Verificarea securității','Проверка безопасности','Security verification'))+err+'<p role="status">'+mfaWords('Se verifică protecția contului…','Проверяется защита аккаунта…','Checking account protection…')+'</p>'+btn('status',mfaWords('Reîncearcă','Повторить','Retry'))+' <button class="btn secondary" data-action="logout">'+mfaWords('Ieșire','Выход','Sign out')+'</button></section>'}
 const verified=d.factors.filter(f=>f.status==='verified');
 if(s.setup||d.required&&!d.elevated){
  const p=s.pending;
  const qr=p?.qr?.trim().startsWith('<svg')?'<img width="200" height="200" alt="QR" src="data:image/svg+xml,'+esc(encodeURIComponent(p.qr))+'">':'';
  const setup=p?'<p>'+mfaWords('Scanează codul QR sau adaugă manual cheia în aplicația Authenticator. Nu distribui cheia.','Отсканируйте QR или добавьте ключ вручную. Не передавайте ключ.','Scan the QR or enter the key manually in your authenticator app. Never share the key.')+'</p>'+qr+'<p><code style="overflow-wrap:anywhere;user-select:all">'+esc(p.secret)+'</code></p>':'';
  const choose=verified.length>1&&!p?'<label class="field">'+mfaWords('Dispozitiv','Устройство','Authenticator')+'<select id="admin-mfa-factor">'+verified.map(f=>'<option value="'+esc(f.id)+'">'+esc(f.name||'Authenticator')+'</option>').join('')+'</select></label>':'';
  return '<section class="sheet admin-auth-card admin-auth-mfa">'+adminAuthHeading(mfaWords('Autentificare în doi pași','Двухфакторная аутентификация','Two-factor authentication'),p||verified.length?mfaWords('Introdu codul din aplicația Authenticator pentru a continua.','Введите код из приложения Authenticator, чтобы продолжить.','Enter the code from your Authenticator app to continue.'):'')+err+setup+(p||verified.length?choose+'<label class="field">'+mfaWords('Cod de 6 cifre','Шестизначный код','Six-digit code')+'<input id="admin-mfa-code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}"></label>'+btn('verify',mfaWords('Verifică','Проверить','Verify')):btn('begin',mfaWords('Configurează Authenticator','Настроить Authenticator','Set up Authenticator')))+(d.required?'':btn('cancel',mfaWords('Anulează','Отмена','Cancel')))+' <button class="btn secondary" data-action="logout">'+mfaWords('Ieșire','Выход','Sign out')+'</button><p class="muted">'+mfaWords('Păstrează o copie sigură a autentificatorului. Pentru recuperare, folosește consola Supabase autorizată.','Сохраните безопасную копию аутентификатора. Для восстановления используйте авторизованную консоль Supabase.','Keep a secure authenticator backup. For recovery, use the authorized Supabase console.')+'</p></section>';
 }
 const status='<section class="sheet"><p><b>'+ (d.activated&&d.elevated?mfaWords('MFA activă','MFA включена','MFA active'):d.elevated?mfaWords('Confirmă activarea MFA','Подтвердите включение MFA','Confirm MFA activation'):mfaWords('Protejează contul de administrator cu MFA','Защитите аккаунт администратора с MFA','Protect your administrator account with MFA'))+'</b></p>'+err+(d.activated&&d.elevated?'':btn(d.elevated?'activate':'begin',d.elevated?mfaWords('Activează','Включить','Activate'):mfaWords('Configurează MFA','Настроить MFA','Set up MFA')))+'</section>';
 return status+adminDashboard();
}
