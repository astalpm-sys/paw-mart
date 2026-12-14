/* Paw Mart: tiempo de uso por cuenta.
   Solo con sesión iniciada. Mientras la pestaña está visible y la persona la usa
   (toca, escribe o se desplaza en los últimos 3 minutos), cuenta los segundos y
   cada 30 s los envía a la base (track_activity). Una «visita» termina tras
   30 minutos sin uso. No envía qué escribe, qué mira ni su ubicación.
   Detalles en Preguntas frecuentes («¿Qué registra Paw Mart de mi uso?»). */
(function(){
  'use strict';
  var IDLE_MS=3*60*1000, GAP_MS=30*60*1000, SEND_MS=30*1000, KEY='pmActivity';
  var lastUse=Date.now(), pending=0, tickAt=Date.now(), sending=false;

  function client(){try{return typeof sb!=='undefined'&&sb?sb:null}catch(e){return null}}
  function signedIn(){try{return typeof currentUser!=='undefined'&&!!currentUser}catch(e){return false}}
  function uuid(){
    if(window.crypto&&crypto.randomUUID)return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,function(c){var r=Math.random()*16|0;return (c==='x'?r:(r&3|8)).toString(16)});
  }
  function store(){try{return JSON.parse(localStorage.getItem(KEY)||'null')}catch(e){return null}}
  function save(v){try{localStorage.setItem(KEY,JSON.stringify(v))}catch(e){}}
  // Una visita se comparte entre pestañas y se renueva tras 30 min sin uso.
  function sessionId(){
    var s=store(),now=Date.now();
    if(!s||!s.id||now-(s.at||0)>GAP_MS)s={id:uuid(),at:now};
    s.at=now;save(s);return s.id;
  }
  function device(){
    var ua=navigator.userAgent||'';
    if(/Mobi|Android|iPhone|iPad|iPod/i.test(ua))return 'celular';
    if(navigator.maxTouchPoints>1&&/Macintosh/.test(ua))return 'celular';
    return 'computador';
  }
  function appMode(){
    try{if(window.matchMedia&&matchMedia('(display-mode: standalone)').matches)return 'app'}catch(e){}
    return navigator.standalone?'app':'navegador';
  }
  function active(){return document.visibilityState==='visible'&&Date.now()-lastUse<IDLE_MS}

  function tick(){
    var now=Date.now(),dt=Math.min(now-tickAt,5000);tickAt=now;
    if(active()&&signedIn())pending+=dt;
    if(pending>=SEND_MS)send();
  }
  async function send(){
    var c=client();if(!c||sending||!signedIn())return;
    var secs=Math.round(pending/1000);if(secs<1)return;
    secs=Math.min(secs,60);sending=true;
    try{
      var r=await c.rpc('track_activity',{p_session:sessionId(),p_seconds:secs,p_device:device(),p_app:appMode()});
      if(!r||!r.error)pending=Math.max(0,pending-secs*1000);
      else if(pending>5*60*1000)pending=0; // si la base no responde, no se acumula sin fin
    }catch(e){if(pending>5*60*1000)pending=0}
    sending=false;
  }
  function use(){
    var now=Date.now();
    if(now-lastUse>=IDLE_MS)tickAt=now; // al volver de estar inactivo no se cuenta el tiempo inactivo
    lastUse=now;
  }
  ['pointerdown','keydown','scroll','touchstart','wheel'].forEach(function(t){window.addEventListener(t,use,{passive:true,capture:true})});
  document.addEventListener('visibilitychange',function(){
    if(document.visibilityState==='visible'){tickAt=Date.now();use()}
    else if(pending>=5000)send();
  });
  setInterval(tick,1000);
  window.pmActivityDebug=function(){return {pending:pending,active:active(),signedIn:signedIn(),device:device(),app:appMode()}};
})();
