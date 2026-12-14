// Paw Mart (administrador): «¿Olvidaste tu contraseña?» en la pantalla de acceso.
(function(){
  'use strict';
  var $=function(id){return document.getElementById(id)};
  var form=$('loginForm'),btn=$('loginBtn');
  if(!form||!btn||$('pmAdminForgot'))return;
  function client(){try{if(typeof SB!=='undefined'&&SB)return SB;if(typeof initSB==='function'&&initSB())return SB}catch(e){}return null}
  var link=document.createElement('button');link.type='button';link.id='pmAdminForgot';link.className='pmAdmForgotLink';link.textContent='¿Olvidaste tu contraseña?';
  form.insertBefore(link,btn);
  var box=document.createElement('div');box.id='pmAdminForgotBox';box.hidden=true;
  box.innerHTML='<p class="muted"><b>Recupera tu contraseña.</b> Te enviaremos un enlace a tu correo para que elijas una nueva.</p>'+
    '<div class="field"><label for="pmAdmForgotEmail">Correo electrónico</label><input id="pmAdmForgotEmail" type="email" autocomplete="email" placeholder="admin@tudominio.cl"></div>'+
    '<button type="button" class="primary wide" id="pmAdmForgotSend">Enviar enlace</button>'+
    '<button type="button" class="pmAdmForgotLink" id="pmAdmForgotBack">Volver a iniciar sesión</button>'+
    '<div class="prototypeNote hidden" id="pmAdmForgotMsg" role="status"></div>';
  form.parentNode.insertBefore(box,form.nextSibling);
  var st=document.createElement('style');st.textContent='.pmAdmForgotLink{display:block;background:none;border:0;padding:2px 0;margin:-6px 0 14px;color:#08734a;font-weight:700;font-size:13px;text-decoration:underline;cursor:pointer}#pmAdminForgotBox[hidden]{display:none}#pmAdminForgotBox .pmAdmForgotLink{margin:14px auto 0}';
  document.head.appendChild(st);
  link.addEventListener('click',function(){$('pmAdmForgotEmail').value=($('adminEmail').value||'').trim();$('pmAdmForgotMsg').classList.add('hidden');form.classList.add('hidden');box.hidden=false;$('pmAdmForgotEmail').focus()});
  $('pmAdmForgotBack').addEventListener('click',function(){box.hidden=true;form.classList.remove('hidden')});
  $('pmAdmForgotEmail').addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();$('pmAdmForgotSend').click()}});
  $('pmAdmForgotSend').addEventListener('click',async function(){
    var out=$('pmAdmForgotMsg'),email=$('pmAdmForgotEmail').value.trim().toLowerCase();
    function say(t){out.textContent=t;out.classList.remove('hidden')}
    if(!/^\S+@\S+\.\S+$/.test(email)){say('Escribe un correo válido.');return}
    var c=client();if(!c){say('No hay conexión con el servidor. Revisa tu internet e intenta de nuevo.');return}
    var b=this;b.disabled=true;b.textContent='Enviando…';
    try{
      var r=await c.auth.resetPasswordForEmail(email,{redirectTo:location.origin+'/restablecer-contrasena/?desde=admin'});
      if(r.error)throw r.error;
      say('Si hay una cuenta con ese correo, te llegará un enlace en unos minutos. Revisa también la carpeta de spam.');
    }catch(err){console.error(err);var m=String((err&&err.message)||'');say(/rate limit|seconds|too many/i.test(m)?'Pediste un enlace hace muy poco. Espera un minuto e inténtalo de nuevo.':/Failed to fetch|NetworkError/i.test(m)?'No hay conexión con el servidor. Revisa tu internet e intenta de nuevo.':'No pudimos enviar el correo ahora. Inténtalo más tarde.')}
    finally{b.disabled=false;b.textContent='Enviar enlace'}
  });
})();
