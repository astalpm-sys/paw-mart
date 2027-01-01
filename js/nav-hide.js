/* Barra de arriba (Ofertas, buscador, Cuenta, Carrito) que se esconde al bajar la página
   y vuelve al subir un poco o al llevar el cursor al borde de arriba
   (01-01-2027, «al deslizar la pagina hacia abajo el menú se oculte y la página se vea más despejada»).
   Solo donde la barra es fija (versión salvia desde 601 px); la versión verde y el celular no cambian. */
(function(){
  if(document.documentElement.classList.contains('pmApp'))return;
  var nav=null,hidden=false,lastY=0,acc=0,hoverHold=false,revealTimer=null,ticking=false,byEdge=false;
  var reduceMq=window.matchMedia?matchMedia('(prefers-reduced-motion: reduce)'):null;
  var css=document.createElement('style');
  css.textContent=
    'html:not(.pmApp) body.themeA header.pmNavBar{transition:transform .28s ease,box-shadow .28s ease;will-change:transform}'+
    'html:not(.pmApp) body.themeA header.pmNavBar.pmNavHidden{transform:translateY(calc(-100% - 12px));box-shadow:none}'+
    '@media(prefers-reduced-motion:reduce){html:not(.pmApp) body.themeA header.pmNavBar{transition:none}}';
  document.head.appendChild(css);
  function sticky(){return nav&&window.innerWidth>600&&/sticky|fixed/.test(getComputedStyle(nav).position)}
  function busy(){
    if(!nav)return true;
    if(nav.contains(document.activeElement))return true;             // buscador o botón con el teclado
    if(hoverHold)return true;                                        // cursor encima de la barra
    if(document.querySelector('.modal.show,[aria-modal="true"]:not([hidden])'))return true; // carrito, cuenta, filtros…
    var s=nav.querySelector('input[type="search"],input');if(s&&s.value&&s===document.activeElement)return true;
    return false;
  }
  function set(h){
    if(h===hidden)return;hidden=h;nav.classList.toggle('pmNavHidden',h);
    if(h)nav.setAttribute('data-pm-hidden','1');else nav.removeAttribute('data-pm-hidden');
  }
  function onScroll(){
    ticking=false;
    if(!sticky()){set(false);lastY=scrollY;return}
    var y=Math.max(0,scrollY),dy=y-lastY;lastY=y;
    if(y<=nav.offsetHeight+40){set(false);acc=0;return}                 // arriba del todo: siempre visible
    if((dy>0)!==(acc>0))acc=0;acc+=dy;
    if(acc>24&&!busy())set(true);                                    // bajando
    else if(acc<-14){set(false);byEdge=false}                                      // subiendo un poco
  }
  function init(){
    nav=document.querySelector('header.pmNavBar');
    if(!nav)return false;
    lastY=scrollY;
    addEventListener('scroll',function(){if(!ticking){ticking=true;requestAnimationFrame(onScroll)}},{passive:true});
    addEventListener('resize',function(){if(!sticky())set(false)});
    // cursor en el borde de arriba: aparece; al alejarlo vuelve a esconderse
    document.addEventListener('mousemove',function(e){
      if(!hidden||!sticky())return;
      if(e.clientY<=28){set(false);byEdge=true;clearTimeout(revealTimer)}
    },{passive:true});
    nav.addEventListener('mouseenter',function(){hoverHold=true;clearTimeout(revealTimer)});
    nav.addEventListener('mouseleave',function(){
      hoverHold=false;clearTimeout(revealTimer);
      if(!byEdge)return;byEdge=false;
      revealTimer=setTimeout(function(){if(sticky()&&scrollY>nav.offsetHeight+40&&!busy())set(true)},700);
    });
    nav.addEventListener('focusin',function(){set(false)});          // con el teclado siempre a la vista
    return true;
  }
  if(!init()){var n=0,iv=setInterval(function(){if(init()||++n>100)clearInterval(iv)},100)}
})();
