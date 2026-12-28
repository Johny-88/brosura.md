import sharp from 'sharp';
import {fileURLToPath} from 'node:url';

const width=1200;
const height=630;
const fontfile=fileURLToPath(new URL('../app/branding/og-font/DejaVuSans-Bold.ttf',import.meta.url));
const escapeMarkup=text=>text.replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[char]));

function rasterKind(input){
 if(!input||input.length<12)return false;
 return input.subarray(0,3).equals(Buffer.from([255,216,255]))
  ||input.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
  ||['GIF87a','GIF89a'].includes(input.toString('ascii',0,6))
  ||(input.toString('ascii',0,4)==='RIFF'&&input.toString('ascii',8,12)==='WEBP');
}

async function artwork(card,readImage){
 const deadline=AbortSignal.timeout(3800);
 for(const key of card.sources){
  if(deadline.aborted)break;
  try{
   const input=await readImage(key,deadline);
   if(!rasterKind(input))continue;
   return await sharp(input,{limitInputPixels:24000000,pages:1})
    .rotate().resize(322,350,{fit:'inside',withoutEnlargement:true})
    .png().toBuffer({resolveWithObject:true});
  }catch{
   // Broken or unavailable artwork falls through to the next published source.
  }
 }
 return null;
}

async function textLayer(text,{left,top,maxWidth,maxHeight,size,color}){
 const input=await sharp({text:{
  text:'<span foreground="'+color+'">'+escapeMarkup(text)+'</span>',
  font:'DejaVu Sans Bold '+size,fontfile,width:maxWidth,height:maxHeight,rgba:true
 }}).png().toBuffer();
 return {input,left,top};
}

export async function renderBusinessOg(card,readImage){
 const art=await artwork(card,readImage);
 const background=Buffer.from('<svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg">'
  +'<rect width="1200" height="630" fill="#faf8f4"/><path d="M0 0h1200v12H0z" fill="#a58449"/>'
  +'<path d="M80 550h1040v2H80z" fill="#dfd5c3"/>'
  +(art?'<rect x="756" y="86" width="364" height="410" rx="28" fill="#ffffff" stroke="#dfd5c3" stroke-width="2"/>':'')
  +'</svg>');
 const clean=value=>value.replace(/[\u0000-\u001f\u007f]/g,' ').trim();
 const layers=await Promise.all([
  textLayer(clean(card.name)||'Broșura.md',{left:80,top:165,maxWidth:art?625:1020,maxHeight:card.city?230:275,size:72,color:'#29251f'}),
  ...(card.city?[textLayer(clean(card.city),{left:84,top:440,maxWidth:art?620:1000,maxHeight:42,size:29,color:'#725d3c'})]:[]),
  textLayer('Broșura.md',{left:84,top:571,maxWidth:196,maxHeight:34,size:28,color:'#85612f'})
 ]);
 if(art)layers.push({input:art.data,left:Math.round(938-art.info.width/2),top:Math.round(291-art.info.height/2)});
 return sharp(background).resize(width,height).composite(layers).jpeg({quality:87,mozjpeg:true}).toBuffer();
}
