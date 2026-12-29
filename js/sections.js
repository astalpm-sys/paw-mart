/* Paw Mart: dos secciones en la tienda.
   «Productos para mascotas» (siempre al entrar) e «Insumos veterinarios»
   (productos con categoría «Insumos clínicos»). Cada sección tiene su propio
   catálogo, filtros y banner «Oferta destacada». La búsqueda busca en la
   sección abierta y avisa si hay resultados en la otra.
   No cambia la base de datos ni el carrito: solo qué se muestra.
   Se carga al final, después de market.js, product-detail.js y filters-panel.js. */
(function(){
  'use strict';
  var CLINICAL='Insumos clínicos';
  var section='general';           // nunca se guarda: al entrar siempre parte en mascotas
  var generalTypeOptions=null;     // opciones de «Categoría» de la sección mascotas
  function $(id){return document.getElementById(id)}
  function esc(v){return typeof profileEscape==='function'?profileEscape(v==null?'':String(v)):String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function norm(v){return typeof normalizeSearch==='function'?normalizeSearch(v):String(v||'').toLowerCase()}
  function isClinical(p){return !!p&&!p.isClub&&norm(p.type)===norm(CLINICAL)}

  /* Tipos de insumo (se deducen del nombre; lo que no calza queda en «Otros insumos»). */
  var SUPPLY_GROUPS=[
    ['Suturas',/sutura|catgut|nylon|poliglecaprona|poliglactina|vicryl|seda quirurgica/],
    ['Vías, catéteres y sondas',/branula|cateter|alargador|llave de tres|sonda|jeringa|aguja|equipo de fleboclisis|venoclisis/],
    ['Anestesia y vía aérea',/endotraqueal|traqueostom|laringoscop|mascarilla|circuito|anestesi/],
    ['Curación y heridas',/prontosan|gasa|aposito|venda|curacion|herida|antisept|clorhexidina|povidona/],
    ['Cirugía',/pano de campo|campo quirurgico|bisturi|guante|gorro|mascarilla quirurgica|instrumental|delantal/],
    ['Muestras y diagnóstico',/frasco|muestra|glucometro|glucosa|caresens|tira reactiva|test|tubo de ensayo|tubo tapa/],
    ['Cuidado postoperatorio',/collar isabelino|isabelino|body postoperatorio/]
  ];
  var OTHER='Otros insumos';
  /* Web en navegador (29-12-2026, categorías de Ángelo): Medicamentos, Instrumental quirúrgico,
     Curación y manejo de heridas, Insumos clínicos, Laboratorio. Se deducen del nombre; lo que no
     calza queda en «Insumos clínicos». La app instalada (html.pmApp) sigue con los tipos de antes. */
  var VET_ORDER=['Medicamentos','Instrumental quirúrgico','Curación y manejo de heridas','Insumos clínicos','Laboratorio'];
  var VET_MATCH=[
    ['Laboratorio',/frasco|muestra|glucometro|glucosa|caresens|tira reactiva|tubo de ensayo|tubo tapa|hematocrito|portaobjeto|reactivo|lanceta|laboratorio/],
    ['Instrumental quirúrgico',/sutura|catgut|nylon|poliglecaprona|poliglactina|vicryl|seda quirurgica|pano de campo|campo quirurgico|bisturi|pinza|tijera|porta ?agujas|separador|instrumental|delantal quirurgico/],
    ['Curación y manejo de heridas',/prontosan|gasa|aposito|venda|curacion|herida|antisept|clorhexidina|povidona|isabelino|body postoperatorio|cicatriz/],
    ['Insumos clínicos',/branula|cateter|alargador|llave de tres|sonda|jeringa|aguja|fleboclisis|venoclisis|endotraqueal|traqueostom|laringoscop|mascarilla|circuito|guante/],
    ['Medicamentos',/medicament|antibiot|antiinflamator|analges|inyectable|comprimido|tableta|capsula|jarabe|suspension oral|vacuna|antiparasit|desparasit/]
  ];
  var WEB=!document.documentElement.classList.contains('pmApp');
  function vetGroup(p){
    var n=norm((p.name||'')+' '+(p.activeIngredient||''));
    for(var i=0;i<VET_MATCH.length;i++)if(VET_MATCH[i][1].test(n))return VET_MATCH[i][0];
    if(p.activeIngredient)return 'Medicamentos';
    return 'Insumos clínicos';
  }
  function supplyGroup(p){
    if(WEB)return vetGroup(p);
    var n=norm((p.name||'')+' '+(p.activeIngredient||''));
    for(var i=0;i<SUPPLY_GROUPS.length;i++)if(SUPPLY_GROUPS[i][1].test(n))return SUPPLY_GROUPS[i][0];
    return OTHER;
  }
  /* Productos de insumos que también se muestran en mascotas (web): el collar isabelino va
     además en «Juguetes y accesorios» (29-12-2026, pedido de Ángelo). Mismo producto, stock y ficha. */
  function petExtraType(p){return WEB&&isClinical(p)&&/isabelino/.test(norm(p.name))?'Juguetes y accesorios':''}
  window.pmPetExtraType=petExtraType;
  window.pmIsClinical=isClinical;
  window.pmVetGroup=vetGroup;
  window.pmVetOrder=VET_ORDER.slice();

  /* ---------- lo que usa market.js al filtrar ---------- */
  window.pmInSection=function(p){return section==='clinical'?isClinical(p):(!isClinical(p)||!!petExtraType(p))};
  window.pmTypeMatch=function(p,t){
    if(!t)return true;
    if(section==='clinical')return supplyGroup(p)===t;
    return p.type===t||petExtraType(p)===t;
  };
  window.pmSection=function(){return section};

  /* ---------- estilos ---------- */
  var css=document.createElement('style');
  css.textContent=
    '.pmSwitch,#shop,#filterSummary{scroll-margin-top:118px}'+
    '.pmSwitch{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:14px 4% 0;padding:6px;background:#fff;border:1px solid #E2E8F0;border-radius:18px}'+
    '.pmSwitch button{display:flex;align-items:center;gap:12px;min-height:60px;padding:10px 16px;border:0;border-radius:13px;background:transparent;color:#0F172A;cursor:pointer;text-align:left;font:inherit}'+
    '.pmSwitch button:hover{background:#F1F5F9}'+
    '.pmSwitch button:focus-visible{outline:3px solid #B45309;outline-offset:2px}'+
    '.pmSwitch .pmSwIcon{font-size:26px;line-height:1;flex:0 0 auto}'+
    '.pmSwitch .pmSwText{display:flex;flex-direction:column;gap:2px;min-width:0}'+
    '.pmSwitch b{font-size:16px;font-weight:800;line-height:1.2}'+
    '.pmSwitch small{font-size:12.5px;color:#475569;line-height:1.3}'+
    '.pmSwitch button[aria-pressed="true"]{background:var(--pmGr-0f766e,#0F766E);color:#fff}'+
    '.pmSwitch button[aria-pressed="true"] small{color:var(--pmGr-d1fae5,#D1FAE5)}'+
    '.pmSwitch button.pmSwClinical[aria-pressed="true"]{background:#1E3A8A}'+
    '.pmSwitch button.pmSwClinical[aria-pressed="true"] small{color:#DBEAFE}'+
    '.pmClinicalIntro{display:none;margin:12px 4% 0;padding:12px 16px;border-radius:14px;background:#EFF6FF;border:1px solid #BFDBFE;color:#1E3A8A;font-size:14px;line-height:1.45}'+
    '.pmClinicalIntro b{font-weight:800}'+
    'body.pmClinical .pmClinicalIntro{display:block}'+
    // en insumos no se muestran la portada de mascotas, las tarjetas por especie ni el club
    'body.pmClinical .heroA,body.pmClinical #cats>h2,body.pmClinical #cats>.categories,body.pmClinical #pawPoints{display:none!important}'+
    'body.pmClinical #cats{padding-top:4px!important}'+
    'body.pmClinical .categoryFilters label.pmStageLabel{display:none!important}'+
    // banner de insumos: azul, para que se note el cambio de sección
    'body.themeA .offerBanner.pmClinicalBanner{background:linear-gradient(110deg,#1E3A8A,#1D4ED8 60%,#BFDBFE)!important;box-shadow:0 8px 24px #1D4ED81f!important}'+
    'body.themeA .offerBanner.pmClinicalBanner .offerDiscount{color:#1E3A8A!important}'+
    'body.themeA .offerBanner.pmClinicalBanner #offerActionButton{color:#1E3A8A!important}'+
    'body.themeA .offerBanner.pmClinicalBanner .offerArrow{background:#1E3A8A99!important}'+
    // aviso dentro del catálogo
    '.pmShopSide{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;margin:6px 0 0;font-size:14px;color:#475569}'+
    '.pmShopSide button{padding:7px 12px;border-radius:10px;border:1px solid #CBD5E1;background:#fff;color:var(--pmGr-0f766e,#0F766E);font-weight:700;font-size:13.5px;cursor:pointer}'+
    'body.pmClinical .pmShopSide button{color:var(--pmGr-0f766e,#0F766E)}'+
    '.pmOtherHits{margin:8px 0 0;padding:10px 12px;border-radius:12px;background:#FFF7ED;border:1px solid #FED7AA;color:#7C2D12;font-size:14px;line-height:1.4;display:flex;flex-wrap:wrap;gap:8px;align-items:center}'+
    '.pmOtherHits[hidden]{display:none}'+
    '.pmOtherHits button{padding:7px 12px;border-radius:10px;border:0;background:#7C2D12;color:#fff;font-weight:700;font-size:13.5px;cursor:pointer}'+
    'body.pmClinical #shop h2{color:#1E3A8A!important}'+
    'body.pmClinical .product .price{color:#1D4ED8!important}'+
    'body.pmClinical .product .badge{background:#1E3A8A!important}'+
    '@media(max-width:600px){'+
      '.pmSwitch{margin:10px 3% 0;gap:4px;padding:4px;border-radius:16px}'+
      '.pmSwitch button{flex-direction:column;align-items:center;text-align:center;gap:4px;min-height:74px;padding:8px 6px}'+
      '.pmSwitch .pmSwText{align-items:center}'+
      '.pmSwitch .pmSwIcon{font-size:22px}'+
      '.pmSwitch b{font-size:14.5px}.pmSwitch small{font-size:11.5px}'+
      '.pmClinicalIntro{margin:10px 3% 0;font-size:13.5px;padding:10px 12px}'+
    '}';
  document.head.appendChild(css);

  /* ---------- interruptor arriba de la tienda ---------- */
  var sw=null,intro=null,shopSide=null,otherHits=null;
  function buildUi(){
    var store=$('store'),banner=$('offerBanner');
    if(!store||sw)return !!sw;
    sw=document.createElement('div');sw.className='pmSwitch';sw.setAttribute('role','group');sw.setAttribute('aria-label','Sección de la tienda');
    sw.innerHTML=
      '<button type="button" class="pmSwGeneral" aria-pressed="true" data-side="general"><span class="pmSwIcon" aria-hidden="true">🐾</span><span class="pmSwText"><b>Productos para mascotas</b><small>Alimentos, arena, premios</small></span></button>'+
      '<button type="button" class="pmSwClinical" aria-pressed="false" data-side="clinical"><span class="pmSwIcon" aria-hidden="true">🩺</span><span class="pmSwText"><b>Insumos veterinarios</b><small>Suturas, sondas, curación</small></span></button>';
    sw.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('button[data-side]');if(b)setSection(b.getAttribute('data-side'),{scroll:'switch'})});
    intro=document.createElement('p');intro.className='pmClinicalIntro';intro.setAttribute('role','note');
    intro.innerHTML='🩺 <b>Insumos veterinarios de uso clínico.</b> Pensados para médicos veterinarios, técnicos y clínicas. Úsalos según la indicación de un médico veterinario.';
    store.insertBefore(sw,banner||store.firstChild);
    store.insertBefore(intro,banner||sw.nextSibling);
    // dentro del catálogo: qué sección se está viendo y cómo cambiar
    var shop=$('shop');
    if(shop){
      shopSide=document.createElement('p');shopSide.className='pmShopSide';
      shop.appendChild(shopSide);
    }
    var head=document.querySelector('.pmResultsHead');
    if(head){
      otherHits=document.createElement('div');otherHits.className='pmOtherHits';otherHits.hidden=true;otherHits.setAttribute('aria-live','polite');
      head.insertAdjacentElement('afterend',otherHits);
      otherHits.addEventListener('click',function(e){if(e.target.closest&&e.target.closest('button'))setSection(section==='clinical'?'general':'clinical',{scroll:'results',keepSearch:true})});
    }
    if(shopSide)shopSide.addEventListener('click',function(e){if(e.target.closest&&e.target.closest('button'))setSection(section==='clinical'?'general':'clinical',{scroll:'shop'})});
    // menú de arriba: entrada «Insumos veterinarios»
    var links=document.querySelector('.nav .links');
    if(links&&!links.querySelector('.pmNavClinical')){
      var nb=document.createElement('button');nb.type='button';nb.className='pmNavClinical';
      links.appendChild(nb);
      nb.addEventListener('click',function(){setSection(section==='clinical'?'general':'clinical',{scroll:'switch'})});
    }
    var stage=$('lifeStage');if(stage&&stage.closest('label'))stage.closest('label').classList.add('pmStageLabel');
    paintUi();
    return true;
  }
  function paintUi(){
    var clin=section==='clinical';
    document.body.classList.toggle('pmClinical',clin);
    if(sw)Array.prototype.forEach.call(sw.querySelectorAll('button[data-side]'),function(b){b.setAttribute('aria-pressed',b.getAttribute('data-side')===section?'true':'false')});
    var nb=document.querySelector('.nav .links .pmNavClinical');
    if(nb)nb.textContent=clin?'🐾 Mascotas':'🩺 Insumos';
    var h=document.querySelector('#shop h2');if(h)h.textContent=clin?'Insumos veterinarios':'Ofertas destacadas';
    if(shopSide)shopSide.innerHTML=clin?
      '<span>Estás viendo <b>insumos veterinarios</b>.</span><button type="button">🐾 Ver productos para mascotas</button>':
      '<span>Estás viendo <b>productos para mascotas</b>.</span><button type="button">🩺 Ver insumos veterinarios</button>';
    var typeEl=$('productType');
    if(typeEl){var lab=typeEl.closest('label');if(lab){var tn=typeEl.previousSibling;if(tn&&tn.nodeType===3)tn.textContent=clin?'Tipo de insumo':'Categoría'}}
    var ip=document.querySelector('.categoryFilters .filterIntro p');
    if(ip){if(!ip.hasAttribute('data-pm-general'))ip.setAttribute('data-pm-general',ip.textContent);
      ip.textContent=clin?'Filtra por tipo de insumo, especie, marca, precio y vencimiento. Por ahora despachamos solo en Talca.':ip.getAttribute('data-pm-general')}
    var banner=$('offerBanner');
    if(banner){banner.classList.toggle('pmClinicalBanner',clin);banner.setAttribute('aria-label',clin?'Insumos veterinarios destacados':'Ofertas destacadas')}
  }

  /* «Categoría» cambia según la sección: en insumos muestra tipos de insumo. */
  function clinicalTypes(){
    var seen={},list=[];
    (products||[]).forEach(function(p){if(isClinical(p)){var g=supplyGroup(p);if(!seen[g]){seen[g]=1;list.push(g)}}});
    var order=WEB?VET_ORDER:SUPPLY_GROUPS.map(function(g){return g[0]}).concat([OTHER]);
    return list.sort(function(a,b){return order.indexOf(a)-order.indexOf(b)});
  }
  function syncTypeOptions(){
    var el=$('productType');if(!el)return;
    var first=el.options[0],isClinicalList=first&&first.getAttribute('data-pm')==='ins';
    if(!isClinicalList)generalTypeOptions=el.innerHTML;   // lo que puso la tienda (o market.js)
    if(section==='clinical'){
      var cur=isClinicalList?el.value:'',types=clinicalTypes();
      var html='<option value="" data-pm="ins">Todos los insumos</option>'+types.map(function(t){return '<option value="'+esc(t)+'">'+esc(t)+'</option>'}).join('');
      if(el.innerHTML!==html){el.innerHTML=html}
      el.value=types.indexOf(cur)>=0?cur:'';
    }else{
      if(isClinicalList&&generalTypeOptions!=null){el.innerHTML=generalTypeOptions;el.value=''}
      Array.prototype.forEach.call(el.options,function(o){if(norm(o.value)===norm(CLINICAL)){o.hidden=true;o.disabled=true}});
      if(norm(el.value)===norm(CLINICAL))el.value='';
    }
  }

  /* Banner «Oferta destacada»: solo productos de la sección abierta. */
  window.refreshOfferItems=refreshOfferItems=function(){
    var pool=(products||[]).filter(function(p){return window.pmInSection(p)});
    var items=pool.filter(function(p){return Number(p.stock)>0&&expiryDays(p.exp)>=0&&discountPercent(p)>0})
      .sort(function(a,b){return Number(!!b.sponsored)-Number(!!a.sponsored)||discountPercent(b)-discountPercent(a)}).slice(0,5);
    if(!items.length)items=pool.slice(0,1);
    if(section!=='clinical')items.push({isClub:true});
    offerItems=items;
    if(offerIndex>=offerItems.length)offerIndex=0;
    renderOfferBanner();
  };
  var baseRenderOffer=window.renderOfferBanner;
  window.renderOfferBanner=renderOfferBanner=function(){
    var r=baseRenderOffer.apply(this,arguments);
    try{
      var p=offerItems[offerIndex]||offerItems[0];
      if(section==='clinical'&&p&&!p.isClub){var eb=$('offerEyebrow');if(eb)eb.textContent=p.sponsored?'★ INSUMO PATROCINADO':'🩺 INSUMO VETERINARIO DESTACADO'}
      if(section==='clinical'&&!offerItems.length){var b=$('offerBanner');if(b)b.style.display='none'}
    }catch(e){console.error(e)}
    return r;
  };

  /* Búsqueda: avisa si hay resultados en la otra sección. */
  function updateOtherHits(){
    if(!otherHits)return;
    var s=$('search'),q=s?norm(s.value):'';
    if(!q){otherHits.hidden=true;return}
    var n=(products||[]).filter(function(p){
      if(window.pmInSection(p))return false;
      var hay=[p.name,p.brand,p.city,p.cat,p.species,p.type,p.stage,p.lot,p.activeIngredient,p.sellerName].map(norm).join(' ');
      return hay.indexOf(q)>=0;
    }).length;
    if(!n){otherHits.hidden=true;return}
    var other=section==='clinical'?'productos para mascotas':'insumos veterinarios';
    otherHits.innerHTML='<span>También hay <b>'+n+'</b> resultado'+(n>1?'s':'')+' para «'+esc(s.value.trim())+'» en '+other+'.</span><button type="button">Ver en '+other+'</button>';
    otherHits.hidden=false;
  }

  var baseRender=window.render;
  window.render=render=function(){
    syncTypeOptions();
    var r=baseRender.apply(this,arguments);
    try{updateOtherHits()}catch(e){console.error(e)}
    return r;
  };

  function setSection(next,opts){
    opts=opts||{};
    next=next==='clinical'?'clinical':'general';
    var changed=next!==section;
    section=next;
    if(changed){
      ['productType','lifeStage','brandFilter','category'].forEach(function(id){var el=$(id);if(el)el.value=''});
      var a=$('animalType');if(a&&a.value&&!(products||[]).some(function(p){return window.pmInSection(p)&&(p.speciesList||[]).indexOf(a.value)>=0}))a.value='';
      offerIndex=0;
    }
    paintUi();
    render();
    refreshOfferItems();
    if(typeof startOfferRotation==='function')startOfferRotation();
    if(opts.scroll==='switch'){
      // el interruptor está arriba: si ya se ve, no se mueve la página; si no, vuelve al inicio
      var rc=sw&&sw.getBoundingClientRect();
      if(rc&&(rc.top<0||rc.bottom>window.innerHeight))window.scrollTo({top:0,behavior:'smooth'});
      return;
    }
    var target=opts.scroll==='shop'?$('shop'):opts.scroll==='results'?($('filterSummary')||$('products')):null;
    if(target&&target.scrollIntoView)target.scrollIntoView({behavior:'smooth',block:'start'});
  }
  window.pmSetSection=setSection;

  // Las tarjetas por especie (Perros, Gatos…) son de la sección mascotas.
  var baseChoose=window.choose;
  if(typeof baseChoose==='function'){
    window.choose=choose=function(){if(section!=='general')setSection('general');return baseChoose.apply(this,arguments)};
  }

  function start(){if(buildUi()){paintUi();render();refreshOfferItems()}}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();
