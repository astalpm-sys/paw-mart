/* Paw Mart · Usuario «Clínicas y Veterinarios» (pedido de Ángelo, 01-01-2027), dividido en
   «Veterinario» y «Clínica». Una persona usa UNA sola cuenta: si ya compra o vende, suma este
   perfil; un veterinario con clínica tiene las dos subdivisiones, cada una con su ficha y su
   revisión, y cambia de panel con un botón.
   En la prueba local la cuenta es simulada: no se crea nada en Supabase. */
(function(){
  'use strict';
  var V=window.PMVet;if(!V||!V.on)return;
  function $(id){return document.getElementById(id)}
  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function sess(){return typeof getSession==='function'?getSession():null}
  var NAME=V.NAME,K=V.KINDS,ICO=window.PMVetIcons||{};
  var ABOUT={veterinario:'Atiendes tú, en la casa del cliente.',clinica:'Atienden en su propia dirección.'};
  var NEED={veterinario:['Tu RUT y tu teléfono.','Tu certificado de título, o el Certificado de Profesionales del Registro Civil.','La comuna donde haces visitas.'],
    clinica:['RUT, razón social y dirección de la clínica.','La patente municipal vigente.','El certificado de título del veterinario responsable.']};
  var VIEW=null;            // 'base' (comprador o vendedor), 'pick', 'veterinario' o 'clinica'
  var WANT=null,KINDS=[],M=null,dash=$('dashboard');
  function place(m){return window.PMVetPlace.label({region:m.region||'Maule',commune:m.commune||'Talca'})}
  function isVet(v){return v==='pick'||!!K[v]}

  /* ---------- Cuenta: primero el tipo, luego Veterinario o Clínica ---------- */
  var choice=$('accountChoice'),box=choice.querySelector('.box'),grid=choice.querySelector('.roleChoices');
  var cb=document.createElement('button');cb.type='button';cb.className='green';cb.id='pmChooseVet';cb.innerHTML=(ICO.ambos||'')+'<span>'+NAME+'</span>';grid.appendChild(cb);
  // Comprador y vendedor con dibujos del mismo estilo
  if(ICO.comprador)[['buyer','comprador'],['seller','vendedor']].forEach(function(x){var b=grid.querySelector('button[onclick*="'+x[0]+'"]');if(b)b.innerHTML=ICO[x[1]]+'<span>'+b.textContent.replace(/^[^A-Za-zÁ-ú]+/,'')+'</span>'});
  var sub=document.createElement('div');sub.id='pmVetChoice';sub.hidden=true;
  sub.innerHTML='<h2 tabindex="-1">'+NAME+'</h2><p>¿Cómo atiendes?</p><div class="roleChoices">'+Object.keys(K).map(function(k){return '<button type="button" class="green" data-vk="'+k+'">'+ICO[k]+'<b>'+K[k]+'</b><small>'+ABOUT[k]+'</small></button>'}).join('')+'</div>'+
    '<p class="vcNote">¿Tienes ambos? Parte por uno y después agregas el otro con la misma cuenta.</p><div class="vcLinks"><button type="button" data-vk="login">Ya tengo cuenta</button><button type="button" data-vk="back">‹ Volver</button></div>';
  box.appendChild(sub);
  function stage(on){box.classList.toggle('vcOn',on);sub.hidden=!on;if(on)sub.querySelector('h2').focus()}
  cb.addEventListener('click',function(){stage(true)});
  sub.addEventListener('click',function(e){
    var b=e.target.closest('button[data-vk]');if(!b)return;var k=b.getAttribute('data-vk');
    if(k==='back'){stage(false);return}
    WANT=K[k]?k:null;chooseRole('vet');if(K[k])setMode('register');
  });
  var baseAccount=openAccount;openAccount=function(){stage(false);return baseAccount.apply(this,arguments)};

  /* ---------- ingreso y registro ---------- */
  var foot=document.querySelector('#auth .authFootnote'),footText=foot?foot.textContent:'';
  function paintAuth(){
    if(foot)foot.textContent=role==='vet'?'Tu cuenta queda protegida con tu correo y contraseña. Paw Mart revisa cada inscripción.':footText;
    if(role!=='vet')return;
    $('authTitle').textContent=WANT?K[WANT]:NAME;
    $('authDesc').textContent=mode==='register'?'Crea tu cuenta y luego completa '+(WANT==='clinica'?'la inscripción de tu clínica':'tu inscripción')+' en tres pasos. Paw Mart la revisa antes de mostrar tu ficha.':'Entra a tu panel. Si ya compras o vendes en Paw Mart, usa esa misma cuenta.';
    $('buyerExtra').style.display=mode==='register'?'block':'none';
    if(mode==='register')$('authAction').textContent='Crear cuenta y seguir';
  }
  var baseAuth=openAuth;openAuth=function(r){if(r!=='vet')WANT=null;var o=baseAuth.apply(this,arguments);paintAuth();return o};
  var baseMode=setMode;setMode=function(){var o=baseMode.apply(this,arguments);paintAuth();return o};
  function goVet(){VIEW=WANT||'pick';openMyProfile()}
  var baseFeed=showAuthFeedback;
  showAuthFeedback=function(t,m){
    if(role==='vet'){
      if(t==='Revisa tu correo')return baseFeed.call(this,t,'Te enviamos un enlace para confirmar tu cuenta. Después entra aquí, en «'+NAME+'», y completa tu inscripción.');
      if(sess()){closeModal('auth');updateAccountHeader();goVet();return}   // vendedor con solicitud pendiente
    }
    return baseFeed.apply(this,arguments);
  };
  var baseSubmit=authSubmit;
  authSubmit=async function(e){
    if(role!=='vet')return baseSubmit.apply(this,arguments);
    VIEW=WANT||'pick';try{if(WANT&&mode==='register')localStorage.setItem('pmVetWant',WANT)}catch(x){}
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
  logout=async function(){VIEW=null;WANT=null;KINDS=[];M=null;try{sessionStorage.removeItem('pmVetDemoUser')}catch(x){}show('base');paintSwitch();return baseOut.apply(this,arguments)};

  /* ---------- panel ---------- */
  var bar=document.createElement('div');bar.id='pmProfiles';bar.className='vpProfiles';bar.hidden=true;bar.setAttribute('role','group');bar.setAttribute('aria-label','Elige tu panel');
  var home=document.createElement('div');home.id='pmVetDash';home.className='vpGrid';home.hidden=true;
  dash.querySelector('.dashTop').insertAdjacentElement('afterend',bar);bar.insertAdjacentElement('afterend',home);
  function baseLabel(){var s=sess();return s&&(s.role==='seller'||s.role==='applicant')?'Vendedor':'Comprador'}
  function show(v){
    var on=isVet(v);dash.classList.toggle('vpOn',on);home.hidden=!on;
    if(on){$('dashTitle').textContent=K[v]||NAME;$('dashSubtitle').textContent=(K[v]?NAME+' · ':'')+((sess()||{}).email||'');document.body.classList.remove('pmSellerDash')}
  }
  function paintSwitch(){
    var on=!!sess()&&(KINDS.length>0||isVet(VIEW)),now=dash.classList.contains('vpOn')?VIEW:'base';bar.hidden=!on;if(!on){bar.innerHTML='';return}
    function b(v,t){return '<button type="button" data-v="'+v+'" aria-pressed="'+(now===v)+'">'+t+'</button>'}
    bar.innerHTML='<span>Tu panel:</span>'+b('base',baseLabel())+(KINDS.length?KINDS.map(function(k){return b(k,K[k])}).join(''):b('pick',NAME));
  }
  bar.addEventListener('click',function(e){var b=e.target.closest('button[data-v]');if(!b)return;VIEW=b.getAttribute('data-v');openMyProfile()});

  var ST={submitted:['','Tu inscripción está en revisión','Paw Mart está comprobando tu título y tus datos. Te avisaremos por correo.'],
    needs_info:['warn','Falta un dato',''],approved:['ok','Tu ficha está en la tienda','Los clientes ya te ven en «Servicios veterinarios».'],
    rejected:['bad','Tu inscripción no fue aprobada',''],suspended:['bad','Tu ficha está suspendida','']};
  function steps(s){
    var at={none:0,submitted:1,needs_info:1,approved:3,rejected:1,suspended:2}[s];
    return '<ol class="vpSteps">'+['Inscripción enviada',VIEW==='clinica'?'Patente y título revisados':'Título y datos revisados','Ficha en la tienda'].map(function(t,i){return '<li class="'+(i<at?'done':i===at?'now':'')+'"><span aria-hidden="true">'+(i<at?'✓':i+1)+'</span>'+t+'</li>'}).join('')+'</ol>';
  }
  function row(k,v){return '<div><dt>'+k+'</dt><dd>'+esc(v||'—')+'</dd></div>'}
  var DEMO=V.demo?'<p class="vsDemo">Vista de prueba: la cuenta es simulada y nada se envía ni se publica.</p>':'';
  function nav(items){return '<nav class="vpNav" aria-label="'+NAME+'">'+items+'<button type="button" data-vp="data">Mis datos y contraseña</button><button type="button" data-vp="out">Cerrar sesión</button></nav>'}
  function paintPick(){
    home.innerHTML=nav('')+'<div class="vpMain">'+DEMO+'<section class="vpCard vpState"><h2>¿Cómo atiendes?</h2><p>Elige una opción para empezar. Si tienes ambas, después agregas la otra.</p><div class="vsTypes">'+
      Object.keys(K).map(function(k){return '<button type="button" class="vsType" data-add="'+k+'">'+ICO[k]+'<b>'+K[k]+'</b><span>'+ABOUT[k]+'</span></button>'}).join('')+'</div></section></div>';
  }
  function paint(){
    if(VIEW==='pick'){paintPick();return}
    var m=M,s=m?m.status:'none',c=VIEW==='clinica',top;
    if(!m)top='<section class="vpCard vpState"><h2>'+(c?'Inscribe tu clínica':'Completa tu inscripción')+'</h2><p>Son tres pasos. Cuando la envíes, Paw Mart la revisa. Ten a mano:</p><ul class="vpNeed">'+NEED[VIEW].map(function(x){return '<li>'+x+'</li>'}).join('')+'</ul>'+steps('none')+'<button type="button" class="vsBtn" data-vp="signup">Empezar inscripción</button></section>'+'<button type="button" class="vpLink" data-drop>'+(KINDS.length>1?'Quitar '+K[VIEW]+' de mi cuenta':'¿Te equivocaste? Cambiar a '+K[c?'veterinario':'clinica'])+'</button>';
    else{
      var x=ST[s],txt=c&&s==='submitted'?'Paw Mart está comprobando la patente, la dirección y el título del responsable. Te avisaremos por correo.':x[2];
      top='<section class="vpCard vpState '+x[0]+'"><h2>'+x[1]+'</h2><p>'+(m.notes?(s==='needs_info'?'Paw Mart te pide: ':'Motivo: ')+esc(m.notes):txt)+'</p>'+steps(s)+(s==='needs_info'?'<button type="button" class="vsBtn" data-vp="fix">Corregir y enviar</button>':'')+'</section>';
    }
    var ficha=!m?'':'<section class="vpCard" id="vpFicha"><h2>Mi ficha</h2><p class="vpHint">Esto es lo que ven los clientes'+(s==='approved'?'':' cuando te aprobemos')+'.</p>'+
      '<div class="vsPrev"><h4>'+esc(m.display_name)+'</h4><p>'+esc(c?m.address+', '+place(m):'Atiende en: '+((m.commune||'Talca')==='Talca'?(m.zones||[]).join(' · ')+', ':'')+place(m))+'</p>'+(c&&m.home_visits?'<p>Visitas a domicilio: '+esc((m.zones||[]).join(' · '))+'</p>':'')+'<p>'+esc((m.specs||[]).join(' · '))+'</p><p>'+esc(m.services)+'</p>'+(m.bio?'<p>'+esc(m.bio)+'</p>':'')+'</div>'+
      '<h3>Solo lo ven tú y Paw Mart</h3><dl class="vpData">'+row(c?'Razón social':'Nombre',m.legal_name)+row(c?'RUT de la clínica':'RUT',V.fmtRut(m.rut))+(c?row('Patente municipal',m.license_file)+row('Veterinario responsable',m.vet_name):'')+row('Teléfono',m.phone)+row(c?'Título del responsable':'Título',m.university+', '+m.degree_year)+row('Documento del título',m.proof_file)+'</dl>'+
      (s==='submitted'||s==='approved'?'<button type="button" class="vsBtn sec" data-vp="fix">Cambiar mis datos</button>'+(s==='approved'?'<p class="vpHint">Si cambias algo, Paw Mart lo revisa otra vez y tu ficha se oculta mientras tanto.</p>':''):'')+'</section>';
    var agenda=window.PMAgendaPanel&&m,live=agenda&&s==='approved';
    var soon=live?'<div id="vpAgenda" class="vpMain"></div>':agenda?'<section class="vpCard" id="vpHoras"><h2>Agenda de horas</h2><p>Cuando Paw Mart apruebe tu ficha, aquí marcarás '+(c?'los horarios de la clínica':'tus horarios')+' y responderás las solicitudes.</p></section>':'<div class="vpTwo"><section class="vpCard" id="vpHoras"><h2>'+(c?'Horarios de la clínica':'Mis horarios')+' <span class="vpSoon">Próximamente</span></h2><p>Aquí marcarás los días y horas en que '+(c?'atienden':'atiendes')+'.</p></section>'+
      '<section class="vpCard" id="vpSolic"><h2>Solicitudes de hora <span class="vpSoon">Próximamente</span></h2><p>Aquí verás quién te pide hora y podrás responder.</p></section></div>';
    var other=c?'veterinario':'clinica',add=!m||KINDS.indexOf(other)>=0?'':'<section class="vpCard vpAdd"><p>'+(c?'¿También atiendes a domicilio por tu cuenta?':'¿También tienes una clínica?')+' Se agrega a esta misma cuenta, con su propia ficha.</p><button type="button" class="vsBtn sec" data-add="'+other+'">Agregar '+K[other]+'</button></section>';
    home.innerHTML=nav('<button type="button" data-go="top">Resumen</button>'+(m?'<button type="button" data-go="vpFicha">Mi ficha</button>':'')+(agenda&&!live?'':'<button type="button" data-go="vpSolic">Solicitudes</button>'+(live&&c?'<button type="button" data-go="vpBoxes">Box</button>':'')+'<button type="button" data-go="vpHoras">Horarios</button>'+(live?'<button type="button" data-go="vpLinks">'+(c?'Veterinarios':'Clínicas')+'</button>':'')))+
      '<div class="vpMain">'+DEMO+top+(live?soon+ficha:ficha+soon)+add+'</div>';
    if(live)window.PMAgendaPanel.mount($('vpAgenda'),VIEW);
  }
  home.addEventListener('click',function(e){
    var g=e.target.closest('[data-go]'),b=e.target.closest('[data-vp]'),a=e.target.closest('[data-add]');
    if(g){var k=g.getAttribute('data-go');if(k==='top')window.scrollTo({top:0,behavior:'smooth'});else{var t=$(k);if(t)t.scrollIntoView({behavior:'smooth',block:'start'})}return}
    if(e.target.closest('[data-drop]')){var was=VIEW,to=was==='clinica'?'veterinario':'clinica';V.drop(was).then(function(){VIEW=to;openMyProfile()},function(){refresh()});return}
    if(a){VIEW=a.getAttribute('data-add');openMyProfile();return}
    if(!b)return;var v=b.getAttribute('data-vp');
    if(v==='retry')openMyProfile();else if(v==='signup')window.pmVetSignup(VIEW);else if(v==='fix')window.pmVetSignup(VIEW,true);else if(v==='out')logout();
    else if(v==='data'){VIEW='base';openMyProfile();showProfileData()}
  });
  var TURN=0;
  async function refresh(){
    if(!sess())return;var turn=++TURN;
    try{
      KINDS=await V.kinds();
      // Quien creó la cuenta y vuelve después de confirmar su correo no elige dos veces.
      if(VIEW==='pick'&&!KINDS.length){var w=null;try{w=localStorage.getItem('pmVetWant')}catch(x){}if(K[w])VIEW=w}
      if(K[VIEW]&&KINDS.indexOf(VIEW)<0){await V.start(VIEW);KINDS=await V.kinds();try{localStorage.removeItem('pmVetWant')}catch(x){}}
      if(VIEW==='pick'&&KINDS.length)VIEW=KINDS[0];                       // ya eligió: directo a su panel
      if(VIEW===null&&KINDS.length&&baseLabel()==='Comprador'&&dash.classList.contains('show'))VIEW=KINDS[0];
      var m=K[VIEW]?await V.mine(VIEW):null;if(turn!==TURN)return;M=m;
    }catch(x){
      if(turn!==TURN)return;M=null;WANT=null;
      // Sin lectura no se ofrece «Empezar»: la persona podría tener ya su inscripción enviada.
      if(isVet(VIEW)){home.innerHTML=nav('')+'<div class="vpMain"><section class="vpCard vpState bad"><h2>No pudimos cargar tu panel</h2><p role="alert">'+esc(x&&x.message||'Revisa tu conexión.')+'</p><button type="button" class="vsBtn" data-vp="retry">Intentar de nuevo</button></section></div>';show(VIEW)}
      paintSwitch();return;
    }
    WANT=null;
    if(isVet(VIEW)){paint();show(VIEW)}
    paintSwitch();
  }
  window.pmVetRefresh=function(){return refresh()};
  var baseOpen=openMyProfile;
  openMyProfile=function(){
    if(sess()&&isVet(VIEW)){
      $('store').style.display='none';dash.classList.add('show');home.innerHTML='<p class="vpHint">Cargando…</p>';show(VIEW);paintSwitch();window.scrollTo(0,0);refresh();return;
    }
    show('base');var o=baseOpen.apply(this,arguments);refresh();return o;
  };
  // «Mis pedidos», «Mis datos» y los avisos viven en el panel de comprador o vendedor.
  ['showMyOrders','showProfileData'].forEach(function(n){var b=window[n];if(typeof b!=='function')return;window[n]=function(){if(dash.classList.contains('vpOn')){VIEW='base';openMyProfile()}return b.apply(this,arguments)}});
  // Para la campanita (js/notices.js): salir al panel de siempre, o abrir el de veterinario o clínica si la cuenta lo tiene.
  window.pmVetLeave=function(){if(dash.classList.contains('vpOn')){VIEW='base';openMyProfile()}};
  window.pmVetPanel=async function(k){
    var l=[];try{l=await V.kinds()}catch(e){}if(l.indexOf(k)<0)return false;
    VIEW=k;openMyProfile();return true;
  };

  /* Al volver del correo de confirmación, quien creó la cuenta aquí sigue directo a su inscripción. */
  (function(){
    if(V.demo||!/type=signup/.test(location.hash))return;
    var w=null;try{w=localStorage.getItem('pmVetWant')}catch(x){}if(!K[w])return;
    var n=0,t=setInterval(function(){if(sess()){clearInterval(t);VIEW=w;openMyProfile()}else if(++n>60)clearInterval(t)},250);
  })();

  /* Entrada única: «Inscríbete aquí» y pawmart.cl/#veterinarios llevan a elegir Veterinario o Clínica */
  window.pmVetEnter=function(){
    if(sess()){VIEW='pick';openMyProfile();return}
    openAccount();stage(true);
  };
})();
