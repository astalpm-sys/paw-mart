/* Paw Mart: ficha ampliada del producto.
   (v2) El banner de ofertas también abre esta ficha: «Ver oferta», la foto o el nombre.
   Al tocar una tarjeta del catálogo (su foto, su nombre o cualquier parte que no
   sea un botón), la tarjeta «crece» hasta una ficha grande con todas las fotos,
   el precio, el vencimiento, el vendedor y el botón para agregar al carrito.
   Se cierra con la X, tocando fuera, con Esc o con «Atrás» en el celular.
   Solo usa los datos que la tienda ya cargó: no cambia la base de datos ni cómo
   se compra. Se carga al final, después de market.js y social.js. */
(function(){
  'use strict';
  function $(id){return document.getElementById(id)}
  function esc(v){return typeof profileEscape==='function'?profileEscape(v==null?'':String(v)):String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function clp(n){return typeof money==='function'?money(n):'$'+Math.round(Number(n)||0).toLocaleString('es-CL')}
  var reduceMotion=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- estilos ---------- */
  var css=document.createElement('style');
  css.textContent=
    '#products .product{cursor:pointer;transition:transform .18s ease,box-shadow .18s ease}'+
    '@media(hover:hover){#products .product:hover{transform:translateY(-3px);box-shadow:0 10px 26px var(--pmGr-06452f1f,#06452f1f)}}'+
    '#products .product .pic.clickable{cursor:pointer}'+
    '#products .product h3 .pmCardTitle{all:unset;display:block;width:auto;cursor:pointer;color:inherit;font:inherit;line-height:inherit;text-align:left;background:none;padding:0;border:0;border-radius:4px;box-shadow:none}'+
    '#products .product h3 .pmCardTitle:hover{text-decoration:underline}#products .product h3 .pmCardTitle:focus-visible{outline:3px solid var(--o);outline-offset:3px}'+
    '.pmCardMore{display:block;font-size:12px;font-weight:800;color:var(--g2);margin:2px 0 8px}'+
    '.pmDetail{position:fixed;inset:0;z-index:25;display:none;align-items:center;justify-content:center;padding:24px}'+
    '.pmDetail.show{display:flex}'+
    '.pmDetailBack{position:absolute;inset:0;background:var(--pmGr-001d14a8,#001d14a8);opacity:0;transition:opacity .28s ease}'+
    '.pmDetail.open .pmDetailBack{opacity:1}'+
    '.pmDetailBox{position:relative;background:#fff;border-radius:22px;width:min(980px,100%);max-height:calc(100dvh - 48px);overflow:auto;box-shadow:0 24px 80px #0005;'+
      'display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,1fr);transform-origin:0 0;will-change:transform,opacity}'+
    '.pmDetailBox.anim{transition:transform .34s cubic-bezier(.2,.8,.2,1),opacity .22s ease}'+
    '.pmDetailClose{position:absolute;top:12px;right:12px;z-index:3;width:44px;height:44px;border-radius:50%;background:#fff;border:1px solid var(--line);font-size:28px;line-height:1;color:var(--ink);box-shadow:0 3px 12px #0002}'+
    '.pmDetailClose:focus-visible{outline:3px solid var(--o)}'+
    '.pmDetailMedia{background:#f7f3ed;padding:22px;display:flex;flex-direction:column;gap:12px;border-radius:22px 0 0 22px}'+
    '.pmDetailMain{position:relative;display:flex;align-items:center;justify-content:center;min-height:320px;background:#fff;border-radius:16px;overflow:hidden}'+
    '.pmDetailMain img{width:100%;height:min(52vh,440px);object-fit:contain;display:block;cursor:zoom-in}'+
    '.pmDetailMain .pmDetailIcon{font-size:110px;padding:40px}'+
    '.pmDetailNav{position:absolute;top:50%;transform:translateY(-50%);width:42px;height:42px;border-radius:50%;background:#ffffffe6;border:1px solid var(--line);font-size:26px;line-height:1;color:var(--g)}'+
    '.pmDetailNav.prev{left:10px}.pmDetailNav.next{right:10px}'+
    '.pmDetailZoomHint{position:absolute;left:10px;bottom:10px;background:var(--pmGr-063d2bd9,#063d2bd9);color:#fff;font-size:12px;font-weight:700;border-radius:12px;padding:4px 9px}'+
    '.pmDetailThumbs{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}'+
    '.pmDetailThumbs button{padding:0;border:2px solid transparent;border-radius:10px;background:#fff;line-height:0}'+
    '.pmDetailThumbs button.active{border-color:var(--g2)}'+
    '.pmDetailThumbs img{width:62px;height:52px;object-fit:cover;border-radius:8px}'+
    '.pmDetailInfo{padding:28px 28px 22px;display:flex;flex-direction:column;gap:10px;min-width:0}'+
    '.pmDetailTags{display:flex;flex-wrap:wrap;gap:6px;padding-right:46px}'+
    '.pmDetailTag{background:var(--o);color:#fff;border-radius:20px;padding:5px 10px;font-size:12px;font-weight:800}'+
    '.pmDetailTag.gray{background:#5b6770}.pmDetailTag.soft{background:var(--pmGr-edf5e9,#edf5e9);color:var(--pmGr-245b3b,#245b3b)}'+
    '.pmDetailInfo h2{margin:0;font:bold clamp(22px,2.6vw,30px) Georgia,serif;color:var(--g);line-height:1.15;overflow-wrap:anywhere}'+
    '.pmDetailBrand{color:var(--muted);font-size:14px}.pmDetailBrand b{color:var(--ink)}'+
    '.pmDetailInfo .pmRate{display:flex;flex-wrap:wrap;gap:8px}'+
    '.pmDetailPrice{display:flex;align-items:baseline;flex-wrap:wrap;gap:8px 12px;margin-top:4px}'+
    '.pmDetailPrice strong{font-size:32px;font-weight:900;color:var(--g)}'+
    '.pmDetailPrice del{color:#999;font-size:16px}'+
    '.pmDetailSave{color:#a45114;font-weight:800;font-size:14px}'+
    '.pmDetailExpiry{align-self:flex-start;font-size:13px;color:#a45114;background:#fff0dc;border-radius:10px;padding:8px 10px;font-weight:700}'+
    '.pmDetailRx{background:#eef2ff;color:#3730a3;border-radius:10px;padding:9px 11px;font-size:13px}'+
    '.pmDetailFacts{display:grid;grid-template-columns:auto 1fr;gap:7px 14px;margin:6px 0 0;padding:14px;border:1px solid var(--line);border-radius:14px;font-size:14px}'+
    '.pmDetailFacts dt{color:var(--muted)}.pmDetailFacts dd{margin:0;font-weight:700;overflow-wrap:anywhere}'+
    '.pmDetailFacts a{color:var(--g2)}'+
    '.pmDetailShip{font-size:13px;color:var(--muted)}'+
    '#offerBanner,#offerVisual,#offerTitle{cursor:pointer}'+
    '@media(hover:hover){#offerTitle:hover{text-decoration:underline}}'+
    '.pmDetailBuy{position:sticky;bottom:0;margin:6px -28px -22px;padding:14px 28px 18px;background:linear-gradient(#ffffff00,#fff 22%);display:flex;flex-direction:column;gap:8px}'+
    '.pmDetailBuy button{width:100%;border-radius:12px;padding:14px;font-weight:900;font-size:16px}'+
    '.pmDetailBuy .pmAdd{background:var(--g2);color:#fff}'+
    '.pmDetailBuy .pmAlert{background:#fff;color:var(--g2);border:2px solid var(--g2)}'+
    '.pmDetailBuy .pmOwn{background:#e6ebe7;color:#56645b;cursor:not-allowed}'+
    '.pmDetailAdded{display:none;align-items:center;justify-content:space-between;gap:10px;background:var(--pmGr-e7f2e9,#e7f2e9);color:var(--pmGr-1d5a3a,#1d5a3a);border-radius:10px;padding:9px 12px;font-weight:800;font-size:14px}'+
    '.pmDetailAdded.show{display:flex}.pmDetailAdded button{width:auto;padding:7px 12px;font-size:14px;background:#fff;color:var(--g2);border:1px solid var(--pmGr-cfe2d8,#cfe2d8);border-radius:9px}'+
    'body.pmDetailLock{overflow:hidden}'+
    '@media(max-width:760px){'+
      '.pmDetail{padding:0;align-items:stretch}'+
      '.pmDetailBox{grid-template-columns:1fr;width:100%;max-height:none;height:100dvh;border-radius:0}'+
      '.pmDetailMedia{border-radius:0;padding:12px}'+
      '.pmDetailMain{min-height:220px}.pmDetailMain img{height:min(42vh,340px)}'+
      '.pmDetailInfo{padding:18px 18px 0}'+
      '.pmDetailBuy{margin:6px -18px 0;padding:12px 18px calc(14px + env(safe-area-inset-bottom))}'+
      '.pmDetailClose{position:fixed;top:10px;right:10px}'+
      '.pmDetailPrice strong{font-size:28px}'+
    '}';
  document.head.appendChild(css);

  /* ---------- tarjetas: marca de índice y nombre tocable ---------- */
  var basePic=window.productPicBlock;
  if(typeof basePic==='function'){
    window.productPicBlock=function(p){
      var out=basePic.apply(this,arguments);
      var i=(typeof products!=='undefined')?products.indexOf(p):-1;
      return i<0?out:'<span class="pmIdx" data-i="'+i+'" hidden></span>'+out;
    };
  }
  function decorateCards(){
    var host=$('products');if(!host)return;
    host.querySelectorAll('.product').forEach(function(card){
      var m=card.querySelector('.pmIdx');if(!m)return;
      var i=m.getAttribute('data-i');card.setAttribute('data-pm-i',i);
      var h=card.querySelector('h3');
      if(h&&!h.querySelector('.pmCardTitle')){
        var name=h.textContent;
        h.innerHTML='<button type="button" class="pmCardTitle" data-pm-open="'+i+'" aria-haspopup="dialog">'+esc(name)+'</button>';
        h.insertAdjacentHTML('afterend','<span class="pmCardMore" aria-hidden="true">Ver detalle ›</span>');
      }
      var pic=card.querySelector('.pic.clickable');
      if(pic){pic.title='Ver detalle';pic.setAttribute('aria-label','Ver detalle de '+(h?h.textContent:'producto'))}
    });
  }
  var baseRender=window.render;
  if(typeof baseRender==='function'){
    window.render=render=function(){var r=baseRender.apply(this,arguments);try{decorateCards()}catch(e){console.error(e)}return r};
  }

  /* ---------- ficha ---------- */
  var state={i:-1,photo:0,card:null,pushed:false,closing:false};
  function build(){
    var el=$('pmDetail');if(el)return el;
    el=document.createElement('div');el.id='pmDetail';el.className='pmDetail';
    el.innerHTML='<div class="pmDetailBack" data-pm-close></div>'+
      '<div class="pmDetailBox" role="dialog" aria-modal="true" aria-labelledby="pmDetailTitle" tabindex="-1">'+
      '<button class="pmDetailClose" type="button" aria-label="Cerrar ficha" data-pm-close>×</button>'+
      '<div class="pmDetailMedia" id="pmDetailMedia"></div><div class="pmDetailInfo" id="pmDetailInfo"></div></div>';
    document.body.appendChild(el);
    el.addEventListener('click',function(e){
      var t=e.target;
      if(t.closest('[data-pm-close]')){e.preventDefault();close();return}
      var nav=t.closest('[data-pm-step]');if(nav){step(Number(nav.getAttribute('data-pm-step')));return}
      var th=t.closest('[data-pm-photo]');if(th){state.photo=Number(th.getAttribute('data-pm-photo'));paintMedia();return}
      if(t.closest('#pmDetailMain img')){zoomPhoto();return}
      if(t.closest('[data-pm-add]')){add();return}
      if(t.closest('[data-pm-cart]')){if(typeof showCart==='function')showCart();return}
      if(t.closest('[data-pm-alert]')){var p=products[state.i];if(p&&typeof requestStockAlert==='function')requestStockAlert(p.id);return}
    });
    // gestos: deslizar la foto en el celular
    var sx=null;
    el.addEventListener('touchstart',function(e){if(e.target.closest('#pmDetailMain'))sx=e.touches[0].clientX},{passive:true});
    el.addEventListener('touchend',function(e){if(sx==null)return;var dx=e.changedTouches[0].clientX-sx;sx=null;if(Math.abs(dx)>45)step(dx<0?1:-1)},{passive:true});
    return el;
  }
  function isOwn(p){var s=typeof getSession==='function'?getSession():null,id=s&&s.profile&&s.profile.seller_id;return !!(id&&p.sellerId&&p.sellerId===id)}
  function images(p){return (p&&p.images&&p.images.length)?p.images:[]}
  function paintMedia(){
    var p=products[state.i],imgs=images(p),box=$('pmDetailMedia');if(!p||!box)return;
    if(!imgs.length){box.innerHTML='<div class="pmDetailMain" id="pmDetailMain"><span class="pmDetailIcon" aria-hidden="true">'+esc(p.icon||'📦')+'</span></div>';return}
    var k=Math.min(state.photo,imgs.length-1),many=imgs.length>1;
    box.innerHTML='<div class="pmDetailMain" id="pmDetailMain"><img src="'+esc(imgs[k])+'" alt="Foto '+(k+1)+' de '+esc(p.name)+'">'+
      (many?'<button class="pmDetailNav prev" type="button" data-pm-step="-1" aria-label="Foto anterior">‹</button><button class="pmDetailNav next" type="button" data-pm-step="1" aria-label="Foto siguiente">›</button>':'')+
      '<span class="pmDetailZoomHint">🔍 '+(many?'Foto '+(k+1)+' de '+imgs.length+' · ':'')+'toca para agrandar</span></div>'+
      (many?'<div class="pmDetailThumbs">'+imgs.map(function(u,j){return '<button type="button" class="'+(j===k?'active':'')+'" data-pm-photo="'+j+'" aria-label="Ver foto '+(j+1)+'"><img src="'+esc(u)+'" alt=""></button>'}).join('')+'</div>':'');
  }
  function step(d){var n=images(products[state.i]).length;if(n<2)return;state.photo=(state.photo+d+n)%n;paintMedia()}
  function zoomPhoto(){
    if(typeof galleryState==='undefined'||typeof ensureGalleryModal!=='function'||typeof renderGallery!=='function')return;
    var p=products[state.i],imgs=images(p);if(!imgs.length)return;
    galleryState={images:imgs.slice(),index:Math.min(state.photo,imgs.length-1),name:p.name||'Producto'};
    ensureGalleryModal().classList.add('show');renderGallery();
    var c=document.querySelector('#photoModal .galleryClose');if(c&&c.focus)c.focus();
  }
  function row(label,val,html){return val?'<dt>'+esc(label)+'</dt><dd>'+(html?val:esc(val))+'</dd>':''}
  function paintInfo(){
    var p=products[state.i],box=$('pmDetailInfo');if(!p||!box)return;
    var off=typeof discountPercent==='function'?discountPercent(p):0,sold=Number(p.stock)<1,own=isOwn(p);
    var old=Number(p.old)||0,save=old>Number(p.price)?old-Number(p.price):0;
    var card=state.card,fav=card&&card.querySelector('.pmFav'),rate=card&&card.querySelector('.pmRate');
    var tags=(sold?'<span class="pmDetailTag gray">AGOTADO</span>':off>0?'<span class="pmDetailTag">-'+off+'%</span>':'<span class="pmDetailTag">OFERTA</span>')+
      (p.sponsored?'<span class="pmDetailTag soft">★ Destacado</span>':'');
    var exp=(typeof formatExp==='function'?formatExp(p.exp):p.exp)||'No informada';
    var remain=typeof expiryRemaining==='function'?expiryRemaining(p.exp):'';
    var sheet=(p.datasheet&&/^https:\/\//i.test(p.datasheet))?'<a href="'+esc(p.datasheet)+'" target="_blank" rel="noopener noreferrer">Ver ficha técnica</a>':'';
    var facts=row('Vende',p.sellerName)+row('Ciudad',p.city)+row('Categoría',p.type)+row('Especie',p.species||'Uso general')+row('Etapa de vida',p.stage)+
      row('Presentación',p.packageSize)+row('Peso',p.weight)+row('Principio activo',p.activeIngredient)+row('Dosis',p.dose)+
      row('Lote',p.lot)+row('Vencimiento',exp)+row('Disponibles',sold?'Sin stock por ahora':Number(p.stock)+' unidad'+(Number(p.stock)===1?'':'es'))+row('Ficha técnica',sheet,true);
    var btn=own?'<button class="pmOwn" type="button" disabled>Es tu producto</button>':
      sold?'<button class="pmAlert" type="button" data-pm-alert>Avísame cuando vuelva</button>':
      '<button class="pmAdd" type="button" data-pm-add>Agregar al carrito</button>';
    box.innerHTML='<div class="pmDetailTags">'+tags+'</div>'+
      '<h2 id="pmDetailTitle">'+esc(p.name)+'</h2>'+
      '<div class="pmDetailBrand">Marca: <b>'+esc(p.brand||'No especificada')+'</b></div>'+
      (rate?'<div class="pmRate">'+rate.innerHTML+'</div>':'')+
      (p.rx?'<div class="pmDetailRx">℞ <b>Requiere receta veterinaria.</b> Al comprar se pide la receta y la revisa un médico veterinario antes del envío.</div>':'')+
      '<div class="pmDetailPrice"><strong>'+clp(p.price)+'</strong>'+(save?'<del>'+clp(old)+'</del><span class="pmDetailSave">Ahorras '+clp(save)+'</span>':'')+'</div>'+
      '<span class="pmDetailExpiry">⏳ Vence el '+esc(exp)+(remain?' · '+esc(remain):'')+'</span>'+
      '<dl class="pmDetailFacts">'+facts+'</dl>'+
      '<p class="pmDetailShip">📍 Tienda en '+esc(p.city||'ciudad no indicada')+'. Despacho en Talca o retiro gratis en 4 Oriente 831.</p>'+
      '<div class="pmDetailBuy"><div class="pmDetailAdded" id="pmDetailAdded" role="status" aria-live="polite"><span>✓ Agregado al carrito</span><button type="button" data-pm-cart>Ver carrito</button></div>'+btn+'</div>';
    if(fav){var f=fav.cloneNode(true);f.style.cssText='position:static;flex:none';box.querySelector('.pmDetailTags').appendChild(f)}
  }
  function add(){
    var p=products[state.i];if(!p||typeof addCart!=='function')return;
    var before=(typeof cart!=='undefined'&&Array.isArray(cart))?JSON.stringify(cart.map(function(x){return [x.id,x.qty]})):'';
    addCart(state.i);
    var after=(typeof cart!=='undefined'&&Array.isArray(cart))?JSON.stringify(cart.map(function(x){return [x.id,x.qty]})):'';
    if(before!==after){var a=$('pmDetailAdded');if(a)a.classList.add('show')}
  }

  /* animación: la ficha crece desde la tarjeta (y vuelve a ella al cerrar) */
  function fromCard(box,card){
    if(!card||reduceMotion||!card.getBoundingClientRect)return null;
    var c=card.getBoundingClientRect(),b=box.getBoundingClientRect();
    if(!c.width||!b.width)return null;
    return 'translate('+(c.left-b.left)+'px,'+(c.top-b.top)+'px) scale('+(c.width/b.width)+','+(c.height/b.height)+')';
  }
  function open(i,card){
    if(typeof products==='undefined'||!products[i])return;
    var el=build(),box=el.querySelector('.pmDetailBox');
    state.i=i;state.photo=0;state.card=card||document.querySelector('#products .product[data-pm-i="'+i+'"]');state.closing=false;state.lastFocus=document.activeElement;
    paintMedia();paintInfo();
    // mientras la ficha está abierta, el banner de ofertas no cambia solo
    try{if(typeof offerTimer!=='undefined'&&offerTimer){clearInterval(offerTimer);offerTimer=null}}catch(e){}
    box.classList.remove('anim');box.style.transform='';box.style.opacity='';
    el.classList.add('show');document.body.classList.add('pmDetailLock');box.scrollTop=0;
    var t=fromCard(box,state.card);
    if(t){box.style.transform=t;box.style.opacity='.35'}else{box.style.opacity='0';box.style.transform='scale(.96)'}
    box.getBoundingClientRect();
    requestAnimationFrame(function(){box.classList.add('anim');box.style.transform='';box.style.opacity='';el.classList.add('open')});
    var c=el.querySelector('.pmDetailClose');if(c&&c.focus)setTimeout(function(){c.focus({preventScroll:true})},60);
    if(!state.pushed&&window.history&&history.pushState){try{history.pushState({pmDetail:1},'');state.pushed=true}catch(e){}}
  }
  function finish(){
    var el=$('pmDetail');if(!el)return;
    el.classList.remove('show','open');document.body.classList.remove('pmDetailLock');
    var box=el.querySelector('.pmDetailBox');box.classList.remove('anim');box.style.transform='';box.style.opacity='';
    state.closing=false;state.i=-1;
    try{if(typeof restartOfferRotation==='function')restartOfferRotation()}catch(e){}
    var f=state.lastFocus;if(f&&f.focus&&document.contains(f))f.focus({preventScroll:true});
  }
  function hide(){
    var el=$('pmDetail');if(!el||!el.classList.contains('show')||state.closing)return;
    state.closing=true;var box=el.querySelector('.pmDetailBox');
    el.classList.remove('open');
    var card=state.card&&document.contains(state.card)?state.card:null;
    var t=fromCard(box,card);
    box.classList.add('anim');
    if(t){box.style.transform=t;box.style.opacity='0'}else{box.style.transform='scale(.96)';box.style.opacity='0'}
    setTimeout(finish,reduceMotion?0:300);
  }
  function close(){
    if(state.pushed&&history.state&&history.state.pmDetail){history.back();return} // popstate cierra
    state.pushed=false;hide();
  }
  window.addEventListener('popstate',function(){if(state.pushed){state.pushed=false;hide()}});
  // también la usa el banner de ofertas (desde: el elemento del que «crece» la ficha)
  window.pmOpenProductDetail=function(i,desde){open(Number(i),desde||null)};

  /* ---------- banner de ofertas: un clic en cualquier parte abre la ficha con toda la información ---------- */
  document.addEventListener('click',function(e){
    if(!e.target.closest||!e.target.closest('#offerBanner'))return;
    if(e.target.closest('button,a'))return; // flechas, puntos, pausa y «Ver oferta» tienen su propia acción
    if(typeof openBannerProduct!=='function')return;
    e.preventDefault();openBannerProduct();
  });

  /* ---------- clics en el catálogo ---------- */
  document.addEventListener('click',function(e){
    var host=$('products');if(!host||!host.contains(e.target))return;
    var card=e.target.closest('.product[data-pm-i]');if(!card)return;
    var inPic=e.target.closest('.pic'),title=e.target.closest('[data-pm-open]');
    if(!inPic&&!title&&e.target.closest('button,a,input,select,textarea,label'))return; // carrito, favorito, reseñas, enlaces
    e.preventDefault();e.stopPropagation();
    open(Number(card.getAttribute('data-pm-i')),card);
  },true);
  // teclado sobre la foto (antes abría solo la galería de fotos)
  document.addEventListener('keydown',function(e){
    if(e.key==='Escape'){
      var el=$('pmDetail');
      if(el&&el.classList.contains('show')&&!document.querySelector('.modal.show')){e.preventDefault();close()}
      return;
    }
    if(e.key!=='Enter'&&e.key!==' ')return;
    var pic=e.target.closest&&e.target.closest('#products .product[data-pm-i] .pic.clickable');if(!pic)return;
    e.preventDefault();e.stopPropagation();
    var card=pic.closest('.product');open(Number(card.getAttribute('data-pm-i')),card);
  },true);
  // si la ficha está abierta, el tabulador queda dentro de ella
  document.addEventListener('keydown',function(e){
    if(e.key!=='Tab')return;var el=$('pmDetail');if(!el||!el.classList.contains('show')||document.querySelector('.modal.show'))return;
    var f=[].slice.call(el.querySelectorAll('button:not([disabled]),a[href]')).filter(function(x){return x.offsetParent!==null});
    if(!f.length)return;var first=f[0],last=f[f.length-1];
    if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
    else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
  });

  try{decorateCards()}catch(e){}
  try{if(typeof render==='function')render()}catch(e){}
})();
