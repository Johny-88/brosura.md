import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {portalScript} from '../api/affiliate-portal.mjs';
function harness(mode,adminMode=false){
 const fields=[],calls=[],notes=[];let submit;
 const node=()=>({replaceChildren(){},append(){}});
 const context={tr:s=>s,lang:'ro',rememberAccount(){},authRedirect:()=> 'https://affiliates.brosura.md/?lang=ro',root:node(),headActions:node(),h:node,authMode:mode,adminMode,recovery:false,location:{origin:'https://affiliates.brosura.md',pathname:'/'},formPanel:(title,desc,build,label,handler)=>{build({});submit=handler;return node()},field:(f,label,name,type,value,opts)=>{const x={name,type,opts};fields.push(x);return x},button:node,note:s=>notes.push(s),showAuthError:(s,kind)=>notes.push({message:s,kind}),auth:async(path,body)=>{calls.push({path,body});return {}},save(){},load:async()=>{}};
 vm.createContext(context);
 const a=portalScript.indexOf('function normalizePhone('),b=portalScript.indexOf('function header()',a);
 assert(a>=0&&b>a);vm.runInContext(portalScript.slice(a,b)+'\nshowAuth();',context);
 return {fields,calls,notes,submit:d=>submit(new Map(Object.entries(d)))};
}
test('Affiliate registration requires name, email, telephone and password and stores normalized contact metadata',async()=>{const h=harness('register');assert.deepEqual(h.fields.map(x=>[x.name,x.type]),[['name','text'],['email','email'],['phone','tel'],['password','password']]);await h.submit({name:' Test Person ',email:'test@example.invalid',phone:'069123456',password:'longpassword'});assert.equal(h.calls[0].body.data.full_name,'Test Person');assert.equal(h.calls[0].body.data.contact_phone,'+37369123456');assert.match(h.calls[0].path,/^\/signup/);assert.equal(h.calls[0].body.data.welcome_registration,'affiliate');assert.equal(h.notes[0].kind,'info');});
test('Invalid affiliate registration name or telephone is rejected before authentication',async()=>{const h=harness('register');await assert.rejects(h.submit({name:' ',email:'test@example.invalid',phone:'123',password:'longpassword'}),/număr de telefon/);assert.equal(h.calls.length,0)});
test('Affiliate login and admin login remain email and password only, recovery is email only',async()=>{for(const admin of [false,true]){const h=harness('login',admin);assert.deepEqual(h.fields.map(x=>x.name),['email','password']);await h.submit({email:'test@example.invalid',password:'longpassword'});assert.equal(h.calls[0].path,'/token?grant_type=password');assert.equal(h.calls[0].body.data,undefined)}assert.deepEqual(harness('forgot').fields.map(x=>x.name),['email'])});
