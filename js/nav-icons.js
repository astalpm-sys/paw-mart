/* Íconos dibujados para la barra de botones de la web (29-12-2026).
   Reemplazan los emoji 📲, 🎨 y ♙ por dibujos planos sin bordes negros,
   que se ven igual en todos los equipos. Solo la web (no html.pmApp). */
(function () {
  var ICONS = {
    '📲': '<svg class="pmIco" viewBox="0 0 24 24" aria-hidden="true">' +
      '<rect x="6" y="1.5" width="12" height="21" rx="2.8" fill="#6f7f8c"/>' +
      '<rect x="7.6" y="4" width="8.8" height="14.6" rx="1" fill="#bfe3f4"/>' +
      '<rect x="10.4" y="20" width="3.2" height="1.1" rx=".55" fill="#c9d3da"/>' +
      '<path d="M1.5 10.2h6.2V8l4 3.3-4 3.3v-2.2H1.5z" fill="#f2a35e"/></svg>',
    '🎨': '<svg class="pmIco" viewBox="0 0 24 24" aria-hidden="true">' +
      '<path d="M12 2.2C6.3 2.2 1.8 6.3 1.8 11.6c0 5 4 9.4 9.3 9.4 1.7 0 2.6-.9 2.6-2.1 0-.6-.3-1-.6-1.5-.3-.4-.5-.8-.5-1.3 0-1 .8-1.7 1.8-1.7h2.3c3.4 0 5.8-2.2 5.8-5.2 0-4-4.3-7-10.5-7z" fill="#e8c39a"/>' +
      '<circle cx="7.2" cy="12.4" r="1.8" fill="#e76f51"/><circle cx="8.4" cy="7.4" r="1.8" fill="#f4c542"/>' +
      '<circle cx="13.2" cy="5.6" r="1.8" fill="#4ea8de"/><circle cx="17.6" cy="8.4" r="1.8" fill="#8ab17d"/>' +
      '<circle cx="9.6" cy="17.2" r="1.5" fill="#faf9f6"/></svg>',
    '♙': '<svg class="pmIco" viewBox="0 0 24 24" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="10.5" fill="#fdebdd"/>' +
      '<circle cx="12" cy="9.3" r="3.9" fill="#6d4c41"/>' +
      '<path d="M4.9 19.6c1.2-3.3 4-5.2 7.1-5.2s5.9 1.9 7.1 5.2A10.4 10.4 0 0 1 12 22.5a10.4 10.4 0 0 1-7.1-2.9z" fill="#6d4c41"/></svg>'
  };
  function css() {
    if (document.getElementById('pmNavIconsCss')) return;
    var s = document.createElement('style'); s.id = 'pmNavIconsCss';
    s.textContent = '.pmIco{width:1.25em;height:1.25em;vertical-align:-.28em;margin-right:.35em;flex:0 0 auto;display:inline-block}';
    document.head.appendChild(s);
  }
  function decorate(root) {
    if (document.documentElement.classList.contains('pmApp')) return;
    var bar = document.querySelector('header.pmNavBar'); if (!bar) return;
    css();
    bar.querySelectorAll('button').forEach(function (b) {
      if (b.querySelector('.pmIco')) return;
      var t = b.firstChild; if (!t || t.nodeType !== 3) return;
      var s = t.nodeValue.replace(/^\s+/, '');
      for (var k in ICONS) {
        if (s.indexOf(k) === 0) {
          t.nodeValue = s.slice(k.length).replace(/^[\uFE0E\uFE0F\s]+/, '');
          b.insertAdjacentHTML('afterbegin', ICONS[k]);
          break;
        }
      }
    });
  }
  function start() {
    decorate();
    var bar = document.querySelector('header.pmNavBar');
    if (bar && window.MutationObserver) new MutationObserver(function () { decorate(); }).observe(bar, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
