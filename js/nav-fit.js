/* Barra de botones de la versión salvia en tablet y computador (01-01-2027): con la sesión
   iniciada se suman «Hola, nombre», la campana, «Mi cuenta» y «Cerrar sesión», y la fila única
   se salía de la pantalla (se cortaban Ofertas, el buscador y Carrito). Si los botones no caben
   en una fila, la barra pasa a dos filas centradas; sin sesión, donde caben, queda igual. */
(function(){
  if(document.documentElement.classList.contains('pmApp'))return;
  var nav=null,busy=false;
  function fit(){
    if(busy)return;busy=true;
    nav=nav||document.querySelector('header.pmNavBar,.nav.pmNavBar');
    if(nav){
      nav.classList.remove('pmNavWrap');
      if(window.innerWidth>600&&nav.scrollWidth>nav.clientWidth+4)nav.classList.add('pmNavWrap');
    }
    busy=false;
  }
  var t=null;function later(){clearTimeout(t);t=setTimeout(fit,60)}
  window.addEventListener('resize',later);
  window.addEventListener('load',later);
  function watch(){
    var host=document.getElementById('accountNav');
    nav=document.querySelector('header.pmNavBar,.nav.pmNavBar');
    if(!host||!nav)return false;
    new MutationObserver(later).observe(host,{childList:true,subtree:true,characterData:true});
    fit();return true;
  }
  if(!watch()){var n=0,iv=setInterval(function(){if(watch()||++n>100)clearInterval(iv)},100)}
})();
