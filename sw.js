'use strict';
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('push',e=>{const lang=(self.navigator.language||'ro').toLowerCase();const body=lang.startsWith('ru')?'Новое уведомление в вашем аккаунте.':lang.startsWith('en')?'You have a new notification in your account.':'Ai o notificare nouă în cont.';e.waitUntil(self.registration.showNotification('Broșura.md',{body,tag:'brosura-inbox',data:{path:'/cabinet/notifications'}}))});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil((async()=>{const url=new URL('/cabinet/notifications',self.location.origin).href;const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});for(const c of clients){if(new URL(c.url).origin===self.location.origin){await c.navigate(url);return c.focus()}}return self.clients.openWindow(url)})())});
