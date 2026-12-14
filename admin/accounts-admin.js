/* Paw Mart admin: «Cuentas» (grupo Compradores).
   Lista a todas las personas inscritas en Paw Mart: nombre, correo, teléfono,
   fecha de inscripción, si confirmó su correo, último ingreso, tipo de cuenta
   y sus pedidos. Solo lectura, con la función admin_list_accounts (solo admin).
   Se carga antes de admin-layout.js. */
(function(){
  'use strict';
  if(typeof render!=='function')return;
  titles.buyers='Cuentas inscritas';
  descriptions.buyers='Todas las personas que crearon una cuenta en Paw Mart, con su correo, si lo confirmaron y cuántos pedidos llevan.';

  var LIST=null,ERR='',LOADING=false,FILTER='all',Q='';
  function e(v){return esc(v)}
  function day(v){if(!v)return '—';var d=new Date(v);return isNaN(d)?e(v):d.toLocaleDateString('es-CL',{timeZone:'America/Santiago',day:'numeric',month:'short',year:'numeric'})}
  function when(v){if(!v)return 'Nunca';var d=new Date(v);return isNaN(d)?e(v):d.toLocaleString('es-CL',{timeZone:'America/Santiago',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}
  var SELLER_ST={active:'activa',suspended:'suspendida',inactive:'inactiva',blocked:'bloqueada'};
  var APP_ST={pending:'postulación por revisar',under_review:'postulación en revisión',rejected:'postulación rechazada'};

  function kind(a){
    if(a.is_admin)return {key:'admin',label:'Administrador',cls:'k-admin'};
    if(a.seller)return {key:'seller',label:'Vendedor',cls:'k-seller',sub:(a.seller.business_name||'')+(a.seller.status&&a.seller.status!=='active'?' · tienda '+(SELLER_ST[a.seller.status]||a.seller.status):'')};
    if(a.application_status&&a.application_status!=='approved')return {key:'applicant',label:'Comprador',cls:'k-buyer',sub:APP_ST[a.application_status]||('postulación: '+a.application_status)};
    return {key:'buyer',label:'Comprador',cls:'k-buyer'};
  }
  function confirmed(a){
    return a.email_confirmed?'<span class="pmAccOk" title="Confirmó el '+e(day(a.email_confirmed_at))+'">✓ Sí</span>':'<span class="pmAccNo">✗ No</span>';
  }
  function orders(a){
    var n=Number(a.orders)||0;if(!n)return '<span class="pmAccMuted">Sin pedidos</span>';
    var open=Number(a.orders_open)||0;
    return '<b>'+n+'</b> '+(n===1?'pedido':'pedidos')+(open?' <span class="pmAccOpen">'+open+' en curso</span>':'')+'<div class="pmAccMuted">'+money(a.orders_total)+' · último '+day(a.last_order_at)+'</div>';
  }
  function visible(){
    if(!LIST)return [];
    var q=Q.trim().toLowerCase();
    return LIST.filter(function(a){
      var k=kind(a).key;
      if(FILTER==='buyers'&&(k==='seller'||k==='admin'))return false;
      if(FILTER==='sellers'&&k!=='seller')return false;
      if(FILTER==='unconfirmed'&&a.email_confirmed)return false;
      if(FILTER==='withorders'&&!(Number(a.orders)>0))return false;
      if(q&&String((a.full_name||'')+' '+(a.email||'')+' '+(a.phone||'')+' '+((a.seller&&a.seller.business_name)||'')).toLowerCase().indexOf(q)<0)return false;
      return true;
    });
  }
  function rows(list){
    if(!list.length)return '<div class="empty"><div class="emptyIcon">⌕</div>'+(Q.trim()?'Ninguna cuenta coincide con «'+e(Q.trim())+'».':'No hay cuentas en este filtro.')+'</div>';
    var table='<div class="tableWrap pmAccTable"><table class="table"><thead><tr><th>Nombre</th><th>Correo</th><th>Tipo</th><th>Inscripción</th><th>Correo confirmado</th><th>Pedidos</th><th>Último ingreso</th></tr></thead><tbody>'+
      list.map(function(a){var k=kind(a);return '<tr><td><b>'+(a.full_name?e(a.full_name):'<span class="pmAccMuted">Sin nombre</span>')+'</b>'+(a.phone?'<div class="pmAccMuted">'+e(a.phone)+'</div>':'')+'</td><td>'+e(a.email||'—')+'</td><td><span class="pmAccKind '+k.cls+'">'+k.label+'</span>'+(k.sub?'<div class="pmAccMuted">'+e(k.sub)+'</div>':'')+'</td><td>'+day(a.created_at)+'</td><td>'+confirmed(a)+'</td><td>'+orders(a)+'</td><td>'+when(a.last_sign_in_at)+'</td></tr>'}).join('')+
      '</tbody></table></div>';
    var cards='<div class="pmAccCards">'+list.map(function(a){var k=kind(a);return '<div class="reqCard"><h3>'+(a.full_name?e(a.full_name):'Sin nombre')+' <span class="pmAccKind '+k.cls+'">'+k.label+'</span></h3><div class="reqMeta">'+e(a.email||'—')+(a.phone?' · '+e(a.phone):'')+(k.sub?'<br>'+e(k.sub):'')+'</div><div class="reqGrid pmAccGrid"><div><b>Inscripción:</b> '+day(a.created_at)+'</div><div><b>Correo confirmado:</b> '+confirmed(a)+'</div><div><b>Pedidos:</b> '+orders(a)+'</div><div><b>Último ingreso:</b> '+when(a.last_sign_in_at)+'</div></div></div>'}).join('')+'</div>';
    return table+cards;
  }
  function summary(){
    var all=LIST||[],unc=all.filter(function(a){return !a.email_confirmed}).length,sel=all.filter(function(a){return kind(a).key==='seller'}).length,withO=all.filter(function(a){return Number(a.orders)>0}).length;
    return '<b>'+all.length+'</b> '+(all.length===1?'cuenta inscrita':'cuentas inscritas')+' · '+sel+' '+(sel===1?'vendedor':'vendedores')+' · '+withO+' con pedidos · '+(unc?'<b class="pmAccNo">'+unc+' sin confirmar el correo</b>':'todas confirmaron su correo');
  }
  function page(){
    if(ERR)return '<div class="notice"><span>ⓘ</span><div><b>No pude cargar las cuentas</b>'+e(ERR)+'</div></div><div class="reqActions"><button class="btnGhost" data-act="accreload">Intentar de nuevo</button></div>';
    if(!LIST)return '<section class="card"><div class="empty"><div class="emptyIcon">◷</div>Cargando cuentas…</div></section>';
    var f=[['all','Todas'],['buyers','Compradores'],['sellers','Vendedores'],['withorders','Con pedidos'],['unconfirmed','Sin confirmar correo']];
    return '<section class="card"><h2>Cuentas ('+LIST.length+')</h2><div class="cardSub">'+summary()+'. Quien no confirmó su correo no puede iniciar sesión hasta que use el enlace que le llegó. Los pedidos como invitado (sin cuenta) están solo en «Pedidos».</div>'+
      '<div class="pmAccTools"><input type="search" id="pmAccQ" placeholder="Buscar por nombre, correo o teléfono" value="'+e(Q)+'" autocomplete="off" aria-label="Buscar cuenta"><div class="orderFilters">'+f.map(function(x){return '<button type="button" data-act="accfilter" data-f="'+x[0]+'" class="'+(FILTER===x[0]?'on':'')+'">'+x[1]+'</button>'}).join('')+'</div></div>'+
      '<div id="pmAccList">'+rows(visible())+'</div>'+
      '<div class="reqActions"><button class="btnGhost" data-act="accreload">Actualizar</button></div></section>';
  }
  async function load(){
    if(!SB||!ADMIN||LOADING)return;LOADING=true;ERR='';
    try{var r=await SB.rpc('admin_list_accounts');if(r.error)throw r.error;LIST=Array.isArray(r.data)?r.data:[];$('connStatus').textContent='● CONECTADO'}
    catch(x){LIST=null;ERR=friendly(x)}
    LOADING=false;if(CURRENT==='buyers')render('buyers');
  }

  var baseRender=render;
  render=function(key){
    if(key!=='buyers')return baseRender(key);
    if(!LIST&&!ERR&&!LOADING&&SB&&ADMIN)setTimeout(load,0);
    CURRENT='buyers';document.getElementById('crumbName').textContent=titles.buyers;
    document.getElementById('pageContent').innerHTML=pageHead('buyers')+page();
    document.querySelectorAll('.navBtn[data-page]').forEach(function(x){x.classList.toggle('active',x.dataset.page==='buyers')});
  };
  var nb=document.querySelector('.navBtn[data-page="buyers"]');
  if(nb)nb.addEventListener('click',function(){ERR='';load()});

  var pc=document.getElementById('pageContent');
  pc.addEventListener('click',function(ev){
    var b=ev.target.closest('button[data-act^="acc"]');if(!b||CURRENT!=='buyers')return;
    ev.stopImmediatePropagation();
    if(b.dataset.act==='accfilter'){FILTER=b.dataset.f||'all';render('buyers');return}
    if(b.dataset.act==='accreload'){LIST=null;ERR='';render('buyers');load()}
  },true);
  pc.addEventListener('input',function(ev){
    if(ev.target.id!=='pmAccQ'||CURRENT!=='buyers')return;
    Q=ev.target.value;var box=document.getElementById('pmAccList');if(box)box.innerHTML=rows(visible());
  });
  var bl=document.getElementById('backLogin');
  if(bl)bl.addEventListener('click',function(){LIST=null;ERR='';Q='';FILTER='all'});

  var css=document.createElement('style');
  css.textContent=
    '.pmAccTools{display:flex;flex-wrap:wrap;gap:10px 14px;align-items:center;margin-bottom:14px}'+
    '.pmAccTools .orderFilters{margin:0}'+
    '#pmAccList+.reqActions{margin-top:14px}'+
    '#pmAccQ{flex:1 1 260px;max-width:380px;border:1px solid var(--line);border-radius:10px;padding:9px 12px;font:inherit;font-size:13px}'+
    '.pmAccTable .table td{vertical-align:top}'+
    '.pmAccMuted{color:#7b8b82;font-size:11px;font-weight:400;margin-top:2px}'+
    '.pmAccOk{color:#08734a;font-weight:700}'+
    '.pmAccNo{color:#a33a1f;font-weight:700}'+
    '.pmAccOpen{display:inline-block;background:#fff3d6;color:#6b4b00;border-radius:999px;padding:0 7px;font-size:11px;font-weight:700}'+
    '.pmAccKind{display:inline-block;border-radius:999px;padding:2px 9px;font-size:11px;font-weight:800;vertical-align:middle}'+
    '.k-buyer{background:#e7f2e9;color:#1d5a3a}.k-seller{background:#e6eefb;color:#1f4a8a}.k-admin{background:#f1e8fb;color:#5a2a8a}'+
    '.pmAccCards{display:none}'+
    '.pmAccGrid{grid-template-columns:1fr 1fr;margin-bottom:0}'+
    '@media(max-width:700px){.pmAccTable{display:none}.pmAccCards{display:block}#pmAccQ{max-width:none}.pmAccGrid{grid-template-columns:1fr}}';
  document.head.appendChild(css);
})();
