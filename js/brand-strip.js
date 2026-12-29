/* Web (no app instalada), 29-12-2026, pedido de Ángelo: banner bajo el Club Paw Mart donde desfilan marcas.
   Por ahora con los nombres escritos; cuando él tenga los logos que puede usar, se cambian por imágenes. */
(function(){
  if(document.documentElement.classList.contains('pmApp'))return;
  var BRANDS=['Royal Canin','Inaba','i-SENS','Cremi','Brawn','Animal Planet','N&D','Leonardo','Catit'];
  function esc(s){return s.replace(/&/g,'&amp;').replace(/</g,'&lt;')}
  function build(){
    if(document.getElementById('pmBrands'))return true;
    var club=document.getElementById('pmClub');if(!club||!club.parentNode)return false;
    var one=BRANDS.map(function(b){return '<span class="pmBrand">'+esc(b)+'</span>'}).join('');
    var s=document.createElement('section');s.id='pmBrands';s.className='pmBase pmBrands';s.setAttribute('aria-label','Marcas en Paw Mart: '+BRANDS.join(', '));
    s.innerHTML='<div class="pmBrandsTitle">Marcas que encuentras en Paw Mart</div><div class="pmBrandsView" aria-hidden="true"><div class="pmBrandsTrack">'+one+one+one+one+'</div></div>';
    club.parentNode.insertBefore(s,club.nextSibling);
    return true;
  }
  var n=0;(function go(){if(!build()&&n++<40)setTimeout(go,250)})();
})();
