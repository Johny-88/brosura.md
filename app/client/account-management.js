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
@media(min-width:800px){.admin-dashboard .admin-dashboard-nav{grid-template-columns:repeat(7,minmax(0,1fr))}}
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
