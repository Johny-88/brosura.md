// Real production auth and row-level isolation, using disposable visitor accounts only. No confirmation emails, campaigns, business data, or existing account writes.
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
const base='https://eyzcrtrnpngixcpdvzlg.supabase.co';
const key=readFileSync('api/media.mjs','utf8').match(/sb_publishable_[A-Za-z0-9_-]+/)?.[0];
assert(key);assert.equal(process.env.GITHUB_HEAD_REF,'release/final-architecture-gate');
assert.equal(new URL(base).hostname,'eyzcrtrnpngixcpdvzlg.supabase.co');
async function req(path,method='GET',body,token,extra={}){
 const res=await fetch(base+path,{method,headers:{apikey:key,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...extra},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'error',signal:AbortSignal.timeout(12000)});
 const data=await res.json().catch(()=>null);return {status:res.status,ok:res.ok,data};
}
function ok(r,label){assert(r.ok,label+' HTTP '+r.status);return r.data}
const settings=ok(await req('/auth/v1/settings'),'settings');
assert.equal(settings.mailer_autoconfirm,true,'Refusing signup when confirmation email could be delivered');
const accounts=[];
const password=()=>randomBytes(32).toString('base64url')+'aA1!';
async function signup(){
 const a={email:'architecture-final-auth-'+randomUUID()+'@example.invalid',password:password(),id:null};
 accounts.push(a);
 const d=ok(await req('/auth/v1/signup','POST',{email:a.email,password:a.password}),'signup');
 a.id=d.user?.id;assert(a.id&&d.access_token&&d.refresh_token,'Missing confirmed signup session');
 a.token=d.access_token; a.refresh=d.refresh_token;
 console.log('Created disposable visitor',a.id);
 return a;
}
async function login(a){
 const d=ok(await req('/auth/v1/token?grant_type=password','POST',{email:a.email,password:a.password}),'login');
 assert.equal(d.user.id,a.id);assert(d.access_token&&d.refresh_token);a.token=d.access_token;a.refresh=d.refresh_token;
}
async function rpc(a,name,body={}){return req('/rest/v1/rpc/'+name,'POST',body,a?.token)}
const interests=['accessories','accounting','agriculture'];
try{
 const a=await signup(),b=await signup();
 await login(a);
 assert.equal(ok(await req('/auth/v1/user','GET',undefined,a.token),'authenticated user').id,a.id);
 const invalid=await req('/auth/v1/token?grant_type=password','POST',{email:a.email,password:password()});assert(!invalid.ok&&!invalid.data?.access_token);
 console.log('PASS real signup, password login, current user, wrong password denial');
 assert.deepEqual(ok(await rpc(a,'get_visitor_interests'),'initial interests'),[]);
 assert.deepEqual(ok(await rpc(a,'save_visitor_interests',{p_keys:interests}),'save interests'),interests);
 assert.deepEqual(ok(await rpc(a,'get_visitor_interests'),'read interests'),interests);
 assert.deepEqual(ok(await rpc(b,'get_visitor_interests'),'second user interests'),[]);
 assert(!(await rpc(a,'save_visitor_interests',{p_keys:['accessories']})).ok);
 console.log('PASS real interests validation, persistence and account isolation');
 const list=ok(await req('/rest/v1/businesses?select=slug,custom_slug&published=eq.true&access_status=eq.active&limit=1'),'public target');
 assert(list.length);const target=list[0].custom_slug||list[0].slug;
 const path='/rest/v1/saved_selections',extra={Prefer:'return=minimal'};
 for(const kind of ['favorite','web'])ok(await req(path,'POST',{user_id:a.id,target_key:target,kind},a.token,extra),'save '+kind);
 const own=ok(await req(path+'?select=kind,target_key','GET',undefined,a.token),'own selection');
 assert.deepEqual(own.map(x=>x.kind).sort(),['favorite','web']);
 const cross=ok(await req(path+'?select=kind,target_key&user_id=eq.'+a.id,'GET',undefined,b.token),'cross selection read');
 assert.deepEqual(cross,[]);
 assert(!(await req(path,'POST',{user_id:a.id,target_key:target,kind:'favorite'},b.token,extra)).ok);
 ok(await req(path+'?user_id=eq.'+a.id,'DELETE',undefined,b.token,extra),'cross delete cannot affect rows');
 assert.equal(ok(await req(path+'?select=kind','GET',undefined,a.token),'own rows preserved').length,2);
 ok(await req(path+'?kind=eq.favorite','DELETE',undefined,a.token,extra),'own delete');
 assert.deepEqual(ok(await req(path+'?select=kind','GET',undefined,a.token),'remaining selection'),[{kind:'web'}]);
 console.log('PASS real favourite/follow CRUD and cross-account RLS');
 const refresh=ok(await req('/auth/v1/token?grant_type=refresh_token','POST',{refresh_token:a.refresh}),'refresh');
 assert.equal(refresh.user.id,a.id);a.token=refresh.access_token;a.refresh=refresh.refresh_token;
 ok(await req('/auth/v1/logout?scope=global','POST',{},a.token),'logout');
 const revoked=await req('/auth/v1/token?grant_type=refresh_token','POST',{refresh_token:a.refresh});
 assert(!revoked.ok&&!revoked.data?.access_token,'Refresh accepted after global logout');
 console.log('PASS real session refresh and refresh-token revocation; access JWT expiry remains platform-defined');
 await login(a);
}finally{
 const failures=[];
 for(const a of accounts){
  try{
   if(!a.id){console.log('Signup not confirmed; inspect production for disposable identifier',a.email);continue}
   await login(a);
   assert.equal(ok(await rpc(a,'delete_visitor_account'),'account deletion'),true);
   const removed=await req('/auth/v1/token?grant_type=password','POST',{email:a.email,password:a.password});
   assert(!removed.ok&&!removed.data?.access_token);
   console.log('PASS disposable account deleted',a.id);
  }catch{failures.push(a.id||a.email)}
 }
 assert.deepEqual(failures,[],'Disposable production accounts requiring cleanup');
}
