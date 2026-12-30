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
