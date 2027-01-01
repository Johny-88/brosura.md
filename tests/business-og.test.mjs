import {test} from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {businessOgCard,publicSeo,seoHead} from '../lib/public-seo-core.mjs';
import {createBusinessOgHandler} from '../lib/business-og-handler.mjs';
import {renderBusinessOg} from '../lib/business-og-renderer.mjs';
import {createPublicImageSource} from '../lib/media-handler.mjs';
import {createOgBusinessRequest} from '../lib/public-snapshot.mjs';

const origin='https://brosura.md',store='https://eyzcrtrnpngixcpdvzlg.supabase.co';
const id='77000000-0000-4000-8000-000000000001';
const otherId='77000000-0000-4000-8000-000000000009';
const key=(n,ext='png',owner=id)=>'77000000-0000-4000-8000-000000000005/'+owner+'/77000000-0000-4000-8000-0000000000'+n+'.'+ext;
const image=key('10','webp'),cover=key('11','jpg'),gallery=key('12'),foreign=key('13','png',otherId);
const raw=k=>store+'/storage/v1/object/public/brochure-images/'+k;
const display=k=>origin+'/api/media?key='+encodeURIComponent(k);
const business={id,slug:'fixture',name:'Atelier & Co',city:'Chișinău',published:true,access_status:'active',
 logo_url:raw(image),design:{coverImage:display(cover),sections:['profile','gallery']},
 brochure_content:{gallery:[raw(foreign),raw(gallery),raw(cover)]}};

test('business share URLs preserve fallback order and are stable across browser media URLs and locales',()=>{
 const card=businessOgCard(origin,business);
 assert.deepEqual(card.sources,[image,cover,gallery]);
 assert.equal(card.version,businessOgCard(origin,{...business,logo_url:display(image)}).version);
 assert.notEqual(card.version,businessOgCard(origin,{...business,city:'Cahul'}).version);
 assert.notEqual(card.version,businessOgCard(origin,{...business,logo_url:raw(gallery)}).version);
 assert.deepEqual(businessOgCard(origin,{...business,design:{sections:['profile']},logo_url:'https://example.invalid/logo.jpg'}).sources,[]);
 assert.equal(businessOgCard(origin,{...business,published:false}),null);
 const seo=locale=>publicSeo({origin,path:'/fixture',business,locale,rendered:{found:true}});
 assert.equal(seo('ro').image,card.url);
 assert.equal(seo('en').image,card.url);
 const tags=Object.fromEntries(seoHead(seo('ro')).filter(x=>x.tag==='meta').map(x=>[x.attrs.property||x.attrs.name,x.attrs.content]));
 assert.equal(tags['og:image:type'],'image/jpeg');
 assert.equal(tags['og:image:width'],1200);
 assert.equal(tags['og:image:height'],630);
 assert.equal(tags['twitter:card'],'summary_large_image');
 assert.equal(tags['twitter:image'],card.url);
 assert.equal(tags['twitter:image:alt'],'Atelier & Co · Chișinău | Broșura.md');
});

test('card renderer preserves logo aspect ratio and renders cover, gallery and branded text fallbacks',async()=>{
 const logo=await sharp({create:{width:800,height:200,channels:4,background:'#be4027'}}).webp().toBuffer();
 const coverBytes=await sharp({create:{width:250,height:720,channels:3,background:'#408452'}}).jpeg().toBuffer();
 const galleryBytes=await sharp({create:{width:400,height:400,channels:4,background:'#605d9e'}}).png().toBuffer();
 const card=businessOgCard(origin,business);
 const results=[];
 for(const [available,expected] of [[image,[image]],[cover,[image,cover]],[gallery,[image,cover,gallery]],[null,[image,cover,gallery]]]){
  const calls=[];
  const bytes=await renderBusinessOg(card,async key=>{
   calls.push(key);
   if(key!==available)return Buffer.from('<svg>invalid input</svg>');
   return key===image?logo:key===cover?coverBytes:galleryBytes;
  });
  assert.deepEqual(calls,expected);
  const info=await sharp(bytes).metadata();
  assert.equal(info.format,'jpeg');
  assert.equal(info.width,1200);
  assert.equal(info.height,630);
  assert.ok(bytes.length<200000);
  results.push(bytes);
 }
 assert.equal(new Set(results.map(b=>b.toString('base64'))).size,4);
 const {data,info}=await sharp(results[0]).raw().toBuffer({resolveWithObject:true});
 const pixel=(x,y)=>[...data.subarray((y*info.width+x)*3,(y*info.width+x)*3+3)];
 const [r,g,b]=pixel(940,290);
 assert(r>150&&g<100&&b<110,'the wide logo is drawn in the center');
 assert(pixel(940,170).every(channel=>channel>225),'white space above the logo confirms it was not stretched to fill the panel');
});

test('warm share cards follow publication, rotation and the normal public cache boundary',async()=>{
 let current=business;
 const second={...business,id:otherId,slug:'unrelated',logo_url:null,design:{}};
 let rendered=0;
 const handler=createBusinessOgHandler({origin,loadSnapshot:async slug=>({data:slug==='unrelated'?{status:'full',business:second}:current&&(current.custom_slug||current.slug)===slug
  ?{status:'full',business:current}:{status:'missing'}}),requestAlias:async slug=>current?.custom_slug&&slug===current.slug?{id,slug:current.custom_slug}:null,readImage:async()=>null,
 render:async card=>{rendered++;return Buffer.from(card.name)}});
 const request=async (url,method='GET')=>{
  const response={headers:{},setHeader(k,v){this.headers[k]=v;},status(v){this.code=v;return this;},end(){return this;},send(b){this.body=b;return this;}};
  await handler({method,url,headers:{host:'brosura.md'}},response);return response;
 };
 const old=businessOgCard(origin,business).url;
 const unrelated=businessOgCard(origin,second).url;
 const coldHead=await request(old,'HEAD');
 assert.equal(coldHead.code,200);
 assert.equal(coldHead.headers['Content-Type'],'image/jpeg');
 assert.equal(coldHead.headers['Content-Length'],undefined);
 assert.equal(rendered,0);
 const first=await request(old);
 assert.equal(first.code,200);
 assert.equal(first.headers['Content-Type'],'image/jpeg');
 assert.equal(first.headers['Cache-Control'],'private, no-store, max-age=0');
 assert.equal(first.headers['Vercel-CDN-Cache-Control'],undefined);
 const warmHead=await request(old,'HEAD');
 assert.equal(warmHead.body,undefined);
 assert.equal(warmHead.headers['Content-Length'],String(first.body.length));
 assert.equal((await request(old)).body.toString(),business.name);
 assert.equal(rendered,1);
 assert.equal((await request(unrelated)).code,200);
 current={...business,name:'Atelier actualizat'};
 const updated=businessOgCard(origin,current).url;
 const redirected=await request(old);
 assert.equal(redirected.code,302);
 assert.equal(redirected.headers.Location,updated);
 assert.equal((await request(updated)).body.toString(),'Atelier actualizat');
 current={...current,custom_slug:'renamed'};
 const latest=businessOgCard(origin,current).url;
 const historical=await request(old,'HEAD');
 assert.equal(historical.code,301);
 assert.equal(historical.headers.Location,latest);
 assert.equal((await request(latest)).code,200);
 current=null;
 const removed=await request(latest);
 assert.equal(removed.code,404);
 assert.equal(removed.headers['Vercel-Cache-Tag'],undefined);
 assert.equal((await request(unrelated)).code,200);
 assert.equal((await request(old+'&v=1-deadbeefdeadbeef')).code,404);
 assert.equal((await request(old)).code,404);
 assert.equal(rendered,4);
});

test('share card lookup reads a fresh minimal anonymous business projection',async()=>{
 const row={...business,cover:display(cover),sections:['profile','gallery'],gallery:[raw(gallery)]};
 let visible=true;
 const lookup=createOgBusinessRequest({url:store,key:'sb_publishable_fixture',fetcher:async(url,options)=>{
  const {pathname,searchParams}=new URL(url);
  assert.equal(pathname,'/rest/v1/businesses');
  assert.equal(searchParams.get('published'),'eq.true');
  assert.equal(searchParams.get('access_status'),'eq.active');
  assert.match(searchParams.get('or'),/custom_slug\.eq\.fixture/);
  assert.doesNotMatch(searchParams.get('select'),/items|contact_details|owner_id/);
  assert.equal(options.headers.Authorization,undefined);
  return Response.json(visible?[row]:[]);
 }});
 const found=await lookup('fixture');
 assert.equal(found.data.status,'full');
 assert.deepEqual(businessOgCard(origin,found.data.business).sources,[image,cover,gallery]);
 visible=false;
 assert.deepEqual(await lookup('fixture'),{data:{status:'missing'}});
});

test('public artwork reader uses the existing RLS visibility rule and accepts only bounded raster responses',async()=>{
 let allowed=false;
 const calls=[];
 const read=createPublicImageSource({url:store,key:'sb_publishable_fixture',fetcher:async (url,options)=>{
  calls.push(url);
  assert.equal(options.redirect,'error');
  if(url.includes('/rpc/')){
   assert.equal(JSON.parse(options.body).p_key,image);
   return Response.json(allowed);
  }
  assert.equal(url,store+'/storage/v1/object/authenticated/brochure-images/'+image);
  return new Response(new Uint8Array([1,2,3]),{headers:{'Content-Type':'image/webp'}});
 }});
 const signal=AbortSignal.timeout(1000);
 assert.equal(await read(image,signal),null);
 assert.equal(calls.length,1);
 allowed=true;
 assert.deepEqual(await read(image,signal),Buffer.from([1,2,3]));
 assert.equal(await read('https://example.invalid/unknown.png',signal),null);
 assert.equal(calls.length,3);
});
