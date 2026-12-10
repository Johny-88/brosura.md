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


let premiumPinFrame=0,premiumPinObserver=null,premiumPinObserved=new Set();
function layoutPremiumPins(){
 const grids=[...document.querySelectorAll('.premium-catalogue-pins')].filter(grid=>!grid.closest('.legacy-preview-stage'));
 if(!premiumPinObserver&&typeof ResizeObserver!=='undefined')premiumPinObserver=new ResizeObserver(queuePremiumPins);
 const next=new Set();
 for(const grid of grids){
  if(!grid.clientWidth)continue;
  const gap=10,cards=[...grid.children];
  for(const card of cards){const h=card.getBoundingClientRect().height;if(h>0){const span='span '+Math.ceil(h+gap);if(card.style.gridRowEnd!==span)card.style.gridRowEnd=span}next.add(card);if(!premiumPinObserved.has(card))premiumPinObserver?.observe(card)}
  grid.classList.add('is-masonry');
 }
 for(const card of premiumPinObserved)if(!next.has(card))premiumPinObserver?.unobserve(card);
 premiumPinObserved=next;
}
function queuePremiumPins(){if(premiumPinFrame)return;premiumPinFrame=requestAnimationFrame(()=>{premiumPinFrame=0;layoutPremiumPins()})}
const premiumPinMutationObserver=new MutationObserver(records=>{if(records.some(r=>[...r.addedNodes,...r.removedNodes].some(n=>n.nodeType===1&&(n.matches('.premium-catalogue-pins,.premium-item-pins')||n.querySelector('.premium-catalogue-pins')))))queuePremiumPins()});
premiumPinMutationObserver.observe(document.getElementById('app'),{childList:true,subtree:true});
premiumPinMutationObserver.observe(document.getElementById('modal-root'),{childList:true,subtree:true});
window.addEventListener('resize',queuePremiumPins,{passive:true});
if(document.fonts?.ready)document.fonts.ready.then(queuePremiumPins);

function gallery(){
 if(usePagedDiscovery()){
  const current=discoveryIsCurrent(),d=discoveryState;
  if(!current||!d.rows.length&&(d.loading||!d.updatedAt&&!d.error))return '<div class="catalogue-status" role="status"><span class="account-spinner" aria-hidden="true"></span><p>'+tr('Se încarcă broșurile…','Загружаем брошюры…','Loading brochures…')+'</p></div>';
  if(!d.rows.length&&d.error)return '<div class="catalogue-status" role="status"><p>'+tr('Nu am putut încărca broșurile.','Не удалось загрузить брошюры.','Could not load brochures.')+'</p><button type="button" class="btn secondary" data-action="discovery-retry">'+tr('Încearcă din nou','Повторить','Try again')+'</button></div>';
  const list=d.rows;
  return '<div class="gallery-title"><h2>'+tr("Broșuri de descoperit","Брошюры для вас","Discover brochures")+'</h2><span class="count">'+d.total+' '+tr("broșuri","брошюр","brochures")+'</span></div><div class="grid brochure-discovery-grid">'+list.map(tile).join('')+'</div>'+(!list.length?'<p class="empty">'+tr("Nu am găsit broșuri.","Брошюры не найдены.","No brochures found.")+'</p>':'')+(d.hasMore||d.error?'<div class="catalogue-status"><button type="button" class="btn secondary" data-action="'+(d.error&&!d.failedMore?'discovery-retry':'discovery-more')+'" '+(d.loading?'disabled':'')+'>'+ (d.error?tr('Încearcă din nou','Повторить','Try again'):d.loading?tr('Se încarcă…','Загрузка…','Loading…'):tr('Mai multe broșuri','Больше брошюр','More brochures'))+'</button></div>':'');
 }
 if(!publicCatalogReady||publicCatalogScope!=='all'||publicCatalogError&&!catalog.length)return publicCatalogueMessage();let list=catalog.filter(b=>available(b)&&(filter==='all'||b.cat===filter)&&matchesBrochureSearch(b));return '<div class="gallery-title"><h2>'+tr("Broșuri de descoperit","Брошюры для вас","Discover brochures")+'</h2><span class="count">'+list.length+' '+tr("broșuri","брошюр","brochures")+'</span></div><div class="grid brochure-discovery-grid">'+list.map(tile).join('')+'</div>'+(!list.length?'<p class="empty">'+tr("Nu am găsit broșuri.","Брошюры не найдены.","No brochures found.")+'</p>':'')}

function home(){return '<section class="intro"><div><span class="eyebrow">'+tr("Descoperă · Salvează · Urmărește","Открывайте · Сохраняйте · Следите","Discover · Save · Follow")+'</span><h1>'+tr("Ce îți place, într-un loc.","Всё любимое в одном месте.","Everything you love, in one place.")+'</h1><p>'+tr("Descoperă broșurile afacerilor și primește prin SMS ofertele care te interesează.","Открывайте брошюры компаний и получайте интересные предложения по SMS.","Discover business brochures and receive offers you care about by SMS.")+'</p></div><div class="search home-search"><svg viewBox="0 0 24 24" class="home-search-icon" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/></svg><input type="search" maxlength="512" autocomplete="off" id="search" aria-label="'+tr("Caută","Поиск","Search")+'" placeholder="'+tr("Caută o broșură…","Найти брошюру…","Find a brochure…")+'" value="'+esc(search)+'"><button type="button" class="home-search-clear" data-action="home-search-clear" aria-label="'+tr('Șterge căutarea','Очистить поиск','Clear search')+'" '+(!search?'hidden':'')+'>'+icon('close')+'</button></div></section><div class="filters" id="home-filters">'+homeFilters()+'</div><div id="gallery">'+gallery()+'</div>'}
