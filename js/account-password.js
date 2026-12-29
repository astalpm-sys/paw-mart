// Paw Mart: «¿Olvidaste tu contraseña?» en el ingreso y «Cambiar contraseña» en «Mis datos».
// El enlace del correo lleva a /restablecer-contrasena/, donde se elige la contraseña nueva.
(function(){
  'use strict';
  var $=function(id){return document.getElementById(id)};
  function client(){try{return (typeof sb!=='undefined'&&sb)?sb:null}catch(e){return null}}
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function friendly(err,fallback){
    var m=String((err&&err.message)||''),c=String((err&&err.code)||'');
    if(c==='invalid_credentials'||/Invalid login credentials/i.test(m))return 'La contraseña actual no es correcta.';
    if(c==='same_password'||/different from the old/i.test(m))return 'La nueva contraseña debe ser distinta de la actual.';
    if(c==='weak_password'||/Password should be|weak/i.test(m))return 'La contraseña es muy débil. Usa al menos 6 caracteres, idealmente con letras y números.';
    if(c==='over_email_send_rate_limit'||c==='over_request_rate_limit'||/rate limit|seconds|too many/i.test(m))return 'Pediste un enlace hace muy poco. Espera un minuto e inténtalo de nuevo.';
    if(/Failed to fetch|NetworkError/i.test(m))return 'No pudimos conectarnos. Revisa tu conexión a internet.';
    return fallback||'Ocurrió un problema. Inténtalo nuevamente.';
  }

  // ---- ¿Olvidaste tu contraseña? (ventana de ingreso) ----------------------
  function addForgot(){
    var form=$('authForm'),pass=$('pass');
    if(!form||!pass||$('pmForgotLink'))return;
    var link=document.createElement('button');
    link.type='button';link.id='pmForgotLink';link.className='pmForgotLink';link.textContent='¿Olvidaste tu contraseña?';
    var box=document.createElement('div');box.id='pmForgotBox';box.className='pmForgotBox';box.hidden=true;
    box.innerHTML='<p><b>Recupera tu contraseña</b><br>Te enviaremos un enlace a tu correo para que elijas una nueva.</p>'+
      '<label for="pmForgotEmail">Correo electrónico</label><input id="pmForgotEmail" type="email" autocomplete="email" placeholder="tucorreo@ejemplo.cl">'+
      '<button type="button" class="green" id="pmForgotSend">Enviar enlace</button>'+
      '<button type="button" class="pmForgotLink" id="pmForgotBack">Volver a iniciar sesión</button>'+
      '<p class="pmForgotMsg" id="pmForgotMsg" role="status" aria-live="polite"></p>';
    var action=$('authAction');
    form.insertBefore(link,action);
    form.parentNode.insertBefore(box,form.nextSibling);
    link.addEventListener('click',function(){
      $('pmForgotEmail').value=($('email')&&$('email').value.trim())||'';
      $('pmForgotMsg').textContent='';$('pmForgotMsg').className='pmForgotMsg';
      form.style.display='none';box.hidden=false;$('pmForgotEmail').focus();
    });
    $('pmForgotBack').addEventListener('click',function(){box.hidden=true;form.style.display='block'});
    $('pmForgotEmail').addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();$('pmForgotSend').click()}});
    $('pmForgotSend').addEventListener('click',async function(){
      var out=$('pmForgotMsg'),email=$('pmForgotEmail').value.trim().toLowerCase(),c=client();
      out.className='pmForgotMsg';
      if(!/^\S+@\S+\.\S+$/.test(email)){out.textContent='Escribe un correo válido.';out.classList.add('err');return}
      if(!c){out.textContent='No pudimos conectarnos. Revisa tu conexión a internet.';out.classList.add('err');return}
      var b=this;b.disabled=true;b.textContent='Enviando…';
      try{
        var r=await c.auth.resetPasswordForEmail(email,{redirectTo:location.origin+'/restablecer-contrasena/'});
        if(r.error)throw r.error;
        out.textContent='Si hay una cuenta con ese correo, te llegará un enlace en unos minutos. Revisa también la carpeta de spam.';out.classList.add('ok');
      }catch(err){console.error(err);out.textContent=friendly(err,'No pudimos enviar el correo ahora. Inténtalo más tarde o escríbenos desde el Centro de ayuda.');out.classList.add('err')}
      finally{b.disabled=false;b.textContent='Enviar enlace'}
    });
  }
  // Al abrir o cambiar de pestaña en la ventana de ingreso, se vuelve al formulario normal.
  function wrapReset(name){
    if(typeof window[name]!=='function')return;
    var base=window[name];
    window[name]=function(){
      var box=$('pmForgotBox');if(box)box.hidden=true;
      var out=base.apply(this,arguments);
      var link=$('pmForgotLink');if(link)link.style.display=(typeof mode!=='undefined'&&mode==='register')?'none':'';
      return out;
    };
  }
  try{wrapReset('openAuth');wrapReset('setMode')}catch(e){console.error(e)}
  // openAuth y setMode se llaman desde onclick por su nombre global: se reasignan también así.
  try{if(typeof openAuth==='function'&&window.openAuth!==openAuth)openAuth=window.openAuth}catch(e){}
  try{if(typeof setMode==='function'&&window.setMode!==setMode)setMode=window.setMode}catch(e){}

  // ---- Cambiar contraseña (Mis datos) -------------------------------------
  if(typeof showProfileData==='function'){
    var baseProfile=showProfileData;
    showProfileData=async function(){
      var out=await baseProfile.apply(this,arguments);
      try{addChangePassword()}catch(e){console.error(e)}
      return out;
    };
  }
  function sessionEmail(){try{var s=getSession();return (s&&(s.email||(s.profile&&s.profile.email)))||''}catch(e){return ''}}
  function addChangePassword(){
    var host=$('profileDataContent');if(!host||$('pmChangePass'))return;
    var email=sessionEmail();if(!email)return;
    var box=document.createElement('div');box.id='pmChangePass';box.className='pmPassBox';
    box.innerHTML='<h3>Cambiar contraseña</h3>'+
      '<button type="button" class="navbtn" id="pmPassOpen">Cambiar mi contraseña</button>'+
      '<form id="pmPassForm" hidden novalidate>'+
      '<input type="email" autocomplete="username" value="'+esc(email)+'" hidden readonly tabindex="-1" aria-hidden="true">'+
      '<label for="pmPassOld">Contraseña actual</label><input id="pmPassOld" type="password" autocomplete="current-password" required>'+
      '<label for="pmPassNew">Nueva contraseña</label><input id="pmPassNew" type="password" autocomplete="new-password" minlength="6" placeholder="Mínimo 6 caracteres" required>'+
      '<label for="pmPassNew2">Repite la nueva contraseña</label><input id="pmPassNew2" type="password" autocomplete="new-password" minlength="6" required>'+
      '<div class="pmPassActions"><button type="submit" class="green" id="pmPassSave">Guardar nueva contraseña</button><button type="button" class="navbtn" id="pmPassCancel">Cancelar</button></div>'+
      '<p class="pmHint">¿No recuerdas la actual? Cierra sesión y usa «¿Olvidaste tu contraseña?» al ingresar.</p>'+
      '</form><p class="pmPassMsg" id="pmPassMsg" role="status" aria-live="polite"></p>';
    var del=$('pmDeleteAccount');
    if(del&&del.parentNode===host)host.insertBefore(box,del);else host.appendChild(box);
    var form=$('pmPassForm'),openBtn=$('pmPassOpen'),out=$('pmPassMsg');
    openBtn.addEventListener('click',function(){form.hidden=false;openBtn.hidden=true;out.textContent='';$('pmPassOld').focus()});
    $('pmPassCancel').addEventListener('click',function(){form.reset();form.hidden=true;openBtn.hidden=false;out.textContent=''});
    form.addEventListener('submit',async function(e){
      e.preventDefault();out.className='pmPassMsg';
      var oldP=$('pmPassOld').value,p1=$('pmPassNew').value,p2=$('pmPassNew2').value,c=client();
      if(!oldP){out.textContent='Escribe tu contraseña actual.';out.classList.add('err');return}
      if(p1.length<6){out.textContent='La nueva contraseña debe tener al menos 6 caracteres.';out.classList.add('err');return}
      if(p1!==p2){out.textContent='Las dos contraseñas nuevas no coinciden. Revísalas con el ojo.';out.classList.add('err');return}
      if(p1===oldP){out.textContent='La nueva contraseña debe ser distinta de la actual.';out.classList.add('err');return}
      if(!c){out.textContent='No pudimos conectarnos. Revisa tu conexión a internet.';out.classList.add('err');return}
      var b=$('pmPassSave');b.disabled=true;b.textContent='Guardando…';
      try{
        // Primero se confirma la contraseña actual.
        var chk=await c.auth.signInWithPassword({email:email,password:oldP});
        if(chk.error)throw chk.error;
        var r=await c.auth.updateUser({password:p1});
        if(r.error)throw r.error;
        form.reset();form.hidden=true;openBtn.hidden=false;
        out.textContent='Listo, tu contraseña fue cambiada. Úsala la próxima vez que ingreses.';out.classList.add('ok');
      }catch(err){console.error(err);out.textContent=friendly(err,'No pudimos cambiar la contraseña. Inténtalo de nuevo.');out.classList.add('err')}
      finally{b.disabled=false;b.textContent='Guardar nueva contraseña'}
    });
  }

  // ---- Estilos -------------------------------------------------------------
  var css=document.createElement('style');css.textContent=
    '.pmForgotLink{background:none!important;border:0;padding:4px 0!important;margin:6px 0 2px;color:var(--pmGr-0f766e,#0F766E)!important;font-weight:700;font-size:13px;text-decoration:underline;cursor:pointer;width:auto!important;box-shadow:none!important;min-height:0!important}'+
    '.pmForgotBox{display:flex;flex-direction:column;gap:6px}.pmForgotBox[hidden]{display:none}.pmForgotBox p{margin:4px 0;line-height:1.5}.pmForgotBox .green{width:100%;margin-top:6px}.pmForgotBox .pmForgotLink{align-self:center}'+
    '.pmForgotMsg,.pmPassMsg{font-size:14px;line-height:1.5;margin:6px 0 0}.pmForgotMsg:empty,.pmPassMsg:empty{display:none}'+
    '.pmForgotMsg.ok,.pmPassMsg.ok{background:var(--pmGr-e5f4ea,#e5f4ea);color:var(--pmGr-06452f,#06452f);padding:10px;border-radius:10px}.pmForgotMsg.err,.pmPassMsg.err{background:#fdecea;color:#8f2219;padding:10px;border-radius:10px}'+
    '.pmPassBox{border:1px solid #CBD5E1;border-radius:12px;padding:14px;margin-top:18px;display:flex;flex-direction:column;gap:8px}.pmPassBox h3{margin:0}'+
    '.pmPassBox form{display:flex;flex-direction:column;gap:6px}.pmPassBox form[hidden]{display:none}.pmPassBox label{font-size:13px;font-weight:600}'+
    '.pmPassBox input{min-height:42px;border:1px solid #CBD5E1;border-radius:10px;padding:6px 10px;max-width:360px;width:100%}.pmPassBox .pmPwWrap{max-width:360px}'+
    '.pmPassBox .navbtn,.pmPassBox .green{align-self:flex-start;width:auto!important}.pmPassBox [hidden]{display:none!important}.pmPassActions{display:flex;gap:8px;flex-wrap:wrap;margin-top:6px}';
  document.head.appendChild(css);

  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',addForgot);else addForgot();
})();
