/* Campanita de avisos (02-01-2027, pedido de Ángelo): cada correo de la agenda aparece también aquí,
   con número sin leer, lista y enlace a la hora. Usa los avisos que ya existían (js/social.js) y no
   crea otra campanita. Además:
   - Abre los enlaces de los correos (pawmart.cl/#hora/… y #panel/…): pide entrar con la cuenta y
     lleva a esa hora. Abrir el enlace nunca confirma nada: se responde con los botones de siempre.
   - Número en el ícono de la app instalada: Windows y Mac (Chrome o Edge) y iPhone/iPad 16.4 o más
     con permiso de avisos. En Android el sistema muestra un punto cuando hay una notificación.
   - Avisos con la app cerrada: solo si hay clave pública (PUSH_KEY) y cada persona los activa. */
(function(){
  'use strict';
  var PUSH_KEY='';   // clave pública para avisar con la app cerrada; vacía = esa parte no se muestra
  if(/^(127\.0\.0\.1|localhost)$/.test(location.hostname)&&window.PM_PUSH_TEST)PUSH_KEY=window.PM_PUSH_TEST;
  var KEEP='pmAviso',LINK=/^#(?:hora\/(cliente|veterinario|clinica)\/([0-9a-f-]{36})|panel\/(veterinario|clinica))$/;
  var BELL='<svg class="pmIco" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 2.2c.9 0 1.6.7 1.6 1.5v.6c3 .7 5 3.2 5 6.4v3.6l1.7 2.6c.5.8 0 1.8-1 1.8H4.7c-1 0-1.5-1-1-1.8l1.7-2.6v-3.6c0-3.2 2-5.7 5-6.4v-.6c0-.8.7-1.5 1.6-1.5z" fill="#f4b65f"/><path d="M5.4 14.3h13.2l1.3 2H4.1z" fill="#e2934a"/><path d="M9.3 20h5.4a2.7 2.7 0 0 1-5.4 0z" fill="#8a5a3c"/><path d="M8.3 10.3c.1-1.9 1.1-3.2 2.6-3.8" fill="none" stroke="#fdebdd" stroke-width="1.3" stroke-linecap="round"/></svg>';
  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function sess(){return typeof getSession==='function'?getSession():null}
  function client(){return typeof sb!=='undefined'&&sb?sb:null}
  function ago(d){var m=Math.round((Date.now()-new Date(d))/60000);if(m<1)return 'Recién';if(m<60)return 'Hace '+m+' min';if(m<1440)return 'Hace '+Math.round(m/60)+' h';return new Date(d).toLocaleDateString('es-CL',{day:'numeric',month:'short',timeZone:'America/Santiago'})}

  /* ---------- número en el ícono de la app ---------- */
  function badge(n){try{if(n>0&&navigator.setAppBadge)navigator.setAppBadge(n).catch(function(){});else if(navigator.clearAppBadge)navigator.clearAppBadge().catch(function(){})}catch(e){}}

  /* ---------- lista ---------- */
  var box=null,ITEMS=null,MSG='',host=null,PUSH='';
  function make(){
    if(box)return;
    box=document.createElement('div');box.className='pmBellBox';box.id='pmBellBox';box.hidden=true;box.setAttribute('role','dialog');box.setAttribute('aria-label','Avisos');
    document.body.appendChild(box);
    box.addEventListener('click',function(e){var b=e.target.closest('[data-n]');if(b)act(b.getAttribute('data-n'),b.getAttribute('data-v'))});
    document.addEventListener('mousedown',function(e){if(!box.hidden&&!box.contains(e.target)&&!(e.target.closest&&e.target.closest('#pmBell')))close()});
    document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!box.hidden){close();if(host)host.focus()}});
    window.addEventListener('resize',place);window.addEventListener('scroll',place,{passive:true});
  }
  function place(){
    if(!box||box.hidden)return;var b=document.getElementById('pmBell');if(!b)return;
    var r=b.getBoundingClientRect(),w=Math.min(380,innerWidth-16),top=Math.max(8,Math.min(r.bottom+10,innerHeight-240));
    box.style.width=w+'px';box.style.left=Math.max(8,Math.min(r.right-w,innerWidth-w-8))+'px';box.style.top=top+'px';box.style.maxHeight=(innerHeight-top-12)+'px';
  }
  function paint(){
    var h='<div class="pmBellHead"><h2 tabindex="-1">Avisos</h2>'+(ITEMS&&ITEMS.some(function(n){return !n.read})?'<button type="button" class="pmBellLink" data-n="all">Marcar como leídos</button>':'')+'<button type="button" class="pmBellX" data-n="close" aria-label="Cerrar">×</button></div>';
    if(MSG)h+='<p class="pmBellEmpty" role="alert">'+esc(MSG)+'</p>';
    else if(!ITEMS)h+='<p class="pmBellEmpty" role="status">Cargando…</p>';
    else if(!ITEMS.length)h+='<p class="pmBellEmpty">No tienes avisos todavía. Aquí verás las novedades de tus horas, pedidos y favoritos.</p>';
    else h+='<ul>'+ITEMS.map(function(n){return '<li><button type="button" class="pmBellItem'+(n.read?'':' new')+'" data-n="go" data-v="'+esc(n.id)+'"><b>'+(n.read?'':'<span class="pmBellDot" role="img" aria-label="Sin leer"></span>')+esc(n.title)+'</b>'+(n.body?'<span>'+esc(n.body)+'</span>':'')+'<small>'+ago(n.created_at)+'</small></button></li>'}).join('')+'</ul>';
    h+=pushRow()+'<div class="pmBellFoot"><button type="button" class="pmBellLink" data-n="more">Ver todos mis avisos</button></div>';
    box.innerHTML=h;place();
  }
  async function load(){
    MSG='';
    try{var r=await client().rpc('list_my_notifications',{p_limit:12});if(r.error)throw r.error;ITEMS=(r.data||{}).items||[]}
    catch(e){console.error(e);MSG='No pudimos cargar tus avisos. Inténtalo de nuevo en un momento.'}
    if(box&&!box.hidden)paint();
  }
  function open(){
    make();host=document.getElementById('pmBell');if(!box.hidden){close();return}
    box.hidden=false;ITEMS=null;host.setAttribute('aria-expanded','true');paint();box.querySelector('h2').focus({preventScroll:true});load();pushState();
  }
  function close(){if(!box||box.hidden)return;box.hidden=true;var b=document.getElementById('pmBell');if(b)b.setAttribute('aria-expanded','false')}
  async function read(ids){
    var r=await client().rpc('mark_my_notifications_read',{p_ids:ids});if(r.error){console.error(r.error);return}
    (ITEMS||[]).forEach(function(n){if(!ids||ids.indexOf(n.id)>=0)n.read=true});if(window.pmReloadUnread)window.pmReloadUnread();
  }
  /* Al abrir o responder una hora, sus avisos quedan leídos */
  async function seen(link){
    try{var r=await client().rpc('list_my_notifications',{p_limit:50});if(r.error)throw r.error;
      var ids=((r.data||{}).items||[]).filter(function(n){return !n.read&&n.link===link}).map(function(n){return n.id});if(ids.length)await read(ids)}catch(e){console.error(e)}
  }
  if(window.PMVet&&PMVet.rpc){var base=PMVet.rpc;PMVet.rpc=async function(name,args){var o=await base.apply(this,arguments);if(name==='answer_vet_appointment')seen('#hora/'+args.p_as+'/'+args.p_id);return o}}
  function all(){
    if(window.pmVetLeave)window.pmVetLeave();openMyProfile();
    var b=document.querySelector('#dashboard.pmBuyerMode #pmBuyerNav [data-bgo=notices],#dashboard.pmSellerMode #pmSellerNav [data-go=notices]');
    if(b)b.click();else window.showMyNotices();
  }
  function act(k,v){
    if(k==='close'){close();if(host)host.focus()}
    else if(k==='all')read(null).then(paint);
    else if(k==='more'){close();all()}
    else if(k==='push')pushOn();
    else if(k==='pushoff')pushOff().then(function(){pushState()});
    else if(k==='go'){
      var n=ITEMS.filter(function(x){return x.id===v})[0];if(!n)return;close();if(!n.read)read([n.id]);
      if(n.link)go(n.link);
      else if(n.order_code&&typeof showMyOrders==='function')showMyOrders();
      else all()
    }
  }

  /* ---------- abrir una hora desde un aviso o un correo ---------- */
  function note(t){
    var d=document.createElement('div');d.className='pmBellToast';d.setAttribute('role','status');d.textContent=t;document.body.appendChild(d);setTimeout(function(){d.remove()},7000);
  }
  function light(el){
    var d=el.closest('details');if(d)d.open=true;
    el.classList.add('pmHere');el.setAttribute('tabindex','-1');el.scrollIntoView({block:'center',behavior:'smooth'});el.focus({preventScroll:true});setTimeout(function(){el.classList.remove('pmHere')},5000);
  }
  function find(sel,ok,no){var n=0,t=setInterval(function(){var x=document.querySelector(sel);if(x){clearInterval(t);ok(x)}else if(++n>40){clearInterval(t);no()}},200)}
  var OTHER='Esa hora no está en esta cuenta. Entra con la cuenta a la que llegó el correo.';
  function go(link){
    var m=LINK.exec(link);if(!m)return;
    var role=m[1]||m[3],id=m[2];
    if(!sess()){
      try{sessionStorage.setItem(KEEP,link)}catch(e){}
      openAuth(role==='cliente'?'buyer':'vet');if(typeof setMode==='function')setMode('login');
      var d=document.getElementById('authDesc');if(d)d.textContent=id?'Entra con tu cuenta para ver la hora. Nada se confirma hasta que toques un botón.':'Entra con tu cuenta para ver tu panel.';
      return;
    }
    if(id)seen(link);
    if(role==='cliente'){if(window.PMAgenda&&PMAgenda.mine)PMAgenda.mine('',id)}
    else if(window.pmVetPanel)window.pmVetPanel(role).then(function(ok){
      if(!ok){note(id?OTHER:'Esta cuenta no tiene ese panel. Entra con la cuenta a la que llegó el correo.');return}
      if(id)find('#vpSolic [data-id="'+id+'"]',light,function(){note('Esa hora ya no está en tu panel. Las más antiguas dejan de mostrarse.')});
    });
  }
  function fromUrl(){
    if(!LINK.test(location.hash))return;var l=location.hash;
    try{history.replaceState(null,'',location.pathname+location.search)}catch(e){}
    var n=0,t=setInterval(function(){if(sess()||++n>12){clearInterval(t);go(l)}},250);
  }
  window.addEventListener('hashchange',fromUrl);

  /* ---------- avisos con la app cerrada (push) ---------- */
  function b64(s){s=(s+'==='.slice((s.length+3)%4)).replace(/-/g,'+').replace(/_/g,'/');return Uint8Array.from(atob(s),function(c){return c.charCodeAt(0)})}
  function installed(){return matchMedia('(display-mode: standalone)').matches||navigator.standalone===true}
  function ios(){return /iPad|iPhone|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1}
  async function sub(){var r=await navigator.serviceWorker.getRegistration('/');return r&&r.pushManager?r.pushManager.getSubscription():null}
  async function pushState(){
    if(!PUSH_KEY)return;
    if(!('serviceWorker' in navigator)||!('PushManager' in window)||!('Notification' in window))PUSH=ios()&&!installed()?'install':'none';
    else if(Notification.permission==='denied')PUSH='denied';
    else PUSH=Notification.permission==='granted'&&await sub()?'on':'off';
    if(box&&!box.hidden)paint();
  }
  function pushRow(){
    if(!PUSH_KEY||!PUSH||PUSH==='none')return '';
    var t={off:'Recibe estos avisos aunque Paw Mart esté cerrado. <button type="button" class="vsBtn" data-n="push">Activar avisos</button>',
      on:'Los avisos están activados en este equipo. <button type="button" class="pmBellLink" data-n="pushoff">Desactivar</button>',
      denied:'Los avisos están bloqueados en este equipo. Puedes permitirlos en los ajustes del navegador o de la app.',
      wait:'Activando…',fail:'No pudimos activar los avisos. <button type="button" class="pmBellLink" data-n="push">Intentar de nuevo</button>',
      install:'En iPhone, primero agrega Paw Mart a tu pantalla de inicio y ábrelo desde ahí. Después podrás activar los avisos.'}[PUSH];
    return '<div class="pmBellPush" role="status">'+t+'</div>';
  }
  async function pushOn(){
    PUSH='wait';
    try{
      var p=await Notification.requestPermission();   // debe partir de un toque de la persona
      if(p!=='granted'){await pushState();return}
      paint();
      var r=await navigator.serviceWorker.ready,s=await r.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64(PUSH_KEY)}),j=s.toJSON();
      var x=await client().rpc('save_my_push',{p_endpoint:j.endpoint,p_p256dh:j.keys.p256dh,p_auth:j.keys.auth});if(x.error){await s.unsubscribe();throw x.error}
      PUSH='on';
    }catch(e){console.error(e);PUSH='fail'}
    paint();
  }
  async function pushOff(){
    try{var s=await sub();if(!s)return;var c=client();if(c&&sess())await c.rpc('remove_my_push',{p_endpoint:s.endpoint});await s.unsubscribe()}catch(e){console.error(e)}
  }
  if('serviceWorker' in navigator)navigator.serviceWorker.addEventListener('message',function(e){
    var d=e.data||{};if(d.pm==='aviso'&&window.pmReloadUnread)window.pmReloadUnread();if(d.pm==='abrir')go(String(d.link||''));
  });
  // Al cerrar sesión, este equipo deja de recibir los avisos de esa persona.
  if(typeof logout==='function'){var out=logout;logout=async function(){close();badge(0);if(PUSH_KEY)await pushOff();return out.apply(this,arguments)}}

  window.PMNotices={BELL:BELL,open:open,go:go,badge:badge,light:light,find:find,note:note,OTHER:OTHER};
  if(typeof updateAccountHeader==='function'){var head=updateAccountHeader;updateAccountHeader=function(){
    var o=head.apply(this,arguments);if(!sess())close();
    else{var l='';try{l=sessionStorage.getItem(KEEP)||'';sessionStorage.removeItem(KEEP)}catch(e){}if(l)setTimeout(function(){go(l)},50)}
    return o}}
  if(window.pmPaintBell)window.pmPaintBell();
  fromUrl();
})();
