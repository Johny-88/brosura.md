import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const js=readFileSync(new URL('../app/client.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../app/styles.css',import.meta.url),'utf8');
const get=name=>js.split('\n').find(l=>l.startsWith('function '+name+'('));
test('Business audience uses distinct notification subscribers, not push plus inbox',()=>{
 const run=new Function("const tr=(ro,ru,en)=>en,esc=String,icon=k=>k,audienceReady=()=>true,audienceView='notifications',audienceItemName=(b,id)=>id,audienceBreakdownRow=(title,counts)=>title+JSON.stringify(counts),audienceState={data:{followers:1,web_people:2,push_people:1,web_whole:2,push_whole:1,notification_items:[{id:'item',web:1,push:1}]}};"+get('notificationAudiencePanel')+'\n'+get('businessAudiencePanel')+"\nreturn businessAudiencePanel({});");
 const html=run();assert.equal((html.match(/data-action="biz-audience-view"/g)||[]).length,2);assert.ok(html.includes('Notification subscribers</span><b>2</b>'));assert.doesNotMatch(html,/Push subscribers|On-site subscribers/);assert.ok(html.includes('Entire brochure[["Subscribers",2]]'));assert.ok(html.includes('item[["Subscribers",1]]'));
});
test('Both selectors have a scoped full-width two-column layout',()=>{assert.ok(css.includes('.biz-workspace .campaign-round-nav,.biz-workspace .channel-tabs.audience-sub-nav.unified-audience-tabs{width:100%;max-width:none;grid-template-columns:repeat(2,minmax(0,1fr))'));assert.ok(css.includes('min-height:66px;flex-direction:row'));});
