/* Paw Mart: app instalable (botón «Instalar app»).
   - Android / computador (Chrome, Edge, Samsung): usa el aviso de instalación del navegador.
   - iPhone / iPad: muestra los pasos «Compartir → Agregar a pantalla de inicio».
   - Si la app ya está instalada (o se abre desde el ícono), no se muestra nada. */
(function () {
  'use strict';

  // Registrar el service worker (toda la tienda, incluido /admin/).
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('/sw.js', {scope: '/', updateViaCache: 'none'}).catch(function (e) { console.warn('SW', e); });
    });

    // Aviso «Hay una versión nueva»: la app instalada puede quedar abierta en segundo
    // plano por días y, al volver, no recarga sola. Cada vez que vuelve a primer plano
    // (y cada 15 minutos mientras se usa) se pregunta si hay versión nueva; si la hay
    // (cada publicación sube la versión de sw.js), se ofrece «Actualizar». No recarga
    // sola para no perder el carrito ni un formulario a medio llenar.
    var hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (hadController) showUpdateNotice();
      hadController = true;
    });
    var lastCheck = 0;
    var checkForUpdate = function () {
      var now = Date.now();
      if (now - lastCheck < 30000) return;
      lastCheck = now;
      navigator.serviceWorker.getRegistration('/').then(function (r) { if (r) return r.update(); }).catch(function () {});
    };
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') checkForUpdate(); });
    window.addEventListener('focus', checkForUpdate);
    setInterval(function () { if (document.visibilityState === 'visible') checkForUpdate(); }, 15 * 60 * 1000);
  }

  function showUpdateNotice() {
    if (document.getElementById('pmUpdateNotice')) return;
    var st = document.createElement('style');
    st.textContent =
      '#pmUpdateNotice{position:fixed;left:50%;top:calc(10px + env(safe-area-inset-top));transform:translateX(-50%);z-index:2147483000;' +
      'display:flex;align-items:center;gap:10px;width:min(520px,calc(100% - 20px));box-sizing:border-box;padding:10px 10px 10px 16px;border-radius:14px;' +
      'background:var(--pmGr-063d2b,#063d2b);color:#fff;font:600 14px/1.3 Inter,Arial,sans-serif;box-shadow:0 10px 30px #0004}' +
      '#pmUpdateNotice span{flex:1;min-width:0}'+
      '#pmUpdateNotice button{border:0;border-radius:10px;font:800 14px Inter,Arial,sans-serif;cursor:pointer;min-height:40px}' +
      '#pmUpdateNotice .pmUpdGo{background:#fff;color:var(--pmGr-063d2b,#063d2b);padding:8px 14px;white-space:nowrap}' +
      '#pmUpdateNotice .pmUpdX{background:transparent;color:#fff;font-size:22px;padding:0 8px;line-height:1}';
    document.head.appendChild(st);
    var bar = document.createElement('div');
    bar.id = 'pmUpdateNotice';
    bar.setAttribute('role', 'status');
    bar.innerHTML = '<span>Hay una versión nueva de ' + (IS_ADMIN ? 'Paw Mart Admin' : 'Paw Mart') + '.</span>' +
      '<button type="button" class="pmUpdGo">Actualizar</button>' +
      '<button type="button" class="pmUpdX" aria-label="Cerrar aviso">×</button>';
    bar.querySelector('.pmUpdGo').addEventListener('click', function () { location.reload(); });
    bar.querySelector('.pmUpdX').addEventListener('click', function () { bar.remove(); });
    (document.body || document.documentElement).appendChild(bar);
  }

  var script = document.currentScript;
  var IS_ADMIN = !!(script && script.getAttribute('data-app') === 'admin');
  var APP = IS_ADMIN
    ? {name: 'Paw Mart Admin', icon: '/admin/icons/icon-192.png', title: 'Instala la app de administrador', btn: 'Instalar app de administrador'}
    : {name: 'Paw Mart', icon: '/icons/icon-192.png', title: 'Instala Paw Mart en tu celular', btn: 'Instalar app'};

  var ua = navigator.userAgent || '';
  var isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var isAndroid = /Android/i.test(ua);
  var inAppBrowser = /FBAN|FBAV|FB_IAB|Instagram|Line\/|WhatsApp|TikTok|Snapchat|; wv\)/i.test(ua);
  var isMobile = isIOS || isAndroid;
  var DISMISS_KEY = 'pmInstallDismissedAt';
  var DISMISS_DAYS = 14;
  var deferredPrompt = null;
  var SESSION_KEY = 'pmInstallHiddenThisVisit';
  var INSTALLED_KEY = 'pmInstallSaidInstalledAt';

  // Tipo de iPhone/iPad y navegador, para saber dónde está el botón Compartir.
  //   safari    Safari hasta iOS 18: Compartir abajo, al centro.
  //   safari26  Safari 26 (diseño compacto): «···» abajo a la derecha, y ahí Compartir.
  //   ipad      Safari en iPad: Compartir arriba a la derecha.
  //   chrome    Chrome en iPhone/iPad: Compartir en la barra de dirección, arriba a la derecha.
  //   other     Edge, Firefox u otro: Compartir está dentro del menú del navegador.
  //   inapp     Navegador dentro de Instagram, Facebook, TikTok…: no deja instalar.
  //   old       Navegador que no es Safari en iOS anterior a 16.4: no deja instalar.
  // Para revisar el aviso desde un computador: ?pmios=safari (o safari26, ipad, chrome, other, inapp, old).
  var IOS_KIND = (function () {
    if (IS_ADMIN) return null; // La app de administrador mantiene su ventana de pasos de siempre.
    var forced = '';
    try { forced = (new URLSearchParams(location.search).get('pmios') || '').toLowerCase(); } catch (e) {}
    if (/^(safari|safari26|ipad|chrome|other|inapp|old)$/.test(forced)) return forced;
    if (!isIOS) return null;
    if (inAppBrowser) return 'inapp';
    var m = ua.match(/OS (\d+)_(\d+)/);
    var iosV = m ? parseFloat(m[1] + '.' + m[2]) : 99;
    var isPad = /iPad/.test(ua) || /Macintosh/.test(ua);
    if (/CriOS/.test(ua)) return iosV < 16.4 ? 'old' : 'chrome';
    if (/EdgiOS|FxiOS|OPiOS|OPT\/|YaBrowser|DuckDuckGo|GSA\//.test(ua)) return iosV < 16.4 ? 'old' : 'other';
    if (isPad) return 'ipad';
    var sv = ua.match(/Version\/(\d+)/);
    return (sv && +sv[1] >= 26) ? 'safari26' : 'safari';
  })();
  if (IOS_KIND) { isIOS = true; isMobile = true; }
  var IS_IPAD = IOS_KIND === 'ipad' || /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);

  function isInstalled() {
    try {
      if (window.matchMedia('(display-mode: standalone)').matches) return true;
      if (window.matchMedia('(display-mode: minimal-ui)').matches) return true;
      if (window.matchMedia('(display-mode: fullscreen)').matches) return true;
    } catch (e) {}
    return window.navigator.standalone === true;
  }

  function recentlyDismissed() {
    try {
      if (sessionStorage.getItem(SESSION_KEY)) return true;
      var said = parseInt(localStorage.getItem(INSTALLED_KEY) || '0', 10);
      if (said && (Date.now() - said) < 365 * 864e5) return true;
      var t = parseInt(localStorage.getItem(DISMISS_KEY) || '0', 10);
      return t && (Date.now() - t) < DISMISS_DAYS * 864e5;
    } catch (e) { return false; }
  }

  function addStyles() {
    if (document.getElementById('pmInstallStyles')) return;
    var css = '' +
      '.pmInstallFooterBtn{display:inline-flex;align-items:center;gap:6px;margin-top:10px;padding:9px 13px;border:1px solid #ffffffa8;border-radius:9px;background:#f58220;color:#fff;font-size:13px;font-weight:800;cursor:pointer}' +
      '.pmInstallBar{position:fixed;left:12px;right:12px;bottom:12px;z-index:25;display:flex;align-items:center;gap:12px;max-width:560px;margin:0 auto;background:#fff;border:1px solid #e7e9e5;border-radius:16px;padding:12px 12px 12px 14px;box-shadow:0 10px 34px var(--pmGr-0b2a1e33,#0b2a1e33);font-family:Arial,Helvetica,sans-serif;color:var(--pmGr-10271e,#10271e)}' +
      '.pmInstallBar img{width:44px;height:44px;border-radius:11px;flex:0 0 44px}' +
      '.pmInstallBar .pmInstallText{flex:1;min-width:0;font-size:13px;line-height:1.35}' +
      '.pmInstallBar .pmInstallText b{display:block;font-size:15px;color:var(--pmGr-06452f,#06452f)}' +
      '.pmInstallBar .pmInstallGo{background:var(--pmGr-08734a,#08734a);color:#fff;border:0;border-radius:10px;padding:10px 14px;font-weight:800;font-size:14px;white-space:nowrap;cursor:pointer}' +
      '.pmInstallBar .pmInstallX{background:none;border:0;color:#66756d;font-size:22px;line-height:1;padding:4px 2px;cursor:pointer}' +
      'body.pmInstallBarOpen .cart{bottom:96px}' +
      '#pmInstallModal .pmInstallSteps{margin:14px 0 6px;padding-left:22px;line-height:1.55}' +
      '#pmInstallModal .pmInstallSteps li{margin:6px 0}' +
      '#pmInstallModal .pmInstallIcon{display:inline-block;min-width:24px;text-align:center;font-weight:800}' +
      '#pmInstallModal .pmInstallNote{font-size:13px;color:#66756d;background:var(--pmGr-f7faf7,#f7faf7);border:1px solid #e1ebe3;border-radius:10px;padding:10px 12px;margin-top:10px}' +
      '.pmInstallModal{display:none;position:fixed;inset:0;background:var(--pmGr-001d14a8,#001d14a8);z-index:60;align-items:center;justify-content:center;padding:18px;font-family:Arial,Helvetica,sans-serif;color:var(--pmGr-10271e,#10271e)}' +
      '.pmInstallModal.show{display:flex}' +
      '.pmInstallBox{position:relative;background:#fff;border-radius:20px;padding:26px 24px 22px;width:min(440px,100%);box-shadow:0 20px 70px #0004;text-align:left}' +
      '.pmInstallBox h2{margin:0 28px 4px 0;color:var(--pmGr-06452f,#06452f);font-size:21px}' +
      '.pmInstallClose{position:absolute;top:12px;right:14px;background:none;border:0;font-size:24px;color:#66756d;cursor:pointer}' +
      '.pmInstallOk{width:100%;margin-top:14px;background:var(--pmGr-08734a,#08734a);color:#fff;border:0;border-radius:12px;padding:13px 16px;font-weight:800;font-size:15px;cursor:pointer}' +
      '.pmInstallAdminBtn{display:inline-flex;align-items:center;gap:6px;background:#f58220;color:#fff;border:0;border-radius:20px;padding:7px 12px;font-size:12px;font-weight:800;cursor:pointer;white-space:nowrap;margin-right:8px}' +
      '.pmInstallLoginBtn{display:flex;width:100%;justify-content:center;align-items:center;gap:8px;margin:14px 0 0;background:#fff;color:var(--pmGr-06452f,#06452f);border:1px solid var(--pmGr-cfe0d4,#cfe0d4);border-radius:10px;padding:12px;font-weight:800;cursor:pointer}' +
      '@media(max-width:520px){.pmInstallAdminBtn .pmLong{display:none}}' +
      '@media(min-width:851px){.pmInstallBar{left:auto;right:20px;bottom:84px;max-width:420px}body.pmInstallBarOpen .cart{bottom:20px}}';
    var st = document.createElement('style');
    st.id = 'pmInstallStyles';
    st.textContent = css;
    document.head.appendChild(st);
  }

  function el(html) {
    var d = document.createElement('div');
    d.innerHTML = html.trim();
    return d.firstChild;
  }

  // ---------- Ventana con los pasos ----------
  function stepsHtml() {
    if (isIOS && inAppBrowser) {
      return '<p>Este navegador (dentro de otra app) no permite instalar ' + APP.name + '.</p>' +
        '<ol class="pmInstallSteps"><li>Toca el menú <span class="pmInstallIcon">···</span> y elige <b>Abrir en Safari</b> (o abre Safari y escribe <b>pawmart.cl</b>).</li>' +
        '<li>Ahí toca <b>Instalar app</b> de nuevo y sigue los pasos.</li></ol>';
    }
    if (isIOS) {
      return '<ol class="pmInstallSteps">' +
        '<li>Toca el botón <b>Compartir</b> <span class="pmInstallIcon" aria-hidden="true">⬆︎</span> (el cuadrado con una flecha hacia arriba). Si no lo ves, toca primero <span class="pmInstallIcon">···</span>.</li>' +
        '<li>Baja y elige <b>Agregar a pantalla de inicio</b> <span class="pmInstallIcon" aria-hidden="true">⊞</span>.</li>' +
        '<li>Toca <b>Agregar</b>. ' + APP.name + ' quedará con su ícono junto a tus otras apps.</li></ol>' +
        '<p class="pmInstallNote">En iPhone la app instalada tiene su propia sesión: la primera vez que la abras, inicia sesión con tu correo y contraseña.</p>';
    }
    if (inAppBrowser) {
      return '<p>Este navegador (dentro de otra app) no permite instalar ' + APP.name + '.</p>' +
        '<ol class="pmInstallSteps"><li>Toca el menú <span class="pmInstallIcon">⋮</span> y elige <b>Abrir en Chrome</b> (o abre Chrome y escribe <b>pawmart.cl</b>).</li>' +
        '<li>Ahí toca <b>Instalar app</b> de nuevo.</li></ol>';
    }
    return '<ol class="pmInstallSteps">' +
      '<li>Abre el menú del navegador <span class="pmInstallIcon">⋮</span> (arriba a la derecha).</li>' +
      '<li>Elige <b>Instalar app</b> o <b>Agregar a la pantalla principal</b>.</li>' +
      '<li>Confirma. ' + APP.name + ' quedará con su ícono junto a tus otras apps.</li></ol>' +
      '<p class="pmInstallNote">Si no ves esa opción, abre <b>pawmart.cl</b> en Google Chrome.</p>';
  }

  function showSteps() {
    var m = document.getElementById('pmInstallModal');
    if (!m) {
      addStyles();
      m = el('<div class="pmInstallModal" id="pmInstallModal" role="dialog" aria-modal="true" aria-labelledby="pmInstallTitle">' +
        '<div class="pmInstallBox"><button class="pmInstallClose" type="button" aria-label="Cerrar">×</button>' +
        '<h2 id="pmInstallTitle">' + APP.title + '</h2><div class="pmInstallBody"></div>' +
        '<button class="pmInstallOk" type="button">Entendido</button></div></div>');
      document.body.appendChild(m);
      var close = function () { m.classList.remove('show'); };
      m.querySelector('.pmInstallClose').addEventListener('click', close);
      m.querySelector('.pmInstallOk').addEventListener('click', close);
      m.addEventListener('click', function (e) { if (e.target === m) close(); });
    }
    m.querySelector('.pmInstallBody').innerHTML = stepsHtml();
    m.classList.add('show');
  }

  // ---------- iPhone / iPad: guía con flecha al botón Compartir ----------
  var ICONS = {
    share: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5v11"/><path d="M8 7.5l4-4 4 4"/><path d="M8.5 10.5H7a1.5 1.5 0 0 0-1.5 1.5v7A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5v-7a1.5 1.5 0 0 0-1.5-1.5h-1.5"/></svg>',
    add: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.5v7M8.5 12h7"/></svg>',
    dots: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="12" r="1.6" class="f"/><circle cx="12" cy="12" r="1.6" class="f"/><circle cx="18" cy="12" r="1.6" class="f"/></svg>',
    menu: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M5 12h14M5 17h14"/></svg>',
    ok: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 12.5l4 4 9-9"/></svg>',
    compass: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/></svg>',
    home: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8"/><path d="M16.75 14v5.5M14 16.75h5.5"/></svg>'
  };

  function iosGuideConfig() {
    var dev = IS_IPAD ? 'iPad' : 'iPhone';
    var addStep = {i: 'add', t: 'Baja en el menú y toca <b>Agregar a pantalla de inicio</b>.'};
    var lastStep = {i: 'ok', t: 'Toca <b>Agregar</b>, arriba a la derecha. Paw Mart queda con su ícono junto a tus apps.'};
    switch (IOS_KIND) {
      case 'safari26': return {arrow: 'bottom-right', title: 'Instala Paw Mart en tu ' + dev, steps: [
        {i: 'dots', t: 'Toca <b>···</b> abajo a la derecha, junto a la dirección <b>pawmart.cl</b>.'},
        {i: 'share', t: 'Toca <b>Compartir</b>.'}, addStep, lastStep],
        note: 'Si en tu barra ves el botón Compartir directamente, tócalo y sigue desde el paso 3.'};
      case 'ipad': return {arrow: 'top-right', title: 'Instala Paw Mart en tu iPad', steps: [
        {i: 'share', t: 'Toca <b>Compartir</b>, arriba a la derecha.'}, addStep, lastStep]};
      case 'chrome': return {arrow: 'top-right', title: 'Instala Paw Mart en tu ' + dev, steps: [
        {i: 'share', t: 'Toca <b>Compartir</b>, arriba a la derecha, en la barra de dirección.'}, addStep, lastStep],
        note: 'Si no ves Compartir, toca <b>···</b> abajo a la derecha y elige <b>Compartir</b>.'};
      case 'other': return {arrow: '', title: 'Instala Paw Mart en tu ' + dev, steps: [
        {i: 'menu', t: 'Abre el menú del navegador (<b>···</b> o <b>☰</b>) y toca <b>Compartir</b>.'}, addStep, lastStep],
        note: 'En Safari es más directo: abre <b>pawmart.cl</b> en Safari y toca <b>Ver cómo</b>.'};
      case 'inapp': return {arrow: 'top-right', title: 'Ábrela en Safari para instalarla', steps: [
        {i: 'dots', t: 'Toca <b>···</b> arriba a la derecha.'},
        {i: 'compass', t: 'Elige <b>Abrir en el navegador</b> o <b>Abrir en Safari</b>.'},
        {i: 'home', t: 'En Safari vuelve a aparecer <b>Instalar Paw Mart</b> con los pasos.'}],
        note: 'Esta app (Instagram, Facebook u otra) abre las páginas en su propio navegador, que no deja instalar.'};
      case 'old': return {arrow: '', title: 'Usa Safari para instalarla', steps: [
        {i: 'compass', t: 'Abre <b>Safari</b> y escribe <b>pawmart.cl</b>.'},
        {i: 'home', t: 'Ahí toca <b>Ver cómo</b> y sigue los pasos.'}],
        note: 'En tu versión de iOS solo Safari permite instalar apps web.'};
      default: return {arrow: 'bottom-center', title: 'Instala Paw Mart en tu ' + dev, steps: [
        {i: 'share', t: 'Toca <b>Compartir</b>, abajo al centro de la barra.'}, addStep, lastStep],
        note: '¿No ves la barra de abajo? Toca el borde inferior de la pantalla y aparece.'};
    }
  }

  function addIosStyles() {
    if (document.getElementById('pmIosStyles')) return;
    var css = '' +
      '.pmInstallBarIos{bottom:calc(12px + env(safe-area-inset-bottom))}' +
      '.pmInstallBarIos .pmInstallGo{background:#f58220}' +
      'body.pmInstallBarOpen .cart,body.pmInstallBarOpen #pmAskBtn{bottom:calc(var(--pmInstallBarH,76px) + 24px + env(safe-area-inset-bottom))}' +
      'body.pmIosGuideOpen .pmInstallBar,body.pmIosGuideOpen .cart,body.pmIosGuideOpen #pmAskBtn{visibility:hidden}' +
      '#pmIosGuide{position:fixed;inset:0;z-index:2147482000;background:var(--pmGr-001d14c2,#001d14c2);font-family:Arial,Helvetica,sans-serif;color:var(--pmGr-10271e,#10271e);-webkit-tap-highlight-color:transparent}' +
      '#pmIosGuide .pmG-card{position:absolute;left:12px;right:12px;margin:0 auto;max-width:400px;background:#fff;border-radius:20px;padding:20px 18px 16px;box-shadow:0 18px 60px #0006;max-height:calc(100% - 150px);overflow:auto}' +
      '#pmIosGuide.pmG-bottom-center .pmG-card,#pmIosGuide.pmG-bottom-right .pmG-card{bottom:calc(112px + env(safe-area-inset-bottom))}' +
      '#pmIosGuide.pmG-top-right .pmG-card{top:calc(118px + env(safe-area-inset-top))}' +
      '#pmIosGuide.pmG-none .pmG-card{top:50%;transform:translateY(-50%)}' +
      '#pmIosGuide h2{margin:0 30px 4px 0;font-size:20px;line-height:1.2;color:var(--pmGr-06452f,#06452f)}' +
      '#pmIosGuide .pmG-sub{margin:0 0 12px;font-size:13px;color:#66756d}' +
      '#pmIosGuide .pmG-x{position:absolute;top:10px;right:10px;width:36px;height:36px;border:0;border-radius:50%;background:#f1f5f2;color:#41524a;font-size:22px;line-height:1;cursor:pointer}' +
      '#pmIosGuide ol{list-style:none;margin:0;padding:0;counter-reset:pmg}' +
      '#pmIosGuide li{display:flex;align-items:center;gap:12px;padding:9px 0;border-top:1px solid #edf1ee;font-size:15px;line-height:1.35;counter-increment:pmg}' +
      '#pmIosGuide li:first-child{border-top:0}' +
      '#pmIosGuide .pmG-ic{position:relative;flex:0 0 44px;height:44px;border-radius:12px;background:var(--pmGr-eaf4ee,#eaf4ee);color:var(--pmGr-08734a,#08734a);display:flex;align-items:center;justify-content:center}' +
      '#pmIosGuide .pmG-ic::before{content:counter(pmg);position:absolute;top:-6px;left:-6px;width:20px;height:20px;border-radius:50%;background:#f58220;color:#fff;font:800 12px/20px Arial,sans-serif;text-align:center}' +
      '#pmIosGuide .pmG-ic svg{width:26px;height:26px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}' +
      '#pmIosGuide .pmG-ic svg .f{fill:currentColor;stroke:none}' +
      '#pmIosGuide li b{color:var(--pmGr-06452f,#06452f)}' +
      '#pmIosGuide .pmG-note{margin:10px 0 0;font-size:13px;line-height:1.4;color:#5b6b63;background:var(--pmGr-f7faf7,#f7faf7);border:1px solid #e1ebe3;border-radius:10px;padding:9px 11px}' +
      '#pmIosGuide .pmG-small{margin:8px 2px 0;font-size:12px;line-height:1.4;color:#66756d}' +
      '#pmIosGuide .pmG-ok{display:block;width:100%;margin-top:14px;min-height:48px;border:0;border-radius:12px;background:var(--pmGr-08734a,#08734a);color:#fff;font:800 16px Arial,sans-serif;cursor:pointer}' +
      '#pmIosGuide .pmG-done{display:block;width:100%;margin-top:6px;min-height:40px;border:0;background:none;color:var(--pmGr-08734a,#08734a);font:700 14px Arial,sans-serif;text-decoration:underline;cursor:pointer}' +
      '#pmIosGuide .pmG-arrow{position:absolute;display:flex;flex-direction:column;align-items:center;gap:4px;pointer-events:none;color:#fff;font:800 14px Arial,sans-serif}' +
      '#pmIosGuide .pmG-arrow span{background:#f58220;border-radius:20px;padding:6px 12px;box-shadow:0 4px 14px #0005;white-space:nowrap}' +
      '#pmIosGuide .pmG-arrow svg{width:46px;height:58px;fill:#f58220;filter:drop-shadow(0 3px 6px #0006)}' +
      '#pmIosGuide.pmG-bottom-center .pmG-arrow{left:50%;bottom:calc(6px + env(safe-area-inset-bottom));transform:translateX(-50%);animation:pmGdown 1.1s ease-in-out infinite}' +
      '#pmIosGuide.pmG-bottom-right .pmG-arrow{right:6px;bottom:calc(6px + env(safe-area-inset-bottom));align-items:flex-end;animation:pmGdown 1.1s ease-in-out infinite}' +
      '#pmIosGuide.pmG-bottom-right .pmG-arrow svg{margin-right:4px}' +
      '#pmIosGuide.pmG-top-right .pmG-arrow{right:6px;top:calc(4px + env(safe-area-inset-top));flex-direction:column-reverse;align-items:flex-end;animation:pmGup 1.1s ease-in-out infinite}' +
      '#pmIosGuide.pmG-top-right .pmG-arrow svg{transform:rotate(180deg);margin-right:4px}' +
      '@keyframes pmGdown{0%,100%{translate:0 0}50%{translate:0 10px}}' +
      '@keyframes pmGup{0%,100%{translate:0 0}50%{translate:0 -10px}}' +
      '@media(prefers-reduced-motion:reduce){#pmIosGuide .pmG-arrow{animation:none}}' +
      '@media(min-width:700px){#pmIosGuide .pmG-card{left:auto;right:16px}}';
    var st = document.createElement('style');
    st.id = 'pmIosStyles';
    st.textContent = css;
    document.head.appendChild(st);
  }

  function showIosGuide() {
    if (document.getElementById('pmIosGuide')) return;
    addStyles();
    addIosStyles();
    var c = iosGuideConfig();
    var pos = c.arrow || 'none';
    var arrowLabel = IOS_KIND === 'safari26' || IOS_KIND === 'inapp' ? 'Toca ··· aquí' : 'Toca Compartir aquí';
    var arrow = c.arrow ? '<div class="pmG-arrow" aria-hidden="true"><span>' + arrowLabel + '</span>' +
      '<svg viewBox="0 0 46 58"><path d="M16 0h14v34h13L23 58 3 34h13z"/></svg></div>' : '';
    var sub = IOS_KIND === 'inapp' || IOS_KIND === 'old' ? 'Es gratis y sin App Store.' : 'Gratis y sin App Store. Toma menos de un minuto.';
    var g = el('<div id="pmIosGuide" class="pmG-' + pos + '" role="dialog" aria-modal="true" aria-labelledby="pmIosGuideTitle">' + arrow +
      '<div class="pmG-card"><button class="pmG-x" type="button" aria-label="Cerrar">×</button>' +
      '<h2 id="pmIosGuideTitle">' + c.title + '</h2><p class="pmG-sub">' + sub + '</p>' +
      '<ol>' + c.steps.map(function (s) { return '<li><span class="pmG-ic">' + ICONS[s.i] + '</span><span>' + s.t + '</span></li>'; }).join('') + '</ol>' +
      (c.note ? '<p class="pmG-note">' + c.note + '</p>' : '') +
      ((IOS_KIND !== 'inapp' && IOS_KIND !== 'old') ? '<p class="pmG-small">La primera vez que abras la app, inicia sesión con tu correo y contraseña.</p>' : '') +
      '<button class="pmG-ok" type="button">Entendido</button>' +
      ((IOS_KIND !== 'inapp' && IOS_KIND !== 'old') ? '<button class="pmG-done" type="button">Ya la instalé, no mostrar más</button>' : '') +
      '</div></div>');
    var close = function () {
      g.remove();
      document.body.classList.remove('pmIosGuideOpen');
      document.removeEventListener('keydown', onKey);
    };
    var onKey = function (e) { if (e.key === 'Escape') close(); };
    g.querySelector('.pmG-x').addEventListener('click', close);
    g.querySelector('.pmG-ok').addEventListener('click', function () {
      // Ya vio los pasos: la barra no vuelve en esta visita.
      try { sessionStorage.setItem(SESSION_KEY, '1'); } catch (e) {}
      hideBar();
      close();
    });
    var done = g.querySelector('.pmG-done');
    if (done) done.addEventListener('click', function () {
      try { localStorage.setItem(INSTALLED_KEY, String(Date.now())); } catch (e) {}
      hideAll();
      close();
    });
    g.addEventListener('click', function (e) { if (e.target === g) close(); });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(g);
    document.body.classList.add('pmIosGuideOpen');
    var ok = g.querySelector('.pmG-ok');
    if (ok && ok.focus) ok.focus({preventScroll: true});
  }

  // ---------- Acción principal ----------
  function install() {
    if (IOS_KIND) { showIosGuide(); return; }
    if (deferredPrompt) {
      var p = deferredPrompt;
      deferredPrompt = null;
      p.prompt();
      if (p.userChoice) {
        p.userChoice.then(function (choice) {
          if (choice && choice.outcome === 'accepted') hideAll();
        }).catch(function () {});
      }
      return;
    }
    showSteps();
  }

  // ---------- Barra inferior ----------
  function showBar() {
    // Web en navegador (29-12-2026, «Quitar el aviso»): sin aviso flotante; se instala con «Instalar app» de la barra de arriba o del pie.
    if (!document.documentElement.classList.contains('pmApp')) return;
    if (isInstalled() || recentlyDismissed() || document.getElementById('pmInstallBar')) return;
    if (!deferredPrompt && !IOS_KIND) return;
    // No aparece encima de una ventana abierta (ficha, carrito, cuenta): se espera a que se cierre.
    if (document.querySelector('.modal.show, .pmInstallModal.show, #pmIosGuide')) { setTimeout(showBar, 3000); return; }
    addStyles();
    if (IOS_KIND) addIosStyles();
    var title = 'Instala Paw Mart', sub = 'Tenla en tu ' + (isMobile ? 'celular' : 'computador') + ' como una app, gratis.', go = 'Instalar app';
    if (IOS_KIND) {
      var dev = IS_IPAD ? 'iPad' : 'iPhone';
      title = 'Instala Paw Mart';
      sub = (IOS_KIND === 'inapp' || IOS_KIND === 'old') ? 'Primero ábrela en Safari. Te mostramos cómo.' : 'En tu ' + dev + ', gratis. Te mostramos cómo.';
      go = 'Ver cómo';
    }
    var bar = el('<div class="pmInstallBar' + (IOS_KIND ? ' pmInstallBarIos' : '') + '" id="pmInstallBar" role="region" aria-label="Instalar app">' +
      '<img src="' + APP.icon + '" alt="">' +
      '<div class="pmInstallText"><b>' + title + '</b>' + sub + '</div>' +
      '<button class="pmInstallGo" type="button">' + go + '</button>' +
      '<button class="pmInstallX" type="button" aria-label="Ahora no">×</button></div>');
    bar.querySelector('.pmInstallGo').addEventListener('click', install);
    bar.querySelector('.pmInstallX').addEventListener('click', function () {
      try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch (e) {}
      hideBar();
    });
    document.body.appendChild(bar);
    document.body.classList.add('pmInstallBarOpen');
    // El carrito sube justo lo que mide la barra, para que nunca quede tapado.
    try { document.body.style.setProperty('--pmInstallBarH', bar.offsetHeight + 'px'); } catch (e) {}
  }

  function hideBar() {
    var bar = document.getElementById('pmInstallBar');
    if (bar) bar.remove();
    document.body.classList.remove('pmInstallBarOpen');
  }

  // ---------- Botón fijo en el pie de página ----------
  function addAdminButtons() {
    addStyles();
    var top = document.querySelector('[data-pm-install-slot="topbar"]');
    if (top && !top.firstChild) {
      var a = el('<button class="pmInstallAdminBtn pmInstallAny" type="button" title="' + APP.btn + '">📲 <span>App</span><span class="pmLong">&nbsp;de administrador</span></button>');
      a.addEventListener('click', install);
      top.appendChild(a);
    }
    var login = document.querySelector('[data-pm-install-slot="login"]');
    if (login && !login.firstChild) {
      var b = el('<button class="pmInstallLoginBtn pmInstallAny" type="button">📲 ' + APP.btn + '</button>');
      b.addEventListener('click', install);
      login.appendChild(b);
    }
  }

  function addFooterButton() {
    if (isInstalled() || document.getElementById('pmInstallFooterBtn')) return;
    var footer = document.querySelector('.pm-footer-inner > div');
    if (!footer) return;
    addStyles();
    var b = el('<button class="pmInstallFooterBtn" id="pmInstallFooterBtn" type="button">📲 Instalar app</button>');
    b.className += ' pmInstallAny';
    b.addEventListener('click', install);
    footer.appendChild(b);
  }

  function hideAll() {
    hideBar();
    Array.prototype.forEach.call(document.querySelectorAll('.pmInstallAny'), function (n) { n.remove(); });
  }

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredPrompt = e;
    if (!IS_ADMIN) showBar();
  });

  window.addEventListener('appinstalled', function () {
    deferredPrompt = null;
    hideAll();
  });

  window.pmInstallApp = install;

  function start() {
    if (isInstalled()) return;
    if (IS_ADMIN) { addAdminButtons(); return; }
    addFooterButton();
    if (IOS_KIND) setTimeout(showBar, 2500);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
