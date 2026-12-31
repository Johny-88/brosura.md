const languages=['ro','ru','en'];
const record=value=>value&&typeof value==='object'&&!Array.isArray(value);
const hasCopy=value=>typeof value==='string'&&value.trim().length>0;
const noKey=new Set(['__proto__','prototype','constructor']);

function sameCopy(old,original){
 if(typeof original==='string')return old===original;
 if(!record(original))return false;
 return languages.every(l=>(hasCopy(old?.[l])?old[l]:undefined)===original[l]);
}
function withValue(source,path,value){
 if(!path.length)return value;
 const [key,...tail]=path;
 if(!source||typeof source!=='object'||!Object.hasOwn(source,key)||noKey.has(key))return source;
 const child=withValue(source[key],tail,value);
 if(child===source[key])return source;
 const copy=Array.isArray(source)?source.slice():{...source};
 copy[key]=child;
 return copy;
}

export function contentTranslationGroups(rows){
 const groups=new Map();
 if(Array.isArray(rows))for(const row of rows){
  if(!Array.isArray(row?.path)||!row.path.length||row.path.length>6||!row.path.every(key=>typeof key==='string')
   ||!record(row.values)||!(row.item===null||typeof row.item==='string'))continue;
  if(!groups.has(row.item))groups.set(row.item,[]);
  groups.get(row.item).push(row);
 }
 return groups;
}

export function translatedContentRow(raw,patches,locale,{preview=false}={}){
 let row=raw;
 const categories=new Map();
 for(const patch of patches||[]){
  const {path,original}=patch;
  const values=Object.fromEntries(languages.filter(l=>hasCopy(patch.values[l])).map(l=>[l,patch.values[l]]));
  const [root,key]=path;
  if(root==='@category'){
   const entry=row.brochure_content?.itemCategories?.find?.(x=>x?.key===key);
   const base=entry?.label||(row.category===key?key:'');
   if(!base||(preview&&!sameCopy(base,original)))continue;
   categories.set(key,values[locale]||base);
   continue;
  }
  if(path.length===1&&['title','description','headline'].includes(root)){
   const base=Object.fromEntries(languages.map(l=>[l,raw[root+'_'+l]]));
   if(preview&&!sameCopy(base,original))continue;
   row={...row,...Object.fromEntries(Object.entries(values).map(([l,v])=>[root+'_'+l,v]))};
   continue;
  }
  if(root==='contact_details'&&(path.length!==2||key!=='slogan'))continue;
  if(root==='brochure_content'&&!['about','announcement','announcements','comparisons','gallery'].includes(key))continue;
  if(root==='design'&&!['templateText','customTextBlocks'].includes(key))continue;
  if(root==='item_note'&&!['label','text','allergens'].includes(path.at(-1)))continue;
  if(!['brochure_content','contact_details','design','item_note'].includes(root))continue;
  let current=raw;
  for(const part of path)current=current&&Object.hasOwn(current,part)?current[part]:undefined;
  if(preview&&!sameCopy(current,original))continue;
  if(typeof current==='string'&&values[locale])row=withValue(row,path,values[locale]);
  else if(record(current))row=withValue(row,path,{...current,...values});
 }
 return {row,categories};
}
