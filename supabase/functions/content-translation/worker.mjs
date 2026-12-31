const languages=['ro','ru','en'];
const azureLimit=50000;
const markup={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
const htmlEscape=text=>text.replace(/[&<>"']/g,c=>markup[c]);
const regexpEscape=text=>text.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const invariant=String.raw`https?:\/\/[^\s<>"']+|www\.[^\s<>"']+|[\w.+-]+@[\w.-]+\.[a-zA-Z]{2,}|\+[\d][\d(). -]{4,}\d|[@#][\p{L}\p{N}_.-]+|(?<![\p{L}\p{N}])(?:[€$£]\s*)?\d+(?:[.,:/-]\d+)*(?:\s?(?:%|€|\$|£|lei|MDL|RON|EUR|USD|GBP|RUB|kg|mg|ml|mm|cm|km|kWh)(?!\p{L}))?|\b[\p{L}]*[a-z][A-Z][\p{L}\p{N}]*\b|\b[A-Z]{2,}[A-Z0-9-]*\b|[\p{L}\p{N}][\p{L}\p{N}-]*(?:™|®|©)|[\r\n]+`;

export function protectCopy(text,terms=[]){
 const names=[...new Set(terms.filter(t=>typeof t==='string'&&t.trim()))].sort((a,b)=>b.length-a.length);
 const glossary=names.length?'(?<![\\p{L}\\p{N}])(?:'+names.map(regexpEscape).join('|')+')(?![\\p{L}\\p{N}])|':'';
 const pattern=new RegExp(glossary+invariant,'giu');
 // Match numbers and links case-insensitively, but only protect brand-like words with actual capital letters.
 const brandLike=/^(?:\p{Lu}{2,}[\p{Lu}\d-]*|\p{L}*\p{Ll}\p{Lu}[\p{L}\p{N}]*)$/u;
 const termSet=new Set(names.map(n=>n.toLowerCase()));
 const protectedValues=[];
 let last=0,translatable='',html='<div>';
 for(const match of text.matchAll(pattern)){
  const part=match[0];
  if(/^\p{L}[\p{L}\p{N}-]*$/u.test(part)&&!brandLike.test(part)&&!termSet.has(part.toLowerCase()))continue;
  const before=text.slice(last,match.index);
  const token='BRS_TOKEN_'+protectedValues.length+'_X';
  translatable+=before;
  html+=htmlEscape(before)+'<span class="notranslate">'+token+'</span>';
  last=match.index+part.length;
  protectedValues.push(part);
 }
 const remainder=text.slice(last);
 html+=htmlEscape(remainder)+'</div>';
 translatable+=remainder;
 return {html,protectedValues,hasWords:/\p{L}/u.test(translatable)};
}

function decodeHtml(text){
 return text.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi,(entity,key)=>{
  key=key.toLowerCase();
  if(key[0]==='#'){
   const value=key[1]==='x'?parseInt(key.slice(2),16):Number(key.slice(1));
   return value>0&&value<=0x10ffff?String.fromCodePoint(value):entity;
  }
  return ({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '})[key];
 });
}
export function restoreCopy(html,original,protectedValues){
 if(typeof html!=='string'||html.length>50000)return null;
 const plain=decodeHtml(html.replace(/<\/?(?:div|span)\b[^<>]*>/gi,''));
 const tokens=[...plain.matchAll(/BRS_TOKEN_(\d+)_X/g)].map(m=>Number(m[1]));
 if(tokens.length!==protectedValues.length||new Set(tokens).size!==tokens.length
  ||tokens.some(n=>!Number.isInteger(n)||n>=protectedValues.length)||/<[^>]*>/.test(plain))return null;
 const translated=plain.replace(/BRS_TOKEN_(\d+)_X/g,(_,n)=>protectedValues[Number(n)]).trim();
 // Numbers must be conserved even when a provider adds digits outside a protected span.
 const digits=s=>(s.match(/\p{N}+/gu)||[]).sort().join('|');
 return translated&&translated.length<=12000&&digits(translated)===digits(original)?translated:null;
}

function providerStatus(code){
 if(code===401||code===403||code===404)return 'configuration';
 if(code===408||code===429||code>=500)return 'temporary';
 return 'invalid';
}
export function azureTranslator({key,region,fetcher=fetch}){
 return async ({from,targets,html})=>{
  const url=new URL('https://api.cognitive.microsofttranslator.com/translate');
  url.searchParams.set('api-version','3.0');
  url.searchParams.set('textType','html');
  if(from)url.searchParams.set('from',from);
  for(const language of targets)url.searchParams.append('to',language);
  const headers={'Content-Type':'application/json','Ocp-Apim-Subscription-Key':key};
  if(region)headers['Ocp-Apim-Subscription-Region']=region;
  try{
   const response=await fetcher(url,{method:'POST',headers,body:JSON.stringify(html.map(Text=>({Text}))),
    redirect:'error',signal:AbortSignal.timeout(8000)});
   if(!response.ok)return {outcome:providerStatus(response.status)};
   const body=await response.text();
   if(body.length>400000)return {outcome:'invalid'};
   const rows=JSON.parse(body);
   if(!Array.isArray(rows)||rows.length!==html.length)return {outcome:'temporary'};
   return {rows};
  }catch{return {outcome:'temporary'};}
 };
}


// Cloud Translation Basic NMT: one target per call, no extra detection calls or retries.
// The worker has already reserved HTML characters for every requested target.
export function googleTranslator({key,fetcher=fetch}){
 return async ({from,targets,html})=>{
  const makeBody=(target,q)=>JSON.stringify({q,target,format:'html',model:'nmt',...(from?{source:from}:{})});
  const chunks=[];
  let chunk=[];
  const fits=q=>q.length<=128&&new TextEncoder().encode(makeBody(targets[0],q)).length<=95000;
  for(const copy of html){
   if(!fits([copy]))return {outcome:'invalid'};
   if(chunk.length&&!fits([...chunk,copy])){chunks.push(chunk);chunk=[];}
   chunk.push(copy);
  }
  if(chunk.length)chunks.push(chunk);
  const results=await Promise.all(targets.map(async target=>{
   if(from===target)return {target,rows:html.map(translatedText=>({translatedText}))};
   const rows=[];
   for(const q of chunks){
    try{
     const response=await fetcher('https://translation.googleapis.com/language/translate/v2',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
      headers:{'Content-Type':'application/json','x-goog-api-key':key},body:makeBody(target,q)
     });
     if(!response.ok)return {outcome:providerStatus(response.status)};
     const body=await response.text();
     if(body.length>400000)return {outcome:'invalid'};
     const translated=JSON.parse(body)?.data?.translations;
     if(!Array.isArray(translated)||translated.length!==q.length||translated.some(row=>typeof row?.translatedText!=='string'))return {outcome:'temporary'};
     rows.push(...translated);
    }catch{return {outcome:'temporary'};}
   }
   return {target,rows};
  }));
  const failure=results.find(r=>r.outcome==='configuration')||results.find(r=>r.outcome);
  if(failure)return {outcome:failure.outcome};
  return {rows:html.map((_,i)=>{
   const detected=[...new Set(results.map(r=>r.rows[i]?.detectedSourceLanguage).filter(Boolean))];
   return {detectedLanguage:{language:from||(detected.length===1?detected[0]:null)},
    translations:results.map(r=>({to:r.target,text:r.rows[i].translatedText}))};
  })};
 };
}

function translatedJob(job,row){
 const language=job.from||row?.detectedLanguage?.language;
 if(!languages.includes(language))return {outcome:'language'};
 if(!Array.isArray(row.translations))return {outcome:'temporary'};
 const values={};
 for(const target of job.targets){
  if(target===language)continue;
  const match=row.translations.find(t=>t?.to===target);
  const copy=restoreCopy(match?.text,job.text,job.protectedValues);
  if(!copy)return {outcome:'invalid'};
  values[target]=copy;
 }
 return {outcome:'translated',language,values};
}

function batches(jobs){
 const groups=new Map();
 for(const job of jobs){
  const key=JSON.stringify([job.from,job.targets]),group=groups.get(key)||[];
  const units=job.html.length*job.targets.length;
  const batch=group.at(-1);
  if(!batch||batch.units+units>azureLimit)group.push({jobs:[{...job,units}],units});
  else{batch.jobs.push({...job,units});batch.units+=units;}
  groups.set(key,group);
 }
 return [...groups.values()].flat().map(b=>b.jobs);
}

export async function runTranslationWorker({rpc,translate,report}){
 const claimed=await rpc('claim');
 const finished=[],requests=[];
 const finish=(job,result)=>finished.push({id:job.id,lease:job.lease,...result});
 for(const job of claimed){
  const masked=protectCopy(job.text,[job.brand,...job.terms]);
  if(!masked.hasWords)finish(job,{outcome:'protected',values:Object.fromEntries(job.targets.map(l=>[l,job.text]))});
  else if(masked.html.length*job.targets.length>azureLimit)finish(job,{outcome:'size'});
  else requests.push({...job,...masked});
 }
 let providerRequests=0,failed=false,configurationError=false;
 for(const batch of batches(requests)){
  const charge=await rpc('reserve',{jobs:batch.map(({id,lease,units})=>({id,lease,units}))});
  const work=batch.filter(j=>charge.includes(j.id));
  if(!work.length)continue;
  providerRequests++;
  const response=await translate({from:work[0].from,targets:work[0].targets,html:work.map(j=>j.html)});
  for(const [i,job] of work.entries()){
   const result=response.outcome?{outcome:response.outcome}:translatedJob(job,response.rows[i]);
   if(['temporary','invalid','configuration'].includes(result.outcome))failed=true;
   finish(job,result);
  }
  if(response.outcome==='configuration'){configurationError=true;break;}
 }
 if(configurationError)await rpc('cooldown');
 if(finished.length)await rpc('finish_many',{jobs:finished});
 if(failed)try{await report();}catch{/* The queue remains authoritative. */}
 return {claimed:claimed.length,providerRequests,finished:finished.length};
}
