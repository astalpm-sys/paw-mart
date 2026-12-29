/* Menú principal de la web (29-12-2026): dos recuadros con imagen, «Todo para tus mascotas» y
   «Para veterinarios», dentro de un recuadro color #faf9f6. Reemplaza al selector de sección en
   la web en navegador; la app instalada (html.pmApp) sigue con el selector verde de antes. */
(function(){
  if(document.documentElement.classList.contains('pmApp'))return;
  var menu=null;
  function paint(){
    if(!menu)return;
    var clin=document.body.classList.contains('pmClinical');
    menu.querySelectorAll('button[data-side]').forEach(function(b){
      b.setAttribute('aria-pressed',String((b.getAttribute('data-side')==='clinical')===clin));
    });
  }
  function build(){
    var store=document.getElementById('store');
    var sw=document.querySelector('.pmSwitch');
    if(!store||!sw||menu)return !!menu;
    menu=document.createElement('nav');menu.className='pmMainMenu';menu.setAttribute('aria-label','Menú principal');
    menu.innerHTML=
      '<button type="button" class="pmMenuCard" data-side="general" aria-pressed="true">'+
        '<img src="img/menu-mascotas-1200.webp" srcset="img/menu-mascotas-700.webp 700w, img/menu-mascotas-1200.webp 1200w" sizes="(max-width:600px) 100vw, 46vw" width="1200" height="600" alt="Todo para tus mascotas">'+
        '<span class="pmMenuText">Productos para animales de compañía y sus tutores</span></button>'+
      '<button type="button" class="pmMenuCard" data-side="clinical" aria-pressed="false">'+
        '<img src="img/menu-veterinarios-1200.webp" srcset="img/menu-veterinarios-700.webp 700w, img/menu-veterinarios-1200.webp 1200w" sizes="(max-width:600px) 100vw, 46vw" width="1200" height="600" alt="Para veterinarios">'+
        '<span class="pmMenuText">Acceso a insumos clínicos, instrumental, equipamiento, medicamentos veterinarios y otros productos profesionales</span></button>';
    menu.addEventListener('click',function(e){
      var b=e.target.closest&&e.target.closest('button[data-side]');
      if(b&&typeof window.pmSetSection==='function')window.pmSetSection(b.getAttribute('data-side'),{});
    });
    sw.parentNode.insertBefore(menu,sw);
    new MutationObserver(paint).observe(document.body,{attributes:true,attributeFilter:['class']});
    paint();
    return true;
  }
  if(!build()){
    var tries=0,t=setInterval(function(){if(build()||++tries>80)clearInterval(t)},100);
  }
})();
