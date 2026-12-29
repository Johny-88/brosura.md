import {setTimeout as delay} from 'node:timers/promises';

const args=new Map(process.argv.slice(2).map(arg=>{
 const equal=arg.indexOf('=');
 return equal<0?[arg,true]:[arg.slice(0,equal),arg.slice(equal+1)];
}));
const kind=args.get('--kind'),apply=args.get('--apply')===true;
const max=Number(args.get('--max-batches')||1);
let after=args.get('--after')||null;
const project=process.env.BROSURA_TRANSLATION_PROJECT_REF;
const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
if([...args.keys()].some(key=>!['--kind','--apply','--max-batches','--after'].includes(key))
 ||!['business','item'].includes(kind)||!Number.isInteger(max)||max<1||max>20
 ||(after&&!uuid.test(after))||!/^[a-z0-9]{20}$/.test(project||'')||!key){
 console.error('Set BROSURA_TRANSLATION_PROJECT_REF and SUPABASE_SERVICE_ROLE_KEY. Use --kind=business|item [--apply] [--max-batches=1..20] [--after=UUID].');
 process.exit(2);
}
let scanned=0,done=false;
try{
 for(let batch=0;batch<max;batch++){
  if(batch)await delay(1500);
  const response=await fetch('https://'+project+'.supabase.co/rest/v1/rpc/brosura_translation_worker',{
   method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},
   body:JSON.stringify({p_action:'backfill',p_data:{kind,after,apply}}),redirect:'error',signal:AbortSignal.timeout(15000)
  });
  if(!response.ok)throw Error('Backfill request failed ('+response.status+')');
  const result=await response.json();
  if(!Number.isInteger(result.count)||result.count<0||result.count>10||result.count>0&&!uuid.test(result.next||''))
   throw Error('Unexpected backfill response');
  scanned+=result.count;
  if(result.count>0)after=result.next;
  // A short page is the final page at the time it was selected.
  if(result.count<10){done=true;break;}
 }
 console.log(JSON.stringify({project,kind,mode:apply?'queued':'dry run',scanned,done,next:after}));
}catch(error){
 console.error(error.message);
 console.log(JSON.stringify({scanned,next:after}));
 process.exitCode=1;
}
