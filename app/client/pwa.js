// Device-local preferences, scoped by origin. No account IDs or notification content.
const installPolicy = {reminderDays:7, idleMinutes:30, delayMs:4500, visitor:true, business:true};
async function updateAppBadge(count){
 try{
  if(businessHost || !Number.isSafeInteger(count) || count<0)return;
  if(count)await navigator.setAppBadge?.(count);
  else await navigator.clearAppBadge?.();
 }catch{} // OS permission and launcher support are independent of inbox delivery.
}
function startWebApp(){
 const app=businessHost?'business':'visitor';
 const name=businessHost?'Broșura Business':'Broșura.md';
 const manifest=document.createElement('link');
 manifest.rel='manifest';
 manifest.href=businessHost?'__PWA_business__':'__PWA_visitor__';
 const title=document.createElement('meta');
 title.name='apple-mobile-web-app-title';
 title.content=name;
 document.head.append(manifest,title);
 const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 const platform=ios?'ios':/Android/.test(navigator.userAgent)?'android':'desktop';
 const standalone=()=>navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
 const key='brosura-pwa-v1:';
 const get=k=>{try{return Number(localStorage.getItem(key+k))||0}catch{return 0}};
 const put=(k,v)=>{try{localStorage.setItem(key+k,String(v));return true}catch{return false}};
 function track(event){
  // Local GTM events only. The analytics integration owns consent and transmission.
  try{(window.dataLayer ||= []).push({event:'pwa_'+event,pwa_app:app,pwa_platform:platform,
   pwa_mode:standalone()?'standalone':'browser',pwa_trigger:'visit'})}catch{}
 }
 if('serviceWorker' in navigator){
  void navigator.serviceWorker.register('/sw.js',{scope:'/'}).catch(()=>track('worker_error'));
  navigator.serviceWorker.addEventListener('message',e=>{
   if(e.data?.type==='brosura-inbox-changed'&&!document.hidden&&!businessHost)void refreshInbox(true);
  });
 }
 let host,nativePrompt,ready=false,shown=false;
 let watcher;
 function remove(){host?.remove();host=null;watcher?.disconnect()}
 function remember(){put('installed',1);remove()}
 addEventListener('appinstalled',()=>{remember();track('installed')});
 addEventListener('beforeinstallprompt',e=>{e.preventDefault();nativePrompt=e;offer()});
 if(standalone()){
  remember();
  if(!get('opened')){put('opened',1);track('first_open')}
  track('open');
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)track('resume')});
  return;
 }
 if(get('installed')||!installPolicy[app])return;
 const now=Date.now(),last=get('last'),idle=installPolicy.idleMinutes*60000;
 const returning=last>0&&now-last>=idle;
 if(!put('last',now))return;
 if(returning)put('returning',1);
 addEventListener('pagehide',()=>put('last',Date.now()));
 document.addEventListener('visibilitychange',()=>{
  if(!document.hidden&&Date.now()-get('last')>=idle)put('returning',1);
  put('last',Date.now());offer();
 });
 function snooze(reason){put('dismissed',Date.now());remove();track(reason)}
 function busy(){
  return document.hidden||modalKey||authRestoring||authBusy||previewContext||
   document.documentElement.classList.contains('homepage-gate-only')||
   /^\/(admin|login|affiliate-admin|r)(\/|$)/.test(location.pathname)||
   (businessHost&&location.pathname!=='/'&&(!session||!designBusiness||designLoading||document.querySelector('[data-workspace-dirty=true],.sticky-save')))||
   document.querySelector('dialog[open],.overlay,[aria-modal="true"],input:focus,textarea:focus,[contenteditable]:focus');
 }
 const cooling=()=>Date.now()-get('dismissed')<installPolicy.reminderDays*86400000;
 function check(){
  if(host&&(get('installed')||cooling()||(!document.hidden&&busy())))remove();
  if(!host)offer();
 }
 addEventListener('storage',e=>{if(e.key?.startsWith(key))check()});
 watcher=new MutationObserver(check);
 watcher.observe(document.getElementById('modal-root'),{childList:true});
 watcher.observe(document.getElementById('app'),{childList:true});
 addEventListener('focusin',check);
 addEventListener('focusout',()=>setTimeout(check,0));
 setTimeout(()=>{ready=true;offer()},installPolicy.delayMs);
 // Keep eligibility separate from rendering for future contextual invitations.
 function offer(){
  if(!ready||shown||(!ios&&!nativePrompt)||!get('returning')||standalone()||get('installed')||cooling()||busy())return;
  if(Date.now()-get('shown')<idle||Date.now()-get('guideAt')<installPolicy.reminderDays*86400000)return;
  shown=true;put('shown',Date.now());
  showInvitation();
 }
 function showInvitation(){
  const install=tr('Instalează','Установить','Install');
  const close=tr('Închide','Закрыть','Close');
  const subtitle=businessHost?tr('Acces rapid la panoul afacerii tale.','Быстрый доступ к панели управления.','Quick access to your dashboard.'):tr('Deschide rapid ofertele preferate.','Быстрый доступ к избранным предложениям.','Quick access to your favourite offers.');
  host=document.createElement('aside');
  host.setAttribute('aria-label',install+' '+name);
  const root=host.attachShadow({mode:'open'});
  root.innerHTML=`<style data-install>
   :host{all:initial;position:fixed;z-index:950;bottom:calc(14px + env(safe-area-inset-bottom));right:14px;width:min(390px,100vw - 28px);font:14px/1.4 Inter,system-ui,sans-serif;color:#29261f}
   *{box-sizing:border-box}section,dialog{border:1px solid #e4ddd4;border-radius:20px;background:#fffdf9;box-shadow:0 8px 36px #2b201a29;color:inherit}
   section,header,li{display:flex;gap:12px;align-items:center}section{padding:14px 10px 14px 14px}
   img{border-radius:13px;flex:none}section div{min-width:0;overflow-wrap:anywhere}small{display:block;color:#6f655b;font-size:12px;margin:2px 0}
   button{border:0;background:transparent;color:#655d56;font:inherit;cursor:pointer;min-height:40px;min-width:36px;border-radius:12px}
   button:focus-visible{outline:3px solid #2471c9}button.primary{background:#993e2b;color:white;font-weight:600;padding:10px 14px}
   .x{font-size:23px;align-self:flex-start;margin-left:auto}dialog{width:min(390px,94vw);padding:20px;max-height:88dvh;overflow:auto}
   dialog .primary{margin-right:12px}dialog::backdrop{background:#1e181561}ol{padding:0;margin:18px 0}li{padding:12px 0;border-top:1px solid #eee6dd}
   svg{flex:none;width:38px;height:38px;padding:7px;background:#f5ece5;border-radius:11px;color:#993e2b}
   @media(prefers-reduced-motion:no-preference){svg{animation:tap .7s ease-in-out 2 alternate}li:nth-child(2) svg{animation-delay:1.4s}li:nth-child(3) svg{animation-delay:2.8s}@keyframes tap{to{transform:scale(1.12);background:#f8d3bd}}}
   @media(max-width:430px){section{gap:7px;flex-wrap:wrap}section div{flex:1}section .primary{order:3;width:100%}}
  </style><section><img width="44" height="44" alt="" src="/assets/brand-icon-192-v1.png"><div><strong>${name}</strong><small>${subtitle}</small></div><button class="primary">${install}</button><button class="x" aria-label="${close}">×</button></section>`;
  document.body.append(host);
  track('invitation');
  root.querySelector('.x').onclick=()=>snooze('dismissed');
  root.querySelector('.primary').onclick=async()=>{
   track('install_click');
   if(ios){guide(root);put('guideAt',Date.now());return}
   const prompt=nativePrompt;nativePrompt=null;remove();
   try{
    await prompt.prompt();
    const choice=await prompt.userChoice;
    if(choice.outcome==='accepted'){put('dismissed',Date.now());track('accepted')}
    else snooze('declined');
   }catch{snooze('prompt_error')}
  };
 }
 function guide(root){
  const dialog=document.createElement('dialog');
  dialog.setAttribute('aria-labelledby','install-title');
  const steps=[
   tr('În Safari, apasă Partajați. Dacă nu vezi butonul, deschide meniul paginii (…).','В Safari нажмите «Поделиться». Если кнопки нет, откройте меню страницы (…).','In Safari, tap Share. If hidden, open the page menu (…) first.'),
   tr('Alege „Adăugați pe ecranul principal”. Dacă lipsește, verifică „Editați acțiunile”.','Выберите «На экран Домой». Если пункта нет, проверьте «Изменить действия».','Choose Add to Home Screen. If missing, check Edit Actions.'),
   tr('Activează „Deschideți ca aplicație web”, dacă apare, apoi apasă „Adăugați”.','Включите «Открывать как веб-приложение», если доступно, и нажмите «Добавить».','Turn on Open as Web App if shown, then tap Add.')
  ];
  const icons=['M12 15V2m-5 5 5-5 5 5M7 10H4v12h16V10h-3','M3 3h18v18H3zM12 7v10M7 12h10','M4 12l6 6L21 6'];
  dialog.innerHTML=`<header><img width="42" height="42" src="/assets/brand-icon-192-v1.png" alt=""><strong id="install-title">${name} · Safari</strong><button class="x" aria-label="${tr('Închide','Закрыть','Close')}">×</button></header><ol>${steps.map((s,i)=>`<li><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="${icons[i]}"/></svg><span>${i+1}. ${s}</span></li>`).join('')}</ol><button class="primary">${tr('Am înțeles','Понятно','Got it')}</button><button class="installed">${tr('Am instalat deja','Уже установлено','Already installed')}</button>`;
  root.querySelector('section').remove();
  root.append(dialog);
  dialog.querySelector('.x').onclick=()=>dialog.close();
  dialog.onclose=()=>snooze('guide_closed');
  dialog.querySelector('.primary').onclick=()=>dialog.close();
  dialog.querySelector('.installed').onclick=()=>{remember();track('self_reported')};
  dialog.showModal();track('guide');
 }
}
if(['brosura.md','business.brosura.md'].includes(location.hostname)&&window.top===window){
 try{startWebApp()}catch{} // Optional enhancements must never prevent boot.
}
