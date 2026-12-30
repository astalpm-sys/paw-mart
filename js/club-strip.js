/* Club Paw Mart en la web (29-12-2026, diseño de Ángelo): franja con perro y gato, «Club Paw Mart»
   y cinco botones, dentro de un recuadro #faf9f6 del mismo ancho que el menú y la cinta de fotos.
   «Cómo funciona» abre la información que antes estaba en «Más detalles aquí»; la sección
   anterior del Club se oculta en la web. La app instalada (html.pmApp) no cambia. */
(function(){
  if(document.documentElement.classList.contains('pmApp'))return;
  var BTNS=[
    ['compra','Compra',43.05,10.59],
    ['acumula','Acumula',54.33,10.50],
    ['canjea','Canjea',65.47,10.41],
    ['puntos','Mis Paw Puntos',76.57,10.68],
    ['como','Cómo funciona',87.94,10.82]
  ];
  function details(){if(typeof openPawPointsDetails==='function')openPawPointsDetails()}
  function act(id){
    if(id==='compra'){
      var card=document.querySelector('.pmMainMenu .pmMenuCard[data-side="general"]');
      if(card&&card.getAttribute('aria-expanded')!=='true')card.click();
      var m=document.querySelector('.pmMainMenu');if(m)m.scrollIntoView({behavior:'smooth',block:'start'});
      return;
    }
    if(id==='puntos'){if(typeof openAccount==='function')openAccount();return}
    details();
  }
  function build(){
    if(document.getElementById('pmClub'))return true;
    var old=document.getElementById('pawPoints');if(!old)return false;
    var box=document.createElement('section');box.id='pmClub';box.className='pmClub';box.setAttribute('aria-label','Club Paw Mart');
    var hot=BTNS.map(function(b){return '<button type="button" class="pmClubHot" data-club="'+b[0]+'" style="left:'+b[2]+'%;width:'+b[3]+'%" aria-label="'+b[1]+'"></button>'}).join('');
    var small=BTNS.map(function(b){return '<button type="button" class="pmClubBtn" data-club="'+b[0]+'"><img src="img/club-btn-'+b[0]+'.webp?v=3" alt="'+b[1]+'" loading="lazy"></button>'}).join('');
    box.innerHTML=
      '<div class="pmClubWide"><img src="img/club-paw-mart-franja.webp?v=3" srcset="img/club-paw-mart-franja-1200.webp?v=3 1200w, img/club-paw-mart-franja.webp?v=3 2172w" sizes="92vw" alt="Club Paw Mart: Compra, Acumula, Canjea, Mis Paw Puntos y Cómo funciona">'+hot+'</div>'+
      '<div class="pmClubNarrow"><img class="pmClubTitle" src="img/club-paw-mart-titulo.webp?v=3" alt="Club Paw Mart"><div class="pmClubGrid">'+small+'</div></div>'+
      '<div class="pmClubApp"><button type="button" class="pmClubAppImg" data-club="como"><img src="img/club-paw-mart-texto.webp?v=1" alt="Club Paw Mart" loading="lazy"></button><div class="pmClubAppRow"><button type="button" data-club="compra"><i aria-hidden="true">🛒</i><span>Compra</span></button><button type="button" data-club="acumula"><i aria-hidden="true">🪙</i><span>Acumula</span></button><button type="button" data-club="canjea"><i aria-hidden="true">🎁</i><span>Canjea</span></button><button type="button" data-club="puntos"><i aria-hidden="true">⭐</i><span>Mis puntos</span></button><button type="button" data-club="como"><i aria-hidden="true">ℹ️</i><span>Cómo funciona</span></button></div><p class="pmClubAppSoon"><b><em>Muy </em>pronto</b><span>Estamos preparando el programa de Paw Points.</span></p></div>'+
      '<div class="pmClubSoon"><b>Muy pronto</b><span>El programa está en preparación. Próximamente anunciaremos cómo acumular y canjear Paw Points.</span></div>';
    // Mismo nivel que el menú de las dos imágenes, para tener exactamente su ancho
    var menu=document.querySelector('.pmMainMenu'),host=menu&&menu.parentNode,anchor=old;
    while(host&&anchor&&anchor.parentNode&&anchor.parentNode!==host)anchor=anchor.parentNode;
    if(host&&anchor&&anchor.parentNode===host)host.insertBefore(box,anchor);else old.parentNode.insertBefore(box,old);
    // Misma nota arriba de la información que abren Acumula, Canjea y Cómo funciona
    var det=document.querySelector('#pawPointsDetailsModal .pawPointsDetailsBox h2');
    if(det&&!document.getElementById('pmClubSoonDet')){var n=document.createElement('div');n.id='pmClubSoonDet';n.className='pmClubSoon pmClubSoonDet';n.innerHTML='<b>Muy pronto</b><span>El programa está en preparación. Próximamente anunciaremos cómo acumular y canjear Paw Points.</span>';det.parentNode.insertBefore(n,det.nextSibling)}
    box.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-club]');if(b)act(b.getAttribute('data-club'))});
    return true;
  }
  function go(){if(!document.querySelector('.pmMainMenu')&&!go.tries){go.tries=1;return setTimeout(go,300)}build()}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){setTimeout(go,0)});else setTimeout(go,0);
})();
