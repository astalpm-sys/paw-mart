/* Paw Mart: filtro de búsqueda plegable.
   El cuadro «Encuentra lo que necesitas» queda cerrado al entrar, en celular y en
   computador, para que lo primero que se vea sean los productos. Una barra
   «Filtros y orden» lo abre y lo cierra, cuenta cuántos filtros hay activos y los
   resume (por ejemplo «Gatos · Talca»). Abierto, trae «Ver N productos», que lo
   cierra y baja a los resultados.
   No cambia cómo se filtra ni la base de datos: solo muestra u oculta los mismos
   campos. Se carga al final, después de market.js y product-detail.js. */
(function(){
  'use strict';
  function $(id){return document.getElementById(id)}
  function esc(v){return typeof profileEscape==='function'?profileEscape(v==null?'':String(v)):String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function clp(n){return typeof money==='function'?money(n):'$'+Math.round(Number(n)||0).toLocaleString('es-CL')}

  var css=document.createElement('style');
  css.textContent=
    '.categoryFilters.pmFiltersClosed{padding:10px 12px!important;gap:0!important;margin:14px 0 10px!important}'+
    '.categoryFilters.pmFiltersClosed>:not(.pmFilterBar){display:none!important}'+
    // computador: cerrado, el catálogo usa todo el ancho (sin la columna lateral vacía)
    'body.themeA .pmCatalog.pmCatalogWide{grid-template-columns:minmax(0,1fr)!important;gap:14px!important}'+
    'body.themeA .pmCatalog .categoryFilters.pmFiltersClosed{position:static!important;max-height:none!important;overflow:visible!important;display:flex!important;flex-direction:row!important;padding:10px 12px!important}'+
    // 3 por fila (antes 4) para que las fotos se vean más grandes
    '@media(min-width:1101px){body.themeA .pmCatalog.pmCatalogWide .products{grid-template-columns:repeat(3,minmax(0,1fr))!important}}'+
    '@media(min-width:901px) and (max-width:1100px){body.themeA .pmCatalog.pmCatalogWide .products{grid-template-columns:repeat(3,minmax(0,1fr))!important}}'+
    '.categoryFilters .filterIntro h3{display:none!important}'+
    '.categoryFilters .pmFilterBar{grid-column:1/-1;flex:1 1 100%;width:100%;box-sizing:border-box;display:flex;align-items:center;flex-wrap:wrap;gap:8px 12px;min-width:0}'+
    '.pmFilterToggle{display:inline-flex;align-items:center;gap:9px;min-height:44px;padding:9px 16px;border-radius:12px;background:var(--pmGr-063d2b,#063d2b);color:#fff;font-size:15px;font-weight:800;border:0;cursor:pointer}'+
    '.pmFilterToggle:focus-visible{outline:3px solid var(--o);outline-offset:2px}'+
    '.pmFilterToggle .pmFilterIcon{font-size:16px;line-height:1}'+
    '.pmFilterCount{display:inline-grid;place-items:center;min-width:22px;height:22px;padding:0 6px;border-radius:11px;background:var(--o,#f28c28);color:#fff;font-size:12px;font-weight:900}'+
    '.pmFilterCount[hidden]{display:none}'+
    '.pmFilterChevron{display:inline-block;transition:transform .18s ease;font-size:13px}'+
    '.pmFilterToggle[aria-expanded="true"] .pmFilterChevron{transform:rotate(180deg)}'+
    '.pmFilterActive{flex:1 1 180px;min-width:0;color:#40554a;font-size:14px;line-height:1.35;overflow-wrap:anywhere}'+
    '.pmFilterActive:empty{display:none}'+
    '.pmFilterActive b{color:var(--pmGr-063d2b,#063d2b)}'+
    '.pmFilterClear{min-height:40px;padding:8px 14px;border-radius:10px;background:#eaf1eb;color:var(--pmGr-06452f,#06452f);font-size:14px;font-weight:800;border:0;cursor:pointer}'+
    '.pmFilterClear[hidden]{display:none}'+
    '.categoryFilters:not(.pmFiltersClosed)>.pmFilterBar{padding-bottom:12px;border-bottom:1px solid #e7e9e5}'+
    '.categoryFilters:not(.pmFiltersClosed)>.pmFilterBar .pmFilterClear{display:none}'+
    '.categoryFilters .pmFilterDone{min-height:44px;padding:10px 16px;border-radius:10px;background:var(--pmGr-08734a,#08734a);color:#fff;font-size:14px;font-weight:800;border:0;cursor:pointer;white-space:nowrap}'+
    '.categoryFilters:not(.pmFiltersClosed)>label,.categoryFilters:not(.pmFiltersClosed)>.filterIntro{animation:pmFiltersIn .2s ease}'+
    '@keyframes pmFiltersIn{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}'+
    '@media(prefers-reduced-motion:reduce){.categoryFilters>*{animation:none!important}.pmFilterChevron{transition:none}}'+
    '@media(max-width:600px){'+
      '.categoryFilters .pmFilterBar{grid-column:auto}'+
      '.pmFilterToggle{flex:1 1 auto;justify-content:center}'+
      '.pmFilterActive{flex-basis:100%;order:3;font-size:13px}'+
      '.categoryFilters .pmFilterDone{width:100%}'+
    '}';
  document.head.appendChild(css);

  // campos del cuadro: [id, nombre corto para el resumen (si hace falta)]
  var FIELDS=[['category',''],['animalType',''],['productType',''],['lifeStage',''],['brandFilter',''],['cityFilter',''],
              ['expiryFilter','Vence'],['discountFilter','Rebaja'],['stockFilter','']];

  var panel=null,bar=null,toggle=null,countEl=null,activeEl=null,clearBtn=null,doneBtn=null;

  function optText(el){var o=el.options&&el.options[el.selectedIndex];return o?o.text:el.value}
  function activeParts(){
    var parts=[],n=0;
    FIELDS.forEach(function(f){
      var el=$(f[0]);if(!el||!el.value)return;
      n++;parts.push((f[1]?f[1]+': ':'')+optText(el));
    });
    var mn=$('priceMin'),mx=$('priceMax'),a=mn&&mn.value!==''?Number(mn.value):null,b=mx&&mx.value!==''?Number(mx.value):null;
    if(a!=null||b!=null){
      n++;parts.push(a!=null&&b!=null?clp(a)+' a '+clp(b):a!=null?'Desde '+clp(a):'Hasta '+clp(b));
    }
    var sort=$('sortBy');
    if(sort&&sort.value&&panel&&panel.contains(sort))parts.push('Orden: '+optText(sort).toLocaleLowerCase('es-CL'));
    return {n:n,parts:parts};
  }
  function resultCount(){var host=$('products');return host?host.querySelectorAll('.product').length:0}

  function update(){
    if(!panel)return;
    var a=activeParts();
    countEl.textContent=a.n;countEl.hidden=!a.n;
    var nc=document.querySelector('.pmNavFilterCount');if(nc){nc.textContent=a.n;nc.hidden=!a.n}
    countEl.setAttribute('aria-label',a.n===1?'1 filtro activo':a.n+' filtros activos');
    activeEl.innerHTML=a.parts.length?a.parts.map(function(p){return '<b>'+esc(p)+'</b>'}).join(' · '):'';
    clearBtn.hidden=!(a.n||a.parts.length);
    var r=resultCount();
    doneBtn.textContent=r===1?'Ver 1 producto':'Ver '+r+' productos';
  }
  function setOpen(open,focusFirst){
    if(!panel)return;
    panel.classList.toggle('pmFiltersClosed',!open);
    if(panel.parentNode&&panel.parentNode.classList&&panel.parentNode.classList.contains('pmCatalog'))panel.parentNode.classList.toggle('pmCatalogWide',!open);
    toggle.setAttribute('aria-expanded',open?'true':'false');
    toggle.querySelector('.pmFilterLabel').textContent=open?'Ocultar filtros':'Filtros y orden';
    if(open&&focusFirst){var f=panel.querySelector('label select,label input');if(f&&f.focus)f.focus({preventScroll:true})}
  }
  function isOpen(){return panel&&!panel.classList.contains('pmFiltersClosed')}

  function setup(){
    panel=document.querySelector('.categoryFilters');
    if(!panel||panel.querySelector('.pmFilterBar'))return;
    if(!panel.id)panel.id='pmFilterPanel';
    bar=document.createElement('div');bar.className='pmFilterBar';
    bar.innerHTML='<button type="button" class="pmFilterToggle" aria-expanded="false" aria-controls="'+panel.id+'">'+
      '<span class="pmFilterIcon" aria-hidden="true">⚙︎</span><span class="pmFilterLabel">Filtros y orden</span>'+
      '<span class="pmFilterCount" hidden></span><span class="pmFilterChevron" aria-hidden="true">▾</span></button>'+
      '<span class="pmFilterActive" aria-live="polite"></span>'+
      '<button type="button" class="pmFilterClear" hidden>Limpiar</button>';
    panel.insertBefore(bar,panel.firstChild);
    toggle=bar.querySelector('.pmFilterToggle');countEl=bar.querySelector('.pmFilterCount');
    activeEl=bar.querySelector('.pmFilterActive');clearBtn=bar.querySelector('.pmFilterClear');
    doneBtn=document.createElement('button');doneBtn.type='button';doneBtn.className='pmFilterDone';
    panel.appendChild(doneBtn);
    toggle.addEventListener('click',function(){setOpen(!isOpen(),true)});
    clearBtn.addEventListener('click',function(){
      if(typeof clearFilters==='function')clearFilters();
      ['priceMin','priceMax','sortBy','stockFilter'].forEach(function(id){var el=$(id);if(el)el.value=''});
      if(typeof render==='function')render();
      update();
    });
    doneBtn.addEventListener('click',function(){
      setOpen(false);
      var s=$('filterSummary')||$('products');if(s)s.scrollIntoView({behavior:'smooth',block:'start'});
      toggle.focus({preventScroll:true});
    });
    panel.addEventListener('change',update);
    panel.addEventListener('input',update);
    setOpen(false);
    update();
  }

  // cada vez que la tienda vuelve a dibujar el catálogo, se actualiza el resumen
  var baseRender=window.render;
  if(typeof baseRender==='function'){
    window.render=render=function(){var r=baseRender.apply(this,arguments);try{update()}catch(e){console.error(e)}return r};
  }
  // «Categorías» y «Marcas» del menú llevan al catálogo con el filtro abierto
  var baseNav=window.navigateStoreTo;
  if(typeof baseNav==='function'){
    window.navigateStoreTo=navigateStoreTo=function(target){var r=baseNav.apply(this,arguments);if(target==='shop')setOpen(true);return r};
  }

  setup();
  if(!panel)document.addEventListener('DOMContentLoaded',setup);
})();
