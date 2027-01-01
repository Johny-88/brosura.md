const seed={favorites:[],webFollows:[],alerts:[],drafts:[],active:true};const businessPreview=location.hostname==='brosuramd.vercel.app'&&/^\/business(?:\/|$)/.test(location.pathname);const businessHost=location.hostname==='business.brosura.md'||businessPreview;const AUTH_URL='https://eyzcrtrnpngixcpdvzlg.supabase.co/auth/v1';const AUTH_KEY="sb_publishable_XTlx-4HSw6j2g2Xtl1GBOw_LH_-aPxN";const accountSeenKey='brosura-account-seen-v1';
function defaultAuthMode(){try{if(localStorage.getItem(accountSeenKey)==='1'||localStorage.getItem('brosura-auth-v1'))return 'login';for(let i=0;i<localStorage.length;i++){if((localStorage.key(i)||'').startsWith('brosura-user-'))return 'login'}}catch{}return 'register'}
function rememberAccount(){try{localStorage.setItem(accountSeenKey,'1')}catch{}authMode='login'}
let session=null,state=structuredClone(seed),authMode=defaultAuthMode(),authMessage='',authBusy=false,authEmail='',recoveryToken=null,recoveryRoute='';function readJSON(storage,key){try{return JSON.parse(storage.getItem(key))}catch{return null}}let mediaSessionQueue=Promise.resolve(),mediaSessionValue='',mediaSessionUntil=0;
function ensureMediaSession(value=session,force=false){
 if(!businessHost||location.protocol!=='https:')return Promise.resolve(false);
 const token=value?.access_token||'';
 if(!force&&token&&token===mediaSessionValue&&Date.now()<mediaSessionUntil)return Promise.resolve(true);
 mediaSessionQueue=mediaSessionQueue.catch(()=>false).then(async()=>{
  if((session?.access_token||'')!==token)return false;
  if(!force&&token&&token===mediaSessionValue&&Date.now()<mediaSessionUntil)return true;
  const {res}=await accountRequestJSON('/api/media?session=1',{method:'POST',cache:'no-store',credentials:'same-origin',headers:token?{Authorization:'Bearer '+token}:{}},5000);
  if(!res.ok)throw Error('Media session unavailable');
  mediaSessionValue=token;mediaSessionUntil=Date.now()+240000;return true;
 }).catch(()=>{mediaSessionValue='';mediaSessionUntil=0;return false});
 return mediaSessionQueue;
}
document.addEventListener('visibilitychange',()=>{if(businessHost&&!document.hidden&&session)void ensureMediaSession()});
setInterval(()=>{if(businessHost&&!document.hidden&&session)void ensureMediaSession()},180000);
function setSession(value){if(session?.user?.id!==value?.user?.id){if(typeof resetAccountPanel==='function')resetAccountPanel();if(typeof resetAdminSeo==='function')resetAdminSeo();businessAccessNotice='';consumerAccess=null;consumerAccessNotice='';pendingPublicSelection=null;devicePushState='unknown';devicePushUid='';inboxSettingsExpanded=false;visitorInterests=null;interestLoad=null;interestError=false;registrationInterests=null;if(session?.user?.id)void updateAppBadge(0);inboxState=null;inboxError='';inboxLast=0}session=value; if(value){if(value.user?.id&&value.access_token)rememberAccount();if(!value.expires_at&&value.expires_in)value.expires_at=Math.floor(Date.now()/1000)+Number(value.expires_in);localStorage.setItem('brosura-auth-v1',JSON.stringify(value));state={...structuredClone(seed),...(readJSON(localStorage,'brosura-user-'+value.user.id)||{})}}else{localStorage.removeItem('brosura-auth-v1');state=structuredClone(seed)}if(businessHost)void ensureMediaSession(value,true)}const save=()=>{if(session?.user?.id)localStorage.setItem('brosura-user-'+session.user.id,JSON.stringify(state))};async function accountRequestJSON(url,options,timeout=12000){const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout);try{const res=await fetch(url,{...options,signal:controller.signal});const data=res.status===204?null:await res.json().catch(err=>{if(controller.signal.aborted)throw err;return {}});return {res,data}}finally{clearTimeout(timer)}}async function authRequest(path,body,token,method='POST'){const {res,data}=await accountRequestJSON(AUTH_URL+path,{method,headers:{apikey:AUTH_KEY,Authorization:'Bearer '+(token||AUTH_KEY),'Content-Type':'application/json'},...(method==='GET'?{}:{body:JSON.stringify(body||{})})});if(!res.ok){const err=new Error(data.error_description||data.msg||data.message||'Authentication failed');err.code=data.error_code||data.code||data.error||'';err.status=res.status;throw err}return data}
function authRestrictionMessage(err){
 const code=String(err?.code||''),msg=String(err?.message||'');
 if(code==='user_banned'||msg==='User is banned'||msg==='Account unavailable')return tr('Contul tău este suspendat sau blocat. Nu te poți autentifica. Contactează administratorul platformei.','Ваш аккаунт приостановлен или заблокирован. Вход недоступен. Обратитесь к администратору платформы.','Your account is suspended or blocked. You cannot sign in. Please contact the platform administrator.');
 if(msg==='Affiliate suspended')return tr('Contul tău de afiliat este suspendat. Contactează administratorul platformei.','Ваш партнёрский аккаунт приостановлен. Обратитесь к администратору платформы.','Your affiliate account is suspended. Please contact the platform administrator.');
 return '';
}
function showAuthError(message,kind='error',onClose=null){
 if(!message)return;
 if(!document.getElementById('auth-error-styles')){const style=document.createElement('style');style.id='auth-error-styles';style.textContent="\n.auth-error-dialog{box-sizing:border-box;max-width:min(420px,calc(100vw - 32px));width:100%;max-height:calc(100dvh - 32px);overflow:auto;margin:auto;padding:24px;border:1px solid #d75b65;border-top:5px solid #b42335;border-radius:18px;background:var(--paper,#fff);color:var(--ink,#252525);box-shadow:0 20px 65px #0004}.auth-error-dialog::backdrop{background:#0008}.auth-error-dialog h2{margin:0 0 12px;font-size:21px;line-height:1.3;color:inherit}.auth-error-dialog .auth-error-mark{width:44px;height:44px;display:grid;place-items:center;background:#b42335;color:white;border-radius:50%;font-size:25px;font-weight:700;margin-bottom:14px}.auth-error-dialog p{font-size:15px;line-height:1.6;margin:0 0 20px;padding:13px;border-radius:10px;background:#fff0f1;color:#851d2b;overflow-wrap:anywhere}.auth-error-dialog button{display:block;width:100%;border:0;border-radius:10px;background:#a92133;color:#fff;padding:12px;font:inherit;font-weight:650;cursor:pointer;min-height:44px}.auth-error-dialog button:focus-visible{outline:3px solid #d75b65;outline-offset:3px}\n";document.head.append(style)}
 document.querySelector('.auth-error-dialog')?.remove();
 const dialog=document.createElement('dialog');dialog.className='auth-error-dialog';if(kind!=='error')dialog.style.cssText='border-color:#46846a;border-top-color:#46846a';dialog.setAttribute('role','alertdialog');dialog.setAttribute('aria-labelledby','auth-error-title');dialog.setAttribute('aria-describedby','auth-error-body');
 dialog.innerHTML='<span class="auth-error-mark" aria-hidden="true">'+(kind==='error'?'!':kind==='welcome'?'✓':'i')+'</span><h2 id="auth-error-title">'+esc(kind==='welcome'?tr('Bine ai venit!','Добро пожаловать!','Welcome!'):kind==='info'?tr('Informație','Информация','Information'):tr('Acces indisponibil','Вход недоступен','Unable to sign in'))+'</h2><p id="auth-error-body">'+esc(message)+'</p><button type="button">'+esc(tr('Am înțeles','Понятно','OK'))+'</button>';
 dialog.querySelector('button').addEventListener('click',()=>dialog.close());dialog.addEventListener('close',()=>{dialog.remove();if(onClose)onClose()},{once:true});if(kind!=='error'){dialog.querySelector('p').style.cssText='background:transparent;color:inherit;padding:0';dialog.querySelector('button').style.background='#376c55';dialog.querySelector('.auth-error-mark').style.background='#376c55'}document.body.append(dialog);dialog.showModal();dialog.querySelector('button').focus();
}
function flushAuthFeedback(kind='info'){const message=authMessage;if(!message)return;authMessage='';showAuthError(message,kind)}
function maybeRegistrationWelcome(){if(!session?.user?.id||authRestoring||authBusy||adminAllowed||path()==='/admin'||modalKey||document.querySelector('.auth-error-dialog'))return;const user=session.user,role=businessHost?'business':'consumer';if(user.user_metadata?.welcome_registration!==role||user.user_metadata?.welcome_seen===true)return;if(businessHost&&(!designBusiness||!designDraft||businessBusy||path()!=='/business/cabinet'||setupTemplateChoices.cover||setupTemplateChoices.inside))return;if(!businessHost&&sessionStorage.getItem('brosura-pending'))return;const key='brosura-welcome-'+role+'-'+user.id;try{if(localStorage.getItem(key)==='1')return}catch{}const message=businessHost?tr('Completează profilul și contactele, adaugă produse sau servicii, personalizează designul, apoi previzualizează, publică și distribuie broșura ta.','Заполните профиль и контакты, добавьте товары или услуги, настройте дизайн, затем просмотрите, опубликуйте и поделитесь брошюрой.','Complete your profile and contacts, add products or services, customise the design, then preview, publish and share your brochure.'):tr('Descoperă afaceri, salvează favorite și abonează-te la produsele, serviciile sau broșurile care te interesează. Alege notificările dorite.','Открывайте компании, сохраняйте избранное и подписывайтесь на интересующие товары, услуги или брошюры. Выбирайте нужные уведомления.','Discover businesses, save favourites and follow products, services or brochures you care about. Choose the notifications you want.');showAuthError(message,'welcome',()=>{try{localStorage.setItem(key,'1')}catch{}if(session?.user?.id!==user.id)return;void authRequest('/user',{data:{welcome_seen:true}},session.access_token,'PUT').then(updated=>{if(session?.user?.id===user.id&&updated?.id===user.id)setSession({...session,user:updated})}).catch(()=>{})})}
let businessAccessNotice='';
async function notifyBusinessRestriction(b){
 if(!b||!['suspended','paused'].includes(b.access_status))return;
 const uid=session?.user?.id,key=uid+':'+b.id+':'+b.access_status;
 if(businessAccessNotice===key)return;
 businessAccessNotice=key;
 const status=b.access_status==='suspended'?await designApi('rpc/business_account_access','POST','',{p_id:b.id},true,'return=representation',7000).catch(()=>b.access_status):b.access_status;
 if(session?.user?.id!==uid||businessAccessNotice!==key)return;
 const messages={
  suspended:tr('Contul afacerii tale este suspendat. Contactează administratorul platformei pentru reactivare.','Аккаунт вашей компании приостановлен. Обратитесь к администратору платформы для восстановления.','Your business account is suspended. Please contact the platform administrator to restore access.'),
  blocked:tr('Contul afacerii tale este blocat. Contactează administratorul platformei.','Аккаунт вашей компании заблокирован. Обратитесь к администратору платформы.','Your business account is blocked. Please contact the platform administrator.'),
  paused:tr('Contul afacerii tale este în pauză. Contactează administratorul platformei pentru reactivare.','Аккаунт вашей компании на паузе. Обратитесь к администратору платформы для восстановления.','Your business account is paused. Please contact the platform administrator to restore access.')
 };
 showAuthError(messages[status]||messages[b.access_status]);
}
let consumerAccess=null,consumerAccessNotice='',consumerAccessRequest=null;
function consumerRestrictionMessage(status){
 return ({
  suspended:tr('Contul tău de utilizator este suspendat. Contactează administratorul platformei.','Ваш пользовательский аккаунт приостановлен. Обратитесь к администратору платформы.','Your consumer account is suspended. Please contact the platform administrator.'),
  blocked:tr('Contul tău de utilizator este blocat. Contactează administratorul platformei.','Ваш пользовательский аккаунт заблокирован. Обратитесь к администратору платформы.','Your consumer account is blocked. Please contact the platform administrator.'),
  deleted:tr('Contul tău de utilizator a fost șters. Poți crea un profil nou din cabinet.','Ваш пользовательский аккаунт удалён. Вы можете создать новый профиль в личном кабинете.','Your consumer account was deleted. You can create a new profile from your account page.')
 })[status]||'';
}
function applyConsumerRestriction(status,notify=true){
 const message=consumerRestrictionMessage(status),uid=session?.user?.id;
 if(!message||!uid||businessHost)return false;
 consumerAccess={uid,status};
 state.favorites=[];state.alerts=[];state.webFollows=[];
 if(status==='deleted')save();
 inboxState=null;inboxLast=0;void updateAppBadge(0);
 if(notify&&consumerAccessNotice!==status){
  consumerAccessNotice=status;showAuthError(message);
 }
 return true;
}
async function checkConsumerAccess(reopen=false){
 const uid=session?.user?.id;
 if(!uid||businessHost||adminAllowed||consumerAccessRequest?.uid===uid)return;
 const request={uid};consumerAccessRequest=request;
 try{
  const result=await designApi('rpc/consumer_account_access','POST','',{p_reopen:reopen},true,'return=representation',8000);
  if(session?.user?.id!==uid||consumerAccessRequest!==request||!result?.status)return;
  consumerAccess={...result,uid};
  if(!applyConsumerRestriction(result.status)){consumerAccessNotice='';if(reopen)await loadSelections()}
  if(path().startsWith('/cabinet'))render();
 }catch{
  if(reopen)toast(tr('Nu am putut crea profilul.','Не удалось создать профиль.','Could not create your profile.'));
 }finally{if(consumerAccessRequest===request)consumerAccessRequest=null}
}
document.addEventListener('visibilitychange',()=>{
 if(!document.hidden&&path().startsWith('/cabinet'))void checkConsumerAccess();
});
function consumerAccessPanel(){
 const message=consumerRestrictionMessage(consumerAccess?.status);
 if(!message)return '';
 return '<section class="sheet"><p role="status">'+esc(message)+'</p>'+
  (consumerAccess.status==='deleted'?'<button class="btn" data-action="consumer-reopen">'+tr('Creează un profil nou','Создать новый профиль','Create a new profile')+'</button>':'')+
  '</section>';
}
function requireAccount(type,key){if(session){if(consumerAccess?.status&&applyConsumerRestriction(consumerAccess.status))return false;return true;}sessionStorage.setItem('brosura-pending',JSON.stringify({type,key,returnTo:path()}));authMode=defaultAuthMode();authMessage='';go('/login');return false}async function selectionRequest(method,query='',body){const res=await fetch(AUTH_URL.replace('/auth/v1','/rest/v1')+'/saved_selections'+query,{method,headers:{apikey:AUTH_KEY,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json',Prefer:method==='POST'?'resolution=ignore-duplicates,return=minimal':'return=minimal'},...(body?{body:JSON.stringify(body)}:{})});if(!res.ok){
 const data=await res.json().catch(()=>null);
 const status=/^Consumer account (suspended|blocked|deleted)$/.exec(data?.message||'')?.[1];
 if(status)applyConsumerRestriction(status);
 throw Error('Selection request failed');
}return method==='GET'?await res.json():null}async function loadSelections(){if(!session)return;try{const list=await selectionRequest('GET','?select=target_key,kind');state.favorites=list.filter(x=>x.kind==='favorite').map(x=>x.target_key);state.alerts=normalizeAlerts(list.filter(x=>x.kind==='alert').map(x=>x.target_key));state.webFollows=normalizeAlerts(list.filter(x=>x.kind==='web').map(x=>x.target_key));save()}catch{toast(tr('Nu am putut încărca selecțiile.','Не удалось загрузить подписки.','Could not load your selections.'))}}async function persistSelection(type,key,add){if(['alerts','webFollows'].includes(type)&&add&&coveredAlert(key,state[type]))return true;try{const kind=type==='favorites'?'favorite':type==='webFollows'?'web':'alert';if(add)await selectionRequest('POST','',{user_id:session.user.id,target_key:key,kind});else await selectionRequest('DELETE','?target_key=eq.'+encodeURIComponent(key)+'&kind=eq.'+kind);return true}catch{toast(tr('Nu am putut salva modificarea. Încearcă din nou.','Не удалось сохранить изменение. Повторите попытку.','Could not save the change. Please try again.'));return false}}async function resumeAccount(){if(businessHost&&path()!=='/admin'){authRestoring=false;authRestoreError=false;const loading=loadOwnedDesign();go('/business/cabinet');await loading;return}await loadAdminRole();if(path()==='/admin'){render();return}await loadSelections();if(businessHost)await loadOwnedDesign();const pending=readJSON(sessionStorage,'brosura-pending');sessionStorage.removeItem('brosura-pending');if(pending){go(pending.returnTo||'/');if(!businessHost){const target=await resolvePendingCatalogueTarget(pending.key);if(target)pendingPublicSelection={key:pending.key,business:target}}if(pending.type==='favorites'&&!state.favorites.includes(pending.key)){if(await persistSelection('favorites',pending.key,true)){state.favorites.push(pending.key);save();render();toast(tr("Salvat la favorite","Добавлено в избранное","Saved to favourites"))}}else if(pending.type==='webFollows'){if(!state.webFollows.includes(pending.key)&&!coveredAlert(pending.key,state.webFollows)&&get(pending.key).b?.id&&await persistSelection('webFollows',pending.key,true)){state.webFollows=addAlert(state.webFollows,pending.key);const subject=label(pending.key);save();render();notificationSubscriptionModal(pending.key,subject)}}else if(pending.type==='alerts'){if(coveredAlert(pending.key,state.alerts)){toast(coveredAlertMessage());return}alertModal(pending.key)}return}go(businessHost?'/business/cabinet':'/cabinet')}let authRestoring=true,authRestoreError=false,authBootRunning=false;
function recoveryDestination(){return businessHost?'/business/cabinet':'/login'}
function recoveryLinkError(){return tr('Linkul este invalid sau a expirat. Solicită un link nou.','Ссылка недействительна или истекла. Запросите новую.','This link is invalid or expired. Request a new link.')}
function clearRecovery(){recoveryToken=null;recoveryRoute='';authMode='login'}
async function acceptRecoveryLink(params){
 const token=params.get('access_token'),target=recoveryDestination();
 history.replaceState({},'',location.pathname+location.search);
 setSession(null);clearRecovery();sessionStorage.removeItem('brosura-pending');authMessage='';
 if(path()!==target||!token){authMessage=recoveryLinkError();return}
 try{const user=await authRequest('/user',null,token,'GET');if(!user?.id)throw Error('Invalid recovery user');recoveryToken=token;recoveryRoute=target;authEmail=user.email||'';authMode='reset'}catch{authMessage=recoveryLinkError()}
}
async function submitPasswordRecovery(form){
 if(authBusy||path()==='/admin')return;
 const f=new FormData(form),reset=authMode==='reset',token=recoveryToken;
 if(reset&&(!token||path()!==recoveryRoute)){clearRecovery();authMessage=recoveryLinkError();render();flushAuthFeedback('error');return}
 if(!reset&&authMode!=='forgot')return;
 const password=String(f.get('password')||'');
 if(reset&&(password.length<8||password!==String(f.get('confirm_password')||''))){authMessage=tr('Parolele trebuie să coincidă și să conțină cel puțin 8 caractere.','Пароли должны совпадать и содержать не менее 8 символов.','Passwords must match and contain at least 8 characters.');render();flushAuthFeedback('error');return}
 authBusy=true;authMessage='';let outcome='info';form.querySelector('button').disabled=true;
 try{
  if(reset){
   await authRequest('/user',{password},token,'PUT');
   clearRecovery();setSession(null);
   try{await authRequest('/logout?scope=global',{},token)}catch{}
   rememberAccount();authMessage=tr('Parola a fost actualizată. Autentifică-te din nou.','Пароль обновлён. Войдите снова.','Password updated. Sign in again.');
  }else{
   authEmail=String(f.get('email')||'').trim();
   await authRequest('/recover?redirect_to='+encodeURIComponent(location.origin+recoveryDestination()),{email:authEmail});
   authMode='login';authMessage=tr('Dacă adresa este înregistrată, vei primi un link de recuperare.','Если адрес зарегистрирован, вы получите ссылку для восстановления.','If this email is registered, you will receive a recovery link.');
  }
 }catch(err){
  outcome='error';if(reset&&[401,403].includes(err.status)){clearRecovery();authMessage=recoveryLinkError()}
  else if(reset&&err.code==='weak_password')authMessage=tr('Alege o parolă mai puternică.','Выберите более надёжный пароль.','Choose a stronger password.');
  else if(err.status===429)authMessage=tr('Prea multe încercări. Încearcă mai târziu.','Слишком много попыток. Повторите позже.','Too many attempts. Try again later.');
  else authMessage=tr('Nu am putut finaliza cererea. Încearcă din nou.','Не удалось выполнить запрос. Повторите попытку.','Could not complete the request. Try again.');
 }finally{authBusy=false;render();flushAuthFeedback(outcome)}
}
async function bootAuth(){if(authBootRunning)return;authBootRunning=true;authRestoring=true;authRestoreError=false;captureLandingTemplate();render();const params=new URLSearchParams(location.hash.slice(1)),queryParams=new URLSearchParams(location.search);const oauthError=params.has('error')||params.has('error_code')||queryParams.has('error')||queryParams.has('error_code');if(params.get('type')==='recovery'){try{await acceptRecoveryLink(params)}finally{authBootRunning=false;authRestoring=false;authRestoreError=false;render();flushAuthFeedback('error')}return}if(oauthError){authMessage=authRestrictionMessage({code:params.get('error_code')||queryParams.get('error_code')})||tr('Autentificarea socială nu a reușit. Încearcă din nou sau folosește emailul.','Не удалось войти через социальную сеть. Повторите попытку или используйте email.','Social sign-in failed. Try again or use email.');history.replaceState({},'',location.pathname);const message=authMessage;authMessage='';queueMicrotask(()=>showAuthError(message))}let candidate=readJSON(localStorage,'brosura-auth-v1');const oauth=params.has('access_token');try{if(oauth){const access_token=params.get('access_token'),refresh_token=params.get('refresh_token');const user=await authRequest('/user',null,access_token,'GET');candidate={access_token,refresh_token,user,expires_at:Math.floor(Date.now()/1000)+Number(params.get('expires_in')||3600)};history.replaceState({},'',location.pathname+location.search)}else if(candidate?.refresh_token&&Number(candidate.expires_at||0)<Date.now()/1000+90){candidate=await authRequest('/token?grant_type=refresh_token',{refresh_token:candidate.refresh_token})}else if(candidate?.access_token){try{candidate.user=await authRequest('/user',null,candidate.access_token,'GET')}catch(err){if(err.status===401&&candidate.refresh_token)candidate=await authRequest('/token?grant_type=refresh_token',{refresh_token:candidate.refresh_token});else throw err}}if(candidate?.access_token&&candidate?.user?.id){setSession(candidate);if(businessHost&&path()!=='/admin'){authRestoring=false;authRestoreError=false;const loading=loadOwnedDesign();if(oauth)go('/business/cabinet');await loading}else if(oauth){await resumeAccount()}else{await Promise.all([loadAdminRole(),loadSelections()])}}else setSession(null)}catch(err){if([400,401,403].includes(err.status)&&!([429,500,502,503,504].includes(err.status))){setSession(null);const restricted=authRestrictionMessage(err);if(restricted)showAuthError(restricted)}else{authRestoreError=true}}finally{authBootRunning=false;authRestoring=false;render();if(!businessHost&&session)void refreshPublicView();void loadOAuthProviders().then(()=>{if(!session&&(path()==='/login'||path().startsWith('/cabinet')||path()==='/business/cabinet')){const social=$('.login .social-options');if(social){const tmp=document.createElement('div');tmp.innerHTML=socialLoginButtons();social.replaceWith(tmp.querySelector('.social-options'))}}})}}
function accountLoading(){return '<div class="account-loading" role="status" aria-live="polite">'+(authRestoreError?'<p>'+tr('Conexiunea nu a putut fi restabilită.','Не удалось восстановить соединение.','Could not restore the connection.')+'</p><button class="btn secondary" data-action="auth-retry">'+tr('Încearcă din nou','Повторить','Try again')+'</button> <button class="btn secondary" data-action="auth-reset">'+tr('Autentifică-te din nou','Войти заново','Sign in again')+'</button>':'<span class="account-spinner" aria-hidden="true"></span><span>'+tr('Se încarcă…','Загрузка…','Loading…')+'</span>')+'</div>'}



/* Affiliate referral capture. A token is attribution only, never authorization. */
const affiliateReferralKey='brosura-business-referral-v1';
const affiliateTokenPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function readAffiliateReferral(){try{const x=JSON.parse(localStorage.getItem(affiliateReferralKey));return x&&affiliateTokenPattern.test(x.token)&&Number(x.expires)>Date.now()?x:null}catch{return null}}
async function affiliateReferralRpc(name,body,accessToken=null){const {res,data}=await accountRequestJSON(AUTH_URL.replace('/auth/v1','/rest/v1')+'/rpc/'+name,{method:'POST',headers:{apikey:AUTH_KEY,Authorization:'Bearer '+(accessToken||AUTH_KEY),'Content-Type':'application/json'},body:JSON.stringify(body)},3500);if(!res.ok)throw Error('Affiliate referral service unavailable');return data}
async function captureAffiliateReferral(){
 if(!businessHost)return null;
 const old=readAffiliateReferral(),url=new URL(location.href),code=url.searchParams.get('ref')?.toLowerCase();
 const subid1=url.searchParams.get('subid1')??url.searchParams.get('subid'),subid2=url.searchParams.get('subid2');
 const clearReferralParams=()=>{for(const k of ['ref','subid','subid1','subid2'])url.searchParams.delete(k);history.replaceState(history.state,'',url.pathname+url.search+url.hash)};
 // First valid touch wins for 30 days; repeated visits do not inflate click counts.
 if(!code||!/^[a-z0-9][a-z0-9_-]{2,63}$/.test(code))return old?.token||null;
 if(old){clearReferralParams();return old.token}
 try{const token=await affiliateReferralRpc('affiliate_click_v2',{p_code:code,p_existing_token:null,p_subid1:subid1,p_subid2:subid2});if(!affiliateTokenPattern.test(token||''))return null;try{localStorage.setItem(affiliateReferralKey,JSON.stringify({token,expires:Date.now()+30*86400000}))}catch{}if(location.pathname===url.pathname){clearReferralParams()}return token}catch{return null}
}
const affiliateReferralReady=captureAffiliateReferral();
async function currentAffiliateReferral(){return (await affiliateReferralReady)||readAffiliateReferral()?.token||null}
let affiliateClaimInFlight=null;
async function claimAffiliateForCurrentSession(){
 if(!businessHost||!session?.user?.id)return;
 const current=session,token=await currentAffiliateReferral();if(!token||session?.user?.id!==current.user.id)return;
 if(affiliateClaimInFlight?.uid===current.user.id)return affiliateClaimInFlight.promise;
 const promise=affiliateReferralRpc('affiliate_claim_current',{p_token:token},current.access_token).then(()=>{try{localStorage.removeItem(affiliateReferralKey)}catch{}}).catch(()=>{}).finally(()=>{if(affiliateClaimInFlight?.promise===promise)affiliateClaimInFlight=null});
 affiliateClaimInFlight={uid:current.user.id,promise};return promise
}

