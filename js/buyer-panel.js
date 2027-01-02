/* Paw Mart · Panel del comprador ordenado.
   El comprador ve primero un Resumen con números (canasta, pedidos por pagar,
   pedidos en curso, reseñas por hacer, avisos y favoritos) y luego secciones que
   se despliegan. Solo reordena lo que ya existe (mismos ids y funciones) y usa los
   estilos de js/seller-panel.js. Se carga después de seller-panel.js. */
(function(){
  'use strict';
  function $(id){return document.getElementById(id)}
  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function sess(){return typeof getSession==='function'?getSession():null}
  function client(){return typeof sb!=='undefined'&&sb?sb:null}
  function isBuyer(){var s=sess();return !!(s&&s.role!=='seller')}
  var dash=$('dashboard');if(!dash)return;
  var panel=dash.querySelector('.panel'),side=dash.querySelector('.side');if(!panel||!side)return;

  var FOLDS=[
    {k:'cart',t:'🛒 Mi canasta',d:'Los productos que elegiste y aún no compras.'},
    {k:'orders',t:'📦 Mis pedidos',d:'Estado, pago, mensajes, reseñas y reclamos de cada pedido.',open:function(){if(typeof window.showMyOrders==='function')window.showMyOrders()}},
    {k:'favs',t:'♡ Mis favoritos',d:'Productos guardados. Te avisamos si bajan de precio.',open:function(){clickMenu('pmFavMenu')}},
    {k:'notices',t:'Mis avisos',d:'Avisos de Paw Mart sobre tus horas, pedidos y favoritos.',open:function(){clickMenu('pmNotifMenu')}},
    {k:'stock',t:'📣 Avisos de stock',d:'Productos agotados que nos pediste avisarte.',open:function(){if(typeof window.renderStockAlerts==='function')window.renderStockAlerts()}},
    {k:'acct',group:'Tu cuenta'},
    {k:'data',t:'👤 Mis datos',d:'Tus datos de contacto y despacho.',open:function(){var b=side.querySelector('button[onclick="showProfileData()"]');if(b)b.click()}},
    {k:'cases',t:'🛟 Casos de atención',d:'Solicitudes que enviaste al Centro de ayuda.'}
  ];
  var MOVE={
    cart:['pmCartBox'],
    orders:['ordersSection'],
    favs:['pmFavSection'],
    notices:['pmNotifSection'],
    stock:['pmStockAlerts'],
    data:['profileDataSection'],
    cases:['pmCasesBox']
  };
  /* Estos bloques son solo del comprador: si entra un vendedor, vuelven a su lugar. */
  var OWN=['pmCartBox','ordersSection','pmFavSection','pmStockAlerts'];
  var HOME_SPOT={};
  function clickMenu(id){var b=$(id);if(b)b.click()}

  var home=null,COUNTS={};
  function build(){
    if(home)return home;
    var cartBox=panel.querySelector('.profileCart');if(cartBox&&!cartBox.id)cartBox.id='pmCartBox';
    var cases=panel.querySelector('.profileCases');if(cases&&!cases.id)cases.id='pmCasesBox';
    home=document.createElement('div');home.id='pmBuyerHome';
    home.innerHTML='<section class="pmSumBox" aria-label="Resumen de tu cuenta"><div class="pmSumHead"><h2>Resumen</h2><span class="pmSumWhen" id="pmBSumWhen"></span></div>'+
      '<div class="pmSumGrid" id="pmBSumGrid"></div></section>'+
      FOLDS.map(function(f){
        if(f.group)return '<p class="pmFoldGroup">'+esc(f.group)+'</p>';
        return '<details class="pmFold" id="pmBFold-'+f.k+'" data-k="'+f.k+'"><summary><span class="pmFoldTitle"><b>'+esc(f.t)+'</b><small>'+esc(f.d)+'</small></span><span class="pmFoldBadges" id="pmBBadges-'+f.k+'"></span><span class="pmFoldArrow" aria-hidden="true">⌄</span></summary><div class="pmFoldBody"></div></details>'}).join('');
    panel.insertBefore(home,panel.firstChild);
    FOLDS.forEach(function(f){
      if(f.group)return;var d=$('pmBFold-'+f.k);
      d.addEventListener('toggle',function(){if(d.open&&f.open&&!d.getAttribute('data-loaded')){d.setAttribute('data-loaded','1');SKIP++;try{f.open()}finally{setTimeout(function(){SKIP=Math.max(0,SKIP-1)},2500)}}});
    });
    return home;
  }

  var arranging=false;
  function arrange(){
    if(!home||arranging)return;arranging=true;
    try{
      Object.keys(MOVE).forEach(function(k){
        var body=document.querySelector('#pmBFold-'+k+' > .pmFoldBody');if(!body)return;
        MOVE[k].forEach(function(id){
          var el=$(id);if(!el||el.parentNode===body)return;
          if(OWN.indexOf(id)>=0&&!HOME_SPOT[id]){var mark=document.createComment('pm:'+id);el.parentNode.insertBefore(mark,el);HOME_SPOT[id]=mark}
          body.appendChild(el);
        });
      });
    }finally{arranging=false}
  }
  function restore(){
    OWN.forEach(function(id){var el=$(id),mark=HOME_SPOT[id];if(el&&mark&&mark.parentNode&&el.previousSibling!==mark)mark.parentNode.insertBefore(el,mark.nextSibling)});
  }
  new MutationObserver(function(){if(dash.classList.contains('pmBuyerMode'))arrange()}).observe(panel,{childList:true,subtree:true});

  /* Al abrir una sección, sin saltos de página. */
  var SKIP=0,baseScroll=Element.prototype.scrollIntoView;
  Element.prototype.scrollIntoView=function(){
    if(SKIP&&dash.classList.contains('pmBuyerMode')&&panel.contains(this))return;
    return baseScroll.apply(this,arguments);
  };
  function openFold(k,scroll){
    if(k==='summary'){window.scrollTo({top:0,behavior:'smooth'});return}
    var d=$('pmBFold-'+k);if(!d)return;
    if(!d.open)d.open=true;
    if(scroll!==false)setTimeout(function(){baseScroll.call(d,{behavior:'smooth',block:'start'})},60);
  }
  window.pmOpenBuyerSection=openFold;

  /* ---------- menú del comprador ---------- */
  var nav=null;
  var NAV=[['summary','Resumen'],['cart','Mi canasta'],['orders','Mis pedidos'],['favs','Mis favoritos'],['notices','Mis avisos'],['data','Mis datos']];
  function buildNav(){
    if(nav)return nav;
    nav=document.createElement('div');nav.id='pmBuyerNav';
    nav.innerHTML=NAV.map(function(n){return '<button type="button" data-bgo="'+n[0]+'">'+esc(n[1])+'<span class="pmNavBadge" id="pmBNav-'+n[0]+'"></span></button>'}).join('');
    var title=side.querySelector('b');if(title)title.insertAdjacentElement('afterend',nav);else side.prepend(nav);
    nav.addEventListener('click',function(e){var b=e.target.closest('button[data-bgo]');if(b)openFold(b.getAttribute('data-bgo'))});
    return nav;
  }

  /* ---------- números ---------- */
  function cartCount(){try{return (typeof cart!=='undefined'&&Array.isArray(cart))?cart.reduce(function(v,p){return v+(Number(p.qty)||1)},0):0}catch(e){return 0}}
  async function load(){
    var c=client();if(!c||!isBuyer())return;
    function call(n,a){return c.rpc(n,a).then(function(r){return r&&!r.error?r.data:null},function(){return null})}
    var r=await Promise.all([call('list_my_orders'),call('list_my_reviewables'),call('list_my_notifications',{p_limit:1}),call('list_my_favorites'),call('list_my_stock_alerts'),call('list_my_claims'),call('list_my_support_cases')]);
    var o=Array.isArray(r[0])?r[0]:null;
    COUNTS.orders=o?{
      total:o.length,
      toPay:o.filter(function(x){return x.status==='pending'}).length,
      going:o.filter(function(x){return x.status==='paid'||x.status==='processing'||x.status==='dispatched'}).length,
      onRoute:o.filter(function(x){return x.status==='dispatched'}).length
    }:null;
    COUNTS.toReview=Array.isArray(r[1])?r[1].filter(function(x){return !x.review}).length:null;
    COUNTS.unread=r[2]?Number(r[2].unread)||0:null;
    COUNTS.favs=Array.isArray(r[3])?r[3].length:null;
    COUNTS.stock=Array.isArray(r[4])?{total:r[4].length,ready:r[4].filter(function(a){return a.in_stock}).length}:null;
    COUNTS.claims=Array.isArray(r[5])?r[5].filter(function(x){return x.active!=null?!!x.active:['open','escalated','seller_rejected'].indexOf(x.status)>=0}).length:null;
    COUNTS.cases=Array.isArray(r[6])?r[6].length:null;
    paint();
  }
  window.pmRefreshBuyerSummary=load;
  function card(go,icon,label,value,sub,tone){
    return '<button type="button" class="pmSumCard'+(tone?' '+tone:'')+'" data-bgo="'+go+'"><span class="pmSumTop"><span>'+esc(label)+'</span><span class="pmSumIcon">'+icon+'</span></span><strong>'+esc(value)+'</strong><small>'+esc(sub)+'</small></button>';
  }
  function badge(n,tone,word){return n>0?'<span class="pmBadge '+(tone||'')+'">'+n+(word?' '+esc(word):'')+'</span>':''}
  function v(x){return x==null?'…':x}
  function paint(){
    var grid=$('pmBSumGrid');if(!grid)return;
    var o=COUNTS.orders,cc=cartCount();
    grid.innerHTML=
      card('cart','🛒','Mi canasta',cc,cc?(cc===1?'1 producto por comprar':cc+' productos por comprar'):'Está vacía',cc?'hot':'')+
      card('orders','⏳','Pedidos por pagar',o?o.toPay:'…',o?(o.toPay?'Transfiere y sube tu comprobante':'Nada por pagar'):'Cargando',o&&o.toPay?'hot':'')+
      card('orders','🚚','Pedidos en curso',o?o.going:'…',o?(o.onRoute?o.onRoute+' en camino a tu casa':'Pagados, en preparación o en camino'):'Cargando')+
      card('orders','⭐','Por calificar',v(COUNTS.toReview),'Productos y tiendas que puedes reseñar',COUNTS.toReview?'warn':'')+
      card('notices',window.PMNotices?PMNotices.BELL:'🔔','Avisos sin leer',v(COUNTS.unread),'De tus horas, pedidos y favoritos',COUNTS.unread?'warn':'')+
      card('favs','♡','Favoritos',v(COUNTS.favs),'Productos guardados');
    var when=$('pmBSumWhen');if(when)when.textContent='Actualizado '+new Date().toLocaleTimeString('es-CL',{hour:'2-digit',minute:'2-digit'});
    function setB(id,html){var el=$(id);if(el)el.innerHTML=html}
    setB('pmBBadges-cart',badge(cc,'hot',cc===1?'producto':'productos'));
    setB('pmBBadges-orders',o?badge(o.toPay,'hot','por pagar')+badge(o.going,'ok','en curso')+badge(COUNTS.toReview,'','por calificar')+badge(COUNTS.claims,'warn',COUNTS.claims===1?'reclamo abierto':'reclamos abiertos'):'');
    setB('pmBBadges-favs',badge(COUNTS.favs,'',COUNTS.favs===1?'guardado':'guardados'));
    setB('pmBBadges-notices',badge(COUNTS.unread,'hot','sin leer'));
    setB('pmBBadges-stock',COUNTS.stock?badge(COUNTS.stock.ready,'ok','con stock')+badge(COUNTS.stock.total-COUNTS.stock.ready,'','esperando'):'');
    setB('pmBBadges-cases',badge(COUNTS.cases,'',COUNTS.cases===1?'caso':'casos'));
    setB('pmBNav-cart',cc?String(cc):'');
    setB('pmBNav-orders',o&&o.toPay?String(o.toPay):'');
    setB('pmBNav-notices',COUNTS.unread?String(COUNTS.unread):'');
  }

  /* ---------- modo comprador ---------- */
  function apply(){
    var on=isBuyer();
    dash.classList.toggle('pmBuyerMode',on);
    if(!on){restore();return}
    build();buildNav();arrange();
  }
  if(typeof openMyProfile==='function'){
    var baseOpen=openMyProfile;
    openMyProfile=function(){
      var out=baseOpen.apply(this,arguments);
      apply();
      if(isBuyer()){
        dash.querySelectorAll('#pmBuyerHome .pmFold').forEach(function(d){d.open=false;d.removeAttribute('data-loaded')});
        COUNTS={};paint();load();
      }
      return out;
    };
  }
  /* Al cambiar la canasta, el número se actualiza. */
  if(typeof updateCart==='function'){
    var baseCart=updateCart;
    updateCart=function(){var out=baseCart.apply(this,arguments);if(home&&dash.classList.contains('pmBuyerMode'))paint();return out};
  }
  /* Si se abre una sección desde otro lugar (por ejemplo, «Mis pedidos» desde un aviso), se despliega. */
  ['showMyOrders','showProfileData'].forEach(function(fn){
    var base=window[fn];if(typeof base!=='function')return;
    var k=fn==='showMyOrders'?'orders':'data';
    window[fn]=function(){
      if(dash.classList.contains('pmBuyerMode')){var d=$('pmBFold-'+k);if(d&&!d.open){d.setAttribute('data-loaded','1');d.open=true}}
      return base.apply(this,arguments);
    };
    try{if(fn==='showMyOrders')showMyOrders=window[fn];else showProfileData=window[fn]}catch(e){}
  });
  panel.addEventListener('click',function(e){var c=e.target.closest('.pmSumCard[data-bgo]');if(c)openFold(c.getAttribute('data-bgo'))});

  var css=document.createElement('style');
  css.textContent=
    '#pmBuyerNav,#pmBuyerHome{display:none}'+
    '#dashboard.pmBuyerMode #pmBuyerNav,#dashboard.pmBuyerMode #pmBuyerHome{display:block}'+
    '#dashboard.pmBuyerMode .side>button,#dashboard.pmBuyerMode #buyerPanel>h2,#dashboard.pmBuyerMode #buyerPanel>p{display:none!important}'+
    '#dashboard.pmBuyerMode .side>button[onclick="logout()"]{display:block!important}'+
    '#dashboard.pmBuyerMode .pmFoldBody>.profileCart{margin:8px 0 0;padding:0;border:0;background:none;box-shadow:none}#dashboard.pmBuyerMode .pmFoldBody>.profileCart>h2,#dashboard.pmBuyerMode .pmFoldBody>.profileCart>p:first-of-type{display:none}'+
    '#dashboard.pmBuyerMode .pmFoldBody>#pmStockAlerts>h3{display:none}#dashboard.pmBuyerMode .pmFoldBody>#pmStockAlerts:empty::before{content:"No tienes avisos de stock. En un producto agotado, toca «Avísame cuando vuelva».";display:block;color:#5b6b62;padding:8px 0}'+
    '#pmBuyerNav button{display:flex;align-items:center;justify-content:space-between;width:100%;text-align:left;background:none;padding:11px 6px;color:var(--g);font-weight:700;border-radius:9px}#pmBuyerNav button:hover{background:var(--pmGr-f1f6f2,#f1f6f2)}'+
    '@media(max-width:820px){#dashboard.pmBuyerMode .side{padding:12px}#dashboard.pmBuyerMode .side>b{display:none}#dashboard.pmBuyerMode #pmBuyerNav{display:flex;flex-wrap:wrap;gap:6px}#pmBuyerNav button{width:auto;padding:8px 12px;background:var(--pmGr-eef4ef,#eef4ef);border-radius:20px;font-size:13px;gap:6px}#dashboard.pmBuyerMode .side>button[onclick="logout()"]{padding:8px 6px}}';
  document.head.appendChild(css);

  apply();
})();
