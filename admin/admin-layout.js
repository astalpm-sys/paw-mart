/* Paw Mart admin: orden del panel.
   El menú lateral queda en pocos grupos (Resumen, Vendedores, Compradores, Dinero,
   Tienda y ajustes) y cada grupo muestra sus subpestañas arriba de la página, con
   números de pendientes. Agrega la subpestaña «Mensajes» (pedidos con mensajes del
   comprador) y un resumen general con tarjetas por grupo. No cambia la base de datos:
   solo lee con las mismas funciones que ya usa el panel. Se carga al final. */
(function(){
  'use strict';
  if(typeof render!=='function')return;
  function e(v){return typeof esc==='function'?esc(v):String(v==null?'':v)}
  function m(v){return typeof money==='function'?money(v):String(v)}

  titles.messages='Mensajes de compradores';
  descriptions.messages='Pedidos en que el comprador escribió. Los que tienen mensajes sin leer van primero; responde dentro de cada pedido.';
  descriptions.overview='Lo que está pendiente, ordenado por vendedores, compradores y dinero. Toca una tarjeta para ir a esa sección.';

  var GROUPS=[
    {id:'home',label:'Resumen',ico:'▦',tabs:[['overview','Resumen general']]},
    {id:'sellers',label:'Vendedores',ico:'♙',tabs:[['sellerRequests','Solicitudes'],['productReview','Productos por aprobar'],['sellers','Vendedores y verificación'],['promotions','Destacados']]},
    {id:'buyers',label:'Compradores',ico:'♧',tabs:[['buyers','Cuentas y estadísticas'],['orders','Pedidos'],['route','Ruta de reparto'],['messages','Mensajes'],['claims','Reclamos'],['prescriptions','Recetas'],['reviews','Reseñas'],['support','Soporte',1],['points','Paw Points',1]]},
    {id:'money',label:'Dinero',ico:'$',tabs:[['revenue','Cobros e ingresos'],['pricing','Tarifas y planes'],['payment','Datos para transferencia']]},
    {id:'store',label:'Tienda y ajustes',ico:'⚙',tabs:[['categories','Categorías'],['admins','Administradores',1],['audit','Auditoría',1],['settings','Configuración',1]]}
  ];
  if(window.PMVet&&window.PMVet.on)GROUPS.splice(2,0,{id:'vets',label:'Clínicas y Veterinarios',ico:'✚',tabs:[['vets','Veterinarios'],['clinics','Clínicas']]});
  var PAGE_GROUP={};GROUPS.forEach(function(g){g.tabs.forEach(function(t){PAGE_GROUP[t[0]]=g})});
  var LAST={};

  /* ---------- Contadores (solo lectura) ---------- */
  var C={},CBUSY=false,CAT=0;
  function n(v){return typeof v==='number'&&v>0?v:0}
  function tabCount(k){
    if(k==='sellerRequests')return PENDING?PENDING.seller_applications.length:0;
    if(k==='productReview')return PENDING?PENDING.products.length:0;
    if(k==='sellers')return n(C.verifs);
    if(k==='vets'||k==='clinics')return window.pmVetsPending?window.pmVetsPending(k):0;
    if(k==='orders')return n(C.ordersOpen);
    if(k==='messages')return n(C.unread);
    if(k==='claims')return n(C.claims);
    if(k==='prescriptions')return n(C.rx);
    if(k==='revenue')return n(C.charges);
    if(k==='categories')return n(C.catSuggested);
    return 0;
  }
  function groupCount(g){return g.tabs.reduce(function(s,t){return s+tabCount(t[0])},0)}
  async function loadCounts(force){
    if(!SB||!ADMIN||CBUSY)return;
    if(!force&&Date.now()-CAT<20000)return;
    CBUSY=true;CAT=Date.now();
    function call(name,args){return SB.rpc(name,args).then(function(r){return r&&!r.error?r.data:null},function(){return null})}
    var res=await Promise.all([
      call('admin_list_orders',{p_status:null}),
      call('admin_list_sellers'),
      call('admin_list_prescriptions',{p_status:'pending'}),
      call('admin_list_claims',{p_filter:'escalated'}),
      call('admin_revenue_summary'),
      call('admin_list_categories'),
      call('admin_activity_summary')
    ]);
    CBUSY=false;C.loaded=true;
    var o=res[0],s=res[1],rx=res[2],cl=res[3],sum=res[4],cat=res[5],acc=res[6];
    if(acc)C.acc=acc;
    if(Array.isArray(o)){
      C.ordersAll=o;
      C.ordersPending=o.filter(function(x){return x.status==='pending'}).length;
      C.ordersWithReceipt=o.filter(function(x){return x.status==='pending'&&(x.receipt_paths||[]).length}).length;
      C.ordersToHandle=o.filter(function(x){return x.status==='paid'||x.status==='processing'}).length;
      C.ordersOnRoute=o.filter(function(x){return x.status==='dispatched'}).length;
      C.ordersOpen=C.ordersPending+C.ordersToHandle+C.ordersOnRoute;
      C.unread=o.reduce(function(a,x){return a+(Number(x.messages_unread)||0)},0);
      C.withMsgs=o.filter(function(x){return Number(x.messages_count)>0}).length;
    }
    if(Array.isArray(s)){
      C.verifs=s.filter(function(v){return v.status==='submitted'}).length;
      C.sellersActive=s.filter(function(v){return v.seller_status==='active'}).length;
    }
    if(Array.isArray(rx))C.rx=rx.length;
    if(Array.isArray(cl))C.claims=cl.length;
    if(sum){C.charges=Number(sum.pending_count)||0;C.chargesTotal=sum.pending_total||0;C.paidMonth=sum.paid_month}
    if(Array.isArray(cat))C.catSuggested=cat.filter(function(c){return c.status==='pending'}).length;
    paintBadges();
    if(CURRENT==='overview'||CURRENT==='messages')render(CURRENT);else paintTabs(CURRENT);
  }
  window.pmRefreshAdminCounts=function(){return loadCounts(true)};

  /* ---------- Menú lateral por grupos ---------- */
  var side=document.querySelector('.sidebar');
  var old=document.createElement('div');old.id='pmOldNav';old.hidden=true;
  var nav=document.createElement('nav');nav.id='pmGroupNav';nav.setAttribute('aria-label','Secciones del panel');
  var brand=side.querySelector('.sideBrand');
  brand.insertAdjacentElement('afterend',nav);
  side.querySelectorAll('.navLabel').forEach(function(x){x.remove()});
  side.querySelectorAll('.navBtn[data-page]').forEach(function(b){old.appendChild(b)});
  side.appendChild(old);
  GROUPS.forEach(function(g){
    var b=document.createElement('button');b.type='button';b.className='navBtn pmGroupBtn';b.dataset.group=g.id;
    b.innerHTML='<span class="ico">'+g.ico+'</span><span class="navText">'+g.label+'</span><span class="pmNb" hidden></span>';
    b.title=g.label;
    b.addEventListener('click',function(){go(LAST[g.id]||firstTab(g))});
    nav.appendChild(b);
  });
  function firstTab(g){
    // Compradores abre siempre en «Cuentas y estadísticas».
    if(g.id==='buyers')return 'buyers';
    // Abre la primera subpestaña con pendientes; si no hay, la primera.
    for(var i=0;i<g.tabs.length;i++)if(tabCount(g.tabs[i][0]))return g.tabs[i][0];
    return g.tabs[0][0];
  }
  function go(key){
    var b=old.querySelector('.navBtn[data-page="'+key+'"]');
    if(b)b.click();else render(key);
    if(key==='orders'||key==='messages')loadCounts(true);
    var c=document.getElementById('pageContent');if(c&&window.scrollY>80)window.scrollTo(0,0);
  }
  window.pmAdminGo=go;

  window.pmPaintBadges=function(){paintBadges()};
  function paintBadges(){
    GROUPS.forEach(function(g){
      var b=nav.querySelector('[data-group="'+g.id+'"]');if(!b)return;
      var c=groupCount(g),nb=b.querySelector('.pmNb');
      nb.hidden=!c;nb.textContent=c>99?'99+':String(c);
      b.title=g.label+(c?' · '+c+' pendiente'+(c>1?'s':''):'');
    });
  }
  function paintTabs(key){
    var g=PAGE_GROUP[key];
    nav.querySelectorAll('.pmGroupBtn').forEach(function(b){b.classList.toggle('active',!!g&&b.dataset.group===g.id)});
    paintBadges();
    var c=document.getElementById('pageContent');if(!c)return;
    var bar=c.querySelector('.pmTabs');if(bar)bar.remove();
    if(!g||g.tabs.length<2)return;
    LAST[g.id]=key;
    var html='<div class="pmTabsHead">'+e(g.label)+'</div><div class="pmTabRow" role="tablist">'+g.tabs.map(function(t){
      var k=t[0],cnt=tabCount(k);
      return '<button type="button" role="tab" class="pmTab'+(k===key?' on':'')+(t[2]?' soon':'')+'" data-pmtab="'+k+'" aria-selected="'+(k===key)+'"'+(t[2]?' title="Este módulo aún no está conectado"':'')+'>'+e(t[1])+(cnt?'<span class="pmTc">'+cnt+'</span>':'')+'</button>';
    }).join('')+'</div>';
    bar=document.createElement('div');bar.className='pmTabs';bar.innerHTML=html;
    c.insertBefore(bar,c.firstChild);
    var on=bar.querySelector('.pmTab.on');if(on&&on.scrollIntoView&&bar.querySelector('.pmTabRow').scrollWidth>bar.clientWidth)try{on.scrollIntoView({block:'nearest',inline:'center'})}catch(x){}
  }
  document.addEventListener('click',function(ev){
    var t=ev.target.closest&&ev.target.closest('[data-pmtab]');
    if(t){ev.preventDefault();go(t.dataset.pmtab);return}
  });
  // Las tarjetas del resumen abren su sección cargando sus datos (como el menú).
  document.getElementById('pageContent').addEventListener('click',function(ev){
    var t=ev.target.closest('[data-go]');if(!t)return;
    ev.stopImmediatePropagation();ev.preventDefault();go(t.dataset.go);
  },true);
  document.getElementById('pageContent').addEventListener('keydown',function(ev){
    var t=ev.target.closest('[data-go]');if(!t||(ev.key!=='Enter'&&ev.key!==' '))return;
    ev.stopImmediatePropagation();ev.preventDefault();go(t.dataset.go);
  },true);

  /* ---------- Resumen general ---------- */
  function card(icon,label,value,sub,goKey,hot){
    return '<div class="stat statLink pmStat'+(hot?' hot':'')+'" data-go="'+goKey+'" role="button" tabindex="0" title="Abrir '+e(label.toLowerCase())+'"><div class="statTop"><span>'+e(label)+'</span><span class="statIcon">'+icon+'</span></div><strong>'+value+'</strong><small>'+sub+'</small></div>';
  }
  function v(x){return x==null?'…':x}
  overview=function(){
    var apps=PENDING?PENDING.seller_applications.length:null,prods=PENDING?PENDING.products.length:null;
    var sec=function(title,cards){return '<section class="pmSumSec"><h2>'+title+'</h2><div class="stats pmStats">'+cards.join('')+'</div></section>'};
    var total=['sellers','buyers','money','store'].reduce(function(s,id){var g=GROUPS.filter(function(x){return x.id===id})[0];return s+groupCount(g)},0);
    var head=PENDING&&C.loaded?'<div class="pmSumTop">'+(total?'Tienes <b>'+total+'</b> '+(total===1?'cosa pendiente':'cosas pendientes')+'. Las tarjetas en amarillo esperan algo de ti.':'No hay nada pendiente por ahora.')+'</div>':'';
    return head+
      sec('Vendedores',[
        card('♙','Solicitudes por revisar',v(apps),'Vendedores nuevos · Ver →','sellerRequests',apps>0),
        card('▣','Productos por aprobar',v(prods),'Nuevos y cambios (fotos, datos) · Ver →','productReview',prods>0),
        card('✓','Verificaciones por revisar',v(C.verifs),'RUT y documentos · Ver →','sellers',C.verifs>0),
        card('⌂','Vendedores activos',v(C.sellersActive),'Tiendas habilitadas · Ver →','sellers',false)
      ])+
      (function(){var a=C.acc;if(!a&&!C.loaded)a={};if(!a)return '';var dd=function(s){s=Math.round(Number(s)||0);if(s<60)return s?s+' s':'0 min';var mm=Math.round(s/60);return mm<60?mm+' min':Math.floor(mm/60)+' h'+(mm%60?' '+(mm%60)+' min':'')};var nv=function(x){return x==null?'…':x};
        return sec('Cuentas',[
          card('👥','Cuentas inscritas',nv(a.accounts),(a.accounts==null?'Compradores y vendedores':(a.buyers||0)+' compradores · '+(a.sellers||0)+' vendedores')+' · Ver →','buyers',false),
          card('✚','Nuevas esta semana',nv(a.new_7d),'Últimos 7 días · Ver →','buyers',false),
          card('✉','Sin confirmar correo',nv(a.unconfirmed),'Aún no pueden iniciar sesión · Ver →','buyers',(a.unconfirmed||0)>0),
          card('●','Activas (7 días)',nv(a.active_7d),(a.active_today==null?'Usaron la tienda':a.active_today+' hoy')+' · Ver →','buyers',false),
          card('◷','Tiempo de uso (7 días)',a.seconds_7d==null?'…':dd(a.seconds_7d),(a.sessions_7d==null?'En la tienda':a.sessions_7d+' visitas')+' · Ver →','buyers',false)
        ])})()+
      sec('Compradores',[
        card('⏳','Pedidos esperando pago',v(C.ordersPending),(C.ordersWithReceipt?C.ordersWithReceipt+' con comprobante subido':'Confirma cuando recibas la transferencia')+' · Ver →','orders',C.ordersPending>0),
        card('🛍','Pedidos por atender',v(C.ordersToHandle),'Pagados: retirar y entregar · Ver →','orders',C.ordersToHandle>0),
        card('🚚','En reparto',v(C.ordersOnRoute),'Falta el código del comprador · Ver →','orders',C.ordersOnRoute>0),
        card('✉','Mensajes sin leer',v(C.unread),'De compradores en sus pedidos · Ver →','messages',C.unread>0),
        card('⚖','Reclamos para decidir',v(C.claims),'Esperan tu decisión · Ver →','claims',C.claims>0),
        card('℞','Recetas por validar',v(C.rx),'Pedidos con receta · Ver →','prescriptions',C.rx>0)
      ])+
      sec('Dinero',[
        card('$','Cobros pendientes',v(C.charges),(C.chargesTotal?m(C.chargesTotal)+' por cobrar':'A vendedores')+' · Ver →','revenue',C.charges>0),
        card('✓','Cobrado este mes',C.paidMonth==null?'…':m(C.paidMonth),'Marcado como pagado · Ver →','revenue',false)
      ])+
      (C.catSuggested?sec('Tienda',[card('☰','Categorías sugeridas',C.catSuggested,'Propuestas por vendedores · Ver →','categories',true)]):'');
  };

  /* ---------- Subpestaña «Mensajes» ---------- */
  var MSGS=null,MBUSY=false;
  async function loadMsgOrders(){
    if(!SB||!ADMIN||MBUSY)return;MBUSY=true;
    var r=await SB.rpc('admin_list_orders',{p_status:null});MBUSY=false;
    MSGS=r.error?{error:friendly(r.error)}:(r.data||[]);
    if(CURRENT==='messages')render('messages');
  }
  function messagesPage(){
    if(!MSGS)return '<section class="card"><div class="empty"><div class="emptyIcon">◷</div>Cargando mensajes…</div></section>';
    if(MSGS.error)return '<div class="notice"><span>ⓘ</span><div>No pude cargar los pedidos: '+e(MSGS.error)+'</div></div>';
    var list=MSGS.filter(function(o){return Number(o.messages_count)>0||Number(o.messages_unread)>0});
    list.sort(function(a,b){return (Number(b.messages_unread)||0)-(Number(a.messages_unread)||0)||String(b.updated_at||b.created_at).localeCompare(String(a.updated_at||a.created_at))});
    if(!list.length)return '<section class="card"><div class="empty"><div class="emptyIcon">✓</div>Ningún comprador ha escrito en sus pedidos todavía.</div></section><div class="reqActions"><button class="btnGhost" data-act="pmmsgreload">Actualizar</button></div>';
    var unread=list.reduce(function(a,o){return a+(Number(o.messages_unread)||0)},0);
    return '<section class="card"><h2>Pedidos con mensajes ('+list.length+')</h2><div class="cardSub">'+(unread?unread+' mensaje'+(unread>1?'s':'')+' sin leer. ':'')+'Abre «Mensajes» dentro de cada pedido para leer y responder. El comprador ve tu respuesta en su pedido.</div>'+
      list.map(orderCard).join('')+'<div class="reqActions"><button class="btnGhost" data-act="pmmsgreload">Actualizar</button></div></section>';
  }
  var baseRender=render;
  render=function(key){
    if(key==='messages'){
      if(!MSGS&&!MBUSY)setTimeout(loadMsgOrders,0);
      CURRENT='messages';document.getElementById('crumbName').textContent=titles.messages;
      document.getElementById('pageContent').innerHTML=pageHead('messages')+messagesPage();
      old.querySelectorAll('.navBtn[data-page]').forEach(function(x){x.classList.toggle('active',x.dataset.page==='messages')});
    }else baseRender(key);
    paintTabs(key);
    loadCounts(!C.loaded);
  };
  var mb=document.createElement('button');mb.className='navBtn';mb.dataset.page='messages';mb.innerHTML='<span class="ico">✉</span><span class="navText">Mensajes</span>';
  mb.addEventListener('click',function(){MSGS=null;render('messages')});old.appendChild(mb);
  document.getElementById('pageContent').addEventListener('click',function(ev){
    var b=ev.target.closest('button[data-act="pmmsgreload"]');if(!b)return;
    ev.stopImmediatePropagation();MSGS=null;render('messages');loadMsgOrders();loadCounts(true);
  },true);
  // Si se cambia el estado de un pedido o se confirma un código desde «Mensajes», la lista se refresca.
  if(typeof loadOrders==='function'){
    var baseLoad=loadOrders;
    loadOrders=async function(){var r=await baseLoad.apply(this,arguments);if(CURRENT==='messages'){MSGS=null;loadMsgOrders()}loadCounts(true);return r};
  }
  if(typeof loadPending==='function'){
    var baseLP=loadPending;
    loadPending=async function(){var r=await baseLP.apply(this,arguments);paintBadges();return r};
  }
  if(typeof showApp==='function'){
    var baseShow=showApp;
    showApp=function(){CAT=0;var r=baseShow.apply(this,arguments);loadCounts(true);return r};
  }
  var bl=document.getElementById('backLogin');
  if(bl)bl.addEventListener('click',function(){C={};MSGS=null;LAST={};CAT=0;paintBadges()});

  /* ---------- Estilos ---------- */
  var css=document.createElement('style');
  css.textContent=
    '#pmGroupNav{padding-top:14px}'+
    '.pmGroupBtn{position:relative;font-size:14px;padding:12px 12px}'+
    '.pmNb{margin-left:auto;background:#f6c453;color:#3b2a00;border-radius:999px;padding:1px 8px;font-size:11px;font-weight:800;line-height:18px}'+
    '.pmTabs{margin:-6px 0 22px;border-bottom:1px solid var(--line)}'+
    '.pmTabsHead{font-size:11px;letter-spacing:1.2px;font-weight:800;color:var(--muted);text-transform:uppercase;margin-bottom:8px}'+
    '.pmTabRow{display:flex;gap:4px;overflow-x:auto;scrollbar-width:thin}'+
    '.pmTab{flex:none;background:transparent;color:#4c5d53;padding:10px 14px;border-radius:9px 9px 0 0;font-weight:700;font-size:13px;border-bottom:3px solid transparent;display:inline-flex;align-items:center;gap:7px;white-space:nowrap}'+
    '.pmTab:hover{background:#eef4f0}'+
    '.pmTab.on{color:var(--g);border-bottom-color:var(--g2);background:#fff}'+
    '.pmTab.soon{color:#9aa8a0;font-weight:600}'+
    '.pmTc{background:#f6c453;color:#3b2a00;border-radius:999px;padding:0 7px;font-size:11px;font-weight:800;line-height:18px}'+
    '.pmSumTop{background:#fff;border:1px solid var(--line);border-radius:12px;padding:13px 16px;margin-bottom:20px;color:#36493d;font-size:14px}'+
    '.pmSumSec h2{font-size:13px;letter-spacing:1px;text-transform:uppercase;color:var(--g);margin:0 0 10px}'+
    '.pmSumSec{margin-bottom:8px}'+
    '.pmStats{grid-template-columns:repeat(auto-fill,minmax(210px,1fr))}'+
    '.pmStat.hot{border-color:#ecc77a;background:#fffaf0}'+
    '#pageContent .reqCard{overflow-x:auto}'+
    '@media(max-width:700px){.pageHead .tag{display:none}.pmGroupBtn .pmNb{position:absolute;top:3px;right:3px;padding:0 5px;font-size:10px;line-height:15px}.pmTabs{margin-top:-4px}.pmTab{padding:9px 11px}.pmStats{grid-template-columns:1fr 1fr}}';
  document.head.appendChild(css);

  // Si la sesión ya se abrió antes de cargar este archivo, se vuelve a dibujar con el nuevo orden.
  try{if(typeof ADMIN!=='undefined'&&ADMIN){render(CURRENT||'overview');loadCounts(true)}else paintTabs(CURRENT||'overview')}catch(x){}
})();
