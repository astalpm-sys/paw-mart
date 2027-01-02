/* Paw Mart · Inscripción de veterinarios y clínicas (02-01-2027).
   Ellos llenan sus datos y Paw Mart los aprueba desde el panel (admin/vets-admin.js).
   Se abre desde el menú «Servicios veterinarios» o con pawmart.cl/#veterinarios.
   Los datos pasan por js/vet-store.js. */
(function(){
  'use strict';
  var V=window.PMVet,P=window.PMVetPlace;if(!V||!V.on)return;
  var MAX=10*1024*1024,TYPES={'application/pdf':1,'image/jpeg':1,'image/png':1,'image/webp':1};
  var dlg=null,step='start',D={},MINE=null,files={},lastFocus=null;
  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function q(s){return dlg.querySelector(s)}
  function sess(){return typeof getSession==='function'?getSession():null}
  function clinic(){return D.kind==='clinica'}
  function talca(){return D.commune==='Talca'}   // solo Talca se divide en sectores
  function zonesOn(){return talca()&&(!clinic()||D.home_visits)}
  var STEPS=['datos','titulo','ficha'],STEP_NAME={datos:'Tus datos',titulo:'Título',ficha:'Tu ficha'};

  function ensure(){
    if(dlg)return;
    dlg=document.createElement('div');dlg.className='vsDlg';dlg.hidden=true;
    dlg.innerHTML='<div class="vsBox" role="dialog" aria-modal="true" aria-labelledby="vsTitle"><div class="vsHead"><button type="button" class="vsBack" aria-label="Volver">‹</button><h2 id="vsTitle" tabindex="-1"></h2><button type="button" class="vsClose" aria-label="Cerrar">×</button></div><div class="vsBody"></div></div>';
    document.body.appendChild(dlg);
    q('.vsClose').addEventListener('click',close);
    q('.vsBack').addEventListener('click',back);
    dlg.addEventListener('keydown',function(e){
      if(e.key==='Escape'){e.stopPropagation();close();return}
      if(e.key!=='Tab')return;
      var f=[].filter.call(dlg.querySelectorAll('button,input,select,textarea'),function(x){return !x.disabled&&x.offsetParent!==null&&getComputedStyle(x).visibility!=='hidden'});
      if(!f.length)return;
      if(e.shiftKey&&document.activeElement===f[0]){e.preventDefault();f[f.length-1].focus()}
      else if(!e.shiftKey&&document.activeElement===f[f.length-1]){e.preventDefault();f[0].focus()}
    });
  }
  function close(){if(!dlg||dlg.hidden)return;keep();dlg.hidden=q('.vsBox').hidden=true;document.documentElement.classList.remove('vsLock');if(lastFocus&&lastFocus.focus)lastFocus.focus();if(window.pmVetRefresh)window.pmVetRefresh()}
  function back(){keep();var i=STEPS.indexOf(step);if(i>0)show(STEPS[i-1]);else close()}

  /* ---------- piezas del formulario ---------- */
  function field(k,label,opt){
    opt=opt||{};var id='vs_'+k,val=D[k]==null?'':D[k];
    var at=' id="'+id+'" data-k="'+k+'"'+(opt.req===false?'':' required')+(opt.max?' maxlength="'+opt.max+'"':'')+(opt.ph?' placeholder="'+esc(opt.ph)+'"':'')+' aria-describedby="'+id+'_e'+(opt.hint?' '+id+'_h':'')+'"';
    var c=opt.area?'<textarea rows="3"'+at+'>'+esc(val)+'</textarea>':
      opt.options?'<select'+at+'><option value="">Elige</option>'+opt.options.map(function(o){return '<option value="'+esc(o[0])+'"'+(String(val)===String(o[0])?' selected':'')+'>'+esc(o[1])+'</option>'}).join('')+'</select>':
      '<input type="'+(opt.type||'text')+'"'+at+(opt.mode?' inputmode="'+opt.mode+'"':'')+(opt.auto?' autocomplete="'+opt.auto+'"':'')+' value="'+esc(val)+'">';
    return '<div class="vsF"><label for="'+id+'">'+esc(label)+(opt.req===false?' <small>(opcional)</small>':'')+'</label>'+c+(opt.hint?'<small id="'+id+'_h">'+esc(opt.hint)+'</small>':'')+'<span class="vsErr" id="'+id+'_e"></span></div>';
  }
  function placeF(){
    function s(k,t,o){return '<div class="vsF"><label for="vs_'+k+'">'+t+'</label><select id="vs_'+k+'" data-k="'+k+'" required aria-describedby="vs_'+k+'_e">'+o+'</select><span class="vsErr" id="vs_'+k+'_e"></span></div>'}
    return '<div class="vsTwo">'+s('region','Región','<option value="">Elige la región</option>'+P.regionOpts(D.region))+s('commune',clinic()?'Comuna de la clínica':'Comuna donde atiendes',P.communeOpts(D.region,D.commune))+'</div>';
  }
  function fileF(k,label,hint,req){
    var id='vs_'+k,has=D[k];
    return '<div class="vsF"><label for="'+id+'">'+esc(label)+(req?'':' <small>(opcional)</small>')+'</label><input type="file" id="'+id+'" data-file="'+k+'" accept="application/pdf,image/jpeg,image/png,image/webp" aria-describedby="'+id+'_h '+id+'_e">'+
      '<small id="'+id+'_h">'+esc(hint)+' PDF o foto, hasta 10 MB.'+(has?' <b>Archivo elegido: '+esc(has)+'</b>':'')+'</small><span class="vsErr" id="'+id+'_e"></span></div>';
  }
  function pills(k,label,list,hint){
    var cur=D[k]||[];
    return '<fieldset class="vsF" id="vs_'+k+'"><legend>'+esc(label)+'</legend><div class="vsPills">'+list.map(function(o){return '<label class="vsPill"><input type="checkbox" data-list="'+k+'" value="'+esc(o)+'"'+(cur.indexOf(o)>=0?' checked':'')+'><span>'+esc(o)+'</span></label>'}).join('')+'</div>'+(hint?'<small>'+esc(hint)+'</small>':'')+'<span class="vsErr" id="vs_'+k+'_e"></span></fieldset>';
  }
  function check(k,label){return '<div><label class="vsChk"><input type="checkbox" id="vs_'+k+'" data-k="'+k+'"'+(D[k]?' checked':'')+'><span>'+label+'</span></label><span class="vsErr" id="vs_'+k+'_e"></span></div>'}
  function bar(){return '<ol class="vsBar" aria-label="Pasos">'+STEPS.map(function(s,i){return '<li class="'+(i<=STEPS.indexOf(step)?'on':'')+'"'+(s===step?' aria-current="step"':'')+'>'+(i+1)+'. '+STEP_NAME[s]+'</li>'}).join('')+'</ol>'}

  /* ---------- pantallas ---------- */
  function privacy(){
    return '<details class="vsPriv" open><summary>Para qué usamos tus datos y quién los ve</summary><ul><li><b>Para qué:</b> tu RUT, tus documentos y tu título se usan solo para comprobar quién eres y decidir tu inscripción. Tu teléfono y tu correo, para contactarte.</li><li><b>Quién los ve:</b> tú y los administradores de Paw Mart. Los archivos quedan en un espacio privado.</li><li><b>Qué se publica si te aprobamos:</b> el nombre de tu ficha, '+(clinic()?'la dirección y la comuna de la clínica':'la comuna y los sectores donde atiendes')+', qué atiendes, tus servicios y tu presentación.</li><li><b>Si te arrepientes:</b> al eliminar tu cuenta se borra tu inscripción. También puedes escribirnos a pawmartchile@gmail.com.</li></ul></details>';
  }
  function datosHtml(){
    return bar()+'<form class="vsForm" novalidate>'+privacy()+
      (clinic()?field('display_name','Nombre de la clínica',{max:80,hint:'Así la verán los clientes.'})+
        '<div class="vsTwo">'+field('legal_name','Razón social',{max:150})+field('rut','RUT de la clínica',{ph:'76.123.456-7',max:12})+'</div>'+
        placeF()+field('address','Dirección',{max:160,ph:'Calle y número, sin la comuna',auto:'street-address'})+
        check('home_visits','También hacemos visitas a domicilio')
       :'<div class="vsTwo">'+field('legal_name','Nombre completo',{max:120,hint:'Igual que en tu título.',auto:'name'})+field('rut','RUT',{ph:'12.345.678-5',max:12})+'</div>'+
        field('display_name','Nombre para mostrar en tu ficha',{max:80,ph:'Ej.: Dra. Camila Pérez'})+placeF())+
      '<div id="vsZones"'+(zonesOn()?'':' hidden')+'>'+pills('zones','¿En qué sectores de Talca haces visitas?',V.ZONES)+'</div>'+
      field('phone','Teléfono de contacto',{type:'tel',ph:'+56 9 1234 5678',max:20,auto:'tel',hint:'Lo usa Paw Mart para contactarte. No se publica.'})+
      btns('Siguiente','Cerrar')+'</form>';
  }
  function tituloHtml(){
    var y=new Date().getFullYear();
    return bar()+'<form class="vsForm" novalidate>'+
      (clinic()?'<div class="vsTwo">'+field('vet_name','Médico veterinario responsable',{max:120,hint:'Igual que en su título.'})+field('vet_rut','RUT del responsable',{ph:'12.345.678-5',max:12})+'</div>':'')+
      '<div class="vsTwo">'+field('university','Universidad que entregó el título',{max:120})+field('degree_year','Año de titulación',{mode:'numeric',max:4,ph:'Ej.: '+(y-10)})+'</div>'+
      field('proof_kind','¿Qué documento vas a subir?',{options:Object.keys(V.PROOF).map(function(k){return [k,V.PROOF[k]]}),hint:'Si estudiaste fuera de Chile, sube también aquí el reconocimiento del título.'})+
      fileF('proof_file','Documento del título','Debe verse completo, con su código de verificación si lo tiene.',true)+
      (clinic()?fileF('license_file','Patente municipal de la clínica','La vigente, emitida por la municipalidad.',true):'')+
      field('college_number','Número de colegiado en Colmevet',{req:false,max:12,hint:'La colegiatura es voluntaria. Si lo tienes, acelera la revisión.'})+
      '<p class="vsPriv">Tus documentos y tu RUT se usan solo para comprobar tu título y decidir tu inscripción. Los ven tú y los administradores de Paw Mart, y no se publican.</p>'+
      btns('Siguiente')+'</form>';
  }
  function fichaHtml(){
    return bar()+'<form class="vsForm" novalidate>'+
      pills('specs','¿Qué atiendes?',V.SPECS,'Marca solo lo que atiendes de verdad.')+
      '<div id="vsSpecDoc"'+(hasSpec()?'':' hidden')+'>'+fileF('specs_file','Respaldo de tus especialidades','Diploma, postítulo o certificación. Sin respaldo, Paw Mart te lo puede pedir antes de aprobar.',false)+'</div>'+
      field('services','Servicios que ofreces',{max:300,ph:'Ej.: Consulta general, vacunación, control sano',hint:'Sepáralos con comas.'})+
      field('bio','Presentación corta',{area:true,req:false,max:400,ph:'Cuéntales a los clientes cómo atiendes.'})+
      '<div><span class="vsLabel">Así se verá tu ficha</span><div class="vsPrev" id="vsPrev" aria-live="polite"></div></div>'+
      check('truth',clinic()?'Declaro que los datos son verdaderos y que el responsable tiene título de médico veterinario.':'Declaro que los datos son verdaderos y que tengo título de médico veterinario.')+
      check('consent','Autorizo a Paw Mart a revisar estos datos y documentos para decidir mi inscripción, y a publicar mi ficha si la aprueba.')+
      '<span class="vsErr" id="vsSend" role="alert"></span>'+
      btns(MINE?'Enviar de nuevo':'Enviar inscripción')+'</form>';
  }
  function hasSpec(){return (D.specs||[]).some(function(s){return s!=='Medicina general'})}
  function btns(t,bk){return '<div class="vsBtns"><button type="button" class="vsBtn sec" data-back>'+(bk||'Volver')+'</button><button type="submit" class="vsBtn">'+esc(t)+'</button></div>'}
  function preview(){
    var el=q('#vsPrev');if(!el)return;keep();
    var zone=clinic()?(D.address||'')+', '+P.label(D)+(D.home_visits&&(D.zones||[]).length?' · Visitas: '+D.zones.join(', '):''):'Atiende en: '+(talca()?(D.zones||[]).join(' · ')+', ':'')+P.label(D);
    el.innerHTML='<h4>'+esc(D.display_name)+'</h4><p>'+esc(zone)+'</p><p>'+esc((D.specs||[]).join(' · ')||'Marca qué atiendes')+'</p>'+(D.bio?'<p>'+esc(D.bio)+'</p>':'');
  }
  function stateHtml(){
    var m=MINE,s=m.status;
    var box=s==='approved'?'<div class="vsState"><b>Inscripción aprobada</b><p>Tu ficha ya aparece en «Servicios veterinarios».</p></div>':
      s==='needs_info'?'<div class="vsState warn"><b>Falta un dato</b><p>Paw Mart te pide: '+esc(m.notes)+'</p></div>':
      s==='rejected'?'<div class="vsState bad"><b>Inscripción no aprobada</b><p>Motivo: '+esc(m.notes)+'</p></div>':
      s==='suspended'?'<div class="vsState bad"><b>Ficha suspendida</b><p>Motivo: '+esc(m.notes)+'</p></div>':
      '<div class="vsState"><b>Recibimos tu inscripción</b><p>Paw Mart está revisando tu título y tus datos. Te avisaremos por correo. Mientras tanto, tu ficha no se ve en la tienda.</p></div>';
    return box+'<div><span class="vsLabel">Tu ficha</span><div class="vsPrev"><h4>'+esc(m.display_name)+'</h4><p>'+esc(m.kind==='clinica'?m.address+', '+P.label(m):'Atiende en: '+(m.commune==='Talca'?(m.zones||[]).join(' · ')+', ':'')+P.label(m))+'</p><p>'+esc((m.specs||[]).join(' · '))+'</p></div></div>'+
      '<div class="vsBtns">'+(s==='needs_info'||s==='submitted'?'<button type="button" class="vsBtn'+(s==='submitted'?' sec':'')+'" data-fix>'+(s==='needs_info'?'Corregir y enviar':'Cambiar mis datos')+'</button>':'')+'<button type="button" class="vsBtn'+(s==='needs_info'?' sec':'')+'" data-close>Listo</button></div>';
  }

  function show(s){
    step=s;
    var title=s==='state'?'Mi inscripción · '+V.KINDS[D.kind]:(clinic()?'Inscripción · Clínica':'Inscripción · Veterinario');
    q('#vsTitle').textContent=title;q('.vsBack').hidden=STEPS.indexOf(s)<1;
    var h={datos:datosHtml,titulo:tituloHtml,ficha:fichaHtml,state:stateHtml}[s]();
    var b=q('.vsBody');
    b.innerHTML=(V.demo?'<p class="vsDemo">Vista de prueba: nada de lo que escribas aquí se envía ni se publica.</p>':'')+h;b.scrollTop=0;
    b.querySelectorAll('[data-back]').forEach(function(x){x.addEventListener('click',back)});
    b.querySelectorAll('[data-close]').forEach(function(x){x.addEventListener('click',close)});
    var fx=b.querySelector('[data-fix]');if(fx)fx.addEventListener('click',startFix);
    var f=b.querySelector('form');if(f){
      f.addEventListener('submit',function(e){e.preventDefault();next()});
      f.addEventListener('change',function(e){
        var t=e.target;if(t.getAttribute('data-file'))pickFile(t);
        keep();
        if(t.id==='vs_region'){D.commune='';q('#vs_commune').innerHTML=P.communeOpts(D.region)}
        if(/^vs_(home_visits|region|commune)$/.test(t.id))q('#vsZones').hidden=!zonesOn();
        if(t.getAttribute('data-list')==='specs')q('#vsSpecDoc').hidden=!hasSpec();
        if(step==='ficha')preview();
        setErr(t.getAttribute('data-k')||t.getAttribute('data-list')||t.getAttribute('data-file'),'',true);
      });
      f.addEventListener('focusout',function(e){var k=e.target.getAttribute('data-k');if(k==='rut'||k==='vet_rut'){var n=V.normRut(e.target.value);if(n)e.target.value=V.fmtRut(n)}});
      if(step==='ficha'){f.addEventListener('input',function(){preview()});preview()}
    }
    q('#vsTitle').focus();
  }
  function startFix(){files={};D=JSON.parse(JSON.stringify(MINE));D.truth=D.consent=false;D.rut=V.fmtRut(D.rut);D.vet_rut=V.fmtRut(D.vet_rut);show('datos')}
  function keep(){
    if(!dlg)return;
    dlg.querySelectorAll('[data-k]').forEach(function(x){D[x.getAttribute('data-k')]=x.type==='checkbox'?x.checked:x.value.trim()});
    var lists={};
    dlg.querySelectorAll('[data-list]').forEach(function(x){var k=x.getAttribute('data-list');(lists[k]=lists[k]||[]);if(x.checked)lists[k].push(x.value)});
    Object.keys(lists).forEach(function(k){D[k]=lists[k]});
  }
  function pickFile(t){
    var k=t.getAttribute('data-file'),f=t.files[0];if(!f)return;
    var bad=!TYPES[f.type]?'Sube el documento en PDF, JPG, PNG o WEBP.':f.size>MAX?'El archivo pesa más de 10 MB.':'';
    if(bad){t.value='';setTimeout(function(){setErr(k,bad)},0);return}
    files[k]=f;D[k]=f.name;
  }
  function setErr(k,msg,soft){
    if(!k)return;var e=q('#vs_'+k+'_e'),i=q('#vs_'+k);
    if(e)e.textContent=msg||'';if(i){if(msg)i.setAttribute('aria-invalid','true');else i.removeAttribute('aria-invalid')}
  }
  function validate(){
    var E=[];function need(k,msg){if(!D[k]||(Array.isArray(D[k])&&!D[k].length))E.push([k,msg])}
    function rut(k){if(!V.normRut(D[k]))E.push([k,'Revisa el RUT: el dígito verificador no coincide.'])}
    if(step==='datos'){
      need('display_name',clinic()?'Escribe el nombre de la clínica.':'Escribe el nombre para tu ficha.');
      need('legal_name',clinic()?'Escribe la razón social.':'Escribe tu nombre completo.');rut('rut');
      if(clinic())need('address','Escribe la dirección.');
      need('region','Elige la región.');need('commune','Elige la comuna.');
      if(zonesOn())need('zones','Marca al menos un sector.');
      if(String(D.phone||'').replace(/\D/g,'').length<9)E.push(['phone','Escribe un teléfono de 9 dígitos.']);
    }else if(step==='titulo'){
      if(clinic()){need('vet_name','Escribe el nombre del responsable.');rut('vet_rut')}
      need('university','Escribe la universidad.');
      var y=+D.degree_year,now=new Date().getFullYear();if(!(y>=1950&&y<=now))E.push(['degree_year','Escribe un año entre 1950 y '+now+'.']);
      need('proof_kind','Elige qué documento vas a subir.');need('proof_file','Sube el documento del título.');
      if(clinic())need('license_file','Sube la patente municipal.');
    }else if(step==='ficha'){
      need('specs','Marca al menos una opción.');need('services','Escribe al menos un servicio.');
      need('truth','Marca esta declaración para enviar.');need('consent','Necesitamos tu autorización para revisar tus datos.');
    }
    dlg.querySelectorAll('.vsErr').forEach(function(x){x.textContent=''});dlg.querySelectorAll('[aria-invalid]').forEach(function(x){x.removeAttribute('aria-invalid')});
    E.forEach(function(x){setErr(x[0],x[1])});
    if(E.length){
      var order=[].slice.call(dlg.querySelectorAll('.vsErr')).filter(function(x){return x.textContent})[0];
      var k=order&&order.id.replace(/_e$/,''),el=k&&document.getElementById(k);
      if(el){var tg=el.tagName==='FIELDSET'?el.querySelector('input'):el;tg.focus();el.scrollIntoView({block:'center'})}
    }
    return !E.length;
  }
  async function next(){
    keep();if(!validate())return;
    var i=STEPS.indexOf(step);if(i<STEPS.length-1){show(STEPS[i+1]);return}
    var btn=q('button[type=submit]'),err=q('#vsSend');btn.disabled=true;err.textContent='';
    var out={};['kind','region','commune','display_name','legal_name','phone','zones','university','proof_kind','proof_file','college_number','specs','specs_file','services','bio'].forEach(function(k){out[k]=D[k]||(k==='zones'||k==='specs'?[]:'')});
    out.rut=V.normRut(D.rut);out.degree_year=+D.degree_year;
    out.vet_name=clinic()?D.vet_name:D.legal_name;out.vet_rut=clinic()?V.normRut(D.vet_rut):out.rut;
    out.address=clinic()?D.address:'';out.license_file=clinic()?D.license_file:'';out.home_visits=clinic()&&!!D.home_visits;
    if(!talca())out.zones=[D.commune];if(clinic()&&!D.home_visits)out.zones=[];if(!hasSpec())out.specs_file='';
    out.truth=!!D.truth;out.consent=!!D.consent;
    try{err.textContent='';btn.textContent='Enviando…';MINE=await V.submit(out,files);files={};show('state')}
    catch(e){err.textContent=(e&&e.message)||'No pudimos enviar tu inscripción. Inténtalo de nuevo.';btn.textContent=MINE?'Enviar de nuevo':'Enviar inscripción';btn.disabled=false}
  }

  async function open(kind,fix){
    if(!sess()){if(window.pmVetEnter)window.pmVetEnter('register');return}
    if(!V.KINDS[kind])return;
    ensure();lastFocus=document.activeElement;dlg.hidden=q('.vsBox').hidden=false;document.documentElement.classList.add('vsLock');
    q('.vsBody').innerHTML='<p>Cargando…</p>';
    if(D.kind!==kind){D={kind:kind};step='datos';files={}}
    try{await V.start(kind);MINE=await V.mine(kind)}
    catch(e){q('.vsBody').innerHTML='<p class="vsErr" role="alert">'+esc(e.message)+'</p><div class="vsBtns"><button type="button" class="vsBtn">Cerrar</button></div>';q('.vsBody button').addEventListener('click',close);return}
    if(MINE){if(fix===true)startFix();else show('state');return}
    if(!D.rut&&!D.phone)await prefill(kind);
    show(STEPS.indexOf(step)>=0?step:'datos');
  }
  /* Si la cuenta ya tiene la otra subdivisión, se copian los datos que se repiten (no los documentos). */
  async function prefill(kind){
    var o=null;try{o=await V.mine(kind==='clinica'?'veterinario':'clinica')}catch(e){}
    if(!o)return;D.phone=o.phone;D.university=o.university;D.degree_year=o.degree_year;D.college_number=o.college_number;
    if(kind==='clinica'){D.vet_name=o.vet_name;D.vet_rut=V.fmtRut(o.vet_rut)}else{D.legal_name=o.vet_name;D.rut=V.fmtRut(o.vet_rut)}
  }
  window.pmVetSignup=open;

  /* Invitación dentro del menú «Servicios veterinarios» (la crea js/vet-services.js) */
  function invite(){
    var box=document.querySelector('#pmServMenus .pmServMenu');if(!box)return false;
    if(box.querySelector('.vsInvite'))return true;
    var d=document.createElement('div');d.className='vsInvite';
    d.innerHTML='<span>¿Eres veterinario o tienes una clínica?</span><button type="button" class="vsBtn">Inscríbete aquí</button>';
    d.querySelector('button').addEventListener('click',function(){window.pmVetEnter('register')});box.appendChild(d);return true;
  }
  if(!invite()){var n=0,t=setInterval(function(){if(invite()||++n>100)clearInterval(t)},100)}
  function hash(){if(location.hash!=='#veterinarios')return;try{history.replaceState(null,'',location.pathname+location.search)}catch(e){}setTimeout(function(){window.pmVetEnter()},300)}
  window.addEventListener('hashchange',hash);hash();
})();
