/* Paw Mart · «Mercado Pago» en el panel del vendedor.
   Muestra, venta por venta, en qué va el pago: lo que paga el comprador por
   los productos de la tienda, la comisión de Paw Mart y lo que recibe el
   vendedor. Solo lee lo que la base ya registra: list_my_sales (únicamente
   las ventas de la tienda con sesión) y los cobros de get_my_plan (de ahí
   sale la fecha en que se confirmó el pago). No guarda ni pide cuentas.
   Se carga antes de seller-panel.js, que lo ubica en su sección. */
(function(){
  'use strict';
  function $(id){return document.getElementById(id)}
  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function client(){return typeof sb!=='undefined'&&sb?sb:null}
  function sess(){return typeof getSession==='function'?getSession():null}
  function clp(v){var n=Number(v);return v==null||v===''||!isFinite(n)?'Por definir':'$'+n.toLocaleString('es-CL',{maximumFractionDigits:0})}
  function pct(v){return v==null?'':String(Number(v)).replace('.',',')+' %'}
  function day(v){return v?new Date(v).toLocaleDateString('es-CL',{timeZone:'America/Santiago',day:'2-digit',month:'2-digit',year:'numeric'}):''}
  var panel=document.querySelector('#dashboard .panel');if(!panel)return;

  var ST={
    wait:{t:'Esperando pago',c:''},
    due:{t:'Pago confirmado',c:'hot'},
    done:{t:'Retirado',c:'ok'},
    off:{t:'Anulada',c:'warn'}
  };
  var ROWS=[],RATE=null,FILTER='all',RUN=0;

  var sec=document.createElement('section');sec.id='pmMpSection';sec.className='profileData';sec.style.display='none';
  sec.innerHTML='<h2>Mercado Pago</h2><div id="pmMpContent"></div>';
  panel.appendChild(sec);

  /* En qué va cada venta, para esta tienda (un pedido puede tener varias tiendas). */
  function stateOf(o){
    if(o.status==='cancelled'||o.status==='refunded')return 'off';
    if(o.status==='pending')return 'wait';
    if(o.picked_up_at||o.status==='dispatched'||o.status==='delivered')return 'done';
    return 'due';
  }
  function toRow(o,paidOn){
    var p=o.payout||{},base=p.base!=null?Number(p.base):(o.items||[]).reduce(function(v,i){return v+(Number(i.line_total)||0)},0);
    return {code:o.code,at:o.created_at,paid:paidOn[o.code]||null,picked:o.picked_up_at||null,st:stateOf(o),refunded:o.status==='refunded',
      items:o.items||[],base:base,rate:p.commission_percent,fee:p.commission,net:p.payout};
  }
  function sum(st){
    var l=ROWS.filter(function(r){return r.st===st}),open=l.some(function(r){return r.net==null});
    return {n:l.length,v:open?null:l.reduce(function(v,r){return v+Number(r.net)},0)};
  }
  function nSales(n){return n===1?'1 venta':n+' ventas'}

  function intro(){
    return '<div class="pmMpHow"><ol><li><b>El comprador paga</b> por transferencia a la cuenta de Mercado Pago de Paw Mart.</li>'+
      '<li><b>Paw Mart confirma el pago</b> y tu venta pasa a «Pago confirmado».</li>'+
      '<li><b>Al retirar en tu tienda, Paw Mart te paga</b> el precio de venta menos la comisión'+(RATE!=null?' de '+pct(RATE):'')+'.</li></ol></div>';
  }
  function tile(st,label,sub){
    var s=sum(st),on=FILTER===st;
    return '<button type="button" class="pmMpTile '+(s.n?ST[st].c:'')+'" data-mpf="'+st+'" aria-pressed="'+on+'"><span>'+esc(label)+'</span><strong>'+clp(s.v)+'</strong><small>'+nSales(s.n)+' · '+esc(sub)+'</small></button>';
  }
  function dates(r){
    var l=['Pedido: '+day(r.at)];
    if(r.st!=='wait'&&r.st!=='off'&&r.paid)l.push('Pago confirmado: '+day(r.paid));
    if(r.picked)l.push('Retirado: '+day(r.picked));
    return l.map(function(t){return '<small>'+esc(t)+'</small>'}).join('');
  }
  function row(r){
    var s=ST[r.st],off=r.st==='off';
    return '<article class="pmMpRow'+(off?' off':'')+'"><div class="pmMpId"><b>'+esc(r.code)+'</b>'+dates(r)+'</div>'+
      '<div class="pmMpItems">'+r.items.map(function(i){return '<span>'+esc(i.quantity)+' × '+esc(i.product_name)+'</span>'}).join('')+'</div>'+
      '<div class="pmMpSt"><span class="pmBadge '+s.c+'">'+(r.refunded?'Reembolsada':s.t)+'</span></div>'+
      '<div class="pmMpNum"><em>Precio de venta</em><span>'+clp(r.base)+'</span></div>'+
      '<div class="pmMpNum"><em>Comisión'+(r.rate!=null&&!off?' ('+pct(r.rate)+')':'')+'</em><span>'+(off?'—':(r.fee==null?'Por definir':(Number(r.fee)?'− ':'')+clp(r.fee))+(r.rate!=null?'<small class="pmMpPct">'+pct(r.rate)+'</small>':''))+'</span></div>'+
      '<div class="pmMpNum net"><em>'+(r.st==='done'||off?'Lo que recibes':'Recibirás')+'</em><span>'+(off?'$0':clp(r.net))+'</span></div></article>';
  }
  function paint(){
    var out=$('pmMpContent');if(!out)return;
    if(!ROWS.length){out.innerHTML=intro()+'<p>Aún no tienes ventas. Cuando vendas, aquí verás el estado de cada pago.</p>';return}
    var list=ROWS.filter(function(r){return FILTER==='all'||r.st===FILTER});
    var chips=[['all','Todas',ROWS.length]].concat(Object.keys(ST).map(function(k){return [k,ST[k].t,sum(k).n]}));
    out.innerHTML=intro()+
      '<div class="pmMpTiles">'+tile('wait','Esperando pago','el comprador aún no paga o falta confirmarlo')+tile('due','Por recibir','te lo pagamos al retirar')+tile('done','Retirado','se paga al momento del retiro')+'</div>'+
      '<div class="pmMpChips" role="group" aria-label="Filtrar ventas por estado">'+chips.map(function(c){return '<button type="button" data-mpf="'+c[0]+'" aria-pressed="'+(FILTER===c[0])+'">'+esc(c[1])+' <b>'+c[2]+'</b></button>'}).join('')+'</div>'+
      '<div class="pmMpList"><div class="pmMpHead" aria-hidden="true"><span>Pedido</span><span>Productos</span><span>Estado</span><span>Precio de venta</span><span>Comisión</span><span>Recibes</span></div>'+
      (list.length?list.map(row).join(''):'<p class="pmMpNone">No tienes ventas en este estado.</p>')+'</div>'+
      '<p class="pmHint">Los montos son solo de tus productos: el despacho lo paga el comprador aparte y no se te descuenta.</p>'+
      '<div class="pmMpActs"><button type="button" class="navbtn" id="pmMpSales">Ver Mis ventas y códigos de retiro</button><button type="button" class="navbtn" id="pmMpHelp">¿Un monto no coincide? Escríbenos</button></div>';
  }
  sec.addEventListener('click',function(e){
    var b=e.target.closest('button');if(!b)return;
    if(b.id==='pmMpSales'){if(window.pmOpenSellerSection)window.pmOpenSellerSection('sales');return}
    if(b.id==='pmMpHelp'){if(typeof openHelp==='function')openHelp();return}
    if(b.id==='pmMpRetry'){show();return}
    var f=b.getAttribute('data-mpf');if(!f)return;
    var tileHit=b.classList.contains('pmMpTile');
    FILTER=tileHit&&FILTER===f?'all':f;paint();
    var again=sec.querySelector((tileHit?'.pmMpTiles':'.pmMpChips')+' [data-mpf="'+f+'"]');if(again)again.focus({preventScroll:true});
  });

  async function show(){
    var out=$('pmMpContent'),c=client(),s=sess(),run=++RUN;if(!out)return;
    ROWS=[];RATE=null;FILTER='all';
    if(!c||!s||s.role!=='seller'){out.innerHTML='<p>Inicia sesión con tu cuenta de vendedor para ver tus pagos.</p>';return}
    out.innerHTML='<p>Cargando…</p>';
    var r,pl;
    try{var both=await Promise.all([c.rpc('list_my_sales'),c.rpc('get_my_plan')]);r=both[0];pl=both[1]}catch(e){r={error:e};pl={}}
    if(run!==RUN)return;
    var now=sess();if(!now||now.id!==s.id){out.innerHTML='';return}
    if(r.error){console.error(r.error);out.innerHTML='<p>No pudimos cargar tus pagos.</p><button type="button" class="navbtn" id="pmMpRetry">Intentar de nuevo</button>';return}
    var plan=pl&&!pl.error&&pl.data||{},paidOn={};
    RATE=plan.commission_percent==null?null:plan.commission_percent;
    /* La comisión se registra en el mismo momento en que Paw Mart confirma el pago. */
    (plan.charges||[]).forEach(function(x){if(x.kind==='commission'&&x.order_code)paidOn[x.order_code]=x.created_at});
    ROWS=(Array.isArray(r.data)?r.data:[]).map(function(o){return toRow(o,paidOn)});
    paint();
  }
  window.pmShowMercadoPago=show;

  var css=document.createElement('style');
  css.textContent=
    '#pmMpSection{container-type:inline-size}'+
    '.pmMpHow{margin:10px 0 14px;padding:12px 16px;border-radius:12px;background:var(--pmGr-eef6f0,#eef6f0);border:1px solid var(--pmGr-d6e8db,#d6e8db)}.pmMpHow ol{margin:0;padding-left:20px;display:grid;gap:6px;color:#36493d;font-size:14px;line-height:1.45}'+
    '.pmMpTiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:0 0 14px}'+
    '.pmMpTile{display:flex;flex-direction:column;justify-content:flex-start;text-align:left;background:#fff;border:1px solid #e2eae4;border-radius:14px;padding:14px;color:var(--ink);cursor:pointer}.pmMpTile:hover,.pmMpTile[aria-pressed=true]{border-color:var(--pmGr-08734a,#08734a)}.pmMpTile[aria-pressed=true]{box-shadow:inset 0 0 0 1px var(--pmGr-08734a,#08734a)}'+
    '.pmMpTile span{display:block;font-size:13px;font-weight:700;color:#5b6b62}.pmMpTile strong{display:block;margin-top:8px;font-size:25px;line-height:1.1;color:var(--g)}.pmMpTile small{display:block;margin-top:5px;font-size:12px;line-height:1.35;color:#5b6b62}'+
    '.pmMpTile.hot{background:#fff7ef;border-color:#f5b27a}.pmMpTile.hot strong{color:#b4540a}'+
    '.pmMpChips{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 12px}.pmMpChips button{min-height:36px;padding:7px 13px;border-radius:20px;border:1px solid #dbe5de;background:#fff;color:#36493d;font-size:13px;font-weight:600;cursor:pointer}.pmMpChips button[aria-pressed=true]{background:var(--g);border-color:var(--g);color:#fff}'+
    '.pmMpHead,.pmMpRow{display:grid;grid-template-columns:172px minmax(0,1fr) 122px 94px 84px 78px;gap:10px}'+
    '.pmMpHead{padding:8px 12px;font-size:12px;font-weight:700;color:#5b6b62;border-bottom:1px solid #e2eae4}.pmMpHead span:nth-child(n+4){text-align:right}'+
    '.pmMpRow{padding:13px 12px;border-bottom:1px solid #eef2ee;align-items:start;font-size:14px}'+
    '.pmMpId b{display:block;color:var(--g);font-size:13.5px;white-space:nowrap}.pmMpId small{display:block;white-space:nowrap;margin-top:3px;font-size:12px;color:#5b6b62}.pmMpItems span{display:block;line-height:1.4;overflow-wrap:anywhere}.pmMpItems span+span{margin-top:3px}'+
    '.pmMpNum{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}.pmMpNum em{display:none;font-style:normal}.pmMpNum.net span{font-weight:800;color:var(--g)}.pmMpPct{display:block;font-size:12px;color:#5b6b62}'+
    '.pmMpRow.off{color:#6b7a71}.pmMpRow.off .pmMpId b,.pmMpRow.off .net span{color:inherit}.pmMpNone{padding:14px 12px;margin:0}'+
    '#pmMpSection .pmHint{margin:14px 0 0}.pmMpActs{display:flex;flex-wrap:wrap;gap:10px;margin-top:12px}#pmMpSection .pmMpActs button,#pmMpRetry{min-height:42px;padding:9px 14px;border:1px solid #cfdcd3;border-radius:10px;background:#fff;color:var(--g);font-size:14px;font-weight:700}'+
    /* Panel angosto (celular o tableta con menú al lado): cada venta es una ficha */
    '@container (max-width:719px){.pmMpHead{display:none}.pmMpList{display:grid;gap:10px}.pmMpRow{grid-template-columns:minmax(0,1fr) auto;gap:8px 12px;border:1px solid #e2eae4;border-radius:12px;padding:13px}.pmMpSt{grid-column:2;grid-row:1}.pmMpItems{grid-column:1/-1}'+
      '.pmMpNum{grid-column:1/-1;display:flex;justify-content:space-between;gap:12px;white-space:normal}.pmMpNum em{display:block;color:#5b6b62}.pmMpPct{display:none}.pmMpItems+.pmMpSt+.pmMpNum{border-top:1px solid #eef2ee;padding-top:9px}.pmMpNum.net{font-size:16px}}'+
    /* Muy angosto: la etiqueta va sobre el número de pedido, para no taparlo */
    '@container (max-width:399px){.pmMpRow{grid-template-columns:minmax(0,1fr)}.pmMpSt{grid-column:1;grid-row:1}.pmMpId{grid-row:2}}'+
    '@container (max-width:519px){.pmMpTiles{grid-template-columns:1fr;gap:8px}.pmMpTile{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:2px 10px;padding:12px}.pmMpTile strong{margin:0;font-size:20px;grid-column:2;grid-row:1/3}.pmMpTile small{margin-top:2px}.pmMpActs button{width:100%}}';
  document.head.appendChild(css);
})();
