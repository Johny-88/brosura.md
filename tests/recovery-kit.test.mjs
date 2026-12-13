import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {assertSource,assertInventoryStable,mediaPath,verifyDirectory,PRODUCTION} from '../scripts/recovery/backup.mjs';
test('only intended source and TLS session connections accepted',()=>{
 const good='postgresql://postgres.'+PRODUCTION+':fixture@aws-0-eu-west-1.pooler.supabase.com:5432/postgres?sslmode=require';
 assert.equal(assertSource(good).port,'5432');
 for(const wrong of [good.replace('5432','6543'),good.replace(PRODUCTION,'otherproject'),good.replace('sslmode=require','sslmode=disable'),good.replace('pooler.supabase.com','evil.example')])assert.throws(()=>assertSource(wrong));
});
test('media paths are hashed and source inventory changes abort',()=>{
 assert.match(mediaPath({bucket:'private',name:'../../foo',size:3}),/^media\/[a-f0-9]{64}\.bin$/);
 assert.throws(()=>mediaPath({bucket:'private',name:'foo',size:-1}));
 assert.throws(()=>assertInventoryStable({media:[1]},{media:[2]}));
 assertInventoryStable({media:[1]},{media:[1]});
});
test('complete fixture verifies; corruption and missing media fail',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'recovery-fixture-'));
 try{
  const obj={bucket:'brochure-images',name:'fixture.jpg',size:3},media=mediaPath(obj);
  const values={'roles.sql':'fixture','schema.sql':'fixture','data.sql':'fixture','migration-history.sql':'fixture','managed-schema-reference.sql':'fixture','source.tar.gz':'fixture','inventory.json':JSON.stringify({media:[obj],users:1,businesses:1,receipts:1,commissions:1}),[media]:'abc'};
  await mkdir(join(dir,'media'));
  const files=[];
  for(const [path,data] of Object.entries(values)){await writeFile(join(dir,path),data);files.push({path,size:Buffer.byteLength(data),sha256:createHash('sha256').update(data).digest('hex')})}
  await writeFile(join(dir,'manifest.json'),JSON.stringify({version:1,project:PRODUCTION,files}));
  assert.equal((await verifyDirectory(dir)).media,1);
  await writeFile(join(dir,media),'abd');await assert.rejects(verifyDirectory(dir),/checksum/);
  await rm(join(dir,media));await assert.rejects(verifyDirectory(dir),/Missing/);
 }finally{await rm(dir,{recursive:true,force:true})}
});
