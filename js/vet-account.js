/* Paw Mart · Usuario «Clínicas y Veterinarios» (pedido de Ángelo, 01-01-2027).
   Tercer tipo de usuario junto a comprador y vendedor. Una persona usa UNA sola cuenta:
   si ya compra o vende, suma este perfil y cambia de panel con un botón.
   - Opción en «Cuenta» y su propio ingreso y registro.
   - Panel propio: estado de la revisión, ficha y lugar para horarios y solicitudes.
   Apagado en pawmart.cl hasta que existan las tablas (ver js/vet-store.js). En la prueba
   local la cuenta es simulada: no se crea nada en Supabase. */
(function(){
  'use strict';
  var V=window.PMVet;if(!V||!V.on)return;
  function $(id){return document.getElementById(id)}
  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function sess(){return typeof getSession==='function'?getSession():null}
  var NAME=V.NAME,VIEW=null,HAS=false,M=null,dash=$('dashboard');

  /* ---------- elegir el tipo de cuenta ---------- */
  var choices=document.querySelector('#accountChoice .roleChoices');
  if(choices&&!$('pmChooseVet')){
    var cb=document.createElement('button');cb.type='button';cb.className='green';cb.id='pmChooseVet';cb.textContent='🩺 '+NAME;
    cb.addEventListener('click',function(){chooseRole('vet')});choices.appendChild(cb);
  }

  /* ---------- ingreso y registro ---------- */
  var foot=document.querySelector('#auth .authFootnote'),footText=foot?foot.textContent:'';
  function paintAuth(){
    if(foot)foot.textContent=role==='vet'?'Tu cuenta queda protegida con tu correo y contraseña. Paw Mart revisa cada inscripción.':footText;
    if(role!=='vet')return;
    $('authTitle').textContent=NAME;
    $('authDesc').textContent=mode==='register'?'Crea tu cuenta y luego completa tu inscripción en tres pasos. Paw Mart la revisa antes de mostrar tu ficha.':'Entra a tu panel. Si ya compras o vendes en Paw Mart, usa esa misma cuenta.';
    $('buyerExtra').style.display=mode==='register'?'block':'none';
    if(mode==='register')$('authAction').textContent='Crear cuenta y seguir';
  }
  var baseAuth=openAuth;openAuth=function(){var o=baseAuth.apply(this,arguments);paintAuth();return o};
  var baseMode=setMode;setMode=function(){var o=baseMode.apply(this,arguments);paintAuth();return o};
  var baseFeed=showAuthFeedback;
  showAuthFeedback=function(t,m){
    if(role==='vet'){
      if(t==='Revisa tu correo')return baseFeed.call(this,t,'Te enviamos un enlace para confirmar tu cuenta. Después entra aquí, en «'+NAME+'», y completa tu inscripción.');
      if(sess()){closeModal('auth');updateAccountHeader();VIEW='vet';openMyProfile();return}   // vendedor con solicitud pendiente
    }
    return baseFeed.apply(this,arguments);
  };
  var baseSubmit=authSubmit;
  authSubmit=async function(e){
    if(role!=='vet')return baseSubmit.apply(this,arguments);
    VIEW='vet';
    if(!V.demo)return baseSubmit.apply(this,arguments);
    // Prueba: cuenta simulada, sin llamar a Supabase.
    e.preventDefault();
    var em=$('email').value.trim().toLowerCase(),nm=$('name').value.trim();
    currentUser={id:'demo:'+em,role:'buyer',email:em,name:nm||em,profile:{role:'buyer',full_name:nm,email:em,phone:$('buyerPhone').value.trim()},application:null};
    try{sessionStorage.setItem('pmVetDemoUser',JSON.stringify(currentUser))}catch(x){}
    $('authForm').reset();updateAccountHeader();closeModal('auth');openMyProfile();
  };
  if(V.demo){
    try{var saved=JSON.parse(sessionStorage.getItem('pmVetDemoUser')||'null');if(saved&&!sess()){currentUser=saved;setTimeout(updateAccountHeader,0)}}catch(x){}
  }
  var baseOut=logout;
  logout=async function(){VIEW=null;HAS=false;M=null;try{sessionStorage.removeItem('pmVetDemoUser')}catch(x){}show('base');paintSwitch();return baseOut.apply(this,arguments)};

  /* ---------- panel ---------- */
  var bar=document.createElement('div');bar.id='pmProfiles';bar.className='vpProfiles';bar.hidden=true;bar.setAttribute('role','group');bar.setAttribute('aria-label','Elige tu panel');
  var home=document.createElement('div');home.id='pmVetDash';home.className='vpGrid';home.hidden=true;
  dash.querySelector('.dashTop').insertAdjacentElement('afterend',bar);bar.insertAdjacentElement('afterend',home);
  function baseLabel(){var s=sess();return s&&(s.role==='seller'||s.role==='applicant')?'Vendedor':'Comprador'}
  function show(v){
    var vet=v==='vet';dash.classList.toggle('vpOn',vet);home.hidden=!vet;
    if(vet){$('dashTitle').textContent=NAME;$('dashSubtitle').textContent=(sess()||{}).email||'';document.body.classList.remove('pmSellerDash')}
  }
  function paintSwitch(){
    var on=!!sess()&&(HAS||VIEW==='vet'),vet=dash.classList.contains('vpOn');bar.hidden=!on;
    bar.innerHTML=!on?'':'<span>Tu panel:</span><button type="button" data-v="base" aria-pressed="'+!vet+'">'+baseLabel()+'</button><button type="button" data-v="vet" aria-pressed="'+vet+'">'+NAME+'</button>';
  }
  bar.addEventListener('click',function(e){var b=e.target.closest('button[data-v]');if(!b)return;VIEW=b.getAttribute('data-v');openMyProfile()});

  var ST={submitted:['','Tu inscripción está en revisión','Paw Mart está comprobando tu título y tus datos. Te avisaremos por correo.'],
    needs_info:['warn','Falta un dato',''],approved:['ok','Tu ficha está en la tienda','Los clientes ya te ven en «Servicios veterinarios».'],
    rejected:['bad','Tu inscripción no fue aprobada',''],suspended:['bad','Tu ficha está suspendida','']};
  function steps(s){
    var at={none:0,submitted:1,needs_info:1,approved:3,rejected:1,suspended:2}[s];
    return '<ol class="vpSteps">'+['Inscripción enviada','Título y datos revisados','Ficha en la tienda'].map(function(t,i){return '<li class="'+(i<at?'done':i===at?'now':'')+'"><span aria-hidden="true">'+(i<at?'✓':i+1)+'</span>'+t+'</li>'}).join('')+'</ol>';
  }
  function row(k,v){return '<div><dt>'+k+'</dt><dd>'+esc(v||'—')+'</dd></div>'}
  function paint(){
    var m=M,s=m?m.status:'none',c=m&&m.kind==='clinica',top;
    if(!m)top='<section class="vpCard vpState"><h2>Completa tu inscripción</h2><p>Son tres pasos: tus datos, tu título y tu ficha. Cuando la envíes, Paw Mart la revisa.</p>'+steps('none')+'<button type="button" class="vsBtn" data-vp="signup">Empezar inscripción</button></section>';
    else{
      var x=ST[s];
      top='<section class="vpCard vpState '+x[0]+'"><h2>'+x[1]+'</h2><p>'+(m.notes?(s==='needs_info'?'Paw Mart te pide: ':'Motivo: ')+esc(m.notes):x[2])+'</p>'+steps(s)+(s==='needs_info'?'<button type="button" class="vsBtn" data-vp="fix">Corregir y enviar</button>':'')+'</section>';
    }
    var ficha=!m?'':'<section class="vpCard" id="vpFicha"><h2>Mi ficha</h2><p class="vpHint">Esto es lo que ven los clientes'+(s==='approved'?'':' cuando te aprobemos')+'.</p>'+
      '<div class="vsPrev"><h4>'+esc(m.display_name)+'</h4><p>'+esc(c?m.address+', Talca':'Atiende en: '+(m.zones||[]).join(' · '))+'</p>'+(c&&m.home_visits?'<p>Visitas a domicilio: '+esc((m.zones||[]).join(' · '))+'</p>':'')+'<p>'+esc((m.specs||[]).join(' · '))+'</p><p>'+esc(m.services)+'</p>'+(m.bio?'<p>'+esc(m.bio)+'</p>':'')+'</div>'+
      '<h3>Solo lo ven tú y Paw Mart</h3><dl class="vpData">'+row(c?'Razón social':'Nombre',m.legal_name)+row('RUT',V.fmtRut(m.rut))+(c?row('Veterinario responsable',m.vet_name):'')+row('Teléfono',m.phone)+row('Título',m.university+', '+m.degree_year)+row('Documento',m.proof_file)+'</dl>'+
      (s==='submitted'||s==='approved'?'<button type="button" class="vsBtn sec" data-vp="fix">Cambiar mis datos</button>'+(s==='approved'?'<p class="vpHint">Si cambias algo, Paw Mart lo revisa otra vez y tu ficha se oculta mientras tanto.</p>':''):'')+'</section>';
    var soon='<div class="vpTwo"><section class="vpCard" id="vpHoras"><h2>Mis horarios <span class="vpSoon">Próximamente</span></h2><p>Aquí marcarás los días y horas en que atiendes.</p></section>'+
      '<section class="vpCard" id="vpSolic"><h2>Solicitudes de hora <span class="vpSoon">Próximamente</span></h2><p>Aquí verás quién te pide hora y podrás responder.</p></section></div>';
    home.innerHTML='<nav class="vpNav" aria-label="'+NAME+'"><button type="button" data-go="top">Resumen</button>'+(m?'<button type="button" data-go="vpFicha">Mi ficha</button>':'')+'<button type="button" data-go="vpHoras">Mis horarios</button><button type="button" data-go="vpSolic">Solicitudes</button><button type="button" data-vp="data">Mis datos y contraseña</button><button type="button" data-vp="out">Cerrar sesión</button></nav>'+
      '<div class="vpMain">'+(V.demo?'<p class="vsDemo">Vista de prueba: la cuenta es simulada y nada se envía ni se publica.</p>':'')+top+ficha+soon+'</div>';
  }
  home.addEventListener('click',function(e){
    var g=e.target.closest('[data-go]'),b=e.target.closest('[data-vp]');
    if(g){var k=g.getAttribute('data-go');if(k==='top')window.scrollTo({top:0,behavior:'smooth'});else{var t=$(k);if(t)t.scrollIntoView({behavior:'smooth',block:'start'})}return}
    if(!b)return;var a=b.getAttribute('data-vp');
    if(a==='signup')window.pmVetSignup();else if(a==='fix')window.pmVetSignup(true);else if(a==='out')logout();
    else if(a==='data'){VIEW='base';openMyProfile();showProfileData()}
  });
  async function refresh(){
    if(!sess())return;
    try{HAS=await V.hasProfile();if(!HAS&&VIEW==='vet'){await V.start();HAS=true}M=HAS?await V.mine():null}catch(x){M=null}
    if(VIEW===null&&HAS&&baseLabel()==='Comprador'&&dash.classList.contains('show'))VIEW='vet';
    if(VIEW==='vet'){paint();show('vet')}
    paintSwitch();
  }
  window.pmVetRefresh=function(){return refresh()};
  var baseOpen=openMyProfile;
  openMyProfile=function(){
    var s=sess();
    if(s&&VIEW==='vet'){
      $('store').style.display='none';dash.classList.add('show');home.innerHTML='<p class="vpHint">Cargando…</p>';show('vet');paintSwitch();window.scrollTo(0,0);refresh();return;
    }
    show('base');var o=baseOpen.apply(this,arguments);refresh();return o;
  };
  // «Mis pedidos», «Mis datos» y los avisos viven en el panel de comprador o vendedor.
  ['showMyOrders','showProfileData'].forEach(function(n){var b=window[n];if(typeof b!=='function')return;window[n]=function(){if(dash.classList.contains('vpOn')){VIEW='base';openMyProfile()}return b.apply(this,arguments)}});
  document.addEventListener('click',function(e){if(dash.classList.contains('vpOn')&&e.target.closest&&e.target.closest('#pmBell')){VIEW='base';openMyProfile()}},true);

  /* Entrada única: «Inscríbete aquí» y pawmart.cl/#veterinarios */
  window.pmVetEnter=function(m){
    if(sess()){VIEW='vet';openMyProfile();return}
    openAuth('vet');setMode(m||'login');
  };
})();
