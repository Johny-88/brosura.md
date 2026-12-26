'use strict';
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
function safeDestination(value){return typeof value==='string'&&/^[a-z0-9-]+(?:\/[a-z0-9-]+)?$/i.test(value)?'/'+value:'/cabinet/notifications'}
self.addEventListener('push',e=>{const lang=(self.navigator.language||'ro').toLowerCase();const body=lang.startsWith('ru')?'Новое уведомление в вашем аккаунте.':lang.startsWith('en')?'You have a new notification in your account.':'Ai o notificare nouă în cont.';let p={};try{p=e.data?.json()||{}}catch{}const title=typeof p.title==='string'&&p.title.trim()?p.title.slice(0,160):'Broșura.md';const message=typeof p.body==='string'&&p.body.trim()?p.body.slice(0,600):body;const tag=typeof p.campaign==='string'&&/^[0-9a-f-]{36}$/i.test(p.campaign)?'brosura-'+p.campaign:'brosura-inbox';e.waitUntil(Promise.all([signalInbox(),self.registration.showNotification(title,{body:message,tag,icon:'/assets/brand-icon-192-v1.png',badge:'/assets/brand-badge-96-v1.png',data:{path:safeDestination(p.destination),campaign:tag==='brosura-inbox'?'':p.campaign}})]))});
// An incoming campaign is not an unread total. Use a dot until the inbox supplies a count.
async function signalInbox(){
 try{await self.navigator.setAppBadge?.()}catch{}
 try{
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  const active=windows.find(c=>c.visibilityState==='visible');
  active?.postMessage({type:'brosura-inbox-changed'});
 }catch{}
}
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil((async()=>{const stored=e.notification.data?.path,target=new URL(safeDestination(typeof stored==='string'?stored.replace(/^\//,''):''),self.location.origin),cid=e.notification.data?.campaign;if(typeof cid==='string'&&/^[0-9a-f-]{36}$/i.test(cid))target.searchParams.set('push_open',cid);const url=target.href;const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});for(const c of clients){if(new URL(c.url).origin===self.location.origin){await c.navigate(url);return c.focus()}}return self.clients.openWindow(url)})())});
