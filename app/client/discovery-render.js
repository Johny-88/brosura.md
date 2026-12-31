function homeFilters(){return [['all',tr("Toate","Все","All")],...Object.entries(categories).filter(([k])=>usePagedDiscovery()?discoveryState.categories.includes(k):catalog.some(b=>b.cat===k&&available(b))).map(([k,v])=>[k,text(v)])].map(([k,v])=>'<button data-filter="'+k+'" class="'+(filter===k?'selected':'')+'">'+v+'</button>').join('')}
function publicCatalogueMessage(){return publicCatalogError?'<div class="catalogue-status" role="status"><p>'+tr('Nu am putut încărca broșurile.','Не удалось загрузить брошюры.','Could not load brochures.')+'</p><button type="button" class="btn secondary" data-action="public-retry">'+tr('Încearcă din nou','Повторить','Try again')+'</button></div>':'<div class="catalogue-status" role="status"><span class="account-spinner" aria-hidden="true"></span><p>'+tr('Se încarcă broșurile…','Загружаем брошюры…','Loading brochures…')+'</p></div>'}
function brochureSearchText(v){return String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/['’ʼ]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim()}
function matchesBrochureSearch(b){const words=brochureSearchText(search).split(/\s+/).filter(Boolean);if(!words.length)return true;const cat=categories[b.cat]||{},hay=brochureSearchText([b.name,b.city,...Object.values(cat),...Object.values(b.desc||{}),...b.items.flatMap(i=>[i[1],i[2],i[5],i[15]||i[8]])].join(' '));return words.every(w=>hay.includes(w))}

/* Keep DOM order and equal column widths; only the row spans are measured. */
let discoveryMasonryGrid=null,discoveryMasonryFrame=0,discoveryMasonryObserver=null;
function layoutDiscoveryMasonry(){
 const grid=document.querySelector('.brochure-discovery-grid');
 if(grid!==discoveryMasonryGrid){
  discoveryMasonryObserver?.disconnect();discoveryMasonryGrid=grid;
  if(grid&&typeof ResizeObserver!=='undefined'){
   discoveryMasonryObserver=new ResizeObserver(queueDiscoveryMasonry);
   for(const card of grid.children)discoveryMasonryObserver.observe(card);
  }
 }
 if(!grid)return;
 const gap=parseFloat(getComputedStyle(grid).getPropertyValue('--masonry-gap'))||16;
 const cards=Array.from(grid.children);
 if(!cards.length)return;
 const spans=cards.map(card=>Math.max(1,Math.ceil(card.getBoundingClientRect().height+gap)));
 if(!grid.clientWidth||spans.some(span=>span<=gap))return;
 cards.forEach((card,i)=>{const value='span '+spans[i];if(card.style.gridRowEnd!==value)card.style.gridRowEnd=value});
 grid.classList.add('is-masonry');
}
function queueDiscoveryMasonry(){if(discoveryMasonryFrame)return;discoveryMasonryFrame=requestAnimationFrame(()=>{discoveryMasonryFrame=0;layoutDiscoveryMasonry()})}
const discoveryMasonryMutations=new MutationObserver(records=>{
 if(records.some(record=>[...record.addedNodes,...record.removedNodes].some(node=>node.nodeType===1&&(node.matches('.brochure-discovery-grid,.brochure-card')||node.querySelector('.brochure-discovery-grid')))))queueDiscoveryMasonry();
});
discoveryMasonryMutations.observe(document.getElementById('app'),{childList:true,subtree:true});
window.addEventListener('resize',queueDiscoveryMasonry,{passive:true});
if(document.fonts?.ready)document.fonts.ready.then(queueDiscoveryMasonry);
queueDiscoveryMasonry();


// Size controls against the actual footer, including inset and split card layouts.
function installCatalogueStyles(){
 if(typeof document==='undefined'||!document.head?.appendChild||!document.createElement)return;
 const style=document.createElement('style');
 style.textContent=`
[data-offer-item] .catalogue-tools{container:tools / inline-size;display:flex;align-items:center;justify-content:space-between;flex:none;flex-wrap:wrap;gap:4px 8px;min-width:0;width:100%;grid-column:1/-1}
[data-offer-item] .catalogue-tools>.page-actions{display:flex!important;align-items:center;flex:none!important;flex-wrap:nowrap!important;gap:3px!important;width:auto!important;max-width:100%;margin:0!important;padding:0!important}
[data-offer-item] .catalogue-tools>.page-actions>.actions{display:contents!important}
[data-offer-item] .catalogue-tools>.page-actions button.iconbtn[data-action]{
 --btn-size:clamp(24px,calc(25cqw - 2.5px),32px);
 flex:0 0 var(--btn-size)!important;width:var(--btn-size)!important;height:var(--btn-size)!important;
 min-width:0!important;min-height:0!important;max-width:none!important;max-height:none!important;margin:0!important;padding:0!important
}
[data-offer-item] .catalogue-tools>.page-actions button.iconbtn[data-action]>.icon{width:54%!important;height:54%!important}
[data-offer-item] .catalogue-tools>a.item-details-link{display:inline-flex;align-items:center;justify-content:center;gap:4px;margin:0 0 0 auto!important;white-space:nowrap;width:auto;min-height:32px;font-size:13px;line-height:1.3;letter-spacing:normal}
@container tools (min-width:250px){
 [data-offer-item] .catalogue-tools>.page-actions{gap:5px!important}
 [data-offer-item] .catalogue-tools>.page-actions button.iconbtn[data-action]{--btn-size:clamp(32px,12cqw,36px)}
}
@container tools (min-width:190px) and (max-width:239px){
 [data-offer-item] .catalogue-tools>.page-actions button.iconbtn[data-action]{--btn-size:clamp(24px,calc(25cqw - 25px),32px)}
}
@container tools (max-width:239px){
 [data-offer-item] .catalogue-tools>a.item-details-link{font-size:12px}
}
[data-offer-item] :is(.price,.agency-price):has(>.discount-label){display:flex;align-items:center;flex-wrap:wrap;gap:4px 6px}
[data-offer-item] :is(.price,.agency-price)>.offer-timing{flex-basis:100%;min-width:0}
[data-offer-item] :is(.price,.agency-price)>:is(.old-price,.discount-label){margin:0;white-space:nowrap}
:is(.sig-item,.item-card)[data-offer-item]{container:catalogue-card / inline-size}
@container catalogue-card (max-width:205px){
 [data-offer-item] .price:has(>:is(.pkg-badge,.discount-label)){font-size:14px!important;gap:3px;line-height:1.35}
 [data-offer-item] .price>.old-price{font-size:11px}
 [data-offer-item] .price>.discount-label{font-size:11px;padding:3px 4px}
 [data-offer-item] .price>button.pkg-badge{font-size:11px;padding:3px 4px}
 [data-offer-item] .price>button.pkg-badge>span{display:none}
 [data-offer-item] .price>button.pkg-badge::before{content:attr(data-short)}
 [data-offer-item] .sig-item-copy{font-size:13px;line-height:1.45;overflow-wrap:anywhere}
 [data-offer-item] h3{overflow-wrap:anywhere}
}
[data-offer-item] :is(.premium-item-tools,.pro-item-tools,.agency-actions,.new-template-tools):has(>.catalogue-tools){width:100%;min-width:0;grid-column:1/-1}
[data-offer-item] .premium-item-tools:has(>.catalogue-tools){grid-template-columns:minmax(0,1fr)}
.agency-row[data-offer-item] .font-mono-code:not(:has(.agency-price)){flex-shrink:0}
.agency-row[data-offer-item] .agency-price{justify-content:flex-start}
[data-offer-item] .pricelist-controls{grid-column:1/-1}
.agency-frame .a4-sheet .agency-row[data-offer-item]>.agency-actions:last-child{grid-column:1/-1;justify-self:stretch;margin:0}
.agency-frame .a4-sheet .agency-row[data-offer-item]>:has(.agency-price){min-width:0;max-width:100%}
@container(max-width:420px){
 .agency-interior .a4-sheet .agency-row[data-offer-item]{grid-template-columns:minmax(0,1fr)}
 .agency-interior .a4-sheet .agency-row[data-offer-item].agency-has-photo{grid-template-columns:68px minmax(0,1fr)}
 .agency-interior .a4-sheet .agency-row[data-offer-item].agency-has-photo>:has(.agency-price){grid-column:2}
}
.catalogue-stack.is-masonry{grid-auto-rows:1px!important;grid-auto-flow:row dense!important;row-gap:0!important;align-content:start}
.catalogue-stack.is-masonry>[data-offer-item]{height:auto!important;align-self:start!important;margin-block:0!important}
`;
 document.head.appendChild(style);
}
installCatalogueStyles();

let premiumPinFrame=0,premiumPinObserver=null,premiumPinObserved=new Set();
function layoutPremiumPins(){
 // Only stack vertical catalogue grids. Keep carousels and intentional column spans intact.
 const grids=new Set();
 for(const card of document.querySelectorAll('[data-offer-item]')){
  const grid=card.parentElement;
  if(!grid.closest('.legacy-preview-stage,.agency-thumb-stage')&&grid.matches('.premium-catalogue,.signature-products,.pro-catalog,.brochure-items,.grid-cols-2'))grids.add(grid);
 }
 if(!premiumPinObserver&&typeof ResizeObserver!=='undefined')premiumPinObserver=new ResizeObserver(queuePremiumPins);
 const next=new Set();
 function watch(el){next.add(el);if(!premiumPinObserved.has(el))premiumPinObserver?.observe(el)}
 for(const grid of grids){
  watch(grid);
  if(!grid.clientWidth)continue;
  const css=getComputedStyle(grid),cards=[...grid.children];
  const stack=css.display==='grid'&&!css.gridAutoFlow.includes('column')&&css.gridTemplateColumns.includes(' ')&&
   cards.every(card=>card.matches('[data-offer-item]')&&getComputedStyle(card).gridColumn==='auto');
  if(!stack){
   if(grid.classList.contains('catalogue-stack')){
    grid.classList.remove('catalogue-stack','is-masonry');
    for(const card of cards)card.style.gridRowEnd='';
   }
   continue;
  }
  grid.classList.add('catalogue-stack','is-masonry');
  const spans=cards.map(card=>Math.ceil(card.getBoundingClientRect().height+10));
  cards.forEach((card,i)=>{
   const span='span '+spans[i];
   if(card.style.gridRowEnd!==span)card.style.gridRowEnd=span;
   watch(card);
  });
 }
 for(const el of premiumPinObserved)if(!next.has(el))premiumPinObserver?.unobserve(el);
 premiumPinObserved=next;
}
function queuePremiumPins(){if(premiumPinFrame)return;premiumPinFrame=requestAnimationFrame(()=>{premiumPinFrame=0;layoutPremiumPins()})}
const premiumPinMutationObserver=new MutationObserver(records=>{if(records.some(r=>[...r.addedNodes,...r.removedNodes].some(n=>n.nodeType===1&&(n.matches('[data-offer-item]')||n.querySelector('[data-offer-item]')))))queuePremiumPins()});
premiumPinMutationObserver.observe(document.getElementById('app'),{childList:true,subtree:true});
premiumPinMutationObserver.observe(document.getElementById('modal-root'),{childList:true,subtree:true});
window.addEventListener('resize',queuePremiumPins,{passive:true});
if(document.fonts?.ready)document.fonts.ready.then(queuePremiumPins);

function gallery(){
 if(usePagedDiscovery()){
  const current=discoveryIsCurrent(),d=discoveryState;
  if(!current||!d.rows.length&&(d.loading||!d.updatedAt&&!d.error))return '<div class="catalogue-status" role="status"><span class="account-spinner" aria-hidden="true"></span><p>'+tr('Se încarcă broșurile…','Загружаем брошюры…','Loading brochures…')+'</p></div>';
  if(!d.rows.length&&d.error)return '<div class="catalogue-status" role="status"><p>'+tr('Nu am putut încărca broșurile.','Не удалось загрузить брошюры.','Could not load brochures.')+'</p><button type="button" class="btn secondary" data-action="discovery-retry">'+tr('Încearcă din nou','Повторить','Try again')+'</button></div>';
  const list=d.rows,next=d.hasMore&&!d.loading&&!d.error&&filter==='all'&&!search.trim()?'/director/brosuri?page='+(Math.ceil(list.length/discoveryPageSize)+1):'';
  return '<div class="gallery-title"><h2>'+tr("Broșuri de descoperit","Брошюры для вас","Discover brochures")+'</h2><span class="count">'+d.total+' '+tr("broșuri","брошюр","brochures")+'</span></div><div class="grid brochure-discovery-grid">'+list.map(tile).join('')+'</div>'+(!list.length?'<p class="empty">'+tr("Nu am găsit broșuri.","Брошюры не найдены.","No brochures found.")+'</p>':'')+(d.hasMore||d.error?'<div class="catalogue-status">'+(next?'<a href="'+next+'"':'<button type="button"'+(d.loading?' disabled':''))+' class="btn secondary" data-action="'+(d.error&&!d.failedMore?'discovery-retry':'discovery-more')+'">'+(d.error?tr('Încearcă din nou','Повторить','Try again'):d.loading?tr('Se încarcă…','Загрузка…','Loading…'):tr('Mai multe broșuri','Больше брошюр','More brochures'))+(next?'</a>':'</button>')+'</div>':'');
 }
 if(!publicCatalogReady||publicCatalogScope!=='all'||publicCatalogError&&!catalog.length)return publicCatalogueMessage();let list=catalog.filter(b=>available(b)&&(filter==='all'||b.cat===filter)&&matchesBrochureSearch(b));return '<div class="gallery-title"><h2>'+tr("Broșuri de descoperit","Брошюры для вас","Discover brochures")+'</h2><span class="count">'+list.length+' '+tr("broșuri","брошюр","brochures")+'</span></div><div class="grid brochure-discovery-grid">'+list.map(tile).join('')+'</div>'+(!list.length?'<p class="empty">'+tr("Nu am găsit broșuri.","Брошюры не найдены.","No brochures found.")+'</p>':'')}

function directoryIntroduction(){
 const step=(glyph,title,subtitle)=>'<div class="directory-intro-step"><span class="directory-intro-icon'+(glyph==='bell'?' directory-intro-bell':'')+'" aria-hidden="true">'+icon(glyph)+'</span><strong>'+title+'</strong><span class="directory-intro-label">'+subtitle+'</span></div>';
 return '<div class="directory-intro-copy"><h1>'+tr('Catalogul afacerilor și serviciilor din Moldova','Каталог компаний и услуг Молдовы','Moldova’s business and service directory')+'</h1><div class="directory-intro-guide">'+
 step('search',tr('Găsește','Найдите','Find'),tr('Produse și servicii','Товары и услуги','Products and services'))+
 step('heart',tr('Salvează','Сохраните','Save'),tr('La favorite','В избранное','To favourites'))+
 step('bell',tr('Activează','Включите','Enable'),tr('Alerte promoționale','Уведомления об акциях','Promotional alerts'))+
 '</div><p class="directory-intro-caption">'+tr('Vezi prețuri și oferte. Activează notificările și primește alerte gratuite cu reduceri, pachete și promoții la serviciile care te interesează.','Смотрите цены и предложения. Включите уведомления и бесплатно узнавайте о скидках, пакетах услуг и акциях на интересующие вас услуги.','See prices and offers. Enable notifications and receive free alerts about discounts, packages and promotions on the services that interest you.')+'</p></div>';
}
function home(){return '<link rel="stylesheet" href="/assets/directory-intro-v8.css"><section class="intro directory-intro">'+directoryIntroduction()+'<div class="search home-search"><svg viewBox="0 0 24 24" class="home-search-icon" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/></svg><input type="search" maxlength="512" autocomplete="off" id="search" aria-label="'+tr("Caută","Поиск","Search")+'" placeholder="'+tr("Caută o broșură…","Найти брошюру…","Find a brochure…")+'" value="'+esc(search)+'"><button type="button" class="home-search-clear" data-action="home-search-clear" aria-label="'+tr('Șterge căutarea','Очистить поиск','Clear search')+'" '+(!search?'hidden':'')+'>'+icon('close')+'</button></div></section><div class="filters" id="home-filters">'+homeFilters()+'</div><div id="gallery">'+gallery()+'</div><nav class="directory-browse-links" aria-label="'+tr('Explorează directorul','Просмотр каталога','Browse the directory')+'"><a href="/director/brosuri">'+tr('Toate broșurile','Все брошюры','All brochures')+'</a><a href="/director/categorii">'+tr('Categorii','Категории','Categories')+'</a><a href="/director/localitati">'+tr('Localități','Города','Cities')+'</a></nav>'}
