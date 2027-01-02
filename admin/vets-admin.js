/* Paw Mart admin: «Veterinarios y clínicas». Revisión de las inscripciones que llegan
   desde la tienda (js/vet-signup.js): aprobar, pedir un dato, rechazar o suspender.
   Se carga antes de admin-layout.js, que le agrega su grupo en el menú. */
(function(){
  'use strict';
  var V=window.PMVet;if(!V||!V.on||typeof render!=='function')return;
  // Dos subpestañas dentro de «Clínicas y Veterinarios»
  var PAGES={vets:'veterinario',clinics:'clinica'},PAGE='vets';
  titles.vets='Veterinarios';titles.clinics='Clínicas';
  descriptions.vets='Comprueba el título y los sectores de cada veterinario antes de mostrar su ficha en la tienda.';
  descriptions.clinics='Comprueba la patente, la dirección y el título del responsable de cada clínica antes de mostrar su ficha en la tienda.';
  var LIST=null,FILTER='submitted',MSG='',BUSY=false,OPEN=null;
  function e(v){return esc(v)}
  var TONE={approved:'#e7f2e9;color:#1d5a3a',rejected:'#fde8e8;color:#8a1f1f',suspended:'#fde8e8;color:#8a1f1f',submitted:'#fff2d8;color:#80551b',needs_info:'#e8eefc;color:#2a4275'};
  function badge(s){return '<span style="display:inline-block;border-radius:999px;padding:2px 10px;font-size:12px;font-weight:700;background:'+TONE[s]+'">'+e(V.STATUS[s]||s)+'</span>'}
  var CHECKS=[['registro_civil','Certificado del Registro Civil: lo pedí con el RUN o revisé su código'],['universidad','Certificado de título: comprobé su código o lo confirmó la universidad'],['colmevet','Aparece en la búsqueda de colegiados de Colmevet']];
  var ASK=['Vuelve a subir tu documento de título: no se lee completo.','Sube un certificado de título con código de verificación, o el Certificado de Profesionales del Registro Civil.','El nombre de tu inscripción no coincide con el del título.','Sube el respaldo de tus especialidades.','Sube la patente municipal vigente.'];

  var css=document.createElement('style');css.textContent=
    '.vaCheck{border:1px solid var(--line);background:#f7faf7;border-radius:10px;padding:12px 14px;margin:0 0 12px;font-size:13px;line-height:1.5}.vaCheck b{color:#294b39}.vaCheck ol{margin:6px 0 0;padding-left:18px}.vaCheck a{color:var(--g2);font-weight:700}'+
    '.vaForm{border:1px solid var(--line);border-radius:10px;padding:12px 14px;margin-top:12px;display:flex;flex-direction:column;gap:10px;font-size:13px}.vaForm label{display:flex;gap:8px;align-items:flex-start;line-height:1.4}.vaForm textarea{font:inherit;width:100%;min-height:74px;border:1px solid #c5d4ca;border-radius:9px;padding:9px 11px}.vaForm .vaQuick{display:flex;flex-wrap:wrap;gap:6px}.vaForm .vaQuick button{background:#eef3ef;color:#36493d;border-radius:14px;padding:7px 11px;font-size:12px;text-align:left}.vaErr{color:#a12d22;font-weight:700}.vaErr:empty{display:none}.vaDemo{background:#fff6d9;border:1px dashed #d8b85a;border-radius:10px;padding:8px 12px;font-size:12.5px;font-weight:700;margin-bottom:14px;color:#5f4711}.vaFile{display:inline-block;background:#eaf2ec;color:var(--g);border-radius:9px;padding:8px 12px;font-size:12.5px;font-weight:700;margin:0 6px 6px 0}button.vaFile{border:0;cursor:pointer;font-family:inherit}button.vaFile:hover{background:#d9e8dd}@media(max-width:700px){.vaCard .reqGrid{grid-template-columns:1fr}}';
  document.head.appendChild(css);

  function docs(a){
    var out=[['proof_file',V.PROOF[a.proof_kind]||'Documento de título'],['license_file','Patente municipal'],['specs_file','Respaldo de especialidades']].filter(function(d){return a[d[0]]});
    return out.map(function(d){var p=a[d[0].replace('_file','_path')];
      return p?'<button type="button" class="vaFile" data-va="vafile" data-path="'+e(p)+'">📄 Ver: '+e(d[1])+'</button>':'<span class="vaFile">📄 '+e(d[1])+': '+e(a[d[0]])+'</span>'}).join('');
  }
  function guide(a){
    var spec=(a.specs||[]).filter(function(s){return s!=='Medicina general'});
    return '<div class="vaCheck"><b>Qué comprobar</b><ol>'+
      '<li>Título de <b>'+e(a.vet_name)+'</b>, RUN <b>'+e(V.fmtRut(a.vet_rut))+'</b>: cualquiera puede pedir su Certificado de Profesionales con el RUN en <a href="https://www.registrocivil.cl" target="_blank" rel="noopener">registrocivil.cl</a>.</li>'+
      (a.college_number?'<li>Colegiado n.º '+e(a.college_number)+': búscalo en <a href="https://colmevet.cl" target="_blank" rel="noopener">colmevet.cl</a>, «Búsqueda de Colegiados».</li>':'')+
      (a.kind==='clinica'?'<li>La patente municipal es de la misma razón social y dirección.</li>':'')+
      (spec.length?'<li>Especialidades: '+e(spec.join(', '))+'. '+(a.specs_file?'Revisa el respaldo.':'<span class="vaErr">No subió respaldo.</span>')+'</li>':'')+'</ol></div>';
  }
  function form(a){
    if(!OPEN||OPEN.id!==a.id)return '';
    if(OPEN.dec==='approved')return '<div class="vaForm"><b>¿Cómo comprobaste el título?</b>'+CHECKS.map(function(c){return '<label><input type="radio" name="vaChk" value="'+c[0]+'"> '+e(c[1])+'</label>'}).join('')+'<span class="vaErr" role="alert"></span><div class="reqActions"><button class="btnOk" data-va="vago" data-id="'+e(a.id)+'">Aprobar y mostrar en la tienda</button><button class="btnGhost" data-va="vacancel">Cancelar</button></div></div>';
    var t=OPEN.dec==='needs_info'?['¿Qué dato le pides?','Pedir el dato']:OPEN.dec==='rejected'?['¿Por qué no se aprueba?','Rechazar inscripción']:['¿Por qué se suspende?','Suspender ficha'];
    return '<div class="vaForm"><b>'+t[0]+'</b>'+(OPEN.dec==='needs_info'?'<div class="vaQuick">'+ASK.map(function(x){return '<button type="button" data-va="vaquick">'+e(x)+'</button>'}).join('')+'</div>':'')+'<textarea aria-label="'+t[0]+'" maxlength="500" placeholder="La persona verá este mensaje."></textarea><span class="vaErr" role="alert"></span><div class="reqActions"><button class="'+(OPEN.dec==='needs_info'?'btnOk':'btnNo')+'" data-va="vago" data-id="'+e(a.id)+'">'+t[1]+'</button><button class="btnGhost" data-va="vacancel">Cancelar</button></div></div>';
  }
  function cell(k,v,full){return '<div'+(full?' style="grid-column:1/-1"':'')+'><b>'+k+':</b> '+e(v||'—')+'</div>'}
  function card(a){
    var cl=a.kind==='clinica',s=a.status;
    return '<div class="reqCard vaCard"><h3>'+e(a.display_name)+' '+badge(s)+'</h3><div class="reqMeta">'+V.KINDS[a.kind]+' · enviada el '+fdate(a.submitted_at)+'</div>'+
      '<div class="reqGrid">'+cell(cl?'Razón social':'Nombre',a.legal_name)+cell('RUT',V.fmtRut(a.rut))+
      (cl?cell('Dirección',a.address)+cell('Visitas a domicilio',a.home_visits?'Sí'+((a.zones||[]).length?' · '+a.zones.join(', '):''):'No'):cell('Sectores',(a.zones||[]).join(', ')))+
      cell('Comuna',(a.commune||'Talca')+', '+(a.region||'Maule'))+cell('Teléfono',a.phone)+cell('Correo',a.email)+
      (cl?cell('Veterinario responsable',a.vet_name)+cell('RUT del responsable',V.fmtRut(a.vet_rut)):'')+
      cell('Universidad',a.university)+cell('Año de titulación',a.degree_year)+
      cell('Qué atiende',(a.specs||[]).join(', '),1)+cell('Servicios',a.services,1)+(a.bio?cell('Presentación',a.bio,1):'')+(a.notes?cell('Último mensaje de Paw Mart',a.notes,1):'')+
      (a.title_check&&s==='approved'?cell('Título comprobado con',(CHECKS.filter(function(c){return c[0]===a.title_check})[0]||['',''])[1],1):'')+'</div>'+
      '<div>'+docs(a)+'</div>'+(s==='submitted'||s==='needs_info'?guide(a):'')+
      (OPEN&&OPEN.id===a.id?form(a):'<div class="reqActions">'+
        (s!=='approved'?'<button class="btnOk" data-va="vadec" data-dec="approved" data-id="'+e(a.id)+'">'+(s==='suspended'?'Reactivar':'Aprobar')+'</button>':'')+
        (s==='submitted'?'<button class="btnGhost" data-va="vadec" data-dec="needs_info" data-id="'+e(a.id)+'">Pedir un dato</button>':'')+
        (s==='submitted'||s==='needs_info'?'<button class="btnNo" data-va="vadec" data-dec="rejected" data-id="'+e(a.id)+'">Rechazar</button>':'')+
        (s==='approved'?'<button class="btnNo" data-va="vadec" data-dec="suspended" data-id="'+e(a.id)+'">Suspender</button>':'')+'</div>')+'</div>';
  }
  function count(s,k){return (LIST||[]).filter(function(x){return x.status===s&&x.kind===(k||PAGES[PAGE])}).length}
  function page(){
    var msg=(V.demo?'<div class="vaDemo">Vista de prueba: las inscripciones son de ejemplo. Aprobar aquí no publica nada ni envía correos.</div>':'')+(MSG?'<div class="notice" role="status"><span>ⓘ</span><div>'+e(MSG)+'</div></div>':'');
    if(!LIST)return msg+'<section class="card"><div class="empty"><div class="emptyIcon">◷</div>Cargando inscripciones…</div></section>';
    var fs=['submitted','needs_info','approved','rejected','suspended'];
    var list=LIST.filter(function(x){return x.status===FILTER&&x.kind===PAGES[PAGE]}).sort(function(a,b){return a.submitted_at<b.submitted_at?-1:1});
    return msg+'<div class="orderFilters" role="group" aria-label="Filtrar por estado">'+fs.map(function(s){var n=count(s);return '<button class="'+(s===FILTER?'on':'')+'" aria-pressed="'+(s===FILTER)+'" data-va="vafilter" data-st="'+s+'">'+V.STATUS[s]+(n?' ('+n+')':'')+'</button>'}).join('')+'</div>'+
      '<section class="card"><h2>'+V.STATUS[FILTER]+' ('+list.length+')</h2><div class="cardSub">'+(FILTER==='submitted'?'La más antigua va primero. Nadie aparece en la tienda sin tu aprobación.':'Cada decisión queda registrada en la auditoría.')+'</div>'+
      (list.length?list.map(card).join(''):'<div class="empty"><div class="emptyIcon">✓</div>No hay inscripciones en esta vista.</div>')+'</section>';
  }
  // En la tienda real se espera a que entre un administrador.
  function ready(){return V.demo||(typeof SB!=='undefined'&&SB&&typeof ADMIN!=='undefined'&&ADMIN)}
  async function loadList(){
    if(BUSY||!ready())return;BUSY=true;
    try{LIST=await V.adminList()||[]}catch(x){LIST=[];MSG=x&&x.message||'No pudimos cargar las inscripciones.'}
    BUSY=false;if(window.pmPaintBadges)window.pmPaintBadges();if(PAGES[CURRENT])render(CURRENT);
  }
  window.pmVetsPending=function(key){return count('submitted',PAGES[key])};
  var base=render;
  render=function(key){
    if(!PAGES[key])return base(key);
    if(V.live&&CURRENT!==key&&!OPEN)LIST=null;              // al entrar, datos frescos
    if(PAGE!==key){PAGE=key;FILTER='submitted';OPEN=null;MSG=''}
    if(!LIST)setTimeout(loadList,0);
    document.getElementById('crumbName').textContent=titles[key];CURRENT=key;
    document.getElementById('pageContent').innerHTML=pageHead(key)+page();
  };
  loadList();
  if(typeof showApp==='function'){var baseShow=showApp;showApp=function(){LIST=null;OPEN=null;MSG='';var r=baseShow.apply(this,arguments);loadList();return r}}
  document.getElementById('pageContent').addEventListener('click',async function(ev){
    var b=ev.target.closest('[data-va]');if(!b)return;
    var act=b.dataset.va;ev.preventDefault();
    if(act==='vafile'){
      var w=window.open('','_blank');
      try{var url=await V.fileUrl(b.dataset.path);if(w){w.opener=null;w.location.href=url}else location.href=url}catch(x){if(w)w.close();MSG=x.message;render(PAGE)}
      return;
    }
    if(act==='vafilter'){FILTER=b.dataset.st;OPEN=null;MSG='';render(PAGE);return}
    if(act==='vacancel'){OPEN=null;render(PAGE);return}
    if(act==='vadec'){OPEN={id:b.dataset.id,dec:b.dataset.dec};MSG='';render(PAGE);var f=document.querySelector('.vaForm');if(f){f.scrollIntoView({block:'center'});var x=f.querySelector('textarea,input');if(x)x.focus({preventScroll:true})}return}
    if(act==='vaquick'){var t=b.closest('.vaForm').querySelector('textarea');t.value=(t.value.trim()?t.value.trim()+' ':'')+b.textContent;t.focus();return}
    if(act==='vago'){
      var fm=b.closest('.vaForm'),er=fm.querySelector('.vaErr'),ta=fm.querySelector('textarea'),rd=fm.querySelector('input[name=vaChk]:checked');
      b.disabled=true;er.textContent='';
      try{
        var r=await V.adminReview(OPEN.id,OPEN.dec,ta?ta.value.trim():'',rd?rd.value:'',(LIST.filter(function(x){return x.id===OPEN.id})[0]||{}).submitted_at);
        MSG={approved:'Aprobaste a «'+r.display_name+'». Su ficha ya se ve en la tienda.',needs_info:'Le pediste un dato a «'+r.display_name+'».',rejected:'Rechazaste la inscripción de «'+r.display_name+'».',suspended:'Suspendiste a «'+r.display_name+'». Su ficha ya no se ve.'}[OPEN.dec]+(V.demo?' (Prueba)':'');
        OPEN=null;LIST=await V.adminList();render(PAGE);window.scrollTo(0,0);
      }catch(x){er.textContent=(x&&x.message)||'No se pudo guardar.';b.disabled=false}
    }
  });
})();
