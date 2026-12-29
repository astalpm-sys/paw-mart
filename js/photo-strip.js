/* Paw Mart: cinta de fotos arriba de la «Oferta destacada».
   Las fotos de portada de los productos de la sección abierta (mascotas o
   insumos) pasan siempre, lento, de izquierda a derecha, sin cortes, como una
   cinta transportadora. Cada foto lleva su precio debajo (oferta y normal tachado). Se detiene solo mientras el mouse está
   encima o el dedo la toca, para poder elegir; al tocar una foto se abre la ficha.
   Con «reducir movimiento» activado en el equipo se mueve aún más lento.
   Reemplaza al banner «Oferta destacada», que queda oculto; los productos destacados
   (patrocinados) van primero en la cinta y «Ofertas 🔥» del menú lleva a la cinta.
   Solo muestra lo que ya cargó la tienda: no cambia la base de datos.
   Se carga al final, después de sections.js. */
(function(){
  'use strict';
  var SPEED=22;                 // píxeles por segundo: lento, igual en celular y computador
  var SPEED_REDUCED=12;         // con «reducir movimiento» en el equipo: más lento todavía
  var reduceMq=window.matchMedia?matchMedia('(prefers-reduced-motion: reduce)'):null;
  function reduce(){return !!(reduceMq&&reduceMq.matches)}
  function $(id){return document.getElementById(id)}
  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}

  var css=document.createElement('style');
  css.textContent=
    '.pmStrip{position:relative;margin:14px 4% 0;padding:10px 0;border-radius:18px;background:#fff;border:1px solid #E2E8F0;overflow:hidden;'+
      '-webkit-mask-image:linear-gradient(90deg,transparent,#000 6%,#000 94%,transparent);mask-image:linear-gradient(90deg,transparent,#000 6%,#000 94%,transparent)}'+
    '.pmStrip[hidden]{display:none}'+
    '#offerBanner{display:none!important}'+
    '.pmStripTrack{display:flex;width:max-content;will-change:transform;animation:pmStripMove var(--pm-strip-time,60s) linear infinite}'+
    '@keyframes pmStripMove{from{transform:translate3d(-50%,0,0)}to{transform:translate3d(0,0,0)}}'+
    '.pmStrip:hover .pmStripTrack,.pmStrip:focus-within .pmStripTrack,.pmStrip.pmStripHold .pmStripTrack,body.pmDetailLock .pmStripTrack{animation-play-state:paused}'+
    '.pmStripItem{flex:0 0 auto;width:206px;margin-right:14px;padding:9px 9px 11px;border:1px solid #E2E8F0;border-radius:16px;background:#fff;cursor:pointer;display:flex;flex-direction:column;align-items:stretch;gap:8px;font:inherit;color:#0F172A;transition:transform .2s,box-shadow .2s,border-color .2s}'+
    '.pmStripPic{display:block;width:100%;height:188px}'+
    '.pmStripPrice{display:flex;flex-wrap:wrap;justify-content:center;align-items:baseline;gap:2px 7px;line-height:1.2;min-height:22px;text-align:center}'+
    '.pmStripPrice b{font-size:20px;font-weight:800;color:var(--pmGr-0f766e,#0F766E)}'+
    '.pmStripPrice del{font-size:14px;color:#64748B}'+
    '.pmStripPrice small{font-size:12px;color:#475569;font-weight:600}'+
    'body.pmClinical .pmStripPrice b{color:#1D4ED8}'+
    '.pmStripItem:hover{transform:translateY(-2px);box-shadow:0 6px 16px #0F172A1a;border-color:var(--pmGr-0f766e,#0F766E)}'+
    '.pmStripItem:focus-visible{outline:3px solid #B45309;outline-offset:2px}'+
    '.pmStripPic img{width:100%;height:100%;object-fit:contain;display:block;pointer-events:none;-webkit-user-drag:none;user-select:none}'+
    'body.pmClinical .pmStripItem:hover{border-color:#1D4ED8}'+
    '@media(max-width:600px){.pmStrip{margin:10px 3% 0;padding:8px 0;border-radius:16px}.pmStripItem{width:158px;margin-right:10px;padding:7px 7px 9px;gap:6px;border-radius:14px}.pmStripPic{height:142px}.pmStripPrice b{font-size:17px}.pmStripPrice del{font-size:12.5px}.pmStripPrice small{font-size:11px}}';
  document.head.appendChild(css);

  var strip=null,track=null,lastKey='',lastWidth=0,holdTimer=null;

  function build(){
    if(strip)return true;
    var store=$('store'),banner=$('offerBanner');
    if(!store||!banner)return false;
    strip=document.createElement('section');
    strip.className='pmStrip';strip.id='pmStrip';strip.hidden=true;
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
    var release=function(){clearTimeout(holdTimer);holdTimer=setTimeout(function(){strip.classList.remove('pmStripHold')},600)};
    strip.addEventListener('touchend',release,{passive:true});
    strip.addEventListener('touchcancel',release,{passive:true});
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
      out.push({i:i,id:p.id,src:src,name:p.name||'Producto',sp:!!p.sponsored});
    });
    // los destacados pagados (patrocinados) van primero
    out.sort(function(a,b){return Number(b.sp)-Number(a.sp)||a.i-b.i});
    return out;
  }
  function tileWidth(){return window.matchMedia&&matchMedia('(max-width:600px)').matches?168:220} // ancho + margen
  function money$(n){return typeof money==='function'?money(n):'$'+Math.round(Number(n)||0).toLocaleString('es-CL')}
  // precio a mostrar: el de oferta y, si hay, el normal tachado; con tallas o tamaños de distinto precio, «Desde»
  function priceHtml(p){
    var price=Number(p.price)||0,old=Number(p.old)||0,from=false;
    try{
      var s=typeof window.pmChoiceSpec==='function'?window.pmChoiceSpec(p.id):null;
      var r=s&&typeof window.pmChoicePriceRange==='function'?window.pmChoicePriceRange(s):null;
      if(r&&isFinite(r.min)){price=r.min;old=r.old;from=r.max>r.min}
    }catch(e){}
    if(!price)return '';
    return (from?'<small>Desde</small>':'')+'<b>'+esc(money$(price))+'</b>'+(old>price?'<del>'+esc(money$(old))+'</del>':'');
  }
  // los precios se actualizan sin reiniciar la cinta (las tallas y tamaños llegan un poco después)
  function paintPrices(){
    if(!track)return;
    var list=(typeof products!=='undefined'&&products)||[];
    Array.prototype.forEach.call(track.querySelectorAll('.pmStripItem'),function(b){
      var p=list[Number(b.getAttribute('data-pm-i'))],el=b.querySelector('.pmStripPrice');
      if(p&&el){var h=priceHtml(p);if(el.innerHTML!==h)el.innerHTML=h}
    });
  }

  function paint(force){
    if(!build())return;
    // siempre justo encima de la «Oferta destacada» (debajo del selector de sección)
    var banner=$('offerBanner');
    if(banner&&banner.parentNode&&strip.nextElementSibling!==banner)banner.parentNode.insertBefore(strip,banner);
    var items=pool();
    var w=strip.clientWidth||document.documentElement.clientWidth||360;
    var key=items.map(function(x){return x.i+'|'+x.src}).join(',')+'#'+reduce()+'#'+tileWidth();
    if(!force&&key===lastKey&&Math.abs(w-lastWidth)<40){paintPrices();return}
    lastKey=key;lastWidth=w;
    if(!items.length){strip.hidden=true;track.innerHTML='';return}
    strip.hidden=false;
    function html(list,copy){
      return list.map(function(x){
        return '<button type="button" class="pmStripItem" data-pm-i="'+x.i+'"'+(copy?' tabindex="-1" aria-hidden="true"':' aria-label="Ver '+esc(x.name)+'"')+
          '><span class="pmStripPic"><img src="'+esc(x.src)+'" alt="" loading="eager" decoding="async" draggable="false"></span><span class="pmStripPrice"></span></button>';
      }).join('');
    }
    // la mitad de la cinta tiene que cubrir todo el ancho, así nunca se ve un hueco
    var tw=tileWidth(),setW=items.length*tw,reps=Math.max(1,Math.ceil((w+tw)/setW));
    var half=[];for(var r=0;r<reps;r++)half=half.concat(items);
    track.innerHTML=html(half,false)+html(half,true);
    // las repeticiones dentro de la primera mitad tampoco se leen dos veces
    var btns=track.querySelectorAll('.pmStripItem');
    for(var k=items.length;k<half.length;k++){btns[k].setAttribute('tabindex','-1');btns[k].setAttribute('aria-hidden','true');btns[k].removeAttribute('aria-label')}
    var secs=(half.length*tw)/(reduce()?SPEED_REDUCED:SPEED);
    track.style.setProperty('--pm-strip-time',secs.toFixed(1)+'s');
    paintPrices();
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
  // «Ofertas 🔥» del menú apuntaba al banner antiguo: ahora lleva a la cinta
  var baseNav=window.navigateStoreTo;
  if(typeof baseNav==='function'){
    window.navigateStoreTo=navigateStoreTo=function(id){
      if(id!=='offerBanner')return baseNav.apply(this,arguments);
      var r=baseNav.call(this,'store');window.scrollTo({top:0,behavior:'smooth'});return r;   // la cinta está arriba, bajo el selector
    };
  }
  var rt=null;
  window.addEventListener('resize',function(){clearTimeout(rt);rt=setTimeout(function(){try{paint()}catch(e){}},200)});
  if(reduceMq){var onMq=function(){try{paint(true)}catch(e){}};if(reduceMq.addEventListener)reduceMq.addEventListener('change',onMq);else if(reduceMq.addListener)reduceMq.addListener(onMq)}
  function start(){try{paint(true)}catch(e){console.error(e)}
    // las tallas y tamaños con precio propio se cargan aparte: se revisan los precios un rato
    var n=0,t=setInterval(function(){try{paintPrices()}catch(e){}if(++n>=15)clearInterval(t)},2000);}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();
