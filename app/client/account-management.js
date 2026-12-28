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
.account-panel .account-bar input,.account-panel select,.account-panel .field input{width:100%;min-width:0;max-width:100%;font:inherit;color:inherit;background:var(--paper,#fff);padding:12px;border:1px solid var(--line);border-radius:10px}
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
@media(min-width:800px){.admin-dashboard .admin-dashboard-nav{grid-template-columns:repeat(8,minmax(0,1fr))}}
`;
 document.head.append(styles);
}
let accountView;
function resetAccountPanel(kind='business'){
 accountView={uid:session?.user?.id,kind,offset:0,query:'',rows:null,review:null,busy:false,message:'',error:false};
}
function accountText(key){
 const labels={
  business:ad('Afaceri','Компании','Businesses'),person:ad('Conturi personale','Личные аккаунты','Personal logins'),
  affiliate:ad('Afiliați','Партнёры','Affiliates'),history:ad('Istoric','Журнал','History'),
  edit:ad('Modificare date','Изменение данных','Profile edit'),save:ad('Salvează modificările','Сохранить изменения','Save changes'),preview:ad('Editează / gestionează','Управление / редактирование','Edit / manage'),block:ad('Blochează e-mailul','Заблокировать e-mail','Block email'),blocked:ad('Blocat permanent','Заблокирован навсегда','Permanently blocked'),suspend:ad('Suspendă','Приостановить','Suspend'),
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
 const editable=p.can_edit===true;
 const name=field('name',p.kind==='business'?label('Numele afacerii','Название компании','Business name'):label('Nume','Имя','Name'),d.name,!editable,p.kind==='business'?100:120);
 const email=field('email',label('E-mail de autentificare (doar citire)','E-mail для входа (только чтение)','Login email (read only)'),d.email,true);
 const phone=field('phone',label('Telefon titular (doar citire)','Телефон владельца (только чтение)','Account phone (read only)'),d.phone,true);
 const langField=p.kind==='person'?'<label class="field">'+label('Limba','Язык','Language')+'<select id="account-edit-language" '+(editable?'':'disabled')+'>'+[['ro','Română'],['ru','Русский'],['en','English']].map(([k,l])=>'<option value="'+k+'" '+(d.language===k?'selected':'')+'>'+l+'</option>').join('')+'</select></label>':'';
 const business=p.kind==='business'?field('city',label('Localitate','Город','City'),d.city,!editable,100)+field('business-phone',label('Telefon public (doar citire)','Публичный телефон (только чтение)','Public phone (read only)'),d.business_phone,true)+field('slug',label('Adresă broșură','Адрес брошюры','Brochure address'),d.slug,true):'';
 const affiliate=p.kind==='affiliate'?field('referral-code',label('Cod de recomandare','Реферальный код','Referral code'),d.referral_code,true):'';
 return '<section class="account-profile"><h3>'+label('Informații cont','Данные аккаунта','Account information')+'</h3><div class="account-profile-grid">'+name+email+phone+langField+business+affiliate+field('created',label('Creat la','Дата создания','Created'),d.created_at?adminDate(d.created_at):'—',true)+field('confirmed',label('E-mail confirmat','E-mail подтверждён','Email confirmed'),d.confirmed?label('Da','Да','Yes'):label('Nu','Нет','No'),true)+'</div>'+
  (d.draft_conflict?'<p role="alert">'+label('Rezolvă mai întâi modificările de nume sau localitate din schița afacerii.','Сначала устраните конфликт с черновиком компании.','Resolve the business draft name or city changes first.')+'</p>':'')+
  (editable?accountButton('save',p.id,accountText('save'),v.busy):'')+'<p class="muted">'+label('Datele de autentificare, contactele verificate și plățile se gestionează separat.','Данные входа, проверенные контакты и платежи управляются отдельно.','Login credentials, verified contacts and billing are managed separately.')+'</p></section>';
}
function accountReview(p){
 const v=accountView;
 const protectedLogin=p.kind==='person'&&(['administrator','shared_login'].includes(p.blocked)||p.id===v.uid);
 const statusAction=p.status==='suspended'?'restore':'suspend';
 const noDelete=protectedLogin||!p.enabled||!!p.blocked||(p.kind==='business'&&!p.worker);
 const canBlock=p.kind==='person'&&p.enabled&&!protectedLogin&&p.can_block===true&&p.status!=='blocked'&&!!p.block_challenge;
 const warning=p.preserve_login?
  ad('Autentificarea titularului și celelalte roluri se păstrează.','Вход владельца и другие роли сохранятся.','The owner keeps their login and other roles.'):
  ad('Ștergerea elimină datele personale și accesul la cont.','Удаление уберёт личные данные и доступ к аккаунту.','Deletion removes this login and its personal data.');
 return '<section class="sheet account-review"><h2>'+esc(p.label)+'</h2><small>'+esc(p.id)+' · '+esc(accountText(p.status))+'</small>'+
  (v.reviewMode==='preview'?accountProfile(p):'')+'<div class="account-access-section"><h3>'+ad('Acces și administrare','Доступ и управление','Access and administration')+'</h3><p>'+warning+'</p><div class="account-counts">'+Object.entries(p.counts).map(([k,n])=>'<span>'+esc(accountText(k))+' <b>'+adminNum(n)+'</b></span>').join('')+'</div>'+
  (p.blocked?'<p role="alert">'+esc(accountText(p.blocked))+'</p>':'')+
  '<p>'+ad('Suspendarea păstrează datele. Ștergerea este ireversibilă. Dovezile financiare și de audit necesare se păstrează.','Приостановка сохраняет данные. Удаление необратимо. Необходимые финансовые записи и журнал сохраняются.','Suspension keeps the data. Deletion is permanent. Required financial and audit records are retained.')+'</p>'+
  '<label class="field">'+ad('Motiv','Причина','Reason')+'<select id="account-reason"><option value="">—</option>'+
  ['request','duplicate','policy','testing','other'].map(k=>'<option value="'+k+'">'+accountText(k)+'</option>').join('')+'</select></label>'+
  '<div class="account-bar">'+accountButton('back','',ad('Înapoi','Назад','Back'),v.busy)+
  (p.status==='blocked'?'':accountButton(statusAction,p.id,accountText(statusAction),v.busy||!p.enabled||protectedLogin||(statusAction==='restore'&&!p.can_restore)))+'</div>'+
  (p.status==='blocked'?'<p role="status">'+ad('E-mailul rămâne blocat chiar și după ștergerea contului.','E-mail останется заблокированным даже после удаления аккаунта.','The email remains blocked even after account deletion.')+'</p>':'')+
  (canBlock?'<div class="account-permanent"><h3>'+accountText('block')+'</h3><p>'+ad('Blocarea este permanentă. Sesiunile vor fi revocate, iar aceeași adresă nu va putea fi utilizată pentru un cont nou, nici după ștergere.','Блокировка постоянная. Сеансы будут отозваны, и этот адрес нельзя будет использовать для нового аккаунта даже после удаления.','Blocking is permanent. Sessions are revoked and the same email cannot register again, even after deletion.')+'</p><label class="field">'+ad('Pentru blocare scrie','Для блокировки введите','To block, type')+' <code>'+esc(p.block_challenge)+'</code><input id="account-block-confirm" autocomplete="off" spellcheck="false" autocapitalize="off"></label>'+accountButton('block',p.id,accountText('block'),v.busy)+'</div>':'')+
  (noDelete?'':'<div class="account-permanent"><label class="field">'+ad('Pentru ștergere scrie','Для удаления введите','To permanently delete, type')+' <code>'+esc(p.challenge)+'</code>'+
   '<input id="account-confirm" autocomplete="off" spellcheck="false" autocapitalize="off"></label>'+
   accountButton('delete',p.id,accountText('delete'),v.busy)+'</div>')+'</div></section>';
}
function accountPanel(){
 loadAccountStyles();
 if(!accountView||accountView.uid!==session?.user?.id)resetAccountPanel();
 const v=accountView,history=v.kind==='history';
 if(!v.rows&&!v.busy&&!v.error)queueMicrotask(()=>{if(v===accountView&&!v.rows&&!v.busy)void accountAction('reload')});
 const nav=['business','person','affiliate','history'].map(k=>accountButton('tab',k,accountText(k),v.busy,k===v.kind)).join('');
 const paging=accountButton('previous','','← '+ad('Anterior','Назад','Previous'),v.busy||!v.offset)+
  accountButton('next','',ad('Următor','Далее','Next')+' →',v.busy||!v.more);
 const toolbar=history?'':'<div class="account-bar"><input id="account-query" type="search" maxlength="100" aria-label="'+ad('Nume, e-mail sau ID','Имя, почта или ID','Name, email or ID')+'" placeholder="'+ad('Nume, e-mail sau ID','Имя, почта или ID','Name, email or ID')+'" value="'+esc(v.query)+'">'+accountButton('search','',ad('Caută','Поиск','Search'),v.busy)+'</div>';
 const cards=(v.rows||[]).map(row=>history?
  '<article><div><b>'+esc(accountText(row.kind))+' · '+esc(accountText(row.action))+'</b><small>'+esc(adminDate(row.created_at))+' · '+esc(accountText(row.reason))+'</small><small>'+esc(row.id)+'</small></div><div>'+esc(accountText(row.state))+
  (row.failure?'<small>'+esc(accountText(row.failure))+' ('+adminNum(row.attempts)+')</small>':'')+(row.state==='failed'?accountButton('retry',row.id,accountText('retry'),v.busy):'')+'</div></article>':
  '<article><div><b>'+esc(row.label)+adminStatusMark(row.status)+'</b><small>'+esc(row.email)+' · '+esc(accountText(row.status))+'</small><small>'+esc(row.id)+'</small></div>'+'<div class="account-row-actions">'+accountButton('preview',row.id,accountText('preview'),v.busy)+
  (row.status==='blocked'?'':accountButton('open-status',row.id,accountText(row.status==='suspended'?'restore':'suspend'),v.busy||!v.enabled))+
  (v.kind==='person'&&v.emailBlocking&&row.status!=='blocked'?accountButton('open-block',row.id,accountText('block'),v.busy||!v.enabled):'')+
  accountButton('open-delete',row.id,accountText('delete'),v.busy||!v.enabled)+'</div></article>').join('');
 return '<div class="account-panel"><div class="account-bar">'+nav+'</div>'+
  (!history&&v.rows&&(!v.enabled||(!v.worker&&v.kind==='business'))?'<p role="status">'+ad('Unele acțiuni sunt dezactivate până la verificarea serviciului.','Часть действий отключена до проверки сервиса.','Some actions are disabled until the service is verified.')+'</p>':'')+
  '<p role="status">'+esc(v.busy?ad('Se verifică…','Проверка…','Checking…'):v.message)+'</p>'+
  (v.review?accountReview(v.review):toolbar+'<div class="sheet">'+(cards||(!v.busy&&!v.error?adminEmpty():''))+'</div><div class="account-bar">'+paging+'</div>')+'</div>';
}
async function accountAction(action,key){
 const v=accountView;
 if(!v||v.busy||!adminAllowed||!session||session.user.id!==v.uid||path()!=='/admin'||adminArea!=='accounts')return;
 if(action==='tab'){resetAccountPanel(key);render();return}
 if(action==='back'){v.review=null;v.message='';render();return}
 const call=(p_action,p_data)=>designApi('rpc/admin_accounts','POST','',{p_action,p_data},true,'return=representation',25000);
 const current=()=>v===accountView&&session?.user?.id===v.uid&&adminAllowed&&adminArea==='accounts'&&path()==='/admin';
 if(action==='search'){v.query=$('#account-query')?.value.trim()||'';v.offset=0}
 if(action==='next'||action==='previous')v.offset=Math.max(0,v.offset+(action==='next'?20:-20));
 let body={kind:v.kind,id:key};
 const opening=['open-status','open-block','open-delete'].includes(action);
 const editing=action==='save';
 const mutation=['suspend','restore','delete','block'].includes(action);
 if(editing){const p=v.review;if(!p||p.id!==key||!p.can_edit)return;const name=$('#account-edit-name')?.value.trim();if(!name){toast(ad('Introdu numele.','Введите имя.','Enter a name.'));return}const fields={name};if(p.kind==='person')fields.language=$('#account-edit-language')?.value;if(p.kind==='business')fields.city=$('#account-edit-city')?.value.trim()||'';body={...body,token:p.token,fields};}
 if(mutation){
  const p=v.review,reason=$('#account-reason')?.value,confirmation=$(action==='block'?'#account-block-confirm':'#account-confirm')?.value;
  if(!p||p.id!==key||p.kind!==v.kind)return;
  if(!reason||(action==='delete'&&confirmation!==p.challenge)||(action==='block'&&(!p.can_block||confirmation!==p.block_challenge))){
   toast(ad('Alege motivul și verifică textul de confirmare.','Выберите причину и проверьте подтверждение.','Select a reason and check the confirmation text.'));return
  }
  if(!confirm(accountText(action)+' — '+p.label+' ('+p.id+')?'))return;
  body={...body,token:p.token,reason,confirmation};
 }
 v.busy=true;v.message='';v.error=false;render();
 try{
  if(action==='preview'||opening){const review=await call('preview',body);if(current()){v.review=review;v.reviewMode=action}return}
  if(mutation||editing||action==='retry'){
   const outcome=await call(editing?'edit':action,body);
   if(!current())return;
   v.message=editing?ad('Modificările au fost salvate.','Изменения сохранены.','Changes saved.'):outcome.state==='complete'?ad('Operațiune finalizată.','Операция завершена.','Operation complete.'):
    ad('Curățarea fișierelor este în curs. Verifică istoricul.','Идёт очистка файлов. Проверьте журнал.','File cleanup pending. Check History.');
   adminDash=null;adminUserData=null;adminBusinesses=[];adminItems=[];
  }
  v.review=null;
  const res=await call(v.kind==='history'?'history':'list',{kind:v.kind,query:v.query,offset:v.offset});
  if(current()){v.rows=res.rows.slice(0,20);v.more=!!res.more||res.rows.length>20;v.enabled=res.enabled;v.worker=res.worker;v.emailBlocking=res.email_blocking===true}
 }catch{
  if(current()){v.error=true;v.review=null;v.rows=null;v.message=ad('Nu s-a putut verifica rezultatul. Verifică istoricul și actualizează pagina.','Не удалось проверить результат. Проверьте журнал и обновите страницу.','Unable to verify the result. Check History and refresh.')}
 }finally{v.busy=false;if(current()){render();if(opening&&v.review){const target=$(action==='open-block'?'#account-block-confirm':action==='open-delete'?'#account-confirm':'#account-reason')||$('#account-reason');target?.focus();target?.scrollIntoView({block:'nearest'});}}}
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
