// Paw Mart: botón de «ojo» para mostrar u ocultar la contraseña.
// Se agrega solo a cada casilla de contraseña de la página (también a las que aparezcan después).
// El botón es type="button", así que nunca envía el formulario.
// La casilla vuelve a quedar oculta antes de enviar el formulario, para que el navegador
// y los gestores de contraseñas la sigan reconociendo como contraseña.
(function () {
  'use strict';
  if (window.__pmPwToggle) return;
  window.__pmPwToggle = true;

  var EYE = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  var EYE_OFF = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 19c-6.4 0-10-7-10-7a18.5 18.5 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c6.4 0 10 7 10 7a18.5 18.5 0 0 1-2.16 3.19"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><line x1="2" y1="2" x2="22" y2="22"/></svg>';

  var css = '.pmPwWrap{position:relative;display:block}' +
    '.pmPwWrap>input{padding-right:48px!important;width:100%;box-sizing:border-box}' +
    '.pmPwBtn{position:absolute;top:50%;right:4px;transform:translateY(-50%);width:40px;height:40px;' +
    'display:flex;align-items:center;justify-content:center;padding:0;margin:0;border:0!important;' +
    'background:transparent!important;color:#4b6358;cursor:pointer;border-radius:10px;box-shadow:none!important;' +
    'min-height:0!important;-webkit-tap-highlight-color:transparent;touch-action:manipulation}' +
    '.pmPwBtn:hover{color:var(--pmGr-063d2b,#063d2b);background:var(--pmGr-0f766e14,#0f766e14)!important}' +
    '.pmPwBtn:focus-visible{outline:2px solid var(--pmGr-0f766e,#0F766E);outline-offset:1px}' +
    '.pmPwBtn svg{display:block;pointer-events:none}';

  function addStyle() {
    if (document.getElementById('pmPwToggleStyle')) return;
    var s = document.createElement('style');
    s.id = 'pmPwToggleStyle';
    s.textContent = css;
    (document.head || document.documentElement).appendChild(s);
  }

  function setState(input, btn, visible) {
    input.type = visible ? 'text' : 'password';
    btn.innerHTML = visible ? EYE_OFF : EYE;
    btn.setAttribute('aria-label', visible ? 'Ocultar contraseña' : 'Mostrar contraseña');
    btn.setAttribute('title', visible ? 'Ocultar contraseña' : 'Mostrar contraseña');
    btn.setAttribute('aria-pressed', visible ? 'true' : 'false');
  }

  function enhance(input) {
    if (!input || input.dataset.pmPwToggle) return;
    input.dataset.pmPwToggle = '1';

    var wrap = document.createElement('span');
    wrap.className = 'pmPwWrap';
    // Los márgenes de la casilla pasan al contenedor, así el ojo queda centrado en la casilla.
    var cs = window.getComputedStyle ? getComputedStyle(input) : null;
    if (cs) {
      wrap.style.marginTop = cs.marginTop;
      wrap.style.marginBottom = cs.marginBottom;
      input.style.marginTop = '0';
      input.style.marginBottom = '0';
    }
    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(input);

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pmPwBtn';
    if (input.id) btn.setAttribute('aria-controls', input.id);
    wrap.appendChild(btn);
    setState(input, btn, false);

    // Evita que la casilla pierda el foco (y que se cierre el teclado del celular) al tocar el ojo.
    btn.addEventListener('mousedown', function (e) { e.preventDefault(); });
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      var visible = input.type === 'password';
      var start = input.selectionStart, end = input.selectionEnd;
      setState(input, btn, visible);
      try { if (start != null) input.setSelectionRange(start, end); } catch (err) {}
    });

    // Al enviar o limpiar el formulario, la contraseña vuelve a quedar oculta.
    var form = input.form;
    if (form && !form.dataset.pmPwHook) {
      form.dataset.pmPwHook = '1';
      var hideAll = function () {
        var list = form.querySelectorAll('input[data-pm-pw-toggle]');
        for (var i = 0; i < list.length; i++) {
          var b = list[i].parentNode.querySelector('.pmPwBtn');
          if (b) setState(list[i], b, false);
        }
      };
      form.addEventListener('submit', hideAll, true);
      form.addEventListener('reset', hideAll, true);
    }
  }

  function scan(root) {
    var list = (root || document).querySelectorAll('input[type="password"]:not([data-pm-pw-toggle])');
    for (var i = 0; i < list.length; i++) enhance(list[i]);
  }

  function start() {
    addStyle();
    scan(document);
    if (window.MutationObserver) {
      new MutationObserver(function (muts) {
        for (var i = 0; i < muts.length; i++) {
          var nodes = muts[i].addedNodes;
          for (var j = 0; j < nodes.length; j++) {
            var n = nodes[j];
            if (n.nodeType !== 1) continue;
            if (n.matches && n.matches('input[type="password"]')) enhance(n);
            else if (n.querySelectorAll) scan(n);
          }
        }
      }).observe(document.body, {childList: true, subtree: true});
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
