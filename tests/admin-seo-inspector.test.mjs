import {test} from 'node:test';
import assert from 'node:assert/strict';

test('cross-host SEO inspection requires admin MFA and fetches only fixed public resources',async t=>{
 const env={VERCEL_ENV:'production',VERCEL_GIT_COMMIT_REF:'main'};
 const previous=Object.fromEntries(Object.keys(env).map(key=>[key,process.env[key]]));
 Object.assign(process.env,env);
 t.after(()=>{for(const [key,value] of Object.entries(previous))value===undefined?delete process.env[key]:process.env[key]=value});
 const {default:handler}=await import('../api/seo-inspect.mjs');
 const calls=[];
 let authorized=false;
 t.mock.method(globalThis,'fetch',async (input,init)=>{
  const url=String(input);calls.push({url,init});
  if(url.endsWith('/rpc/admin_seo'))return authorized?Response.json(true):new Response(null,{status:403});
  assert.equal(url,'https://business.brosura.md/?lang=en');
  return new Response('<html><title>Public landing</title></html>');
 });
 const token='Bearer synthetic-admin-session-token-00000000001';
 async function request(url,method='GET',auth=token){
  const result={headers:{}};
  await handler({method,url,headers:{host:'brosura.md',authorization:auth}},{
   setHeader(k,v){result.headers[k]=v},status(code){result.status=code;return this},
   json(body){result.body=body;return this},end(){return this}
  });
  return result;
 }
 const path='/api/seo-inspect?resource=page&lang=en';
 assert.equal((await request(path,'GET','')).status,401);
 assert.equal((await request(path,'POST')).status,405);
 assert.equal((await request('/api/seo-inspect?resource=unknown&lang=en')).status,400);
 assert.equal(calls.length,0);
 assert.equal((await request(path)).status,403);
 assert.equal(calls.length,1);
 authorized=true;
 const result=await request(path);
 assert.equal(result.status,200);
 assert.equal(result.body.status,200);
 assert.equal(result.headers['Cache-Control'],'private, no-store');
 assert.equal(calls[1].init.headers.Authorization,token);
 assert.equal(calls[2].init.headers,undefined);
 assert.equal(calls[2].init.redirect,'manual');
});
