// Only a server-authenticated lease can select the bucket and object names.
// A caller cannot supply a database, customer id, prefix, or path.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export function scopedPaths(job){
 const {paths,business,owner}=job;
 if(!uuid.test(business)||!uuid.test(owner)||!uuid.test(job.id)||!uuid.test(job.lease)||
   !Array.isArray(paths)||!paths.length||paths.length>100||new Set(paths).size!==paths.length)
  throw Error('Invalid batch');
 for(const path of paths){
  const [uid,bid,file,...extra]=path.split('/');
  if(uid!==owner||bid!==business||extra.length||!file||!uuid.test(file.split('.')[0])||
      !/^[0-9a-f-]{36}\.(jpg|png|webp|gif|mp4|webm)$/.test(file))throw Error('Invalid storage scope');
 }
 return paths;
}
export async function runCleanup(rpc,remove){
 const job=await rpc('take',{});
 if(!job.lease)return;
 const receipt={id:job.id,lease:job.lease,before:job.before,total:job.total};
 try{await remove(scopedPaths(job))}
 catch{await rpc('fail',receipt);return}
 // If acknowledgement is lost, expiry releases the lease. PostgreSQL rechecks
 // the bucket before issuing another batch. Never acknowledge a different lease.
 await rpc('ack',receipt);
}
