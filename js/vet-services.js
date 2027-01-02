/* Tercer botón del menú principal, «Servicios veterinarios» (01-01-2027, pedido de Ángelo).
   Solo formato de tablet y computador (601 px o más) de la versión salvia: en celular se oculta
   hasta que él haga las imágenes cuadradas; la versión verde (html.pmApp) no lo muestra.
   Al tocarlo se despliega un menú con: Veterinarios a domicilio, Clínicas veterinarias,
   Especialidades veterinarias y Agenda de horas. La agenda se abre directo desde «Agenda de horas»
   (para quien ya sabe con quién atenderse) o desde la ficha de un veterinario o clínica.
   En pawmart.cl se muestran las inscripciones aprobadas en el panel; mientras no haya, cada
   opción dice «Próximamente». Las horas se piden en js/vet-agenda.js.
   Las fichas de ejemplo solo aparecen en la prueba local (127.0.0.1 / localhost). */
(function(){
  if(document.documentElement.classList.contains('pmApp'))return;
  var DEMO=/^(127\.0\.0\.1|localhost)$/.test(location.hostname)&&!/[?&]pmdemo=0/.test(location.search);
  var SPECS=['Medicina general','Medicina felina','Dermatología','Cardiología','Traumatología','Oftalmología','Odontología','Animales exóticos'];
  // Fichas de ejemplo (solo prueba). Nombres genéricos a propósito: no son prestadores reales.
  var PROVIDERS=DEMO?[
    {id:'d1',type:'domicilio',name:'Veterinario a domicilio · Ejemplo 1',zone:'Talca centro y poniente',specs:['Medicina general','Medicina felina'],services:['Consulta general','Vacunación','Control sano']},
    {id:'d2',type:'domicilio',name:'Veterinaria a domicilio · Ejemplo 2',zone:'Talca oriente y norte',specs:['Medicina general','Dermatología'],services:['Consulta general','Control de piel','Vacunación']},
    {id:'d3',type:'domicilio',name:'Veterinario de exóticos a domicilio · Ejemplo 3',zone:'Todo Talca',specs:['Animales exóticos'],services:['Consulta de exóticos','Control sano']},
    {id:'c1',type:'clinica',name:'Clínica veterinaria · Ejemplo A',zone:'Dirección de ejemplo, Talca',specs:['Medicina general','Traumatología','Cardiología'],services:['Consulta general','Consulta de especialidad','Vacunación']},
    {id:'c2',type:'clinica',name:'Clínica veterinaria · Ejemplo B',zone:'Dirección de ejemplo, Talca',specs:['Medicina general','Oftalmología','Odontología'],services:['Consulta general','Consulta de especialidad','Limpieza dental']}
  ].map(function(p){p.region='Maule';p.commune='Talca';p.cover=[{region:'Maule',commune:'Talca'}];return p}):[];
  var P=window.PMVetPlace;
  var DEMO_BASE=PROVIDERS;
  async function refreshProviders(){
    if(!window.PMVet||!window.PMVet.approved)return;
    try{PROVIDERS=DEMO_BASE.concat(await window.PMVet.approved())}catch(e){return}
    P.providers(PROVIDERS);place();
    if(dlg&&!dlg.hidden&&stack.length===1)render();
  }
  /* «Por ahora en Talca, Región del Maule» en el botón y en su menú */
  function place(){if(card)[card,panel].forEach(function(x){x.querySelector('.pmServWhere b').textContent=P.where()})}
  P.providers(PROVIDERS);P.onChange(function(){if(dlg&&!dlg.hidden)render()});
  var TYPE_LABEL={domicilio:'Veterinarios a domicilio',clinica:'Clínicas veterinarias'};
  var OPTIONS=[
    ['domicilio','Veterinarios a domicilio','Atención en tu casa'],
    ['clinicas','Clínicas veterinarias','Atención en clínica'],
    ['especialidades','Especialidades veterinarias','Busca por especialidad'],
    ['agenda','Agenda de horas','Si ya sabes con quién']
  ];
  var menu=null,card=null,panel=null,dlg=null,stack=[],lastFocus=null;
  function esc(t){return String(t).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}

  /* ---------- botón y menú desplegable ---------- */
  function setServOpen(on){
    menu.classList.toggle('pmServOpen',on);
    card.setAttribute('aria-expanded',String(on));card.setAttribute('aria-pressed',String(on));
    if(on){
      menu.classList.remove('pmPetOpen','pmVetOpen');
      menu.querySelectorAll('button.pmMenuCard[data-side]').forEach(function(b){b.setAttribute('aria-expanded','false')});
    }
  }
  function build(){
    menu=document.querySelector('nav.pmMainMenu');
    if(!menu)return false;
    if(menu.querySelector('.pmServCard'))return true;
    card=document.createElement('button');card.type='button';card.className='pmMenuCard pmServCard';
    card.setAttribute('aria-pressed','false');card.setAttribute('aria-expanded','false');card.setAttribute('aria-controls','pmServMenus');
    card.innerHTML='<img src="img/menu-servicios-1200.webp?v=3" srcset="img/menu-servicios-700.webp?v=3 700w, img/menu-servicios-1200.webp?v=3 1200w" sizes="31vw" width="1200" height="600" alt="Servicios veterinarios">'+
      '<span class="pmMenuText">Veterinarios a domicilio, clínicas, especialidades y agenda de horas<span class="pmMenuChevron" aria-hidden="true"></span><span class="pmServWhere">'+P.PIN+'<span>Por ahora en <b></b></span></span></span>';
    panel=document.createElement('div');panel.className='pmPetMenus pmPanelServ';panel.id='pmServMenus';
    panel.innerHTML='<div class="pmServMenu"><h3>Servicios veterinarios</h3><p class="pmServWhere">'+P.PIN+'<span>Por ahora atendemos en <b></b></span></p><div class="pmServPanelChips" role="group" aria-label="Servicios veterinarios">'+
      OPTIONS.map(function(o){return '<button type="button" class="pmChip pmServChip" data-serv="'+o[0]+'">'+esc(o[1])+'<small>'+esc(o[2])+'</small></button>'}).join('')+
      '</div></div>';
    menu.appendChild(card);menu.appendChild(panel);place();
    card.addEventListener('click',function(){setServOpen(!menu.classList.contains('pmServOpen'))});
    // al tocar otro botón del menú se cierra el de servicios (antes de que main-menu.js abra el suyo)
    menu.addEventListener('click',function(e){
      if(e.target.closest&&e.target.closest('button.pmMenuCard[data-side]'))setServOpen(false);
    },true);
    panel.addEventListener('click',function(e){
      var c=e.target.closest&&e.target.closest('button.pmServChip');if(!c)return;
      var k=c.getAttribute('data-serv');
      openDlg(k==='clinicas'?{s:'list',type:'clinica'}:k==='domicilio'?{s:'list',type:'domicilio'}:k==='especialidades'?{s:'specs'}:{s:'agenda'});
    });
    return true;
  }

  /* ---------- pantallas ---------- */
  function soon(what){
    return '<div class="pmServSoon"><b>Próximamente</b><p>Estamos sumando '+esc(what)+' en '+esc(P.label(P.get()))+'. Muy pronto podrás verlos aquí y pedir tu hora.</p></div>'+join();
  }
  function join(){return window.pmVetEnter?'<p class="pmServJoin">¿Eres veterinario o tienes una clínica? <button type="button" data-go="join">Inscríbete aquí</button></p>':''}
  function provCard(p){
    var ag=window.PMAgenda&&PMAgenda.on&&p.places&&p.places.length;
    return '<article class="pmServProv"><div class="pmServProvHead"><h4>'+esc(p.name)+'</h4>'+(DEMO?'<span class="pmServTag">Ejemplo</span>':'')+'</div>'+
      '<p class="pmServMeta pmServWhere">'+P.PIN+'<span>'+esc(p.type==='clinica'?p.zone+', '+P.regionName(p.region):P.label(p))+'</span></p>'+
      (p.type==='domicilio'&&p.zone!==p.commune?'<p class="pmServMeta">Atiende en: '+esc(p.zone)+'</p>':'')+(p.home?'<p class="pmServMeta">Visitas a domicilio: '+esc(p.homeZones)+'</p>':'')+
      '<p class="pmServMeta">'+p.specs.map(esc).join(' · ')+'</p><p class="pmServMeta">'+p.services.map(esc).join(' · ')+'</p>'+(p.bio?'<p class="pmServMeta">'+esc(p.bio)+'</p>':'')+
      (ag?'<button type="button" class="pmServBtn" data-go="agenda" data-prov="'+p.id+'">Ver horas y agendar</button>':'<p class="pmServMeta"><b>'+(window.PMAgenda&&PMAgenda.on?'Todavía no publica sus horas.':'Agenda de horas: próximamente.')+'</b></p>')+'</article>';
  }
  function render(){
    var st=stack[stack.length-1],h='',title='',out=!P.covers(P.get()),ALL=PROVIDERS.filter(P.here);
    if(st.s==='list'){
      title=TYPE_LABEL[st.type];
      var list=ALL.filter(function(p){return p.type===st.type||(st.type==='domicilio'&&p.home)});
      if(out)h=P.empty();
      else h=list.length?'<p class="pmServLead">'+(st.type==='domicilio'?'Veterinarios que atienden en tu casa, en '+esc(P.get().commune)+'.':DEMO?'Elige una clínica para ver sus horas.':'Clínicas que atienden en '+esc(P.get().commune)+'.')+'</p>'+list.map(provCard).join(''):soon(st.type==='domicilio'?'veterinarios a domicilio':'clínicas veterinarias');
    }else if(st.s==='specs'){
      title='Especialidades veterinarias';
      if(out)h=P.empty();
      else if(!ALL.length)h=soon('especialistas veterinarios');
      else{
        h='<p class="pmServLead">Elige una especialidad.</p><div class="pmServChips">'+SPECS.map(function(s){
          var n=ALL.filter(function(p){return p.specs.indexOf(s)>=0}).length;
          return n?'<button type="button" class="pmChip" data-go="spec" data-spec="'+esc(s)+'" aria-pressed="'+(st.spec===s)+'">'+esc(s)+'<small>'+n+(n===1?' opción':' opciones')+'</small></button>':'<span class="pmChip pmChipSoon" aria-disabled="true">'+esc(s)+'<small>Próximamente</small></span>';
        }).join('')+'</div>';
        if(st.spec)h+='<h3 class="pmServSub">'+esc(st.spec)+'</h3>'+ALL.filter(function(p){return p.specs.indexOf(st.spec)>=0}).map(provCard).join('');
      }
    }else if(st.s==='agenda'){
      title='Agenda de horas';
      h='<div class="pmServSoon"><b>Próximamente</b><p>Estamos preparando la agenda para que pidas tu hora desde aquí.</p></div>'+join();
    }
    dlg.querySelector('.pmServTitle').textContent=title;
    dlg.querySelector('.pmServBack').hidden=stack.length<2;
    dlg.querySelector('.pmServBody').innerHTML=(DEMO&&PROVIDERS.length?'<p class="pmServDemo">Vista de prueba: los veterinarios, clínicas y horas son de ejemplo.</p>':'')+(st.s==='agenda'?'':P.bar())+h;
  }
  function push(st){stack.push(st);render();var b=dlg.querySelector('.pmServBody');b.scrollTop=0}
  function cur(){return stack[stack.length-1]}
  function ensureDlg(){
    if(dlg)return;
    dlg=document.createElement('div');dlg.className='pmServDlg';dlg.hidden=true;
    dlg.innerHTML='<div class="pmServBox" role="dialog" aria-modal="true" aria-labelledby="pmServTitle">'+
      '<div class="pmServHead"><button type="button" class="pmServBack" aria-label="Volver">‹</button><h2 class="pmServTitle" id="pmServTitle" tabindex="-1"></h2><button type="button" class="pmServClose" aria-label="Cerrar">×</button></div>'+
      '<div class="pmServBody"></div></div>';
    document.body.appendChild(dlg);
    dlg.addEventListener('click',function(e){
      if(e.target===dlg||e.target.closest('.pmServClose'))return closeDlg();
      if(e.target.closest('.pmServBack')){stack.pop();render();return}
      var g=e.target.closest('[data-go]');if(!g)return;
      var k=g.getAttribute('data-go'),st=cur();
      if(k==='join'){closeDlg();window.pmVetEnter();return}
      if(k==='agenda'){closeDlg();PMAgenda.book({prov:g.getAttribute('data-prov')})}
      else if(k==='spec'){st.spec=st.spec===g.getAttribute('data-spec')?'':g.getAttribute('data-spec');render()}
      else if(k==='close')closeDlg();
    });
    document.addEventListener('keydown',function(e){if(e.key==='Escape'&&dlg&&!dlg.hidden)closeDlg()});
  }
  function openDlg(st){
    if(st.s==='agenda'&&window.PMAgenda&&PMAgenda.on){PMAgenda.book();return}
    ensureDlg();P.reset();lastFocus=document.activeElement;stack=[];
    dlg.hidden=dlg.firstChild.hidden=false;document.documentElement.classList.add('pmServLock');
    push(st);refreshProviders();dlg.querySelector('.pmServTitle').focus();
  }
  function closeDlg(){
    dlg.hidden=dlg.firstChild.hidden=true;document.documentElement.classList.remove('pmServLock');
    if(lastFocus&&lastFocus.focus)lastFocus.focus();
  }
  window.pmServicesOpen=function(k){openDlg(k==='agenda'?{s:'agenda'}:k==='especialidades'?{s:'specs'}:{s:'list',type:k==='clinicas'?'clinica':'domicilio'})};
  if(!build()){var n=0,t=setInterval(function(){if(build()||++n>100)clearInterval(t)},100)}
})();
