/* Web (no app instalada), 29-12-2026, pedido de Ángelo: banner bajo el Club Paw Mart donde desfilan marcas.
   Logos que él envió (12-29 08:18), con el mismo peso visual; Leonardo escrito hasta que llegue su logo. */
(function(){
  if(document.documentElement.classList.contains('pmApp'))return;
  var BRANDS=[["royal-canin", "Royal Canin", 144, 50], ["inaba", "Inaba", 66, 66], ["i-sens", "i-SENS", 147, 49], ["cremi", "Cremi", 129, 56], ["winga", "Winga", 96, 60], ["b-braun", "B. Braun", 175, 32], ["animal-planet", "Animal Planet", 70, 66], ["n-d", "N&D", 71, 66], ["leonardo", "Leonardo"], ["catit", "Catit", 113, 64]]; // [archivo, nombre, ancho, alto] con el mismo peso visual; sin ancho = nombre escrito
  function esc(s){return s.replace(/&/g,'&amp;').replace(/</g,'&lt;')}
  function build(){
    if(document.getElementById('pmBrands'))return true;
    var club=document.getElementById('pmClub');if(!club||!club.parentNode)return false;
    var one=BRANDS.map(function(b){return b[2]?'<span class="pmBrand pmBrandLogo"><img src="img/marcas/'+b[0]+'.webp?v=2" alt="'+esc(b[1])+'" width="'+b[2]+'" height="'+b[3]+'"></span>':'<span class="pmBrand">'+esc(b[1])+'</span>'}).join('');
    var s=document.createElement('section');s.id='pmBrands';s.className='pmBase pmBrands';s.setAttribute('aria-label','Marcas en Paw Mart: '+BRANDS.map(function(b){return b[1]}).join(', '));
    s.innerHTML='<div class="pmBrandsTitle">Marcas que encuentras en Paw Mart</div><div class="pmBrandsView" aria-hidden="true"><div class="pmBrandsTrack">'+one+one+one+one+'</div></div>';
    // Debajo de la barra de botones, antes del menú de las dos imágenes (29-12, pedido de Ángelo)
    var host=club.parentNode,menu=document.querySelector('.pmMainMenu'),a=menu;
    while(a&&a.parentNode&&a.parentNode!==host)a=a.parentNode;
    if(a&&a.parentNode===host)host.insertBefore(s,a);else host.insertBefore(s,club.nextSibling);
    return true;
  }
  var n=0;(function go(){if(!build()&&n++<40)setTimeout(go,250)})();
})();
