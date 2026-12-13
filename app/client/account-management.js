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
.account-panel .btn{min-width:0;width:auto;min-height:42px;white-space:normal}
.account-panel .btn[aria-pressed=true]{box-shadow:inset 0 -3px var(--accent);border-color:var(--accent)}
.account-counts span{border:1px solid var(--line);border-radius:10px;padding:10px}
.account-panel .account-permanent{border-top:1px solid var(--line);margin-top:24px;padding-top:18px}
.account-panel .account-danger{background:#a32132;color:#fff;border-color:#a32132}
.account-panel code{user-select:all;font-size:1rem;font-weight:bold;white-space:nowrap}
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
  preview:ad('Verifică','Проверить','Review'),suspend:ad('Suspendă','Приостановить','Suspend'),
  restore:ad('Restabilește','Восстановить','Restore'),delete:ad('Șterge definitiv','Удалить навсегда','Permanently delete'),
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
function accountButton(action,key,label,disabled=false,selected=false){
 return '<button type="button" class="btn '+(action==='delete'?'account-danger':'secondary')+'" data-action="admin-account-'+action+'" data-key="'+esc(key)+'"'+
  (action==='tab'?' aria-pressed="'+selected+'"':'')+(disabled?' disabled':'')+'>'+esc(label)+'</button>';
}
function accountReview(p){
 const v=accountView;
 const protectedLogin=p.kind==='person'&&(['administrator','shared_login'].includes(p.blocked)||p.id===v.uid);
 const statusAction=p.status==='suspended'?'restore':'suspend';
 const noDelete=protectedLogin||!p.enabled||!!p.blocked||(p.kind==='business'&&!p.worker);
 const warning=p.preserve_login?
  ad('Autentificarea titularului și celelalte roluri se păstrează.','Вход владельца и другие роли сохранятся.','The owner keeps their login and other roles.'):
  ad('Ștergerea elimină datele personale și accesul la cont.','Удаление уберёт личные данные и доступ к аккаунту.','Deletion removes this login and its personal data.');
 return '<section class="sheet account-review"><h2>'+esc(p.label)+'</h2><small>'+esc(p.id)+' · '+esc(accountText(p.status))+'</small>'+
  '<p>'+warning+'</p><div class="account-counts">'+Object.entries(p.counts).map(([k,n])=>'<span>'+esc(accountText(k))+' <b>'+adminNum(n)+'</b></span>').join('')+'</div>'+
  (p.blocked?'<p role="alert">'+esc(accountText(p.blocked))+'</p>':'')+
  '<p>'+ad('Suspendarea păstrează datele. Ștergerea este ireversibilă. Dovezile financiare și de audit necesare se păstrează.','Приостановка сохраняет данные. Удаление необратимо. Необходимые финансовые записи и журнал сохраняются.','Suspension keeps the data. Deletion is permanent. Required financial and audit records are retained.')+'</p>'+
  '<label class="field">'+ad('Motiv','Причина','Reason')+'<select id="account-reason"><option value="">—</option>'+
  ['request','duplicate','policy','testing','other'].map(k=>'<option value="'+k+'">'+accountText(k)+'</option>').join('')+'</select></label>'+
  '<div class="account-bar">'+accountButton('back','',ad('Înapoi','Назад','Back'),v.busy)+
  accountButton(statusAction,p.id,accountText(statusAction),v.busy||!p.enabled||protectedLogin||(statusAction==='restore'&&!p.can_restore))+'</div>'+
  (noDelete?'':'<div class="account-permanent"><label class="field">'+ad('Pentru ștergere scrie','Для удаления введите','To permanently delete, type')+' <code>'+esc(p.challenge)+'</code>'+
   '<input id="account-confirm" autocomplete="off" spellcheck="false" autocapitalize="off"></label>'+
   accountButton('delete',p.id,accountText('delete'),v.busy)+'</div>')+'</section>';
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
  '<article><div><b>'+esc(row.label)+'</b><small>'+esc(row.email)+' · '+esc(accountText(row.status))+'</small><small>'+esc(row.id)+'</small></div>'+accountButton('preview',row.id,accountText('preview'),v.busy)+'</article>').join('');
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
 const mutation=['suspend','restore','delete'].includes(action);
 if(mutation){
  const p=v.review,reason=$('#account-reason')?.value,confirmation=$('#account-confirm')?.value;
  if(!p||p.id!==key||p.kind!==v.kind)return;
  if(!reason||(action==='delete'&&confirmation!==p.challenge)){
   toast(ad('Alege motivul și verifică textul de confirmare.','Выберите причину и проверьте подтверждение.','Select a reason and check the confirmation text.'));return
  }
  if(!confirm(accountText(action)+' — '+p.label+' ('+p.id+')?'))return;
  body={...body,token:p.token,reason,confirmation};
 }
 v.busy=true;v.message='';v.error=false;render();
 try{
  if(action==='preview'){const review=await call(action,body);if(current())v.review=review;return}
  if(mutation||action==='retry'){
   const outcome=await call(action,body);
   if(!current())return;
   v.message=outcome.state==='complete'?ad('Operațiune finalizată.','Операция завершена.','Operation complete.'):
    ad('Curățarea fișierelor este în curs. Verifică istoricul.','Идёт очистка файлов. Проверьте журнал.','File cleanup pending. Check History.');
   adminDash=null;adminUserData=null;adminBusinesses=[];adminItems=[];
  }
  v.review=null;
  const res=await call(v.kind==='history'?'history':'list',{kind:v.kind,query:v.query,offset:v.offset});
  if(current()){v.rows=res.rows.slice(0,20);v.more=!!res.more||res.rows.length>20;v.enabled=res.enabled;v.worker=res.worker}
 }catch{
  if(current()){v.error=true;v.review=null;v.rows=null;v.message=ad('Nu s-a putut verifica rezultatul. Verifică istoricul și actualizează pagina.','Не удалось проверить результат. Проверьте журнал и обновите страницу.','Unable to verify the result. Check History and refresh.')}
 }finally{v.busy=false;if(current())render()}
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
