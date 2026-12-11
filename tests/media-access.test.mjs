import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Writable} from 'node:stream';
import {mediaKey,mediaDisplayUrl} from '../lib/public-seo-core.mjs';
import {createMediaHandler} from '../lib/media-handler.mjs';
const origin='https://fixture-preview.vercel.app',backend='https://qynruylnpbfahlswarbe.supabase.co',key='78000000-0000-4000-8000-000000000001/78000000-0000-4000-8000-000000000011/78000000-0000-4000-8000-000000000021.png',raw=backend+'/storage/v1/object/public/brochure-images/'+key;
test('stable URL mapping; rejects spoofed storage, wrong environment and path traversal',()=>{
 const display=mediaDisplayUrl(raw,origin,backend);assert.equal(mediaKey(display,origin,backend),key);assert.equal(mediaKey(raw,origin,backend),key);assert.equal(mediaDisplayUrl(display,origin,backend),display);
 assert.equal(mediaKey(raw.replace(backend,'https://evil.example'),origin,backend),'');assert.equal(mediaKey(raw.replace(backend,'https://eyzcrtrnpngixcpdvzlg.supabase.co'),origin,backend),'');assert.equal(mediaKey(origin+'/api/media?key=../evil',origin,backend),'');assert.equal(mediaKey(display+'&key=x',origin,backend),'');
});
function resMock(){const headers={},chunks=[];const res=new Writable({write(c,e,cb){chunks.push(c);cb()}});res.setHeader=(k,v)=>{headers[k.toLowerCase()]=v};res.status=n=>{res.statusCode=n;return res};return {res,headers,chunks}}
test('media authorization precedes download; denied owner, public and permitted owner; no shared cache',async()=>{
 let calls=[],visible=false,owner=false;
 const handler=createMediaHandler({url:backend,key:'public-key',preview:true,fetcher:async(u,o)=>{calls.push({u,token:o.headers.Authorization});if(u.includes('brosura_media_visible'))return Response.json(visible);if(u.includes('brosura_media_owner_access'))return Response.json(owner);return new Response(new Uint8Array([1,2]),{headers:{'Content-Type':'image/png','Content-Length':'2'}})}});
 const req={url:'/api/media?key='+encodeURIComponent(key),method:'GET',headers:{}};
 let r=resMock();await handler(req,r.res);assert.equal(r.res.statusCode,404);assert.equal(calls.length,1);
 calls=[];r=resMock();await handler({...req,headers:{cookie:'__Secure-brosura-media=aaa.bbb.ccc'}},r.res);assert.equal(r.res.statusCode,404);assert.equal(calls.length,2);
 calls=[];owner=true;r=resMock();await handler({...req,headers:{cookie:'__Secure-brosura-media=aaa.bbb.ccc'}},r.res);assert.equal(r.res.statusCode,200);assert.equal(calls.length,3);assert.equal(calls[2].token,'Bearer aaa.bbb.ccc');assert.equal(r.headers['cache-control'],'private, no-store, max-age=0');assert.equal(r.headers.vary,'Cookie');
 calls=[];visible=true;r=resMock();await handler(req,r.res);assert.equal(r.res.statusCode,200);assert.equal(calls.length,2);assert.equal(calls[1].token,'Bearer public-key');
});
test('media session is same-origin, short-lived, HttpOnly; clears without retaining token',async()=>{
 const handler=createMediaHandler({url:backend,key:'public-key',preview:true,fetcher:async()=>Response.json({id:'fixture'})});
 const req={url:'/api/media?session=1',method:'POST',headers:{host:'fixture-preview.vercel.app',origin,authorization:'Bearer aaa.bbb.ccc'}};
 let r=resMock();await handler({...req,headers:{...req.headers,origin:'https://evil.example'}},r.res);assert.equal(r.res.statusCode,403);
 r=resMock();await handler(req,r.res);assert.equal(r.res.statusCode,204);assert.match(r.headers['set-cookie'],/Path=\/api\/media; Max-Age=300; Secure; HttpOnly; SameSite=Strict/);
 r=resMock();await handler({...req,headers:{host:req.headers.host,origin}},r.res);assert.equal(r.res.statusCode,204);assert.match(r.headers['set-cookie'],/Max-Age=0/);
});

test('video reader validates ranges and keeps publication checks',async()=>{
 const videoKey=key.replace('.png','.mp4'),calls=[];
 assert.equal(mediaKey(mediaDisplayUrl(raw.replace('.png','.mp4'),origin,backend),origin,backend),videoKey);
 const handler=createMediaHandler({url:backend,key:'public-key',preview:true,fetcher:async(u,o)=>{
  calls.push(o.headers);if(u.includes('brosura_media_visible'))return Response.json(true);
  return new Response(new Uint8Array([1,2]),{status:206,headers:{'Content-Type':'video/mp4','Content-Length':'2','Content-Range':'bytes 0-1/10'}});
 }});
 const req={url:'/api/media?key='+encodeURIComponent(videoKey),method:'GET',headers:{range:'bytes=0-1'}};
 let r=resMock();await handler(req,r.res);assert.equal(r.res.statusCode,206);assert.equal(r.headers['content-range'],'bytes 0-1/10');assert.equal(calls.at(-1).Range,'bytes=0-1');
 r=resMock();await handler({...req,headers:{range:'bytes=0-1,5-9'}},r.res);assert.equal(r.res.statusCode,416);
});

test('only already-published anonymous images receive a short CDN TTL; owner-only images never do',async()=>{let visible=true;const handler=createMediaHandler({url:backend,key:'public-key',preview:false,fetcher:async(u,o)=>u.includes('brosura_media_visible')?Response.json(visible):u.includes('brosura_media_owner_access')?Response.json(true):new Response(new Uint8Array([1,2]),{headers:{'Content-Type':'image/png','Content-Length':'2'}})});const req={url:'/api/media?key='+encodeURIComponent(key),method:'GET',headers:{host:'brosura.md'}};let r=resMock();await handler(req,r.res);assert.equal(r.res.statusCode,200);assert.match(r.headers['vercel-cdn-cache-control'],/s-maxage=15/);visible=false;r=resMock();await handler({...req,headers:{...req.headers,cookie:'__Secure-brosura-media=aaa.bbb.ccc'}},r.res);assert.equal(r.res.statusCode,200);assert.equal(r.headers['vercel-cdn-cache-control'],undefined);r=resMock();await handler(req,r.res);assert.equal(r.res.statusCode,404);assert.equal(r.headers['vercel-cdn-cache-control'],undefined)});
