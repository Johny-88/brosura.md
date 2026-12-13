// Run only on an authorized private backup host. No backup data belongs in Git.
import {execFileSync} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {createReadStream,createWriteStream} from 'node:fs';
import {mkdtemp,mkdir,readFile,writeFile,readdir,lstat,stat,rm,rename,realpath} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,join,relative,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';

export const PRODUCTION='eyzcrtrnpngixcpdvzlg';
const MAX_BYTES=512*1024*1024; // initial storage download cap; increase only after budget review
const INVENTORY_SQL="select jsonb_build_object('migration_count',(select count(*) from supabase_migrations.schema_migrations),'users',(select count(*) from auth.users),'businesses',(select count(*) from public.businesses),'items',(select count(*) from public.items),'affiliates',(select count(*) from private.affiliate_accounts),'receipts',(select count(*) from private.affiliate_subscription_receipts),'commissions',(select count(*) from private.affiliate_commissions),'payouts',(select count(*) from private.affiliate_payouts),'billing',(select count(*) from private.business_billing),'media',coalesce((select jsonb_agg(jsonb_build_object('bucket',bucket_id,'name',name,'size',(metadata->>'size')::bigint,'etag',coalesce(metadata->>'eTag',metadata->>'etag'),'updated_at',updated_at,'owner_id',owner_id,'metadata',metadata) order by bucket_id,name) from storage.objects),'[]'::jsonb),'buckets',coalesce((select jsonb_agg(to_jsonb(b) order by id) from storage.buckets b),'[]'::jsonb))";
function need(v,name){if(!v)throw Error('Missing local configuration: '+name);return v}
export function assertSource(raw){
 const u=new URL(raw);
 const direct=u.hostname==='db.'+PRODUCTION+'.supabase.co'&&decodeURIComponent(u.username)==='postgres';
 const pooler=u.hostname.endsWith('.pooler.supabase.com')&&decodeURIComponent(u.username)==='postgres.'+PRODUCTION;
 if(!['postgres:','postgresql:'].includes(u.protocol)||!(direct||pooler)||u.port!=='5432'||u.pathname!=='/postgres'||!['require','verify-ca','verify-full'].includes(u.searchParams.get('sslmode'))||!u.password)throw Error('Use the production direct/session-pooler URI with TLS (not transaction pooler or a different project).');
 return u;
}
export function mediaPath(o){
 if(typeof o.bucket!=='string'||!o.bucket||typeof o.name!=='string'||!o.name||!Number.isSafeInteger(o.size)||o.size<0)throw Error('Invalid storage inventory entry');
 return 'media/'+createHash('sha256').update(JSON.stringify([o.bucket,o.name])).digest('hex')+'.bin';
}
export function assertInventoryStable(a,b){
 if(JSON.stringify(a)!==JSON.stringify(b))throw Error('Source inventory changed during backup; retry in a quiet maintenance window.');
}
function exec(name,args,env,opts={}){
 try{return execFileSync(name,args,{env,encoding:'utf8',stdio:['ignore','pipe','pipe'],maxBuffer:32*1024*1024,timeout:20*60*1000,...opts})}
 catch{throw Error(name+' failed. Inspect tool availability/configuration privately; no credential-bearing diagnostic was printed.')}
}
function pgEnv(u){
 const env={...process.env,PGHOST:u.hostname,PGPORT:u.port,PGDATABASE:'postgres',PGUSER:decodeURIComponent(u.username),PGPASSWORD:decodeURIComponent(u.password),PGSSLMODE:u.searchParams.get('sslmode'),PGOPTIONS:'-c default_transaction_read_only=on'};
 delete env.BROSURA_BACKUP_DB_URL;delete env.BROSURA_STORAGE_KEY;return env;
}
function inventory(u){
 return JSON.parse(exec('psql',['-X','-v','ON_ERROR_STOP=1','-A','-t','-c',INVENTORY_SQL],pgEnv(u)));
}
async function digest(path){
 const h=createHash('sha256');let size=0;
 for await(const chunk of createReadStream(path)){h.update(chunk);size+=chunk.length}
 return {sha256:h.digest('hex'),size}
}
async function walk(root,dir=root){
 const out=[];
 for(const entry of await readdir(dir,{withFileTypes:true})){
  const p=join(dir,entry.name);
  if(entry.isSymbolicLink())throw Error('Unexpected symbolic link in backup');
  if(entry.isDirectory())out.push(...await walk(root,p));
  else if(entry.isFile())out.push(relative(root,p).replaceAll('\\','/'));
  else throw Error('Unexpected non-regular backup file');
 }
 return out.sort();
}
export async function verifyDirectory(root){
 const manifest=JSON.parse(await readFile(join(root,'manifest.json'),'utf8'));
 if(manifest.version!==1||manifest.project!==PRODUCTION||!Array.isArray(manifest.files))throw Error('Invalid backup manifest');
 const names=await walk(root);
 const expected=manifest.files.map(f=>f.path).sort();
 if(JSON.stringify(names.filter(n=>n!=='manifest.json'))!==JSON.stringify(expected))throw Error('Missing, duplicate or unexpected backup file');
 for(const f of manifest.files){
  if(!names.includes(f.path))throw Error('Invalid manifest path');
  const actual=await digest(join(root,f.path));
  if(actual.sha256!==f.sha256||actual.size!==f.size)throw Error('Backup checksum or size mismatch');
 }
 for(const path of ['roles.sql','schema.sql','data.sql','migration-history.sql','managed-schema-reference.sql','inventory.json','source.tar.gz']){
  if(!expected.includes(path)||(await stat(join(root,path))).size===0)throw Error('Required backup component missing');
 }
 const inv=JSON.parse(await readFile(join(root,'inventory.json'),'utf8'));
 if(!Array.isArray(inv.media))throw Error('Invalid media inventory');
 const media=inv.media.map(mediaPath).sort();
 if(JSON.stringify(media)!==JSON.stringify(expected.filter(n=>n.startsWith('media/'))))throw Error('Media inventory mismatch');
 for(const o of inv.media)if((await stat(join(root,mediaPath(o)))).size!==o.size)throw Error('Media byte count mismatch');
 return {files:manifest.files.length,media:inv.media.length,users:inv.users,businesses:inv.businesses,receipts:inv.receipts,commissions:inv.commissions};
}
async function backup(){
 process.umask(0o077);
 const raw=need(process.env.BROSURA_BACKUP_DB_URL,'BROSURA_BACKUP_DB_URL'),u=assertSource(raw);
 const storageKey=need(process.env.BROSURA_STORAGE_KEY,'BROSURA_STORAGE_KEY');
 if(!storageKey.startsWith('sb_secret_')&&!/^eyJ[A-Za-z0-9_.-]+$/.test(storageKey))throw Error('Use a private server-side Storage key, never a publishable key.');
 const recipient=need(process.env.BROSURA_BACKUP_AGE_RECIPIENT,'BROSURA_BACKUP_AGE_RECIPIENT');
 if(!/^age1[0-9a-z]{58}$/.test(recipient))throw Error('Use an offline-held age key pair; configure only its public recipient on the backup host.');
 const dest=await realpath(need(process.env.BROSURA_BACKUP_DEST,'BROSURA_BACKUP_DEST'));
 const repo=await realpath(resolve(dirname(new URL(import.meta.url).pathname),'../..'));
 if(dest===repo||dest.startsWith(repo+'/'))throw Error('Backup destination must be outside the Git checkout.');
 const codeCommit=exec('git',['-C',repo,'rev-parse','HEAD'],process.env).trim();
 const work=await mkdtemp(join(tmpdir(),'brosura-backup-'));
 const plain=join(work,'archive.tar.gz'),bundle=join(work,'bundle');
 const output=join(dest,'brosura-'+new Date().toISOString().replace(/[:.]/g,'-')+'-'+randomUUID()+'.tar.gz.age');
 const partial=output+'.partial';
 try{
  await mkdir(join(bundle,'media'),{recursive:true,mode:0o700});
  const started=new Date().toISOString(),before=inventory(u);
  if(before.media.reduce((n,o)=>n+o.size,0)>MAX_BYTES)throw Error('Media budget exceeded; review backup capacity before increasing.');
  if(new Set(before.media.map(mediaPath)).size!==before.media.length)throw Error('Duplicate media path');
  // Supabase's documented logical export, including Auth data and Storage metadata.
  // Each CLI dump uses its own DB snapshot; this is not a physical/PITR snapshot.
  const childEnv={...process.env};delete childEnv.BROSURA_STORAGE_KEY;delete childEnv.BROSURA_BACKUP_DB_URL;
  const dump=(name,args)=>exec('supabase',['db','dump','--db-url',raw,'-f',join(bundle,name),...args],childEnv);
  dump('roles.sql',['--role-only']);dump('schema.sql',[]);
  dump('data.sql',['--data-only','--use-copy','-x','storage.buckets_vectors','-x','storage.vector_indexes']);
  dump('migration-history.sql',['--schema','supabase_migrations','--data-only','--use-copy']);
  // Full managed schema definitions are for comparison / reviewed customizations, NOT blindly replayed.
  exec('pg_dump',['--schema-only','--schema=auth','--schema=storage','--file='+join(bundle,'managed-schema-reference.sql')],pgEnv(u));
  // Source, migrations, Edge Function code and configuration as committed.
  exec('git',['-C',repo,'archive','--format=tar.gz','--output='+join(bundle,'source.tar.gz'),codeCommit],childEnv);
  for(const o of before.media){
   const path=join(bundle,mediaPath(o)),url='https://'+PRODUCTION+'.supabase.co/storage/v1/object/authenticated/'+encodeURIComponent(o.bucket)+'/'+o.name.split('/').map(encodeURIComponent).join('/');
   const headers={apikey:storageKey};if(!storageKey.startsWith('sb_secret_'))headers.Authorization='Bearer '+storageKey;
   const r=await fetch(url,{headers,redirect:'error',signal:AbortSignal.timeout(120000),cache:'no-store'});
   if(!r.ok||!r.body)throw Error('Storage object download failed; incomplete backup not retained.');
   let bytes=0;
   const src=Readable.fromWeb(r.body);
   async function* bounded(stream){for await(const chunk of stream){bytes+=chunk.length;if(bytes>o.size)throw Error('Storage size changed');yield chunk}}
   await pipeline(bounded(src),createWriteStream(path,{flags:'wx',mode:0o600}));
   if(bytes!==o.size)throw Error('Storage size mismatch');
  }
  const after=inventory(u);assertInventoryStable(before,after);
  await writeFile(join(bundle,'inventory.json'),JSON.stringify(before),{mode:0o600});
  const files=[];
  for(const path of await walk(bundle))files.push({path,...await digest(join(bundle,path))});
  await writeFile(join(bundle,'manifest.json'),JSON.stringify({version:1,project:PRODUCTION,sourceCommit:codeCommit,started,finished:new Date().toISOString(),files},null,2),{mode:0o600});
  const checked=await verifyDirectory(bundle);
  exec('tar',['-C',bundle,'-czf',plain,'.'],childEnv);
  exec('age',['-r',recipient,'-o',partial,plain],childEnv);
  if((await stat(partial)).size<=0)throw Error('Empty encrypted archive');
  await rename(partial,output);
  console.log(JSON.stringify({status:'ENCRYPTED_EXPORT_CREATED',archive:output,...checked,restoreTested:false}));
 }finally{await rm(partial,{force:true});await rm(work,{recursive:true,force:true})}
}
async function main(){
 if(process.argv[2]==='verify-directory'){console.log(JSON.stringify({status:'CHECKSUMS_VERIFIED',...await verifyDirectory(need(process.argv[3],'directory')),restoreTested:false}));return}
 if(process.argv[2]!=='backup')throw Error('Use backup or verify-directory.');
 await backup();
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)main().catch(e=>{console.error('Recovery kit failed: '+(e instanceof Error&&/^(Missing local configuration|Use |Invalid |Unexpected |Backup |Required |Media |Source |Storage |Duplicate |Empty |No |Recovery |psql failed|supabase failed|pg_dump failed|git failed|tar failed|age failed)/.test(e.message)?e.message:'Operation failed; inspect privately.'));process.exitCode=1});
