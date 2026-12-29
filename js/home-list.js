/* Inicio limpio en la web (29-12-2026, pedido de Ángelo: «retires todos esos productos que se ven
   publicados, hay que dejar la página lo más limpia visualmente posible» → «ocultar la lista del
   inicio»). Los productos siguen publicados y a la venta; la lista del catálogo aparece solo cuando
   hay algo elegido: una especie o categoría del menú, una búsqueda, un filtro o el panel de Filtros
   abierto. La app instalada (html.pmApp) no cambia. */
(function(){
  if(document.documentElement.classList.contains('pmApp'))return;
  var IDS=['search','animalType','productType','lifeStage','cityFilter','brandFilter','expiryFilter','discountFilter','priceMin','priceMax','stockFilter','sortBy'];
  function $(id){return document.getElementById(id)}
  function sync(){
    var f=document.querySelector('.categoryFilters');
    var open=!!(f&&!f.classList.contains('pmFiltersClosed'));
    var active=IDS.some(function(id){var e=$(id);return e&&String(e.value==null?'':e.value).trim()!==''});
    document.body.classList.toggle('pmListOn',open||active);
  }
  window.pmHomeListSync=sync;
  var baseRender=window.render;
  if(typeof baseRender==='function'){
    window.render=render=function(){var r=baseRender.apply(this,arguments);try{sync()}catch(e){}return r};
  }
  // «Filtros» de la barra lleva al catálogo: se muestra antes de bajar, para que el desplazamiento llegue
  var baseNav=window.navigateStoreTo;
  if(typeof baseNav==='function'){
    window.navigateStoreTo=navigateStoreTo=function(target){if(target==='shop')document.body.classList.add('pmListOn');var r=baseNav.apply(this,arguments);setTimeout(sync,0);return r};
  }
  // «Explorar productos» (Compra y vende en Paw Mart) abre el catálogo con los filtros, así la lista se ve
  if(typeof window.exploreProducts==='function'){
    var baseExplore=window.exploreProducts;
    window.exploreProducts=function(){if(typeof window.navigateStoreTo==='function')return window.navigateStoreTo('shop');return baseExplore.apply(this,arguments)};
  }
  function start(){
    sync();
    var f=document.querySelector('.categoryFilters');
    if(f&&window.MutationObserver)new MutationObserver(sync).observe(f,{attributes:true,attributeFilter:['class']});
    document.addEventListener('input',sync,true);document.addEventListener('change',sync,true);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();
