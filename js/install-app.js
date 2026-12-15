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
      'background:#063d2b;color:#fff;font:600 14px/1.3 Inter,Arial,sans-serif;box-shadow:0 10px 30px #0004}' +
      '#pmUpdateNotice span{flex:1;min-width:0}'+
      '#pmUpdateNotice button{border:0;border-radius:10px;font:800 14px Inter,Arial,sans-serif;cursor:pointer;min-height:40px}' +
      '#pmUpdateNotice .pmUpdGo{background:#fff;color:#063d2b;padding:8px 14px;white-space:nowrap}' +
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
      var t = parseInt(localStorage.getItem(DISMISS_KEY) || '0', 10);
      return t && (Date.now() - t) < DISMISS_DAYS * 864e5;
    } catch (e) { return false; }
  }

  function addStyles() {
    if (document.getElementById('pmInstallStyles')) return;
    var css = '' +
      '.pmInstallFooterBtn{display:inline-flex;align-items:center;gap:6px;margin-top:10px;padding:9px 13px;border:1px solid #ffffffa8;border-radius:9px;background:#f58220;color:#fff;font-size:13px;font-weight:800;cursor:pointer}' +
      '.pmInstallBar{position:fixed;left:12px;right:12px;bottom:12px;z-index:25;display:flex;align-items:center;gap:12px;max-width:560px;margin:0 auto;background:#fff;border:1px solid #e7e9e5;border-radius:16px;padding:12px 12px 12px 14px;box-shadow:0 10px 34px #0b2a1e33;font-family:Arial,Helvetica,sans-serif;color:#10271e}' +
      '.pmInstallBar img{width:44px;height:44px;border-radius:11px;flex:0 0 44px}' +
      '.pmInstallBar .pmInstallText{flex:1;min-width:0;font-size:13px;line-height:1.35}' +
      '.pmInstallBar .pmInstallText b{display:block;font-size:15px;color:#06452f}' +
      '.pmInstallBar .pmInstallGo{background:#08734a;color:#fff;border:0;border-radius:10px;padding:10px 14px;font-weight:800;font-size:14px;white-space:nowrap;cursor:pointer}' +
      '.pmInstallBar .pmInstallX{background:none;border:0;color:#66756d;font-size:22px;line-height:1;padding:4px 2px;cursor:pointer}' +
      'body.pmInstallBarOpen .cart{bottom:96px}' +
      '#pmInstallModal .pmInstallSteps{margin:14px 0 6px;padding-left:22px;line-height:1.55}' +
      '#pmInstallModal .pmInstallSteps li{margin:6px 0}' +
      '#pmInstallModal .pmInstallIcon{display:inline-block;min-width:24px;text-align:center;font-weight:800}' +
      '#pmInstallModal .pmInstallNote{font-size:13px;color:#66756d;background:#f7faf7;border:1px solid #e1ebe3;border-radius:10px;padding:10px 12px;margin-top:10px}' +
      '.pmInstallModal{display:none;position:fixed;inset:0;background:#001d14a8;z-index:60;align-items:center;justify-content:center;padding:18px;font-family:Arial,Helvetica,sans-serif;color:#10271e}' +
      '.pmInstallModal.show{display:flex}' +
      '.pmInstallBox{position:relative;background:#fff;border-radius:20px;padding:26px 24px 22px;width:min(440px,100%);box-shadow:0 20px 70px #0004;text-align:left}' +
      '.pmInstallBox h2{margin:0 28px 4px 0;color:#06452f;font-size:21px}' +
      '.pmInstallClose{position:absolute;top:12px;right:14px;background:none;border:0;font-size:24px;color:#66756d;cursor:pointer}' +
      '.pmInstallOk{width:100%;margin-top:14px;background:#08734a;color:#fff;border:0;border-radius:12px;padding:13px 16px;font-weight:800;font-size:15px;cursor:pointer}' +
      '.pmInstallAdminBtn{display:inline-flex;align-items:center;gap:6px;background:#f58220;color:#fff;border:0;border-radius:20px;padding:7px 12px;font-size:12px;font-weight:800;cursor:pointer;white-space:nowrap;margin-right:8px}' +
      '.pmInstallLoginBtn{display:flex;width:100%;justify-content:center;align-items:center;gap:8px;margin:14px 0 0;background:#fff;color:#06452f;border:1px solid #cfe0d4;border-radius:10px;padding:12px;font-weight:800;cursor:pointer}' +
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

  // ---------- Acción principal ----------
  function install() {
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
    if (isInstalled() || recentlyDismissed() || document.getElementById('pmInstallBar')) return;
    if (!deferredPrompt && !(isIOS && !inAppBrowser)) return;
    addStyles();
    var bar = el('<div class="pmInstallBar" id="pmInstallBar" role="region" aria-label="Instalar app">' +
      '<img src="' + APP.icon + '" alt="">' +
      '<div class="pmInstallText"><b>Instala Paw Mart</b>Tenla en tu ' + (isMobile ? 'celular' : 'computador') + ' como una app, gratis.</div>' +
      '<button class="pmInstallGo" type="button">Instalar app</button>' +
      '<button class="pmInstallX" type="button" aria-label="Ahora no">×</button></div>');
    bar.querySelector('.pmInstallGo').addEventListener('click', install);
    bar.querySelector('.pmInstallX').addEventListener('click', function () {
      try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch (e) {}
      hideBar();
    });
    document.body.appendChild(bar);
    document.body.classList.add('pmInstallBarOpen');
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
    if (isIOS) setTimeout(showBar, 2500);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
