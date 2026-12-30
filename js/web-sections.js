/* Web (no app instalada), 29-12-2026, pedido de Ángelo: «Compra y vende en Paw Mart» con sus tres tarjetas ilustradas
   y la franja de beneficios nueva antes del pie, ambas sobre el recuadro #faf9f6 como el menú y el Club. */
(function(){
  if(document.documentElement.classList.contains('pmApp'))return;
  var CARDS=[
    ['comprar','¿Quieres comprar?','Explora ofertas, revisa lotes y vencimientos y prepara tu pedido.','Explorar productos',function(){if(window.exploreProducts)exploreProducts()}],
    ['vender','¿Eres proveedor o vendedor?','Administra tus productos, registra lotes y controla las unidades disponibles.','Publicar productos',function(){if(window.startSellerRegistration)startSellerRegistration()}],
    ['quienes','¿Quiénes somos?','Paw Mart es una plataforma tipo outlet orientada al encuentro entre compradores y vendedores de productos para animales.','Conocer más',function(){if(window.showAbout)showAbout()}]
  ];
  var BEN=[['Compra local','Filtra por ciudad'],['Entrega en Talca','Despacho o retiro gratis'],['Menos pérdidas','Más aprovechamiento de productos'],['Consumo responsable','Una economía más circular']];
  function build(){
    if(document.getElementById('pmCompraVende'))return true;
    var about=document.getElementById('about');if(!about||!about.parentNode)return false;
    var cv=document.createElement('section');cv.id='pmCompraVende';cv.className='pmBase pmCV';cv.setAttribute('aria-label','Compra y vende en Paw Mart');
    cv.innerHTML='<h2 class="pmBaseTitle">Compra y vende en Paw Mart</h2><div class="pmCVGrid">'+CARDS.map(function(c,i){
      return '<div class="pmCVCard"><button type="button" class="pmCVImg" data-cv="'+i+'" aria-label="'+c[1]+'"><img src="img/cv-'+c[0]+'.webp?v=3" alt="'+c[1]+'" loading="lazy"><img class="pmCVAppImg" src="img/cv-app-'+c[0]+'.webp?v=2" alt="" loading="lazy"></button><div class="pmCVSide"><p>'+c[2]+'</p><button type="button" class="pmCVBtn" data-cv="'+i+'">'+c[3]+'</button></div></div>'}).join('')+'</div>';
    var bn=document.createElement('section');bn.id='pmBeneficios';bn.className='pmBase pmBen';bn.setAttribute('aria-label','Beneficios de Paw Mart');
    bn.innerHTML='<img class="pmBenWide" src="img/beneficios-franja.webp?v=3" srcset="img/beneficios-franja-1200.webp?v=3 1200w, img/beneficios-franja.webp?v=3 2080w" sizes="92vw" alt="'+BEN.map(function(b){return b[0]+': '+b[1]}).join('. ')+'" loading="lazy"><div class="pmBenGrid">'+BEN.map(function(b,i){return '<img src="img/beneficio-'+(i+1)+'.webp?v=3" alt="'+b[0]+': '+b[1]+'" loading="lazy">'}).join('')+'</div>';
    about.parentNode.insertBefore(cv,about);
    if(about.nextSibling)about.parentNode.insertBefore(bn,about.nextSibling);else about.parentNode.appendChild(bn);
    cv.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-cv]');if(b)CARDS[+b.getAttribute('data-cv')][4]()});
    return true;
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){setTimeout(build,0)});else setTimeout(build,0);
})();
