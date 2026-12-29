/* Centro de ayuda único de la web (29-12-2026, pedido de Ángelo: juntar «¿Dudas?» con «Ayuda» y
   completar la información). El botón «Ayuda» abre un solo panel con: respuesta inmediata
   (busca en las preguntas frecuentes, sin IA), lo más consultado, accesos a preguntas
   frecuentes, seguir pedido y seguimiento de caso, y el formulario para escribir al equipo.
   La app instalada (html.pmApp) sigue con el botón «¿Dudas?» de antes. */
(function(){
  if(document.documentElement.classList.contains('pmApp'))return;
  function $(id){return document.getElementById(id)}
  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function close(){if(typeof closeModal==='function')closeModal('helpModal');else{var m=$('helpModal');if(m)m.classList.remove('show')}}
  function card(f,open){
    var act=f.act&&window.pmActLabel?'<button type="button" class="pmHelpAct" data-act="'+esc(f.act)+'">'+esc(window.pmActLabel(f.act))+'</button>':'';
    return '<details class="pmFaqItem"'+(open?' open':'')+'><summary>'+esc(f.q)+'</summary><p>'+esc(f.a)+'</p>'+act+'</details>';
  }
  function show(ids,text){
    var out=$('pmHelpAnswers');if(!out)return;
    var list=(ids||[]).map(function(id){return window.pmFaqGet(id)}).filter(Boolean);
    if(!list.length){
      out.innerHTML=text?'<p class="pmHelpNone">No encontramos una respuesta para «'+esc(text)+'». Escríbenos con el formulario de abajo y te respondemos por correo.</p>':'';
      return;
    }
    out.innerHTML=list.map(function(f,i){return card(f,i===0)}).join('');
  }
  function build(){
    var box=document.querySelector('#helpModal .helpBox'),form=$('helpForm');
    if(!box||!form||!window.pmFaqGet)return false;
    if($('pmHelpQuick'))return true;
    var lead=box.querySelector('.aboutLead');
    if(lead)lead.textContent='Aquí están todas las preguntas frecuentes y la ayuda en un solo lugar. Busca tu respuesta al instante o escríbenos. Te ayudamos con compras, pagos, despacho, recetas, devoluciones, tu cuenta y la venta de productos.';
    var sec=document.createElement('section');sec.id='pmHelpQuick';
    var pop=(window.pmFaqPopular||[]).map(function(id){var f=window.pmFaqGet(id);return f?'<button type="button" data-faq="'+esc(f.id)+'">'+esc(f.q)+'</button>':''}).join('');
    sec.innerHTML=
      '<h3>Respuesta inmediata</h3>'+
      '<input id="pmHelpAsk" class="pmFaqSearch" type="search" autocomplete="off" placeholder="Escribe tu duda, por ejemplo: horario de despacho" aria-label="Escribe tu duda">'+
      '<div id="pmHelpAnswers" aria-live="polite"></div>'+
      '<div class="pmHelpPopular"><b>Lo más consultado</b><div class="pmChips">'+pop+'</div></div>'+
      '<div class="pmHelpTopics"><h3>Preguntas frecuentes por tema</h3><div class="pmChips" id="pmHelpCats"></div><div id="pmHelpTopicList"></div></div>'+
      '<div class="pmHelpLinks">'+
        '<button type="button" data-go="track">Seguir mi pedido</button>'+
        '<button type="button" data-go="case">Seguimiento de mi consulta</button>'+
      '</div>'+
      '<h3 class="pmHelpWriteTitle">¿No encontraste tu respuesta? Escríbenos</h3>';
    form.parentNode.insertBefore(sec,form);
    var all=window.pmFaqAll?window.pmFaqAll():null;
    function topic(cat){
      if(!all)return;
      [].forEach.call($('pmHelpCats').children,function(b){b.setAttribute('aria-pressed',b.getAttribute('data-cat')===cat?'true':'false')});
      $('pmHelpTopicList').innerHTML=all.faq.filter(function(f){return f.cat===cat}).map(function(f){return card(f,false)}).join('');
    }
    if(all&&all.cats.length){
      $('pmHelpCats').innerHTML=all.cats.map(function(c){return '<button type="button" data-cat="'+esc(c[0])+'">'+esc(c[1])+'</button>'}).join('');
      $('pmHelpCats').addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('button[data-cat]');if(b){e.stopPropagation();topic(b.getAttribute('data-cat'))}});
      topic(all.cats[0][0]);
    }else{var t=sec.querySelector('.pmHelpTopics');if(t)t.remove()}
    var timer=null;
    $('pmHelpAsk').addEventListener('input',function(){
      var t=this.value.trim();clearTimeout(timer);
      timer=setTimeout(function(){show(t?(window.pmFaqSearch?window.pmFaqSearch(t).slice(0,3):[]):[],t)},180);
    });
    sec.addEventListener('click',function(e){
      var b=e.target.closest&&e.target.closest('button');if(!b)return;
      if(b.hasAttribute('data-faq')){show([b.getAttribute('data-faq')],'');$('pmHelpAnswers').scrollIntoView({block:'nearest'});return}
      if(b.classList.contains('pmHelpAct')){var act=b.getAttribute('data-act');if(act.indexOf('help:')===0){var s=$('helpSubject');if(s)s.value=act.slice(5);form.scrollIntoView({behavior:'smooth'});return}close();if(window.pmRunAct)window.pmRunAct(act);return}
      var go=b.getAttribute('data-go');
      if(go==='faq'){close();if(window.openFaq)window.openFaq();return}
      if(go==='track'){close();if(window.pmRunAct)window.pmRunAct('track');return}
      if(go==='case'){close();if(window.pmRunAct)window.pmRunAct('case');return}
    });
    return true;
  }
  var base=window.openHelp;
  if(typeof base==='function'){
    window.openHelp=function(){
      var r=base.apply(this,arguments);
      if(build()){var i=$('pmHelpAsk');if(i){i.value='';show([],'')}}
      return r;
    };
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',build);else build();
})();
