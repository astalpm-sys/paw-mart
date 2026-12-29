/* Menú principal de la web (29-12-2026): dos recuadros con imagen, «Todo para tus mascotas» y
   «Para veterinarios», dentro de un recuadro color #faf9f6. Reemplaza al selector de sección en
   la web en navegador; la app instalada (html.pmApp) sigue con el selector verde de antes. */
(function(){
  if(document.documentElement.classList.contains('pmApp'))return;
  var menu=null;
  function paint(){
    if(!menu)return;
    var clin=document.body.classList.contains('pmClinical');
    if(clin)setOpen(false);
    menu.querySelectorAll('button[data-side]').forEach(function(b){
      b.setAttribute('aria-pressed',String((b.getAttribute('data-side')==='clinical')===clin));
    });
  }
  /* ---------- menús «Por especie» y «Por categoría» (sección mascotas) ---------- */
  function listOf(id){
    var el=document.getElementById(id);if(!el)return [];
    return [].slice.call(el.options).map(function(o){return o.value}).filter(function(v){return v&&v!=='Insumos clínicos'});
  }
  function pool(){
    var all=(typeof products!=='undefined'&&Array.isArray(products))?products:[];
    return all.filter(function(p){return window.pmInSection?window.pmInSection(p):true});
  }
  function count(filter,v){
    return pool().filter(function(p){
      if(filter==='animalType')return (p.speciesList||[]).indexOf(v)>=0;
      return window.pmTypeMatch?window.pmTypeMatch(p,v):p.type===v;
    }).length;
  }
  function esc(t){return String(t).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
  function chips(){
    if(!menu)return;
    menu.querySelectorAll('.pmPetMenu').forEach(function(box){
      var f=box.getAttribute('data-filter'),sel=document.getElementById(f),cur=sel?sel.value:'';
      var html=listOf(f).map(function(v){
        var n=count(f,v),on=cur===v;
        if(!n&&!on)return '<span class="pmChip pmChipSoon" aria-disabled="true">'+esc(v)+'<small>Próximamente</small></span>';
        return '<button type="button" class="pmChip" data-filter="'+f+'" data-value="'+esc(v)+'" aria-pressed="'+on+'">'+esc(v)+'<small>'+n+(n===1?' producto':' productos')+'</small></button>';
      }).join('');
      var wrap=box.querySelector('.pmPetChips');if(wrap.innerHTML!==html)wrap.innerHTML=html;
    });
  }
  function setOpen(on){
    if(!menu)return;
    menu.classList.toggle('pmPetOpen',!!on);
    var g=menu.querySelector('button[data-side="general"]');if(g)g.setAttribute('aria-expanded',String(!!on));
  }
  function pick(filter,v){
    if(window.pmSection&&window.pmSection()!=='general'&&window.pmSetSection)window.pmSetSection('general',{});
    var sel=document.getElementById(filter);if(!sel)return;
    var next=sel.value===v?'':v;
    if(next&&![].some.call(sel.options,function(o){return o.value===next})){var o=document.createElement('option');o.textContent=next;sel.appendChild(o)}
    // un solo filtro del menú a la vez, para que siempre aparezcan productos
    ['animalType','productType','category'].forEach(function(id){var e=document.getElementById(id);if(e)e.value=''});
    sel.value=next;
    if(typeof window.render==='function')window.render();
    var t=document.getElementById('filterSummary')||document.getElementById('shop');
    if(next&&t&&t.scrollIntoView)t.scrollIntoView({behavior:'smooth',block:'start'});
  }
  function build(){
    var store=document.getElementById('store');
    var sw=document.querySelector('.pmSwitch');
    if(!store||!sw||menu)return !!menu;
    menu=document.createElement('nav');menu.className='pmMainMenu';menu.setAttribute('aria-label','Menú principal');menu.setAttribute('ontouchstart','');
    menu.innerHTML=
      '<button type="button" class="pmMenuCard" data-side="general" aria-pressed="true" aria-expanded="false" aria-controls="pmPetMenus">'+
        '<img src="img/menu-mascotas-1200.webp" srcset="img/menu-mascotas-700.webp 700w, img/menu-mascotas-1200.webp 1200w" sizes="(max-width:600px) 100vw, 46vw" width="1200" height="600" alt="Todo para tus mascotas">'+
        '<span class="pmMenuText">Productos para animales de compañía y sus tutores<span class="pmMenuChevron" aria-hidden="true"></span></span></button>'+
      '<div class="pmPetMenus" id="pmPetMenus">'+
        '<div class="pmPetMenu" data-filter="animalType"><h3>Por especie</h3><div class="pmPetChips" role="group" aria-label="Por especie"></div></div>'+
        '<div class="pmPetMenu" data-filter="productType"><h3>Por categoría</h3><div class="pmPetChips" role="group" aria-label="Por categoría"></div></div>'+
      '</div>'+
      '<button type="button" class="pmMenuCard" data-side="clinical" aria-pressed="false">'+
        '<img src="img/menu-veterinarios-1200.webp" srcset="img/menu-veterinarios-700.webp 700w, img/menu-veterinarios-1200.webp 1200w" sizes="(max-width:600px) 100vw, 46vw" width="1200" height="600" alt="Para veterinarios">'+
        '<span class="pmMenuText">Acceso a insumos clínicos, instrumental, equipamiento, medicamentos veterinarios y otros productos profesionales</span></button>';
    menu.addEventListener('click',function(e){
      var c=e.target.closest&&e.target.closest('button.pmChip');
      if(c){pick(c.getAttribute('data-filter'),c.getAttribute('data-value'));return}
      var b=e.target.closest&&e.target.closest('button[data-side]');
      if(!b||typeof window.pmSetSection!=='function')return;
      var side=b.getAttribute('data-side');
      if(side==='general'){
        var wasGeneral=!document.body.classList.contains('pmClinical');
        setOpen(!(wasGeneral&&menu.classList.contains('pmPetOpen')));
        if(!wasGeneral)window.pmSetSection('general',{});
      }else{setOpen(false);window.pmSetSection('clinical',{})}
    });
    sw.parentNode.insertBefore(menu,sw);
    new MutationObserver(paint).observe(document.body,{attributes:true,attributeFilter:['class']});
    var baseRender=window.render;
    if(typeof baseRender==='function'){window.render=function(){var r=baseRender.apply(this,arguments);try{chips()}catch(e){}return r}}
    paint();chips();
    return true;
  }
  if(!build()){
    var tries=0,t=setInterval(function(){if(build()||++tries>80)clearInterval(t)},100);
  }
})();
