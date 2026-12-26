import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {readFileSync} from 'node:fs';
import {buildApplication} from '../lib/application-assets.mjs';

test('separate origin-scoped standalone manifests use approved assets',()=>{
 const {assets,corePath}=buildApplication(null);
 const apps=Object.keys(assets).filter(k=>k.endsWith('.webmanifest'));
 assert.equal(apps.length,2);
 for(const path of apps){
  const manifest=JSON.parse(assets[path].body);
  assert(assets[corePath].body.includes(path));
  assert.equal(manifest.display,'standalone');
  assert.equal(manifest.scope,'/');
  assert.equal(manifest.id,'/');
  assert.equal(manifest.start_url,manifest.name==='Broșura Business'?'/business/cabinet':'/');
  for(const icon of manifest.icons)assert.equal(assets[icon.src].contentType,'image/png');
 }
});
for(const fail of [true,false])test('one phone alert and one foreground refresh even with badge failure = '+fail,async()=>{
 const events={},shown=[],updates=[];
 const active={visibilityState:'visible',postMessage:m=>updates.push(m.type)};
 const self={addEventListener:(type,fn)=>{events[type]=fn},
  clients:{matchAll:async()=>[active,active]},
  navigator:{setAppBadge:async()=>{if(fail)throw Error('denied')}},
  registration:{showNotification:async(...args)=>shown.push(args)}};
 runInNewContext(readFileSync('sw.js','utf8'),{self,URL});
 let done;
 events.push({data:{json:()=>({title:'Test',destination:'../admin'})},waitUntil:p=>{done=p}});
 await done;
 assert.equal(shown.length,1);
 assert.equal(shown[0][1].data.path,'/cabinet/notifications');
 assert.deepEqual(updates,['brosura-inbox-changed']);
 assert.equal(events.fetch,undefined);
});
