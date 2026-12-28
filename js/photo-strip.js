/* Paw Mart: cinta de fotos arriba de la «Oferta destacada».
   Las fotos de portada de los productos de la sección abierta (mascotas o
   insumos) pasan lento de izquierda a derecha, sin cortes, como una cinta
   transportadora. Solo imágenes. Se detiene al pasar el mouse o al tocarla;
   al tocar una foto se abre la ficha del producto.
   Con «reducir movimiento» activado en el equipo no se mueve: se desliza a mano.
   Solo muestra lo que ya cargó la tienda: no cambia la base de datos.
   Se carga al final, después de sections.js. */
(function(){
  'use strict';
  var SPEED=32;                 // píxeles por segundo: lento
  var reduceMq=window.matchMedia?matchMedia('(prefers-reduced-motion: reduce)'):null;
  function reduce(){return !!(reduceMq&&reduceMq.matches)}
  function $(id){return document.getElementById(id)}
  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}

  var css=document.createElement('style');
  css.textContent=
    '.pmStrip{position:relative;margin:14px 4% 0;padding:10px 0;border-radius:18px;background:#fff;border:1px solid #E2E8F0;overflow:hidden;'+
      '-webkit-mask-image:linear-gradient(90deg,transparent,#000 6%,#000 94%,transparent);mask-image:linear-gradient(90deg,transparent,#000 6%,#000 94%,transparent)}'+
    '.pmStrip[hidden]{display:none}'+
    '.pmStripTrack{display:flex;width:max-content;will-change:transform;animation:pmStripMove var(--pm-strip-time,60s) linear infinite}'+
    '@keyframes pmStripMove{from{transform:translate3d(-50%,0,0)}to{transform:translate3d(0,0,0)}}'+
    '.pmStrip:hover .pmStripTrack,.pmStrip:focus-within .pmStripTrack,.pmStrip.pmStripHold .pmStripTrack,body.pmDetailLock .pmStripTrack{animation-play-state:paused}'+
    '.pmStripItem{flex:0 0 auto;width:116px;height:116px;margin-right:12px;padding:6px;border:1px solid #E2E8F0;border-radius:14px;background:#fff;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:transform .2s,box-shadow .2s,border-color .2s}'+
    '.pmStripItem:hover{transform:translateY(-2px);box-shadow:0 6px 16px #0F172A1a;border-color:#0F766E}'+
    '.pmStripItem:focus-visible{outline:3px solid #B45309;outline-offset:2px}'+
    '.pmStripItem img{width:100%;height:100%;object-fit:contain;display:block;pointer-events:none;-webkit-user-drag:none;user-select:none}'+
    'body.pmClinical .pmStripItem:hover{border-color:#1D4ED8}'+
    '.pmStrip.pmStripStill{overflow-x:auto;-webkit-mask-image:none;mask-image:none;scrollbar-width:thin}'+
    '.pmStrip.pmStripStill .pmStripTrack{animation:none;padding:0 10px}'+
    '@media(max-width:600px){.pmStrip{margin:10px 3% 0;padding:8px 0;border-radius:16px}.pmStripItem{width:84px;height:84px;margin-right:8px;padding:4px;border-radius:12px}}';
  document.head.appendChild(css);

  var strip=null,track=null,lastKey='',lastWidth=0,holdTimer=null;

  function build(){
    if(strip)return true;
    var store=$('store'),banner=$('offerBanner');
    if(!store||!banner)return false;
    strip=document.createElement('section');
    strip.className='pmStrip';strip.hidden=true;
    strip.setAttribute('aria-label','Fotos de los productos');
    track=document.createElement('div');track.className='pmStripTrack';
    strip.appendChild(track);
    store.insertBefore(strip,banner);
    strip.addEventListener('click',function(e){
      var b=e.target.closest&&e.target.closest('.pmStripItem');if(!b)return;
      var i=Number(b.getAttribute('data-pm-i'));
      if(typeof window.pmOpenProductDetail==='function')window.pmOpenProductDetail(i,b);
    });
    // al tocar en el celular: se detiene un momento para poder elegir
    strip.addEventListener('touchstart',function(){strip.classList.add('pmStripHold');clearTimeout(holdTimer)},{passive:true});
    strip.addEventListener('touchend',function(){clearTimeout(holdTimer);holdTimer=setTimeout(function(){strip.classList.remove('pmStripHold')},2500)},{passive:true});
    return true;
  }

  function pic(p){
    var imgs=(p&&p.images)||[];
    if(imgs[0])return imgs[0];
    return typeof safeProductImage==='function'?safeProductImage(p&&p.image):null;
  }
  function pool(){
    var list=(typeof products!=='undefined'&&products)||[];
    var inSec=typeof window.pmInSection==='function'?window.pmInSection:function(){return true};
    var out=[];
    list.forEach(function(p,i){
      if(!p||p.isClub||!inSec(p))return;
      if(!(Number(p.stock)>0))return;                                         // agotados no
      if(typeof expiryDays==='function'&&expiryDays(p.exp)<0)return;          // vencidos no
      var src=pic(p);if(!src)return;                                          // solo con foto
      out.push({i:i,src:src,name:p.name||'Producto'});
    });
    return out;
  }
  function tileWidth(){return window.matchMedia&&matchMedia('(max-width:600px)').matches?92:128} // ancho + margen

  function paint(force){
    if(!build())return;
    // siempre justo encima de la «Oferta destacada» (debajo del selector de sección)
    var banner=$('offerBanner');
    if(banner&&banner.parentNode&&strip.nextElementSibling!==banner)banner.parentNode.insertBefore(strip,banner);
    var items=pool();
    var w=strip.clientWidth||document.documentElement.clientWidth||360;
    var key=items.map(function(x){return x.i+'|'+x.src}).join(',')+'#'+reduce()+'#'+tileWidth();
    if(!force&&key===lastKey&&Math.abs(w-lastWidth)<40)return;
    lastKey=key;lastWidth=w;
    if(!items.length){strip.hidden=true;track.innerHTML='';return}
    strip.hidden=false;
    function html(list,copy){
      return list.map(function(x){
        return '<button type="button" class="pmStripItem" data-pm-i="'+x.i+'"'+(copy?' tabindex="-1" aria-hidden="true"':' aria-label="Ver '+esc(x.name)+'"')+
          '><img src="'+esc(x.src)+'" alt="" loading="eager" decoding="async" draggable="false"></button>';
      }).join('');
    }
    if(reduce()){
      strip.classList.add('pmStripStill');
      track.innerHTML=html(items,false);
      track.style.removeProperty('--pm-strip-time');
      return;
    }
    strip.classList.remove('pmStripStill');
    // la mitad de la cinta tiene que cubrir todo el ancho, así nunca se ve un hueco
    var tw=tileWidth(),setW=items.length*tw,reps=Math.max(1,Math.ceil((w+tw)/setW));
    var half=[];for(var r=0;r<reps;r++)half=half.concat(items);
    track.innerHTML=html(half,false)+html(half,true);
    // las repeticiones dentro de la primera mitad tampoco se leen dos veces
    var btns=track.querySelectorAll('.pmStripItem');
    for(var k=items.length;k<half.length;k++){btns[k].setAttribute('tabindex','-1');btns[k].setAttribute('aria-hidden','true');btns[k].removeAttribute('aria-label')}
    var secs=Math.max(20,(half.length*tw)/SPEED);
    track.style.setProperty('--pm-strip-time',secs.toFixed(1)+'s');
  }

  // se vuelve a pintar cada vez que la tienda actualiza productos o cambia de sección
  var baseRefresh=window.refreshOfferItems;
  if(typeof baseRefresh==='function'){
    window.refreshOfferItems=refreshOfferItems=function(){
      var r=baseRefresh.apply(this,arguments);
      try{paint()}catch(e){console.error(e)}
      return r;
    };
  }
  var rt=null;
  window.addEventListener('resize',function(){clearTimeout(rt);rt=setTimeout(function(){try{paint()}catch(e){}},200)});
  if(reduceMq){var onMq=function(){try{paint(true)}catch(e){}};if(reduceMq.addEventListener)reduceMq.addEventListener('change',onMq);else if(reduceMq.addListener)reduceMq.addListener(onMq)}
  function start(){try{paint(true)}catch(e){console.error(e)}}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();
