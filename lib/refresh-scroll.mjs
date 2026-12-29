// Shared by the directory, business and affiliate shells. No server or account
// data is persisted, and the stored position is only used for a browser reload.
export const refreshScrollScript = String.raw`
function installRefreshScroll(options={}){
 const key='brosura-refresh-scroll-v1',url=()=>location.pathname+location.search;
 let saved=null,pending=null,frame=0,saveTimer=0,deadline=0,observer=null,resizer=null,settle=0,originalRestoration;
 try{
  const navigation=performance.getEntriesByType('navigation')[0];
  const previous=JSON.parse(sessionStorage.getItem(key)||'null');
  if((navigation?.type==='reload'||(!navigation&&performance.navigation?.type===1))&&previous?.url===url()&&Number.isFinite(previous.x)&&Number.isFinite(previous.y)&&previous.x>=0&&previous.y>=0&&previous.y<10000000&&Date.now()-previous.at<86400000) saved=previous;
  if(!saved)sessionStorage.removeItem(key);
 }catch{}
 function record(){
  try{
   if(pending||options.ready?.()===false)return;
   const p=options.position?.()||{x:scrollX,y:scrollY};
   sessionStorage.setItem(key,JSON.stringify({url:url(),x:Math.max(0,p.x),y:Math.max(0,p.y),at:Date.now(),context:options.context?.()||null}));
  }catch{}
 }
 function release(){
  pending=null;cancelAnimationFrame(frame);clearTimeout(deadline);clearTimeout(settle);
  observer?.disconnect();resizer?.disconnect();
  for(const event of ['pointerdown','touchstart','wheel','keydown','popstate'])window.removeEventListener(event,cancel,true);
  if(originalRestoration!==undefined)try{history.scrollRestoration=originalRestoration}catch{}
 }
 function cancel(){if(pending)release()}
 function attempt(force=false){
  frame=0;if(!pending)return;
  if(pending.url!==url()){release();return}
  if(options.ready?.()===false){if(force)release();return}
  const root=document.scrollingElement||document.documentElement;
  const maxY=Math.max(0,root.scrollHeight-innerHeight),maxX=Math.max(0,root.scrollWidth-innerWidth);
  if(maxY+1<pending.y&&!force)return;
  window.scrollTo({left:Math.min(pending.x,maxX),top:Math.min(pending.y,maxY),behavior:'instant'});
  clearTimeout(settle);
  if(force){release();record();return}
  if(Math.abs(scrollY-pending.y)<=2)settle=setTimeout(()=>{if(pending){release();record()}},300);
 }
 function schedule(){if(pending&&!frame){clearTimeout(settle);frame=requestAnimationFrame(()=>attempt())}}
 window.addEventListener('scroll',()=>{if(pending||saveTimer)return;saveTimer=setTimeout(()=>{saveTimer=0;record()},150)},{passive:true});
 window.addEventListener('pagehide',record);
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')record()});
 if(saved){
  pending=saved;
  try{originalRestoration=history.scrollRestoration;history.scrollRestoration='manual'}catch{}
  try{options.restore?.(saved.context||{})}catch{}
  for(const event of ['pointerdown','touchstart','wheel','keydown','popstate'])window.addEventListener(event,cancel,{capture:true,passive:true});
  if(typeof MutationObserver!=='undefined'){observer=new MutationObserver(schedule);observer.observe(options.root||document.body,{childList:true,subtree:true})}
  if(typeof ResizeObserver!=='undefined'){resizer=new ResizeObserver(schedule);resizer.observe(document.body);if(options.root)resizer.observe(options.root)}
  deadline=setTimeout(()=>attempt(true),15000);schedule();
 }
 return {get pending(){return pending!==null},cancel,schedule,saved};
}
`;
