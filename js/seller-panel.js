/* Paw Mart · Panel del vendedor ordenado.
   El vendedor ve primero un Resumen con números (ventas por atender,
   productos a la venta, etc.) y luego secciones que se despliegan:
   Mis ventas, Mercado Pago, Mis productos, Publicar producto y, al final, su cuenta.
   Nada de compras en su panel: si también compra con la misma cuenta,
   lo hace desde «Mis compras», un acceso aparte al final del menú.
   Solo reordena lo que ya existe (mismos ids y funciones). Se carga al final. */
(function(){
  'use strict';
  function $(id){return document.getElementById(id)}
  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function sess(){return typeof getSession==='function'?getSession():null}
  function client(){return typeof sb!=='undefined'&&sb?sb:null}
  function isSeller(){var s=sess();return !!(s&&s.role==='seller')}
  var dash=$('dashboard');if(!dash)return;
  var panel=dash.querySelector('.panel'),side=dash.querySelector('.side');if(!panel||!side)return;

  /* ---------- secciones que se despliegan ---------- */
  var FOLDS=[
    {k:'sales',t:'🧾 Mis ventas',d:'Pedidos con tus productos, códigos de retiro y lo que recibes.',open:function(){clickMenu('sellerSalesMenu')}},
    {k:'mp',t:'💰 Mercado Pago',d:'El pago de cada venta, la comisión y lo que recibes.',open:function(){if(window.pmShowMercadoPago)window.pmShowMercadoPago()}},
    {k:'products',t:'📦 Mis productos',d:'Tus publicaciones, su estado y stock.'},
    {k:'publish',t:'➕ Publicar un producto',d:'Envía un producto nuevo a revisión.'},
    {k:'sponsor',t:'⭐ Destacar un producto',d:'Pide un espacio en el banner principal.'},
    {k:'acct',group:'Tu cuenta de vendedor'},
    {k:'plan',t:'💳 Mi plan',d:'Tu plan, cobros y cómo pagar.',open:function(){clickMenu('sellerPlanMenu')}},
    {k:'verify',t:'✅ Verificación',d:'Tus datos y documentos del negocio.'},
    {k:'shipping',t:'🚚 Despacho',d:'Regiones y costo de despacho.'},
    {k:'reviews',t:'💬 Reseñas de tu tienda',d:'Lo que opinan tus compradores.',open:function(){clickMenu('pmSellerRevMenu')}},
    {k:'notices',t:'🔔 Mis avisos',d:'Avisos de Paw Mart sobre tu tienda.',open:function(){clickMenu('pmNotifMenu')}},
    {k:'data',t:'👤 Mis datos',d:'Datos de tu tienda y de contacto.',open:function(){var b=side.querySelector('button[onclick="showProfileData()"]');if(b)b.click()}},
    {k:'cases',t:'🛟 Casos de atención',d:'Solicitudes que enviaste al Centro de ayuda.'}
  ];
  /* Qué elemento existente va en cada sección */
  var MOVE={
    sales:['salesSection'],
    mp:['pmMpSection'],
    products:['sellerProductList'],
    publish:['pmPublishNote','sellerProductForm','sellerMessage'],
    sponsor:['sellerSponsorPanel'],
    plan:['pmPlanCard','planSection'],
    verify:['pmVerifyCard'],
    shipping:['pmShipping'],
    reviews:['pmSellerRevSection'],
    notices:['pmNotifSection'],
    data:['profileDataSection'],
    cases:['pmCasesBox']
  };
  var SKIP_SCROLL=0;
  function clickMenu(id){var b=$(id);if(b)b.click()}

  var home=null,COUNTS={};
  function build(){
    if(home)return home;
    /* La nota de revisión y los casos no tienen id: se los damos. */
    var note=document.querySelector('#sellerPanel .sellerApprovalNote');if(note&&!note.id)note.id='pmPublishNote';
    var cases=panel.querySelector('.profileCases');if(cases&&!cases.id)cases.id='pmCasesBox';
    home=document.createElement('div');home.id='pmSellerHome';
    home.innerHTML='<section class="pmSumBox" id="pmSellerSummary" aria-label="Resumen de tu tienda"><div class="pmSumHead"><h2>Resumen</h2><span class="pmSumWhen" id="pmSumWhen"></span></div>'+
      '<div class="pmSumAlerts" id="pmSumAlerts"></div><div class="pmSumGrid" id="pmSumGrid"></div></section>'+
      FOLDS.map(function(f){
        if(f.group)return '<p class="pmFoldGroup">'+esc(f.group)+'</p>';
        return '<details class="pmFold" id="pmFold-'+f.k+'" data-k="'+f.k+'"><summary><span class="pmFoldTitle"><b>'+esc(f.t)+'</b><small>'+esc(f.d)+'</small></span><span class="pmFoldBadges" id="pmBadges-'+f.k+'"></span><span class="pmFoldArrow" aria-hidden="true">⌄</span></summary><div class="pmFoldBody"></div></details>'}).join('');
    panel.insertBefore(home,panel.firstChild);
    FOLDS.forEach(function(f){
      if(f.group)return;var d=$('pmFold-'+f.k);
      d.addEventListener('toggle',function(){if(d.open&&f.open&&!d.getAttribute('data-loaded')){d.setAttribute('data-loaded','1');SKIP_SCROLL++;try{f.open()}finally{setTimeout(function(){SKIP_SCROLL=Math.max(0,SKIP_SCROLL-1)},2500)}}});
    });
    return home;
  }

  /* Lleva cada bloque a su sección. Se repite cuando otro módulo crea uno nuevo. */
  var arranging=false;
  function arrange(){
    if(!home||arranging)return;arranging=true;
    try{
      Object.keys(MOVE).forEach(function(k){
        var body=document.querySelector('#pmFold-'+k+' > .pmFoldBody');if(!body)return;
        MOVE[k].forEach(function(id){var el=$(id);if(el&&el.parentNode!==body)body.appendChild(el)});
      });
      var w=$('pmWarnings'),al=$('pmSumAlerts');if(w&&al&&w.parentNode!==al)al.appendChild(w);
    }finally{arranging=false}
  }
  var mo=new MutationObserver(function(){if(dash.classList.contains('pmSellerMode'))arrange()});
  mo.observe(panel,{childList:true,subtree:true});

  /* Mientras se abre una sección no saltamos de golpe: solo si la pidió el menú. */
  var baseScroll=Element.prototype.scrollIntoView;
  Element.prototype.scrollIntoView=function(){
    if(SKIP_SCROLL&&dash.classList.contains('pmSellerMode')&&panel.contains(this))return;
    return baseScroll.apply(this,arguments);
  };

  function openFold(k,scroll){
    var d=$('pmFold-'+k);if(!d)return;
    if(!d.open)d.open=true;
    if(scroll!==false)setTimeout(function(){baseScroll.call(d,{behavior:'smooth',block:'start'})},60);
  }
  window.pmOpenSellerSection=openFold;

  /* ---------- menú del vendedor ---------- */
  var nav=null;
  var NAV=[['summary','Resumen'],['sales','Mis ventas'],['mp','Mercado Pago'],['products','Mis productos'],['publish','Publicar producto'],['plan','Mi plan'],['reviews','Reseñas'],['notices','Mis avisos'],['data','Mis datos']];
  function buildNav(){
    if(nav)return nav;
    nav=document.createElement('div');nav.id='pmSellerNav';
    nav.innerHTML=NAV.map(function(n){return '<button type="button" data-go="'+n[0]+'">'+esc(n[1])+'<span class="pmNavBadge" id="pmNavBadge-'+n[0]+'"></span></button>'}).join('')+
      '<div class="pmBuyLink"><small>¿También compras con esta cuenta?</small><button type="button" id="pmGoBuying">🛒 Mis compras</button></div>';
    var title=side.querySelector('b');if(title)title.insertAdjacentElement('afterend',nav);else side.prepend(nav);
    nav.addEventListener('click',function(e){
      var b=e.target.closest('button');if(!b)return;
      if(b.id==='pmGoBuying'){setBuying(true);return}
      var k=b.getAttribute('data-go');
      if(k==='summary'){window.scrollTo({top:0,behavior:'smooth'});return}
      openFold(k);
    });
    var back=document.createElement('div');back.id='pmBuyingBar';
    back.innerHTML='<p><b>Mis compras</b> · Tu canasta, tus pedidos y tus favoritos como comprador.</p><button type="button" class="green" id="pmBackSelling">← Volver a mi panel de vendedor</button>';
    panel.insertBefore(back,panel.firstChild);
    $('pmBackSelling').addEventListener('click',function(){setBuying(false)});
    return nav;
  }
  function setBuying(on){
    dash.classList.toggle('pmSellerBuying',!!on);
    var t=$('dashTitle');if(t)t.textContent=on?'Mis compras':'Panel del vendedor';
    if(on){var o=$('ordersSection');if(o)o.style.display='none';}
    window.scrollTo({top:0,behavior:'smooth'});
  }

  /* ---------- números del resumen ---------- */
  function isExpired(p){return typeof expiryDays==='function'&&expiryDays(p.exp)<0}
  function productCounts(){
    var list=(typeof sellerProductsCache!=='undefined'&&sellerProductsCache)||[];
    var c={total:list.length,onSale:0,review:0,fix:0,out:0,expired:0,soon:0};
    list.forEach(function(p){
      var st=String(p.status||'');
      if(st==='Aprobado'){
        if(isExpired(p))c.expired++;else if(Number(p.stock)<1)c.out++;else{c.onSale++;if(typeof expiryDays==='function'&&expiryDays(p.exp)<=30)c.soon++}
      }else if(!st||/pendiente/i.test(st))c.review++;
      else c.fix++;
    });
    return c;
  }
  function saleCounts(rows){
    var c={todo:0,waiting:0,done:0,total:rows.length};
    rows.forEach(function(o){
      var st=o.status,sh=o.shipment;
      if(st==='pending')c.waiting++;
      else if(st==='paid'||st==='processing'){
        if(o.delivery_mode==='talca'){if(!o.picked_up_at)c.todo++;else c.done++}
        else if(!sh||sh.status==='pending'||sh.status==='preparing')c.todo++;else c.done++;
      }else c.done++;
    });
    return c;
  }
  async function loadSales(){
    var c=client();if(!c||!isSeller())return null;
    var r=await c.rpc('list_my_sales');if(r.error){console.error(r.error);return null}
    return saleCounts(Array.isArray(r.data)?r.data:[]);
  }
  async function loadPlan(){
    var c=client();if(!c||!isSeller())return null;
    var r=await c.rpc('get_my_plan');if(r.error)return null;return r.data||null;
  }
  function card(go,icon,label,value,sub,tone){
    return '<button type="button" class="pmSumCard'+(tone?' '+tone:'')+'" data-go="'+go+'"><span class="pmSumTop"><span>'+esc(label)+'</span><span class="pmSumIcon">'+icon+'</span></span><strong>'+esc(value)+'</strong><small>'+esc(sub)+'</small></button>';
  }
  function badge(n,tone,word){return n>0?'<span class="pmBadge '+(tone||'')+'">'+n+(word?' '+esc(word):'')+'</span>':''}
  function paint(){
    var grid=$('pmSumGrid');if(!grid)return;
    var s=COUNTS.sales,p=COUNTS.products||productCounts(),pl=COUNTS.plan;
    var planVal='—',planSub='Revisa tu plan',planTone='';
    if(pl){if(pl.current){planVal=Number(pl.current.days_left)+' días';planSub=String(pl.current.plan_name||'Plan')+' vigente'}else{planVal='Sin plan';planSub=pl.plan_required?'Tus productos no se muestran':'Activa un plan';planTone='warn'}
      if(Number(pl.pending_total)>0){planSub='Tienes un cobro por pagar';planTone='warn'}}
    grid.innerHTML=
      card('sales','🧾','Ventas por atender',s?s.todo:'…',s?(s.todo?'Pagadas, falta el retiro en tu tienda':'Nada pendiente por ahora'):'Cargando',s&&s.todo?'hot':'')+
      card('sales','⏳','Esperando pago',s?s.waiting:'…',s?'Pedidos que el comprador aún no paga':'Cargando')+
      card('products','📦','Productos a la venta',p.onSale,p.total?'De '+p.total+' producto'+(p.total===1?'':'s')+' en total':'Aún no publicas productos')+
      card('products','🕑','En revisión',p.review,'Paw Mart los revisa antes de mostrarlos')+
      card('products','⚠️','Por corregir',p.fix+p.out+p.expired,[p.fix?p.fix+' rechazado'+(p.fix>1?'s':''):'',p.out?p.out+' agotado'+(p.out>1?'s':''):'',p.expired?p.expired+' vencido'+(p.expired>1?'s':''):''].filter(Boolean).join(' · ')||'Todo en orden',(p.fix+p.out+p.expired)?'warn':'')+
      card('plan','💳','Mi plan',planVal,planSub,planTone);
    var when=$('pmSumWhen');if(when)when.textContent='Actualizado '+new Date().toLocaleTimeString('es-CL',{hour:'2-digit',minute:'2-digit'});
    function setB(id,html){var el=$(id);if(el)el.innerHTML=html}
    setB('pmBadges-sales',s?badge(s.todo,'hot','por atender')+badge(s.waiting,'','esperando pago'):'');
    setB('pmBadges-products',badge(p.onSale,'ok','a la venta')+badge(p.review,'','en revisión')+badge(p.fix+p.out+p.expired,'warn','por corregir'));
    setB('pmBadges-plan',pl&&pl.current?'<span class="pmBadge ok">'+Number(pl.current.days_left)+' días</span>':pl?'<span class="pmBadge warn">Sin plan</span>':'');
    setB('pmNavBadge-sales',s&&s.todo?String(s.todo):'');
    setB('pmNavBadge-products',p.fix+p.out+p.expired?String(p.fix+p.out+p.expired):'');
  }
  async function refresh(){
    if(!isSeller())return;
    COUNTS.products=productCounts();paint();
    var both=await Promise.all([loadSales(),loadPlan()]);
    COUNTS.sales=both[0]||{todo:0,waiting:0,done:0,total:0};COUNTS.plan=both[1];paint();
  }
  window.pmRefreshSellerSummary=refresh;

  /* ---------- modo vendedor ---------- */
  function apply(){
    var seller=isSeller()&&dash.classList.contains('show');
    dash.classList.toggle('pmSellerMode',isSeller());
    document.body.classList.toggle('pmSellerDash',seller&&!dash.classList.contains('pmSellerBuying'));
    if(!isSeller()){dash.classList.remove('pmSellerBuying');return}
    build();buildNav();arrange();
  }
  new MutationObserver(function(){var on=isSeller()&&dash.classList.contains('show')&&!dash.classList.contains('pmSellerBuying');document.body.classList.toggle('pmSellerDash',on)}).observe(dash,{attributes:true,attributeFilter:['class']});

  if(typeof openMyProfile==='function'){
    var baseOpen=openMyProfile;
    openMyProfile=function(){
      dash.classList.remove('pmSellerBuying');
      var out=baseOpen.apply(this,arguments);
      apply();
      if(isSeller()){
        var t=$('dashTitle');if(t)t.textContent='Panel del vendedor';
        /* Al volver a entrar, todo parte cerrado y se recarga al abrir. */
        dash.querySelectorAll('.pmFold').forEach(function(d){d.open=false;d.removeAttribute('data-loaded')});
        refresh();
      }
      return out;
    };
  }
  if(typeof renderSeller==='function'){
    var baseRender=renderSeller;
    renderSeller=function(){
      var out=baseRender.apply(this,arguments);
      Promise.resolve(out).then(function(){if(isSeller()&&home){COUNTS.products=productCounts();paint();arrange()}});
      return out;
    };
  }
  /* Editar un producto abre «Publicar un producto». */
  if(typeof editSellerProduct==='function'){
    var baseEdit=editSellerProduct;
    editSellerProduct=function(){var out=baseEdit.apply(this,arguments);if(isSeller())openFold('publish');return out};
  }
  /* Después de cambiar una venta, se actualiza el resumen. */
  if(typeof window.showMySales==='function'){
    var baseSales=window.showMySales;
    window.showMySales=function(){var out=baseSales.apply(this,arguments);if(isSeller()&&home){Promise.resolve(out).then(function(){loadSales().then(function(s){if(s){COUNTS.sales=s;paint()}})})}return out};
    try{showMySales=window.showMySales}catch(e){}
  }

  /* Clic en una tarjeta del resumen: abre su sección. */
  panel.addEventListener('click',function(e){var c=e.target.closest('.pmSumCard');if(c)openFold(c.getAttribute('data-go'))});

  /* ---------- estilos ---------- */
  var css=document.createElement('style');
  css.textContent=
    /* Partes de comprador y textos repetidos: fuera del panel del vendedor */
    '#dashboard.pmSellerMode:not(.pmSellerBuying) .profileCart,#dashboard.pmSellerMode:not(.pmSellerBuying) #buyerPanel,#dashboard.pmSellerMode:not(.pmSellerBuying) #ordersSection,#dashboard.pmSellerMode:not(.pmSellerBuying) #pmFavSection,'+
    '#dashboard.pmSellerMode .side>button,#dashboard.pmSellerMode #sellerPanel>h2,#dashboard.pmSellerMode #sellerPanel>h2+p,#dashboard.pmSellerMode #sellerPanel>h3,#dashboard.pmSellerMode #sellerPanel>#sellerProducts,'+
    '#dashboard.pmSellerMode .panel>h3,#dashboard.pmSellerMode .panel>#sellerProducts{display:none!important}'+
    '#dashboard.pmSellerMode .side>button[onclick="logout()"]{display:block!important}'+
    'body.pmSellerDash .cart{display:none!important}'+
    '#pmSellerNav,#pmSellerHome,#pmBuyingBar{display:none}'+
    '#dashboard.pmSellerMode #pmSellerNav,#dashboard.pmSellerMode #pmSellerHome{display:block}'+
    /* Modo «Mis compras» de un vendedor */
    '#dashboard.pmSellerBuying #pmSellerHome,#dashboard.pmSellerBuying #sellerPanel,#dashboard.pmSellerBuying #pmSellerNav button[data-go]{display:none!important}'+
    '#dashboard.pmSellerBuying #pmBuyingBar{display:flex}'+
    '#dashboard.pmSellerBuying .side>button[onclick="showMyOrders()"],#dashboard.pmSellerBuying #pmFavMenu{display:block!important}'+
    '#dashboard.pmSellerBuying .pmBuyLink{display:none}'+
    '#pmBuyingBar{align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:0 0 18px;padding:14px 16px;border-radius:14px;background:var(--pmGr-eef6f0,#eef6f0);border:1px solid var(--pmGr-d6e8db,#d6e8db)}#pmBuyingBar p{margin:0;color:#36493d}'+
    /* Menú */
    '#pmSellerNav button{display:flex;align-items:center;justify-content:space-between;width:100%;text-align:left;background:none;padding:11px 6px;color:var(--g);font-weight:700;border-radius:9px}#pmSellerNav button:hover{background:var(--pmGr-f1f6f2,#f1f6f2)}'+
    '.pmNavBadge:empty{display:none}.pmNavBadge{min-width:22px;height:22px;padding:0 7px;border-radius:11px;background:#f58220;color:#fff;font-size:12px;font-weight:800;display:inline-grid;place-items:center}'+
    '.pmBuyLink{margin:14px 0 6px;padding-top:12px;border-top:1px solid #e7ece8}.pmBuyLink small{display:block;color:var(--muted);font-size:12px;padding:0 6px}.pmBuyLink button{font-weight:600!important;color:#5b6b62!important;font-size:14px}'+
    /* Resumen */
    '.pmSumBox{margin:0 0 18px}.pmSumHead{display:flex;align-items:baseline;justify-content:space-between;gap:10px}.pmSumHead h2{margin:0 0 12px;color:var(--g)}.pmSumWhen{font-size:12px;color:var(--muted)}'+
    '.pmSumGrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}'+
    '.pmSumCard{display:block;text-align:left;background:#fff;border:1px solid #e2eae4;border-radius:14px;padding:15px;color:var(--ink);transition:border-color .15s,box-shadow .15s}.pmSumCard:hover,.pmSumCard:focus-visible{border-color:var(--pmGr-08734a,#08734a);box-shadow:0 4px 14px var(--pmGr-08734a22,#08734a22);outline:none}'+
    '.pmSumTop{display:flex;justify-content:space-between;align-items:center;color:#5b6b62;font-size:12px;font-weight:700}.pmSumIcon{width:32px;height:32px;border-radius:10px;background:var(--pmGr-edf5ef,#edf5ef);display:grid;place-items:center;font-size:16px}'+
    '.pmSumCard strong{display:block;font-size:28px;color:var(--g);margin-top:10px;line-height:1.1}.pmSumCard small{display:block;color:#5b6b62;font-size:12px;margin-top:4px;line-height:1.35}'+
    '.pmSumCard.hot{border-color:#f5b27a;background:#fff7ef}.pmSumCard.hot strong{color:#c25f0e}.pmSumCard.warn{border-color:#ead9b6;background:#fffaf0}.pmSumCard.warn strong{color:#8a5a12}'+
    '.pmSumAlerts:empty{display:none}.pmSumAlerts{margin-bottom:12px}'+
    /* Secciones desplegables */
    '.pmFoldGroup{margin:22px 0 8px;font-size:11px;letter-spacing:1.3px;font-weight:800;color:#6c7d73;text-transform:uppercase}'+
    '.pmFold{scroll-margin-top:150px;border:1px solid #e2eae4;border-radius:14px;background:#fff;margin:0 0 10px;overflow:hidden}.pmFold[open]{border-color:var(--pmGr-b9d6c3,#b9d6c3);box-shadow:0 3px 12px var(--pmGr-06452f10,#06452f10)}'+
    '.pmFold>summary{list-style:none;display:flex;align-items:center;gap:12px;padding:15px 16px;cursor:pointer}.pmFold>summary::-webkit-details-marker{display:none}.pmFold>summary:hover{background:var(--pmGr-f7faf7,#f7faf7)}'+
    '.pmFoldTitle{flex:1;min-width:0}.pmFoldTitle b{display:block;color:var(--g);font-size:16px}.pmFoldTitle small{display:block;color:#5b6b62;font-size:12px;margin-top:3px}'+
    '.pmFoldBadges{display:flex;flex-wrap:wrap;gap:6px;justify-content:flex-end}.pmFoldArrow{color:#5b6b62;font-size:18px;transition:transform .15s}.pmFold[open] .pmFoldArrow{transform:rotate(180deg)}'+
    '.pmBadge{font-size:11px;font-weight:800;padding:4px 9px;border-radius:20px;background:#eef3ef;color:#36493d;white-space:nowrap}.pmBadge.hot{background:#f58220;color:#fff}.pmBadge.ok{background:var(--pmGr-e3f1e7,#e3f1e7);color:var(--pmGr-1e6b3e,#1e6b3e)}.pmBadge.warn{background:#fff1d6;color:#80551b}'+
    '.pmFoldBody{padding:4px 16px 16px;border-top:1px solid #eef2ee}#dashboard .dashgrid>*{min-width:0}.pmFoldBody input,.pmFoldBody select,.pmFoldBody textarea{max-width:100%}'+
    '.pmFoldBody>*{display:block!important}.pmFoldBody>section>h2:first-child{display:none}.pmFoldBody>.profileData,.pmFoldBody>.profileCases,.pmFoldBody>.sponsorPanel{margin:8px 0 0;padding:0;border:0;background:none;box-shadow:none}'+
    '.pmFoldBody>.profileCases>h2{display:none}'+
    '#dashboard .profileCaseTop{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}#dashboard .profileCaseTop>span{font-size:12px;font-weight:800;padding:4px 10px;border-radius:20px;background:#eef3ef;color:#36493d}'+
    '@media(max-width:1000px){.pmSumGrid{grid-template-columns:repeat(2,minmax(0,1fr))}}'+
    '@media(max-width:820px){#dashboard.pmSellerMode .side{padding:12px}#dashboard.pmSellerMode .side>b{display:none}#pmSellerNav{display:flex!important;flex-wrap:wrap;gap:6px}#dashboard.pmSellerMode #pmSellerNav button[data-go]{width:auto;padding:8px 12px;background:var(--pmGr-eef4ef,#eef4ef);border-radius:20px;font-size:13px;gap:6px}'+
      '.pmBuyLink{width:100%;margin:6px 0 0;padding-top:8px}.pmBuyLink small{display:none}#dashboard.pmSellerMode .side>button[onclick="logout()"]{padding:8px 6px}}'+
    '@media(max-width:560px){.pmSumGrid{gap:8px}.pmSumCard{padding:12px}.pmSumCard strong{font-size:23px}.pmFold>summary{padding:13px 12px;flex-wrap:wrap}.pmFoldTitle small{display:none}.pmFoldBadges{order:3;width:100%;justify-content:flex-start}.pmFoldBody{padding:4px 12px 14px}}';
  document.head.appendChild(css);

  apply();
})();
