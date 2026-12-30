/* Carrito de la barra en el formato celular (30-12-2026, «será mejor sólo dejar un carrito?»).
   Marca el botón y guarda la cantidad en data-n, para que en celular se vea solo el carrito
   con un número pequeño en la esquina cuando hay productos. Tablet y computador no cambian. */
(function () {
  function sync(btn, b) {
    var n = parseInt((b.textContent || '0').replace(/\D/g, ''), 10) || 0;
    btn.setAttribute('data-n', String(n));
    btn.setAttribute('aria-label', n ? 'Carrito, ' + n + (n === 1 ? ' producto' : ' productos') : 'Carrito, vacío');
  }
  function go() {
    var bar = document.querySelector('header.pmNavBar'); if (!bar) return;
    var btn = bar.querySelector('button[onclick="showCart()"]'); var b = btn && btn.querySelector('#count');
    if (!btn || !b) return;
    btn.classList.add('pmNavCart');
    sync(btn, b);
    new MutationObserver(function () { sync(btn, b); }).observe(b, { childList: true, characterData: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();

/* Íconos de Ofertas y Filtros envueltos para ordenarlos en el formato celular (30-12, «que todos vayan al mismo lado»). En tablet y computador se ven igual que antes. */
(function () {
  function wrap(btn, ch, cls) {
    if (!btn || btn.querySelector('.' + cls)) return;
    for (var i = 0; i < btn.childNodes.length; i++) {
      var n = btn.childNodes[i]; if (n.nodeType !== 3) continue;
      var k = n.nodeValue.indexOf(ch); if (k < 0) continue;
      var after = n.splitText(k); after.splitText(ch.length);
      var sp = document.createElement('span'); sp.className = 'pmNi ' + cls; sp.setAttribute('aria-hidden', 'true');
      after.parentNode.replaceChild(sp, after); sp.appendChild(after); return;
    }
  }
  function go() {
    var bar = document.querySelector('header.pmNavBar'); if (!bar) return;
    wrap(bar.querySelector('button[onclick*="offerBanner"]'), '\uD83D\uDD25', 'pmNiFire');
    wrap(bar.querySelector('.pmNavFilter'), '\u2699\uFE0E', 'pmNiGear');
    wrap(bar.querySelector('.pmNavFilter'), '\u2699', 'pmNiGear');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();
