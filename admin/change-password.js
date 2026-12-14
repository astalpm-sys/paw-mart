// Paw Mart (administrador): «Cambiar contraseña» en el menú lateral, sobre «Cerrar sesión».
(function(){
  'use strict';
  var $=function(id){return document.getElementById(id)};
  var bottom=document.querySelector('.sideBottom'),logoutBtn=$('backLogin');
  if(!bottom||!logoutBtn||$('pmAdmPassBtn'))return;
  function client(){try{return (typeof SB!=='undefined'&&SB)?SB:null}catch(e){return null}}
  var open=document.createElement('button');open.type='button';open.className='navBtn';open.id='pmAdmPassBtn';
  open.innerHTML='<span class="ico">🔑</span><span class="navText">Cambiar contraseña</span>';open.title='Cambiar contraseña';
  bottom.insertBefore(open,logoutBtn);
  var modal=document.createElement('div');modal.id='pmAdmPassModal';modal.className='pmAdmPassModal';modal.hidden=true;
  modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');modal.setAttribute('aria-labelledby','pmAdmPassTitle');
  modal.innerHTML='<div class="pmAdmPassCard"><h2 id="pmAdmPassTitle">Cambiar contraseña</h2><p class="muted" id="pmAdmPassFor"></p>'+
    '<form id="pmAdmPassForm" novalidate><input type="email" id="pmAdmPassUser" autocomplete="username" hidden readonly tabindex="-1" aria-hidden="true">'+
    '<div class="field"><label for="pmAdmPassOld">Contraseña actual</label><input id="pmAdmPassOld" type="password" autocomplete="current-password" required></div>'+
    '<div class="field"><label for="pmAdmPassNew">Nueva contraseña</label><input id="pmAdmPassNew" type="password" autocomplete="new-password" minlength="6" placeholder="Mínimo 6 caracteres" required></div>'+
    '<div class="field"><label for="pmAdmPassNew2">Repite la nueva contraseña</label><input id="pmAdmPassNew2" type="password" autocomplete="new-password" minlength="6" required></div>'+
    '<button type="submit" class="primary wide" id="pmAdmPassSave">Guardar nueva contraseña</button>'+
    '</form>'+
    '<div class="prototypeNote hidden" id="pmAdmPassMsg" role="status"></div>'+
    '<button type="button" class="btnGhost wide pmAdmPassCancel" id="pmAdmPassCancel">Cancelar</button>'+
    '<p class="footerNote">¿No recuerdas la actual? Cierra sesión y usa «¿Olvidaste tu contraseña?» en la pantalla de acceso. Esta es la misma contraseña de tu cuenta en la tienda.</p></div>';
  document.body.appendChild(modal);
  var st=document.createElement('style');st.textContent='.pmAdmPassModal{position:fixed;inset:0;background:#001b1299;display:grid;place-items:center;padding:18px;z-index:50}.pmAdmPassModal[hidden]{display:none}'+
    '.pmAdmPassCard{width:min(440px,100%);max-height:92vh;overflow:auto;background:#fff;border-radius:18px;padding:26px;box-shadow:0 22px 65px #001b1280}.pmAdmPassCard h2{margin:0 0 6px;color:var(--g)}.pmAdmPassCancel{margin-top:10px}.pmAdmPassMsg.ok{background:#e5f4ea;color:#06452f}';
  document.head.appendChild(st);
  var form=$('pmAdmPassForm'),out=$('pmAdmPassMsg'),email='';
  function say(t,ok){out.textContent=t;out.classList.remove('hidden');out.style.background=ok?'#e5f4ea':'#fdecea';out.style.color=ok?'#06452f':'#8f2219'}
  function close(){modal.hidden=true;form.reset();out.classList.add('hidden');open.focus()}
  open.addEventListener('click',async function(){
    var c=client();email='';
    try{var r=c&&await c.auth.getSession();email=(r&&r.data&&r.data.session&&r.data.session.user&&r.data.session.user.email)||''}catch(e){}
    $('pmAdmPassUser').value=email;$('pmAdmPassFor').textContent=email?'Cuenta: '+email:'';
    out.classList.add('hidden');form.hidden=false;modal.hidden=false;$('pmAdmPassOld').focus();
  });
  $('pmAdmPassCancel').addEventListener('click',close);
  modal.addEventListener('click',function(e){if(e.target===modal)close()});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!modal.hidden)close()});
  form.addEventListener('submit',async function(e){
    e.preventDefault();
    var oldP=$('pmAdmPassOld').value,p1=$('pmAdmPassNew').value,p2=$('pmAdmPassNew2').value,c=client();
    if(!oldP){say('Escribe tu contraseña actual.');return}
    if(p1.length<6){say('La nueva contraseña debe tener al menos 6 caracteres.');return}
    if(p1!==p2){say('Las dos contraseñas nuevas no coinciden. Revísalas con el ojo.');return}
    if(p1===oldP){say('La nueva contraseña debe ser distinta de la actual.');return}
    if(!c||!email){say('No encontramos tu sesión. Cierra sesión y vuelve a ingresar.');return}
    var b=$('pmAdmPassSave');b.disabled=true;b.textContent='Guardando…';
    try{
      var chk=await c.auth.signInWithPassword({email:email,password:oldP});
      if(chk.error)throw chk.error;
      var r=await c.auth.updateUser({password:p1});
      if(r.error)throw r.error;
      form.reset();form.hidden=true;say('Listo, tu contraseña fue cambiada. Úsala la próxima vez que ingreses, aquí y en la tienda.',true);
      $('pmAdmPassCancel').textContent='Cerrar';
    }catch(err){
      var m=String((err&&err.message)||''),code=String((err&&err.code)||'');
      say(code==='invalid_credentials'||/Invalid login credentials/i.test(m)?'La contraseña actual no es correcta.':
        code==='same_password'?'La nueva contraseña debe ser distinta de la actual.':
        code==='weak_password'||/weak|Password should be/i.test(m)?'La contraseña es muy débil. Usa al menos 6 caracteres, idealmente con letras y números.':
        /Failed to fetch|NetworkError/i.test(m)?'No hay conexión con el servidor. Revisa tu internet e intenta de nuevo.':'No pudimos cambiar la contraseña. Inténtalo de nuevo.');
    }finally{b.disabled=false;b.textContent='Guardar nueva contraseña'}
  });
  var obs=new MutationObserver(function(){if(modal.hidden){form.hidden=false;$('pmAdmPassCancel').textContent='Cancelar'}});
  obs.observe(modal,{attributes:true,attributeFilter:['hidden']});
})();
