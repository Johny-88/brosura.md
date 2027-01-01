import {directoryQueryVariant,localeUrl,publicBusinessEmail,publicLocale,seoRoutePolicy} from './public-seo-core.mjs';

export const directoryAboutPath='/director/despre';
const languages=['ro','ru','en'];
const copy={
 ro:{
  title:'Despre Broșura.md',description:'Află cine publică informațiile din directorul Broșura.md și cum poți semnala o greșeală într-o broșură.',
  sections:[
   ['De unde vin informațiile','Proprietarii și reprezentanții afacerilor își creează broșurile și publică datele de contact, programul, descrierile, produsele, serviciile, prețurile și ofertele. Echipa Broșura.md organizează directorul.'],
   ['Cum ceri o corectură','Deschide broșura și folosește datele publice din secțiunea „Informații despre afacere”. Trimite linkul paginii și explică ce informație trebuie corectată. Pentru prețuri, disponibilitate și program, confirmă direct cu afacerea.'],
   ['Cum semnalezi o problemă','Pentru informații înșelătoare, notează linkul broșurii și pasajul în cauză. Dacă un link extern pare nesigur, evită să-l deschizi și folosește opțiunea de raportare din browser, dacă este disponibilă.'],
   ['Exemplele și ghidurile platformei','Echipa Broșura.md redactează ghidurile platformei. Exemplele de șabloane sunt marcate ca demonstrații. Conținutul unei broșuri publicate este furnizat de afacerea respectivă.']
  ],report:'Semnalează o broșură echipei Broșura.md',directory:'Răsfoiește directorul',reviewed:'Revizuit la 1 ianuarie 2027'
 },
 ru:{
  title:'О Broșura.md',description:'Узнайте, кто публикует сведения в каталоге Broșura.md и как сообщить об ошибке в брошюре.',
  sections:[
   ['Откуда берутся сведения','Владельцы и представители компаний создают брошюры и публикуют контакты, часы работы, описания, товары, услуги, цены и предложения. Команда Broșura.md организует каталог.'],
   ['Как предложить исправление','Откройте брошюру и воспользуйтесь контактами в разделе «Информация о компании». Пришлите ссылку и укажите, какие сведения нужно исправить. Уточняйте цены, наличие и график работы у компании.'],
   ['Как сообщить о проблеме','Если сведения вводят в заблуждение, запишите адрес брошюры и укажите спорный фрагмент. Если внешняя ссылка выглядит небезопасной, не открывайте её и воспользуйтесь функцией жалобы в браузере, если она доступна.'],
   ['Примеры и инструкции платформы','Инструкции платформы готовит команда Broșura.md. Примеры шаблонов отмечены как демонстрационные. Содержание опубликованных брошюр предоставляют сами компании.']
  ],report:'Сообщить о брошюре команде Broșura.md',directory:'Перейти в каталог',reviewed:'Проверено 1 января 2027 года'
 },
 en:{
  title:'About Broșura.md',description:'Find out who publishes listings in the Broșura.md directory and how to report an error in a business brochure.',
  sections:[
   ['Where the information comes from','Business owners and their representatives create brochures and publish contact details, opening hours, descriptions, products, services, prices and offers. The Broșura.md team organises the directory.'],
   ['How to ask for a correction','Open the brochure and use the public contact details under “Business details”. Include the page link and explain what needs correcting. Confirm prices, availability and opening hours directly with the business.'],
   ['How to report a problem','If information is misleading, note the brochure URL and the wording in question. If an external link looks unsafe, avoid opening it and use your browser’s report option where available.'],
   ['Platform examples and guides','The Broșura.md team writes the platform guides. Template examples are marked as demonstrations. Businesses supply the content of their published brochures.']
  ],report:'Report a brochure to Broșura.md',directory:'Browse the directory',reviewed:'Reviewed 1 January 2027'
 }
};

export function directoryAbout(site,locale,search,reportInbox){
 const lang=publicLocale(locale),text=copy[lang],origin=site.origin,path=directoryAboutPath;
 const pageNoindex=directoryQueryVariant(search,['route','lang']);
 const metadata=seoRoutePolicy({kind:'directory-landing',origin,path,locale:lang,languages,pageNoindex,indexing:site.released});
 const inbox=publicBusinessEmail(reportInbox);
 return {...text,lang,links:languages.map(lang=>[lang.toUpperCase(),localeUrl(path,lang)]),
  reportLink:inbox&&!/^(?:no[-_.]?reply|do[-_.]?not[-_.]?reply)@/i.test(inbox)?'mailto:'+encodeURIComponent(inbox).replace('%40','@')+'?subject='+encodeURIComponent(text.report):'',
  seo:{...metadata,title:text.title,description:text.description,locale:lang,type:'website',graph:{
   '@context':'https://schema.org','@type':'AboutPage','@id':metadata.canonical+'#page',url:metadata.canonical,name:text.title,description:text.description,inLanguage:lang,
   dateModified:'2027-01-01',publisher:{'@type':'Organization','@id':origin+'/#organization',name:'Broșura.md',url:origin+'/'}
  }}
 };
}
