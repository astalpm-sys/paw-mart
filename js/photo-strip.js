/* Paw Mart: cinta de fotos arriba de la «Oferta destacada».
   Las fotos de portada de los productos de la sección abierta (mascotas o
   insumos) pasan siempre, lento, de izquierda a derecha, sin cortes, como una
   cinta transportadora. Cada foto lleva su precio debajo (oferta y normal tachado). Se detiene solo mientras el mouse está
   encima o el dedo la toca, para poder elegir; al tocar una foto se abre la ficha.
   Con «reducir movimiento» activado en el equipo parte detenida.
   Desde el 01-01-2027 (pedido de Ángelo: «detenerla cuando quiera, desplegarla a su ritmo») tiene
   un botón de pausa y seguir, flechas para avanzar y retroceder, y se puede arrastrar con el mouse
   o el dedo. Si la persona la pausa o la mueve a mano, queda detenida hasta que toque «Seguir».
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
    '.pmStrip{position:relative;margin:14px 4% 0;padding:10px 0;border-radius:18px;background:#fff;border:1px solid #E2E8F0;overflow:hidden}'+
    '.pmStripView{overflow:hidden;touch-action:pan-y;cursor:grab;-webkit-mask-image:linear-gradient(90deg,transparent,#000 6%,#000 94%,transparent);mask-image:linear-gradient(90deg,transparent,#000 6%,#000 94%,transparent)}'+
    '.pmStrip.pmStripDragging .pmStripView{cursor:grabbing}.pmStrip.pmStripDragging .pmStripItem{pointer-events:none}'+
    '.pmStripNav{position:absolute;top:calc(50% - 20px);z-index:2;width:40px;height:40px;border:0;border-radius:50%;display:flex;align-items:center;justify-content:center;font:inherit;font-size:22px;font-weight:800;line-height:1;cursor:pointer;background:rgba(255,255,255,.92);color:#0F172A;box-shadow:0 2px 8px #0F172A26}'+
    '.pmStripPrev{left:8px}.pmStripNext{right:8px}'+
    '.pmStripPlay{position:absolute;top:8px;right:10px;z-index:2;height:30px;padding:0 12px 0 10px;border:0;border-radius:999px;display:flex;align-items:center;gap:6px;font:inherit;font-size:13px;font-weight:700;cursor:pointer;background:rgba(255,255,255,.92);color:#0F172A;box-shadow:0 2px 8px #0F172A26}'+
    '.pmStripPlay i{font-style:normal;font-size:12px;letter-spacing:-1px}'+
    '.pmStripNav:focus-visible,.pmStripPlay:focus-visible{outline:3px solid #B45309;outline-offset:2px}'+
    '.pmStripNav:hover,.pmStripPlay:hover{filter:brightness(.96)}'+
    '.pmStrip[hidden]{display:none}'+
    '#offerBanner{display:none!important}'+
    '.pmStripTrack{display:flex;width:max-content;will-change:transform}'+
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
    '@media(max-width:600px){.pmStripNav{width:34px;height:34px;top:calc(50% - 17px);font-size:19px}.pmStripPrev{left:5px}.pmStripNext{right:5px}.pmStripPlay{top:6px;right:7px;height:28px;padding:0 10px 0 8px;font-size:12px}.pmStrip{margin:10px 3% 0;padding:8px 0;border-radius:16px}.pmStripItem{width:158px;margin-right:10px;padding:7px 7px 9px;gap:6px;border-radius:14px}.pmStripPic{height:142px}.pmStripPrice b{font-size:17px}.pmStripPrice del{font-size:12.5px}.pmStripPrice small{font-size:11px}}';
  document.head.appendChild(css);

  var strip=null,view=null,track=null,playBtn=null,lastKey='',lastWidth=0,holdTimer=null;
  // movimiento manejado aquí (no con animación CSS) para poder pausar, avanzar y arrastrar
  var pos=0,half=0,userPaused=false,userTouched=false,holds={},tween=null,lastT=0,drag=null,suppressClick=false;
  function held(){for(var k in holds)if(holds[k])return true;return document.body.classList.contains('pmDetailLock')||document.hidden}
  function apply(){
    if(!track||!half)return;
    var m=((pos%half)+half)%half;                      // 0..half
    track.style.transform='translate3d('+(m-half).toFixed(2)+'px,0,0)';
  }
  function speed(){return reduce()?SPEED_REDUCED:SPEED}
  function frame(t){
    var dt=lastT?Math.min(.1,(t-lastT)/1000):0;lastT=t;
    if(tween){
      var k=Math.min(1,(t-tween.t0)/tween.d),e=1-Math.pow(1-k,3);
      pos=tween.from+(tween.to-tween.from)*e;if(k>=1)tween=null;apply();
    }else if(!userPaused&&!drag&&!held()&&!strip.hidden){pos+=speed()*dt;apply()}
    requestAnimationFrame(frame);
  }
  function setPaused(v,byUser){
    userPaused=!!v;if(byUser)userTouched=true;
    if(playBtn){
      playBtn.setAttribute('aria-pressed',String(userPaused));
      playBtn.setAttribute('aria-label',userPaused?'Seguir moviendo la pasarela de productos':'Pausar la pasarela de productos');
      playBtn.innerHTML=userPaused?'<i aria-hidden="true">▶</i>Seguir':'<i aria-hidden="true">❚❚</i>Pausar';
    }
  }
  function step(dir){                                  // dir 1 = siguiente (hacia la derecha de la lista)
    setPaused(true,true);
    var tw=tileWidth(),from=tween?tween.to:pos;
    tween={from:pos,to:from-dir*tw,t0:performance.now(),d:reduce()?1:380};
  }

  function build(){
    if(strip)return true;
    var store=$('store'),banner=$('offerBanner');
    if(!store||!banner)return false;
    strip=document.createElement('section');
    strip.className='pmStrip';strip.id='pmStrip';strip.hidden=true;
    strip.setAttribute('aria-label','Fotos de los productos');
    view=document.createElement('div');view.className='pmStripView';
    track=document.createElement('div');track.className='pmStripTrack';
    view.appendChild(track);strip.appendChild(view);
    strip.insertAdjacentHTML('beforeend',
      '<button type="button" class="pmStripNav pmStripPrev" aria-label="Productos anteriores">‹</button>'+
      '<button type="button" class="pmStripNav pmStripNext" aria-label="Productos siguientes">›</button>'+
      '<button type="button" class="pmStripPlay"></button>');
    playBtn=strip.querySelector('.pmStripPlay');
    setPaused(reduce(),false);                         // con «reducir movimiento» parte detenida
    strip.querySelector('.pmStripPrev').addEventListener('click',function(){step(-1)});
    strip.querySelector('.pmStripNext').addEventListener('click',function(){step(1)});
    playBtn.addEventListener('click',function(){setPaused(!userPaused,true)});
    store.insertBefore(strip,banner);
    // se detiene mientras el mouse está encima o el teclado está sobre una foto
    view.addEventListener('mouseenter',function(){holds.hover=true});
    view.addEventListener('mouseleave',function(){holds.hover=false});
    strip.addEventListener('focusin',function(e){
      if(!e.target.closest('.pmStripItem'))return;holds.focus=true;
      // la foto enfocada con el teclado queda a la vista
      var vr=view.getBoundingClientRect(),r=e.target.getBoundingClientRect();
      if(r.left<vr.left+20)pos+=vr.left+20-r.left;else if(r.right>vr.right-20)pos-=r.right-(vr.right-20);apply();
    });
    strip.addEventListener('focusout',function(){holds.focus=false});
    strip.addEventListener('keydown',function(e){
      if(e.key==='ArrowRight'){e.preventDefault();step(1)}else if(e.key==='ArrowLeft'){e.preventDefault();step(-1)}
    });
    // arrastre con mouse o dedo: mover no abre la ficha; un toque simple sí
    view.addEventListener('pointerdown',function(e){
      if(e.button!==0||e.pointerType==='touch')return;   // el dedo se maneja con los eventos táctiles de abajo
      drag={x:e.clientX,y:e.clientY,p:pos,moved:false,id:e.pointerId};tween=null;
    });
    view.addEventListener('pointermove',function(e){
      if(!drag||e.pointerId!==drag.id)return;var dx=e.clientX-drag.x;
      if(!drag.moved){if(Math.abs(dx)<7||Math.abs(dx)<Math.abs(e.clientY-drag.y))return;drag.moved=true;strip.classList.add('pmStripDragging');try{view.setPointerCapture(e.pointerId)}catch(_){}}
      pos=drag.p+dx;apply();
    });
    var endDrag=function(e){
      if(!drag||(e&&e.pointerId!==drag.id))return;
      if(drag.moved){suppressClick=true;setTimeout(function(){suppressClick=false},80);setPaused(true,true)}
      strip.classList.remove('pmStripDragging');drag=null;
    };
    view.addEventListener('pointerup',endDrag);view.addEventListener('pointercancel',endDrag);
    view.addEventListener('lostpointercapture',endDrag);
    // arrastre con el dedo (sin bloquear el desplazamiento vertical de la página)
    view.addEventListener('touchstart',function(e){
      if(e.touches.length!==1)return;var t=e.touches[0];drag={x:t.clientX,y:t.clientY,p:pos,moved:false,id:'t'};tween=null;
    },{passive:true});
    view.addEventListener('touchmove',function(e){
      if(!drag||drag.id!=='t')return;var t=e.touches[0],dx=t.clientX-drag.x,dy=t.clientY-drag.y;
      if(!drag.moved){if(Math.abs(dx)<7)return;if(Math.abs(dy)>Math.abs(dx)){drag=null;return}drag.moved=true;strip.classList.add('pmStripDragging')}
      e.preventDefault();pos=drag.p+dx;apply();
    },{passive:false});
    var endTouch=function(){if(drag&&drag.id==='t')endDrag()};
    view.addEventListener('touchend',endTouch);view.addEventListener('touchcancel',endTouch);
    strip.addEventListener('click',function(e){
      if(suppressClick){e.preventDefault();e.stopPropagation();return}
      var b=e.target.closest&&e.target.closest('.pmStripItem');if(!b)return;
      var i=Number(b.getAttribute('data-pm-i'));
      if(typeof window.pmOpenProductDetail==='function')window.pmOpenProductDetail(i,b);
    });
    // al tocar en el celular: se detiene un momento para poder elegir
    view.addEventListener('touchstart',function(){holds.touch=true;clearTimeout(holdTimer)},{passive:true});
    var release=function(){clearTimeout(holdTimer);holdTimer=setTimeout(function(){holds.touch=false},600)};
    view.addEventListener('touchend',release,{passive:true});
    view.addEventListener('touchcancel',release,{passive:true});
    requestAnimationFrame(frame);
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
    var list2=[];for(var r=0;r<reps;r++)list2=list2.concat(items);
    track.innerHTML=html(list2,false)+html(list2,true);
    // las repeticiones dentro de la primera mitad tampoco se leen dos veces
    var btns=track.querySelectorAll('.pmStripItem');
    for(var k=items.length;k<list2.length;k++){btns[k].setAttribute('tabindex','-1');btns[k].setAttribute('aria-hidden','true');btns[k].removeAttribute('aria-label')}
    half=track.scrollWidth/2||list2.length*tw;
    apply();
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
  if(reduceMq){var onMq=function(){try{if(!userTouched)setPaused(reduce(),false);paint(true)}catch(e){}};if(reduceMq.addEventListener)reduceMq.addEventListener('change',onMq);else if(reduceMq.addListener)reduceMq.addListener(onMq)}
  function start(){try{paint(true)}catch(e){console.error(e)}
    // las tallas y tamaños con precio propio se cargan aparte: se revisan los precios un rato
    var n=0,t=setInterval(function(){try{paintPrices()}catch(e){}if(++n>=15)clearInterval(t)},2000);}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();
