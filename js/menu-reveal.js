/* Al abrir uno de los botones grandes del menú principal, la página baja suave lo justo
   para que sus opciones queden completas en pantalla (02-01-2027, «al presionar cualquiera de los 3 menus
   principales si la página no ha bajado lo suficiente no se ven las categorías… has que al presionar el menú
   que sigue se vea con más facilidad»). Si ya se ven enteras, no se mueve. Vale para todos los formatos de la
   versión salvia; la versión verde no tiene este menú. */
(function(){
  if(document.documentElement.classList.contains('pmApp'))return;
  var menu=null,last='',timer=null;
  var reduceMq=window.matchMedia?matchMedia('(prefers-reduced-motion: reduce)'):null;
  function openKey(){
    if(!menu)return '';
    var c=menu.classList;
    return c.contains('pmServOpen')?'serv':c.contains('pmVetOpen')?'clinical':c.contains('pmPetOpen')?'general':'';
  }
  function parts(k){
    var card=k==='serv'?menu.querySelector('.pmServCard'):menu.querySelector('button.pmMenuCard[data-side="'+k+'"]');
    var pan=null;[].forEach.call(menu.querySelectorAll('.pmPetMenus'),function(x){if(!pan&&getComputedStyle(x).display!=='none')pan=x});
    return {card:card,pan:pan};
  }
  function topSafe(){                                   // lo que tapa la barra de arriba si está a la vista
    var h=document.querySelector('header.pmNavBar');if(!h)return 8;
    var cs=getComputedStyle(h);if(!/sticky|fixed/.test(cs.position)||h.classList.contains('pmNavHidden'))return 8;
    return Math.max(8,h.getBoundingClientRect().bottom+8);
  }
  function reveal(){
    var k=openKey();if(!k)return;
    var p=parts(k);if(!p.pan)return;
    var vh=window.innerHeight,pr=p.pan.getBoundingClientRect(),need=pr.bottom+16-vh;
    if(need<=0)return;                                  // ya se ve entero
    // al bajar más de unos píxeles la barra de arriba se esconde, así que basta un margen chico
    var safe=need>30?8:topSafe();
    var cardTop=p.card?p.card.getBoundingClientRect().top:pr.top;
    var maxKeepCard=cardTop-safe;                       // bajar sin perder de vista el botón tocado
    var move=need<=maxKeepCard?need:Math.min(need,Math.max(maxKeepCard,pr.top-safe-28)); // si no cabe todo, que se vea el comienzo de las opciones
    if(move<=0)return;
    window.scrollBy({top:move,behavior:(reduceMq&&reduceMq.matches)?'auto':'smooth'});
  }
  function onChange(){
    var k=openKey();
    if(k&&k!==last){clearTimeout(timer);timer=setTimeout(function(){requestAnimationFrame(reveal)},60)}
    last=k;
  }
  function init(){
    menu=document.querySelector('nav.pmMainMenu');if(!menu)return false;
    last=openKey();
    new MutationObserver(onChange).observe(menu,{attributes:true,attributeFilter:['class']});
    return true;
  }
  if(!init()){var n=0,iv=setInterval(function(){if(init()||++n>100)clearInterval(iv)},100)}
})();
