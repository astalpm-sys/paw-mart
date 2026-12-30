/* Menú principal de la web (29-12-2026): dos recuadros con imagen, «Todo para tus mascotas» y
   «Para veterinarios», dentro de un recuadro color #faf9f6. Reemplaza al selector de sección en
   la web en navegador; la app instalada (html.pmApp) sigue con el selector verde de antes.
   Al tocar mascotas se despliegan «Por especie» y «Por categoría»; al tocar veterinarios se
   despliega «Por categoría» con las categorías de insumos (window.pmVetOrder, sections.js). */
(function(){
  if(document.documentElement.classList.contains('pmApp'))return;
  var menu=null,open='',petCats=[];
  function isClin(){return document.body.classList.contains('pmClinical')}
  function paint(){
    if(!menu)return;
    var clin=isClin();
    if(open==='general'&&clin)setOpen('');
    if(open==='clinical'&&!clin)setOpen('');
    menu.querySelectorAll('button.pmMenuCard[data-side]').forEach(function(b){
      b.setAttribute('aria-pressed',String((b.getAttribute('data-side')==='clinical')===clin));
    });
  }
  /* ---------- listas ---------- */
  function petCategories(){
    var el=document.getElementById('productType');
    if(el&&el.options[0]&&el.options[0].getAttribute('data-pm')!=='ins'){
      petCats=[].slice.call(el.options).map(function(o){return o.value}).filter(function(v){return v&&v!=='Insumos clínicos'});
    }
    return petCats;
  }
  function species(){
    var el=document.getElementById('animalType');if(!el)return [];
    return [].slice.call(el.options).map(function(o){return o.value}).filter(Boolean);
  }
  function all(){return (typeof products!=='undefined'&&Array.isArray(products))?products:[]}
  function clinicalOf(p){return window.pmIsClinical?window.pmIsClinical(p):false}
  function count(side,filter,v){
    return all().filter(function(p){
      if(p.isClub)return false;
      if(side==='clinical'){return clinicalOf(p)&&window.pmVetGroup&&window.pmVetGroup(p)===v}
      var extra=window.pmPetExtraType?window.pmPetExtraType(p):'';
      if(clinicalOf(p)&&!extra)return false;
      if(filter==='animalType')return (p.speciesList||[]).indexOf(v)>=0;
      return p.type===v||extra===v;
    }).length;
  }
  function esc(t){return String(t).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
  function chips(){
    if(!menu)return;
    menu.querySelectorAll('.pmPetMenu').forEach(function(box){
      var side=box.getAttribute('data-side'),f=box.getAttribute('data-filter');
      var sel=document.getElementById(f),cur=sel&&(side==='clinical')===isClin()?sel.value:'';
      var list=side==='clinical'?(window.pmVetOrder||[]):(f==='animalType'?species():petCategories());
      var html=list.map(function(v){
        var n=count(side,f,v),on=cur===v;
        if(!n&&!on)return '<span class="pmChip pmChipSoon" aria-disabled="true">'+esc(v)+'<small>Próximamente</small></span>';
        return '<button type="button" class="pmChip" data-side="'+side+'" data-filter="'+f+'" data-value="'+esc(v)+'" aria-pressed="'+on+'">'+esc(v)+'<small>'+n+(n===1?' producto':' productos')+'</small></button>';
      }).join('');
      var wrap=box.querySelector('.pmPetChips');if(wrap.innerHTML!==html)wrap.innerHTML=html;
    });
  }
  function setOpen(side){
    if(!menu)return;
    open=side||'';
    menu.classList.toggle('pmPetOpen',open==='general');
    menu.classList.toggle('pmVetOpen',open==='clinical');
    menu.querySelectorAll('button.pmMenuCard[data-side]').forEach(function(b){b.setAttribute('aria-expanded',String(b.getAttribute('data-side')===open))});
  }
  function pick(side,filter,v){
    if(window.pmSection&&window.pmSection()!==side&&window.pmSetSection)window.pmSetSection(side,{});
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
        '<img class="pmMenuAppImg" src="img/app-boton-mascotas.webp?v=1" width="640" height="447" alt="" loading="lazy"><span class="pmMenuAppLabel">Para tus mascotas<span class="pmMenuChevron" aria-hidden="true"></span></span>'+
        '<span class="pmMenuText">Productos para animales de compañía y sus tutores<span class="pmMenuChevron" aria-hidden="true"></span></span></button>'+
      '<div class="pmPetMenus pmPanelPets" id="pmPetMenus">'+
        '<div class="pmPetMenu" data-side="general" data-filter="animalType"><h3>Por especie</h3><div class="pmPetChips" role="group" aria-label="Por especie"></div></div>'+
        '<div class="pmPetMenu" data-side="general" data-filter="productType"><h3>Por categoría</h3><div class="pmPetChips" role="group" aria-label="Por categoría"></div></div>'+
      '</div>'+
      '<button type="button" class="pmMenuCard" data-side="clinical" aria-pressed="false" aria-expanded="false" aria-controls="pmVetMenus">'+
        '<img src="img/menu-veterinarios-1200.webp?v=2" srcset="img/menu-veterinarios-700.webp?v=2 700w, img/menu-veterinarios-1200.webp?v=2 1200w" sizes="(max-width:600px) 100vw, 46vw" width="1200" height="600" alt="Para veterinarios">'+
        '<img class="pmMenuAppImg" src="img/app-boton-veterinarios.webp?v=1" width="640" height="450" alt="" loading="lazy"><span class="pmMenuAppLabel">Para veterinarios<span class="pmMenuChevron" aria-hidden="true"></span></span>'+
        '<span class="pmMenuText">Acceso a insumos clínicos, instrumental, equipamiento, medicamentos veterinarios y otros productos profesionales<span class="pmMenuChevron" aria-hidden="true"></span></span></button>'+
      '<div class="pmPetMenus pmPanelVets" id="pmVetMenus">'+
        '<div class="pmPetMenu" data-side="clinical" data-filter="productType"><h3>Por categoría</h3><div class="pmPetChips" role="group" aria-label="Categorías para veterinarios"></div></div>'+
      '</div>';
    menu.addEventListener('click',function(e){
      var c=e.target.closest&&e.target.closest('button.pmChip');
      if(c){pick(c.getAttribute('data-side'),c.getAttribute('data-filter'),c.getAttribute('data-value'));return}
      var b=e.target.closest&&e.target.closest('button[data-side]');
      if(!b||typeof window.pmSetSection!=='function')return;
      var side=b.getAttribute('data-side');
      var already=(side==='clinical')===isClin();
      setOpen(already&&open===side?'':side);
      if(!already)window.pmSetSection(side,{});
      chips();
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
