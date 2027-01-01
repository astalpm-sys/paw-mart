/* Paw Mart admin: «Cuentas y estadísticas» (grupo Compradores).
   Arriba, estadísticas del grupo (cuentas, personas activas, tiempo de uso, días,
   equipos). Abajo, todas las cuentas inscritas con sus datos, pedidos y tiempo en
   la tienda; al tocar una cuenta se abre su ficha con sus estadísticas individuales.
   Solo lectura: admin_list_accounts, admin_activity_summary, admin_account_activity.
   Se carga antes de admin-layout.js. */
(function(){
  'use strict';
  if(typeof render!=='function')return;
  titles.buyers='Cuentas y estadísticas';
  descriptions.buyers='Todas las personas con cuenta en Paw Mart y cómo usan la tienda. Toca una cuenta para ver su ficha.';

  var LIST=null,SUM=null,ERR='',LOADING=false,FILTER='all',Q='',SORT='recent',DETAIL=null,DET=null,DETERR='';
  function e(v){return esc(v)}
  function day(v){if(!v)return '—';var d=new Date(v);return isNaN(d)?e(v):d.toLocaleDateString('es-CL',{timeZone:'America/Santiago',day:'numeric',month:'short',year:'numeric'})}
  function when(v){if(!v)return 'Nunca';var d=new Date(v);return isNaN(d)?e(v):d.toLocaleString('es-CL',{timeZone:'America/Santiago',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}
  function dshort(v){var p=String(v||'').slice(0,10).split('-');return p.length===3?Number(p[2])+'/'+Number(p[1]):''}
  function dur(s){s=Math.round(Number(s)||0);if(s<=0)return '0 min';if(s<60)return s+' s';var m=Math.round(s/60);if(m<60)return m+' min';var h=Math.floor(m/60);m=m%60;return h+' h'+(m?' '+m+' min':'')}
  function num(v){return Number(v)||0}
  var SELLER_ST={active:'activa',suspended:'suspendida',inactive:'inactiva',blocked:'bloqueada'};
  var APP_ST={pending:'postulación por revisar',under_review:'postulación en revisión',rejected:'postulación rechazada'};
  var DEV_LABEL={'celular · app':'Celular, app instalada','celular · navegador':'Celular, navegador','computador · app':'Computador, app instalada','computador · navegador':'Computador, navegador'};

  // Perfil «Clínicas y Veterinarios» (js/vet-store.js; apagado en pawmart.cl por ahora)
  var VET_ST={incomplete:'inscripción sin terminar',submitted:'inscripción por revisar',needs_info:'le falta un dato',approved:'ficha en la tienda',rejected:'inscripción rechazada',suspended:'ficha suspendida'};
  function kind(a){
    var k=baseKind(a);if(!a.vet||!a.vet.length)return k;
    var sub=a.vet.map(function(x){return (x.kind==='clinica'?'Clínica':'Veterinario')+': '+(x.display_name?x.display_name+', ':'')+(VET_ST[x.status]||x.status)}).join(' · ');
    if(k.key==='buyer')return {key:'vet',label:'Clínicas y Veterinarios',cls:'k-vet',sub:sub};
    return {key:k.key,label:k.label+'</span> <span class="pmAccKind k-vet">Clínicas y Veterinarios',cls:k.cls,sub:(k.sub?k.sub+' · ':'')+sub};
  }
  function baseKind(a){
    if(a.is_admin)return {key:'admin',label:'Administrador',cls:'k-admin'};
    if(a.seller)return {key:'seller',label:'Vendedor',cls:'k-seller',sub:(a.seller.business_name||'')+(a.seller.status&&a.seller.status!=='active'?' · tienda '+(SELLER_ST[a.seller.status]||a.seller.status):'')};
    if(a.application_status&&a.application_status!=='approved')return {key:'applicant',label:'Comprador',cls:'k-buyer',sub:APP_ST[a.application_status]||('postulación: '+a.application_status)};
    return {key:'buyer',label:'Comprador',cls:'k-buyer'};
  }
  function confirmed(a){return a.email_confirmed?'<span class="pmAccOk" title="Confirmó el '+e(day(a.email_confirmed_at))+'">✓ Sí</span>':'<span class="pmAccNo">✗ No</span>'}
  function orders(a){
    var n=num(a.orders);if(!n)return '<span class="pmAccMuted">Sin pedidos</span>';
    var open=num(a.orders_open);
    return '<b>'+n+'</b> '+(n===1?'pedido':'pedidos')+(open?' <span class="pmAccOpen">'+open+' en curso</span>':'')+'<div class="pmAccMuted">'+money(a.orders_total)+' · último '+day(a.last_order_at)+'</div>';
  }
  function usage(a){
    if(!num(a.sessions))return '<span class="pmAccMuted">Sin registro aún</span>';
    return '<b>'+dur(a.active_seconds)+'</b> en '+num(a.sessions)+' '+(num(a.sessions)===1?'visita':'visitas')+'<div class="pmAccMuted">'+dur(a.seconds_7d)+' en los últimos 7 días</div>';
  }
  function lastAct(a){return a.last_seen_at?when(a.last_seen_at):(a.last_sign_in_at?'<span class="pmAccMuted">Ingresó '+when(a.last_sign_in_at)+'</span>':'Nunca')}

  /* ---------- Estadísticas del grupo ---------- */
  function stat(label,value,sub,hot){return '<div class="stat pmAccStat'+(hot?' hot':'')+'"><div class="statTop"><span>'+label+'</span></div><strong>'+value+'</strong><small>'+sub+'</small></div>'}
  function bars(days,valKey,fmt,title){
    var max=days.reduce(function(m,d){return Math.max(m,num(d[valKey]))},0);
    return '<div class="pmBars" role="img" aria-label="'+e(title)+'">'+days.map(function(d){var v=num(d[valKey]),h=max?Math.max(v?6:0,Math.round(v/max*100)):0;
      return '<div class="pmBar" title="'+e(dshort(d.day)+': '+fmt(v))+'"><div class="pmBarCol"><span style="height:'+h+'%"></span></div><small>'+dshort(d.day)+'</small></div>'}).join('')+'</div>';
  }
  function devices(obj){
    var keys=Object.keys(obj||{});if(!keys.length)return '<div class="pmAccMuted">Sin datos todavía.</div>';
    var tot=keys.reduce(function(s,k){return s+num(obj[k])},0)||1;
    keys.sort(function(a,b){return num(obj[b])-num(obj[a])});
    return keys.map(function(k){var p=Math.round(num(obj[k])/tot*100);return '<div class="pmDev"><div class="pmDevTop"><span>'+e(DEV_LABEL[k]||k)+'</span><b>'+p+'%</b></div><div class="pmDevBar"><span style="width:'+p+'%"></span></div></div>'}).join('');
  }
  function groupStats(){
    if(!SUM)return '';
    var s=SUM,days=s.days||[],act7=num(s.active_7d);
    var since=s.tracking_since?'El tiempo de uso se registra desde el '+day(s.tracking_since)+'.':'El tiempo de uso empezará a verse cuando las personas con sesión usen la tienda.';
    return '<section class="card"><h2>Estadísticas del grupo</h2><div class="cardSub">Sin contar cuentas de administrador. '+since+' Solo se mide a quien usa la tienda con su sesión iniciada.</div>'+
      '<div class="stats pmAccStats">'+
        stat('Cuentas',num(s.accounts),num(s.buyers)+' compradores · '+num(s.sellers)+' vendedores')+
        stat('Nuevas (7 días)',num(s.new_7d),'Cuentas creadas esta semana',false)+
        stat('Sin confirmar correo',num(s.unconfirmed),'No pueden iniciar sesión aún',num(s.unconfirmed)>0)+
        stat('Activas hoy',num(s.active_today),dur(s.seconds_today)+' de uso hoy')+
        stat('Activas (7 días)',act7,'De '+num(s.active_30d)+' activas en 30 días')+
        stat('Tiempo de uso (7 días)',dur(s.seconds_7d),act7?'Promedio '+dur(num(s.seconds_7d)/act7)+' por persona':'Sin uso esta semana')+
        stat('Visitas (7 días)',num(s.sessions_7d),'Duración media '+dur(s.avg_session_seconds_30d)+' (30 días)')+
      '</div>'+
      '<div class="pmAccCharts"><div><h3>Personas activas por día (14 días)</h3>'+bars(days,'active',function(v){return v+(v===1?' persona':' personas')},'Personas activas por día')+'</div>'+
      '<div><h3>Tiempo de uso por día (14 días)</h3>'+bars(days,'seconds',dur,'Tiempo de uso por día')+'</div>'+
      '<div><h3>Cuentas nuevas por día (14 días)</h3>'+bars(days,'new_accounts',function(v){return v+(v===1?' cuenta':' cuentas')},'Cuentas nuevas por día')+'</div>'+
      '<div><h3>Desde dónde usan la tienda (30 días)</h3>'+devices(s.devices_30d)+'</div></div></section>';
  }

  /* ---------- Lista de cuentas ---------- */
  function visible(){
    if(!LIST)return [];
    var q=Q.trim().toLowerCase();
    var out=LIST.filter(function(a){
      var k=kind(a).key;
      if(FILTER==='buyers'&&(k==='seller'||k==='admin'||(k==='vet'&&!num(a.orders))))return false;
      if(FILTER==='sellers'&&k!=='seller')return false;
      if(FILTER==='vets'&&!(a.vet&&a.vet.length))return false;
      if(FILTER==='unconfirmed'&&a.email_confirmed)return false;
      if(FILTER==='withorders'&&!(num(a.orders)>0))return false;
      if(FILTER==='active7'&&!(num(a.seconds_7d)>0))return false;
      if(q&&String((a.full_name||'')+' '+(a.email||'')+' '+(a.phone||'')+' '+((a.seller&&a.seller.business_name)||'')).toLowerCase().indexOf(q)<0)return false;
      return true;
    });
    var t=function(v){return v?new Date(v).getTime():0};
    out.sort(SORT==='time'?function(a,b){return num(b.active_seconds)-num(a.active_seconds)}:
      SORT==='last'?function(a,b){return t(b.last_seen_at||b.last_sign_in_at)-t(a.last_seen_at||a.last_sign_in_at)}:
      SORT==='orders'?function(a,b){return num(b.orders)-num(a.orders)||num(b.orders_total)-num(a.orders_total)}:
      function(a,b){return t(b.created_at)-t(a.created_at)});
    return out;
  }
  function rows(list){
    if(!list.length)return '<div class="empty"><div class="emptyIcon">⌕</div>'+(Q.trim()?'Ninguna cuenta coincide con «'+e(Q.trim())+'».':'No hay cuentas en este filtro.')+'</div>';
    var table='<div class="tableWrap pmAccTable"><table class="table"><thead><tr><th>Cuenta</th><th>Tipo</th><th>Inscripción</th><th>Correo confirmado</th><th>Pedidos</th><th>Tiempo en la tienda</th><th>Última actividad</th></tr></thead><tbody>'+
      list.map(function(a){var k=kind(a);return '<tr class="pmAccRow" data-acc="'+e(a.id)+'" tabindex="0" title="Ver ficha"><td><b>'+(a.full_name?e(a.full_name):'<span class="pmAccMuted">Sin nombre</span>')+'</b><div class="pmAccMuted">'+e(a.email||'—')+(a.phone?' · '+e(a.phone):'')+'</div></td><td><span class="pmAccKind '+k.cls+'">'+k.label+'</span>'+(k.sub?'<div class="pmAccMuted">'+e(k.sub)+'</div>':'')+'</td><td>'+day(a.created_at)+'</td><td>'+confirmed(a)+'</td><td>'+orders(a)+'</td><td>'+usage(a)+'</td><td>'+lastAct(a)+'</td></tr>'}).join('')+
      '</tbody></table></div>';
    var cards='<div class="pmAccCards">'+list.map(function(a){var k=kind(a);return '<div class="reqCard pmAccRow" data-acc="'+e(a.id)+'" tabindex="0"><h3>'+(a.full_name?e(a.full_name):'Sin nombre')+' <span class="pmAccKind '+k.cls+'">'+k.label+'</span></h3><div class="reqMeta">'+e(a.email||'—')+(a.phone?' · '+e(a.phone):'')+(k.sub?'<br>'+e(k.sub):'')+'</div><div class="reqGrid pmAccGrid"><div><b>Inscripción:</b> '+day(a.created_at)+'</div><div><b>Correo confirmado:</b> '+confirmed(a)+'</div><div><b>Pedidos:</b> '+orders(a)+'</div><div><b>Tiempo en la tienda:</b> '+usage(a)+'</div><div><b>Última actividad:</b> '+lastAct(a)+'</div></div><div class="pmAccMore">Ver ficha →</div></div>'}).join('')+'</div>';
    return table+cards;
  }
  function listSection(){
    var f=[['all','Todas'],['buyers','Compradores'],['sellers','Vendedores'],['active7','Activas (7 días)'],['withorders','Con pedidos'],['unconfirmed','Sin confirmar correo']];
    if(window.PMVet&&window.PMVet.on)f.splice(3,0,['vets','Clínicas y Veterinarios']);
    var so=[['recent','Más recientes'],['last','Última actividad'],['time','Más tiempo en la tienda'],['orders','Más pedidos']];
    return '<section class="card"><h2>Cuentas ('+LIST.length+')</h2><div class="cardSub">Toca una cuenta para ver su ficha. Quien no confirmó su correo no puede iniciar sesión hasta que use el enlace que le llegó. Los pedidos como invitado (sin cuenta) están solo en «Pedidos».</div>'+
      '<div class="pmAccTools"><input type="search" id="pmAccQ" placeholder="Buscar por nombre, correo o teléfono" value="'+e(Q)+'" autocomplete="off" aria-label="Buscar cuenta"><label class="pmAccSort">Ordenar <select id="pmAccSort">'+so.map(function(x){return '<option value="'+x[0]+'"'+(SORT===x[0]?' selected':'')+'>'+x[1]+'</option>'}).join('')+'</select></label></div>'+
      '<div class="orderFilters">'+f.map(function(x){return '<button type="button" data-act="accfilter" data-f="'+x[0]+'" class="'+(FILTER===x[0]?'on':'')+'">'+x[1]+'</button>'}).join('')+'</div>'+
      '<div id="pmAccList">'+rows(visible())+'</div>'+
      '<div class="reqActions"><button class="btnGhost" data-act="accreload">Actualizar</button></div></section>';
  }

  /* ---------- Ficha de una cuenta ---------- */
  function detailPage(){
    var a=(LIST||[]).filter(function(x){return x.id===DETAIL})[0];
    var back='<div class="reqActions" style="margin:0 0 14px"><button class="btnGhost" data-act="accback">← Volver a todas las cuentas</button></div>';
    if(!a)return back+'<section class="card"><div class="empty">No encontré esa cuenta. Puede que se haya eliminado.</div></section>';
    var k=kind(a);
    var head='<section class="card"><h2 style="font-size:20px">'+(a.full_name?e(a.full_name):'Sin nombre')+' <span class="pmAccKind '+k.cls+'">'+k.label+'</span></h2><div class="cardSub">'+e(a.email||'—')+(a.phone?' · '+e(a.phone):'')+(k.sub?' · '+e(k.sub):'')+'</div>'+
      '<div class="reqGrid pmAccGrid"><div><b>Inscripción:</b> '+day(a.created_at)+'</div><div><b>Correo confirmado:</b> '+confirmed(a)+'</div><div><b>Último ingreso con contraseña:</b> '+when(a.last_sign_in_at)+'</div><div><b>Pedidos:</b> '+orders(a)+'</div></div></section>';
    var body;
    if(DETERR)body='<div class="notice"><span>ⓘ</span><div><b>No pude cargar la actividad</b>'+e(DETERR)+'</div></div>';
    else if(!DET)body='<section class="card"><div class="empty"><div class="emptyIcon">◷</div>Cargando actividad…</div></section>';
    else{
      var days=DET.days||[],act30=days.filter(function(d){return num(d.seconds)>0}).length;
      body='<section class="card"><h2>Uso de la tienda</h2><div class="cardSub">'+(DET.first_seen_at?'Registro desde el '+day(DET.first_seen_at)+'.':'Todavía no hay registro de uso de esta cuenta. Se mide solo cuando usa la tienda con su sesión iniciada.')+'</div>'+
        '<div class="stats pmAccStats">'+
          stat('Tiempo total',dur(a.active_seconds),'Desde que se registra')+
          stat('Visitas',num(a.sessions),'Duración media '+dur(DET.avg_session_seconds))+
          stat('Últimos 7 días',dur(a.seconds_7d),num(a.sessions_7d)+' '+(num(a.sessions_7d)===1?'visita':'visitas'))+
          stat('Días activos (30 días)',act30,'Días con algo de uso')+
          stat('Última actividad',a.last_seen_at?when(a.last_seen_at):'—','En la tienda')+
        '</div>'+
        '<div class="pmAccCharts"><div class="pmWide"><h3>Tiempo de uso por día (30 días)</h3>'+bars(days,'seconds',dur,'Tiempo de uso por día')+'</div>'+
        '<div><h3>Desde dónde usa la tienda</h3>'+devices(DET.devices)+'</div></div></section>'+
        '<section class="card"><h2>Visitas recientes</h2>'+((DET.recent||[]).length?'<div class="tableWrap"><table class="table pmAccVisits"><thead><tr><th>Inicio</th><th>Tiempo de uso</th><th>Equipo</th></tr></thead><tbody>'+
          DET.recent.map(function(r){return '<tr><td>'+when(r.started_at)+'</td><td>'+dur(r.active_seconds)+'</td><td>'+e(DEV_LABEL[r.device+' · '+r.app]||(r.device+' · '+r.app))+'</td></tr>'}).join('')+'</tbody></table></div>':'<div class="empty">Sin visitas registradas.</div>')+'</section>';
    }
    return back+head+body;
  }
  async function loadDetail(id){
    DET=null;DETERR='';
    try{var r=await SB.rpc('admin_account_activity',{p_user_id:id});if(r.error)throw r.error;if(DETAIL===id)DET=r.data||{}}
    catch(x){if(DETAIL===id)DETERR=friendly(x)}
    if(CURRENT==='buyers'&&DETAIL===id)render('buyers');
  }
  function openDetail(id){DETAIL=id;DET=null;DETERR='';render('buyers');window.scrollTo(0,0);loadDetail(id)}

  function page(){
    if(ERR)return '<div class="notice"><span>ⓘ</span><div><b>No pude cargar las cuentas</b>'+e(ERR)+'</div></div><div class="reqActions"><button class="btnGhost" data-act="accreload">Intentar de nuevo</button></div>';
    if(!LIST)return '<section class="card"><div class="empty"><div class="emptyIcon">◷</div>Cargando cuentas…</div></section>';
    if(DETAIL)return detailPage();
    return groupStats()+listSection();
  }
  async function load(){
    if(!SB||!ADMIN||LOADING)return;LOADING=true;ERR='';
    try{
      var res=await Promise.all([SB.rpc('admin_list_accounts'),SB.rpc('admin_activity_summary')]);
      if(res[0].error)throw res[0].error;
      LIST=Array.isArray(res[0].data)?res[0].data:[];
      SUM=res[1].error?null:res[1].data;
      $('connStatus').textContent='● CONECTADO';
    }catch(x){LIST=null;ERR=friendly(x)}
    LOADING=false;if(CURRENT==='buyers')render('buyers');
    if(DETAIL&&LIST)loadDetail(DETAIL);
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
  if(nb)nb.addEventListener('click',function(){ERR='';DETAIL=null;load()});

  var pc=document.getElementById('pageContent');
  pc.addEventListener('click',function(ev){
    if(CURRENT!=='buyers')return;
    var b=ev.target.closest('button[data-act^="acc"]');
    if(b){
      ev.stopImmediatePropagation();
      if(b.dataset.act==='accfilter'){FILTER=b.dataset.f||'all';render('buyers');return}
      if(b.dataset.act==='accback'){DETAIL=null;render('buyers');return}
      if(b.dataset.act==='accreload'){LIST=null;ERR='';render('buyers');load()}
      return;
    }
    var row=ev.target.closest('.pmAccRow[data-acc]');
    if(row){ev.stopImmediatePropagation();openDetail(row.dataset.acc)}
  },true);
  pc.addEventListener('keydown',function(ev){
    if(CURRENT!=='buyers'||(ev.key!=='Enter'&&ev.key!==' '))return;
    var row=ev.target.closest&&ev.target.closest('.pmAccRow[data-acc]');if(!row)return;
    ev.preventDefault();openDetail(row.dataset.acc);
  });
  pc.addEventListener('input',function(ev){
    if(ev.target.id!=='pmAccQ'||CURRENT!=='buyers')return;
    Q=ev.target.value;var box=document.getElementById('pmAccList');if(box)box.innerHTML=rows(visible());
  });
  pc.addEventListener('change',function(ev){
    if(ev.target.id!=='pmAccSort'||CURRENT!=='buyers')return;
    SORT=ev.target.value;var box=document.getElementById('pmAccList');if(box)box.innerHTML=rows(visible());
  });
  var bl=document.getElementById('backLogin');
  if(bl)bl.addEventListener('click',function(){LIST=null;SUM=null;ERR='';Q='';FILTER='all';SORT='recent';DETAIL=null;DET=null});

  var css=document.createElement('style');
  css.textContent=
    '.pmAccTools{display:flex;flex-wrap:wrap;gap:10px 14px;align-items:center;margin-bottom:12px}'+
    '#pmAccQ{flex:1 1 260px;max-width:420px;border:1px solid var(--line);border-radius:10px;padding:9px 12px;font:inherit;font-size:13px}'+
    '.pmAccSort{font-size:12px;color:var(--muted);display:flex;gap:8px;align-items:center}'+
    '.pmAccSort select{border:1px solid var(--line);border-radius:9px;padding:8px 10px;font:inherit;font-size:13px;background:#fff}'+
    '#pmAccList+.reqActions{margin-top:14px}'+
    '.pmAccTable .table td{vertical-align:top}'+
    '.pmAccRow{cursor:pointer}.pmAccTable .pmAccRow:hover td{background:#f6faf7}'+
    '.pmAccRow:focus{outline:2px solid var(--g2);outline-offset:-2px}'+
    '.pmAccMore{font-size:12px;font-weight:700;color:var(--g2);margin-top:8px}'+
    '.pmAccMuted{color:#7b8b82;font-size:11px;font-weight:400;margin-top:2px}'+
    '.pmAccOk{color:#08734a;font-weight:700}'+
    '.pmAccNo{color:#a33a1f;font-weight:700}'+
    '.pmAccOpen{display:inline-block;background:#fff3d6;color:#6b4b00;border-radius:999px;padding:0 7px;font-size:11px;font-weight:700}'+
    '.pmAccKind{display:inline-block;border-radius:999px;padding:2px 9px;font-size:11px;font-weight:800;vertical-align:middle}'+
    '.k-buyer{background:#e7f2e9;color:#1d5a3a}.k-seller{background:#e6eefb;color:#1f4a8a}.k-vet{background:#f3e9dd;color:#4b342e}.k-admin{background:#f1e8fb;color:#5a2a8a}'+
    '.pmAccCards{display:none}'+
    '.pmAccGrid{grid-template-columns:1fr 1fr;margin-bottom:0}'+
    '.pmAccStats{grid-template-columns:repeat(auto-fill,minmax(170px,1fr));margin-bottom:18px}'+
    '.pmAccStat strong{font-size:24px}.pmAccStat.hot{border-color:#ecc77a;background:#fffaf0}'+
    '.pmAccCharts{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:18px 26px}.pmAccCharts>div{min-width:0}'+
    '.pmAccCharts h3{font-size:12px;color:#36493d;margin:0 0 8px;font-weight:800}'+
    '.pmWide{grid-column:1/-1}'+
    '.pmBars{display:flex;gap:3px;align-items:flex-end;height:120px;border-bottom:1px solid var(--line);padding-bottom:2px}'+
    '.pmBar{flex:1;display:flex;flex-direction:column;align-items:center;height:100%;min-width:0}'+
    '.pmBarCol{flex:1;width:100%;display:flex;align-items:flex-end;justify-content:center}'+
    '.pmBarCol span{display:block;width:70%;max-width:22px;background:var(--g2);border-radius:4px 4px 0 0}'+
    '.pmBar small{font-size:9px;color:#7b8b82;margin-top:3px;white-space:nowrap;overflow:visible;max-width:100%}'+
    '.pmDev{margin-bottom:10px}.pmDevTop{display:flex;justify-content:space-between;font-size:12px;color:#36493d;margin-bottom:4px}'+
    '.pmDevBar{height:8px;background:#eef3ef;border-radius:999px;overflow:hidden}.pmDevBar span{display:block;height:100%;background:var(--g2)}'+
    '@media(max-width:700px){.pmAccTable{display:none}.pmAccCards{display:block}#pmAccQ{max-width:none}.pmAccGrid{grid-template-columns:1fr}.pmAccCharts{grid-template-columns:minmax(0,1fr)}.pmAccStats{grid-template-columns:1fr 1fr}.pmAccStat strong{font-size:20px}.pmBar:nth-child(odd) small{visibility:hidden}.pmWide .pmBar small{visibility:hidden}.pmWide .pmBar:nth-child(5n+1) small{visibility:visible}}';
  document.head.appendChild(css);
})();
