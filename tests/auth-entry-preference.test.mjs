import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {portalScript} from '../api/affiliate-portal.mjs';
const main=readFileSync(new URL('../app/client/auth-session.js',import.meta.url),'utf8');
function run(source,adminMode=false,initial={}){
 const map=new Map(Object.entries(initial));const ctx=vm.createContext({adminMode,storageKey:'brosura-affiliate-auth-v1',localStorage:{getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),key:i=>[...map.keys()][i],get length(){return map.size}}});
 vm.runInContext(source+"\nlet authMode=defaultAuthMode();",ctx);return {ctx,map,mode:()=>vm.runInContext('authMode',ctx)};
}
const mainHelpers=main.slice(main.indexOf("const accountSeenKey="),main.indexOf("let session=null"));
const affiliateHelpers=portalScript.slice(portalScript.indexOf("const accountSeenKey="),portalScript.indexOf("const root="));
test('Main and affiliate account hints default to register and remember successful account activity',()=>{for(const source of [mainHelpers,affiliateHelpers]){const {ctx,map,mode}=run(source);assert.equal(mode(),'register');ctx.rememberAccount();assert.equal(mode(),'login');assert.deepEqual([...map],[['brosura-account-seen-v1','1']]);assert.equal(run(source,false,Object.fromEntries(map)).mode(),'login')}});
test('Affiliate administration defaults to login even on a fresh browser',()=>{assert.equal(run(affiliateHelpers,true).mode(),'login');assert.equal(run(affiliateHelpers,false,{'brosura-affiliate-auth-v1':'{}'}).mode(),'login');assert.equal(run(mainHelpers,false,{'brosura-user-existing':'{}'}).mode(),'login')});
