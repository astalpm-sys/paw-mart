/* Agenda de veterinarios y clínicas: lo que usa el cliente (02-01-2027, reglas de Ángelo).
   Elige con quién, dónde y a qué hora; la solicitud queda «Esperando confirmación». Si el
   veterinario atiende en una clínica confirman los dos; a domicilio, solo el veterinario.
   «Mis horas» muestra cada solicitud y permite aceptar otra hora o cancelar.
   El panel de veterinarios y clínicas está en js/vet-panel.js. Las reglas viven en la base.
   Publicada con el sí de Ángelo del 02-01-2027. READY=false la devuelve a «Próximamente». */
(function(){
  'use strict';
  var READY=true;
  var V=window.PMVet,P=window.PMVetPlace;if(!V)return;
  var ON=V.live&&(READY||/^(127\.0\.0\.1|localhost)$/.test(location.hostname));
  var TZ='America/Santiago',KEEP='pmHoraPedida';
  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function sess(){return typeof getSession==='function'?getSession():null}
  function part(d,o){o.timeZone=TZ;return new Intl.DateTimeFormat('es-CL',o).format(new Date(d))}
  function hour(d){return part(d,{hour:'2-digit',minute:'2-digit',hourCycle:'h23'})}
  function dayKey(d){return new Intl.DateTimeFormat('en-CA',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(d))}
  function dayShort(d){return part(d,{weekday:'short',day:'numeric',month:'short'}).replace(/[.,]/g,'')}
  function dayLong(d){return part(d,{weekday:'long',day:'numeric',month:'long'}).replace(',','')}
  function when(d){var t=dayLong(d)+', '+hour(d);return t.charAt(0).toUpperCase()+t.slice(1)}
  function plus(key,n){var d=new Date(key+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)}
  function byDay(list){var out=[],at={};list.forEach(function(x){var k=dayKey(x.s);if(!at[k]){at[k]={key:k,at:x.s,items:[]};out.push(at[k])}at[k].items.push(x)});return out}
  async function slots(o,from,days){return await V.rpc('list_vet_slots',{p_vet:o.vet_id||null,p_clinic:o.clinic_id||null,p_mode:o.mode,p_from:from||dayKey(Date.now()),p_days:days||14})||[]}
  /* Quién falta por confirmar, con las mismas palabras para las tres partes */
  function checks(a,me){
    function li(ok,t){return '<li class="'+(ok?'ok':'')+'"><span aria-hidden="true">'+(ok?'✓':'')+'</span>'+t+'</li>'}
    var h='';
    if(a.vet_id)h+=li(a.vet_ok,(me==='veterinario'?'Tú':'Veterinario')+(a.vet_ok?': confirmado':': falta confirmar'));
    if(a.clinic_id&&!(a.vet_id&&a.same_owner))h+=li(a.clinic_ok,(me==='clinica'?'Tu clínica':'Clínica')+(a.clinic_ok?': confirmada':': falta confirmar'));
    if(a.moved_by||!a.customer_ok)h+=li(a.customer_ok,(me==='cliente'?'Tú':'Cliente')+(a.customer_ok?': de acuerdo':': falta que acepte'));
    return '<ul class="vaChecks">'+h+'</ul>';
  }
  function who(a,by){return by==='veterinario'?a.vet_name:by==='clinica'?a.clinic_name:'El cliente'}

  /* ---------- ventana ---------- */
  var dlg=null,view='',last=null,B={},PROV=[],SL=null,MINE=[],MSG='',ERR='',busy=false,askNo='';
  function make(){
    if(dlg)return;
    dlg=document.createElement('div');dlg.className='vsDlg vaDlg';dlg.hidden=true;
    dlg.innerHTML='<div class="vsBox" role="dialog" aria-modal="true" aria-labelledby="vaTitle" hidden><div class="vsHead"><button type="button" data-a="back" aria-label="Volver" hidden>‹</button><h2 id="vaTitle" tabindex="-1"></h2><button type="button" data-a="close" aria-label="Cerrar">×</button></div><div class="vsBody"></div></div>';
    document.body.appendChild(dlg);
    dlg.addEventListener('click',function(e){if(e.target===dlg)return close();var b=e.target.closest('[data-a]');if(b)act(b.getAttribute('data-a'),b)});
    dlg.addEventListener('change',function(e){var f=e.target.getAttribute('data-f');if(!f)return;B[f]=e.target.value;if(f==='prov')pick({prov:e.target.value})});
    dlg.addEventListener('input',function(e){var f=e.target.getAttribute('data-f');if(f&&f!=='prov'){B[f]=e.target.value;if(e.target.hasAttribute('aria-invalid')){e.target.removeAttribute('aria-invalid');ERR='';var x=dlg.querySelector('.vsErr');if(x)x.remove()}}});
    document.addEventListener('keydown',function(e){if(e.key==='Escape'&&dlg&&!dlg.hidden)close()});
  }
  function open(v){make();last=document.activeElement;view=v;MSG=ERR='';dlg.hidden=dlg.firstChild.hidden=false;document.documentElement.classList.add('vsLock');paint();dlg.querySelector('h2').focus()}
  function close(){dlg.hidden=dlg.firstChild.hidden=true;document.documentElement.classList.remove('vsLock');if(last&&last.focus)last.focus()}
  function provider(id){return PROV.filter(function(p){return p.id===(id||B.prov)})[0]||null}
  function placeKey(x){return [x.mode,x.vet_id||'',x.clinic_id||''].join('|')}
  function place(){var p=provider();return p&&p.places.filter(function(x){return placeKey(x)===B.place})[0]||null}
  function placeName(p,x){
    if(x.mode==='domicilio')return ['En mi casa',p.homeZones===p.commune?p.commune:p.homeZones];
    if(p.type==='clinica')return x.vet_id?[x.name,(x.specs||[]).join(' · ')]:['Equipo de la clínica',p.specs.join(' · ')];
    return [x.name,x.address];
  }

  async function book(sel){
    sel=sel||{};B={prov:sel.prov||'',phone:(sess()&&sess().profile||{}).phone||''};PROV=[];SL=null;P.reset();open('book');
    try{var all=await V.approved();P.providers(all);PROV=all.filter(function(p){return p.places.length});var me=provider(sel.prov);if(me&&!P.here(me))P.set(me);if(sel.prov&&provider())pick(sel);else paint()}
    catch(e){ERR=e.message;PROV=null;paint()}
  }
  function pick(sel){
    var p=provider(sel.prov);B.prov=p?p.id:'';B.day=B.time='';SL=null;
    B.place=sel.place||(p&&p.places.length===1?placeKey(p.places[0]):'');
    if(p&&p.services.indexOf(B.service)<0)B.service=p.services[0];
    paint();if(B.place)loadSlots();
  }
  async function loadSlots(more){
    var x=place(),k=B.place,from=more&&SL?plus(SL.to,1):dayKey(Date.now());if(!x)return;
    if(!more)SL=null;
    try{var l=await slots(x,from,14);if(k!==B.place)return;SL={to:plus(from,13),list:(more&&SL?SL.list:[]).concat(l)};ERR=''}catch(e){ERR=e.message}
    paint();
  }
  function chips(items,a,cur){return '<div class="vaChips">'+items.map(function(i){return '<button type="button" class="vaChip" data-a="'+a+'" data-v="'+esc(i[0])+'" aria-pressed="'+(cur===i[0])+'"><b>'+esc(i[1])+'</b>'+(i[2]?'<small>'+esc(i[2])+'</small>':'')+'</button>'}).join('')+'</div>'}
  function field(t,h){return '<label class="vsF"><span>'+t+'</span>'+h+'</label>'}
  function opts(l,cur){return l.map(function(o){return '<option'+(o===cur?' selected':'')+'>'+esc(o)+'</option>'}).join('')}
  function input(f,ph,extra){return '<input data-f="'+f+'" value="'+esc(B[f]||'')+'" placeholder="'+ph+'" '+(extra||'')+'>'}

  function paintBook(){
    if(PROV===null)return '<button type="button" class="vsBtn sec" data-a="reload">Intentar de nuevo</button>';
    if(!PROV.length&&P.covers(P.get()))return '<div class="vsCard"><b>Todavía no hay horas publicadas.</b><p>Cuando un veterinario o clínica de '+esc(P.label(P.get()))+' marque sus horarios, podrás pedir tu hora aquí.</p></div>'+(window.pmVetEnter?'<p class="pmServJoin">¿Eres veterinario o tienes una clínica? <button type="button" data-a="join">Inscríbete aquí</button></p>':'');
    if(!P.covers(P.get()))return P.empty();
    var NEAR=PROV.filter(P.here),p=provider(),x=place(),h='';
    if(!NEAR.length)return '<div class="vsCard"><b>Todavía no hay horas publicadas en '+esc(P.get().commune)+'.</b><p>Cuando un veterinario o clínica de ahí marque sus horarios, podrás pedir tu hora aquí.</p></div>';
    h+=field('¿Con quién te quieres atender?','<select data-f="prov"><option value="">Elige un veterinario o clínica</option>'+[['domicilio','Veterinarios'],['clinica','Clínicas']].map(function(g){
      var l=NEAR.filter(function(q){return q.type===g[0]});return l.length?'<optgroup label="'+g[1]+'">'+l.map(function(q){return '<option value="'+q.id+'"'+(q.id===B.prov?' selected':'')+'>'+esc(q.name)+'</option>'}).join('')+'</optgroup>':''}).join('')+'</select>');
    if(!p)return h;
    h+='<div class="vsF"><span>'+(p.type==='clinica'?'¿Con quién, en '+esc(p.name)+'?':'¿Dónde?')+'</span>'+chips(p.places.map(function(q){var n=placeName(p,q);return [placeKey(q),n[0],n[1]]}),'place',B.place)+'</div>';
    if(!x)return h;
    h+=field('Motivo','<select data-f="service">'+opts(p.services,B.service)+'</select>');
    if(!SL)return h+'<p class="vpHint" role="status">'+(ERR?'':'Buscando horas libres…')+'</p>';
    var ds=byDay(SL.list),d=ds.filter(function(q){return q.key===B.day})[0];
    h+='<div class="vsF"><span>Día</span>'+(ds.length?chips(ds.map(function(q){return [q.key,dayShort(q.at)]}),'day',B.day):'<small>No quedan horas libres en estos días.</small>')+'<button type="button" class="vpLink" data-a="more">Ver más días</button></div>';
    if(d)h+='<div class="vsF"><span>Hora</span>'+chips(d.items.map(function(q){return [q.s,hour(q.s)]}),'time',B.time)+'</div>';
    if(!d||!B.time)return h;
    if(x.mode==='domicilio'){
      var z=p.homeZones.split(' · ');if(z.indexOf('Todo Talca')>=0)z=V.ZONES.slice(1);if(z.indexOf(B.sector)<0)B.sector=z[0];
      // Fuera de Talca no hay sectores: se atiende en toda la comuna
      var ad=field('Dirección en '+esc(p.commune),input('address','Calle y número','autocomplete="street-address" maxlength="200"'));
      h+=z.length===1&&z[0]===p.commune?ad:'<div class="vsTwo">'+field('Sector','<select data-f="sector">'+opts(z,B.sector)+'</select>')+ad+'</div>';
    }
    if(!B.species)B.species='Perro';
    h+='<div class="vsTwo">'+field('Nombre de tu mascota',input('pet','Ej.: Luna','maxlength="60"'))+field('Especie','<select data-f="species">'+opts(['Perro','Gato','Conejo','Ave','Roedor','Reptil','Otra'],B.species)+'</select>')+'</div>'+
      '<div class="vsTwo">'+field('Tu teléfono',input('phone','+56 9 …','type="tel" autocomplete="tel" maxlength="30"'))+field('¿Qué le pasa? (opcional)',input('notes','Ej.: se rasca mucho','maxlength="400"'))+'</div>';
    h+='<div class="vsCard vaSum"><b>'+esc(when(B.time))+'</b><p>'+esc(x.mode==='domicilio'?'En tu casa, en '+P.label(p):p.type==='clinica'?p.name+', '+p.zone:x.name+', '+x.address)+'</p><p>'+(x.vet_id&&x.clinic_id?'Esta hora la confirman los dos: el veterinario y la clínica. Te avisamos por correo cuando ambos digan que sí.':'La hora queda lista cuando '+(x.vet_id?'el veterinario':'la clínica')+' la confirme. Te avisamos por correo.')+'</p><p>Pagas directo a quien te atiende. '+(x.mode==='domicilio'?'Tu dirección y tu teléfono se muestran':'Tu teléfono se muestra')+' solo cuando la hora esté confirmada.</p></div>';
    return h+'<button type="button" class="vsBtn" data-a="send"'+(busy?' disabled':'')+'>'+(sess()?'Solicitar hora':'Entrar a mi cuenta y solicitar')+'</button>';
  }
  var BADGE={pending:['','Esperando confirmación'],moved:['warn','Te proponen otra hora'],confirmed:['ok','Hora confirmada'],declined:['bad','No pudieron atenderte'],cancelled:['bad','Cancelada'],expired:['bad','Nadie confirmó a tiempo']};
  function mineCard(a){
    var s=a.status==='pending'&&!a.customer_ok?'moved':a.status,b=BADGE[s],live=!a.past&&(a.status==='pending'||a.status==='confirmed'),t=s==='confirmed'&&a.past?'Atendida':b[1];
    var h='<article class="vaCard '+b[0]+'" data-id="'+a.id+'"><span class="vaBadge">'+t+'</span><h3>'+esc(when(a.starts_at))+'</h3><p>'+esc(a.vet_name||a.clinic_name)+' · '+esc(a.service)+' · '+esc(a.pet_name)+'</p><p>'+(a.mode==='domicilio'?'En tu casa: '+esc(a.address)+', '+esc(a.sector):esc(a.clinic_name)+', '+esc(a.clinic_address))+'</p>';
    if(a.status==='pending')h+=checks(a,'cliente');
    if(s==='moved')h+='<p>«'+esc(who(a,a.moved_by))+'» propone esta hora'+(a.reason?': '+esc(a.reason):'.')+'</p>';
    else if(s==='pending')h+='<p class="vpHint">Tienen hasta el '+esc(dayLong(a.answer_by)+', '+hour(a.answer_by))+' para responder.</p>';
    if(s==='confirmed'&&!a.past&&a.contact_phone)h+='<p>Teléfono para avisos: <b>'+esc(a.contact_phone)+'</b></p>';
    if((s==='declined'||s==='cancelled')&&a.closed_by!=='cliente')h+='<p>«'+esc(who(a,a.closed_by))+'» escribió: '+esc(a.reason||'sin motivo')+'</p>';
    if(s==='cancelled'&&a.closed_by==='cliente')h+='<p>La cancelaste tú.</p>';
    if(live)h+=askNo===a.id?'<div class="vsBtns"><button type="button" class="vsBtn sec" data-a="keep">No, dejarla</button><button type="button" class="vsBtn" data-a="cancel" data-v="'+a.id+'">Sí, cancelar la hora</button></div>':
      '<div class="vsBtns">'+(s==='moved'?'<button type="button" class="vsBtn sec" data-a="ask" data-v="'+a.id+'">No me sirve</button><button type="button" class="vsBtn" data-a="accept" data-v="'+a.id+'">Aceptar esta hora</button>':'<button type="button" class="vsBtn sec" data-a="ask" data-v="'+a.id+'">Cancelar</button>')+'</div>';
    return h+'</article>';
  }
  function paintMine(){
    if(!sess())return '<div class="vsCard"><p>Entra a tu cuenta para ver tus horas.</p></div><button type="button" class="vsBtn" data-a="login">Entrar</button>';
    if(MINE===null)return ERR?'<button type="button" class="vsBtn sec" data-a="reload">Intentar de nuevo</button>':'<p class="vpHint" role="status">Cargando tus horas…</p>';
    var a=MINE.filter(function(x){return !x.past&&(x.status==='pending'||x.status==='confirmed')}).reverse(),o=MINE.filter(function(x){return a.indexOf(x)<0});
    return (a.length?a.map(mineCard).join(''):'<div class="vsCard"><p>No tienes horas pendientes.</p></div>')+'<button type="button" class="vsBtn'+(a.length?' sec':'')+'" data-a="new">Pedir '+(a.length?'otra':'una')+' hora</button>'+(o.length?'<details class="vaOld"><summary>Anteriores ('+o.length+')</summary>'+o.map(mineCard).join('')+'</details>':'');
  }
  function paint(){
    dlg.querySelector('h2').textContent=view==='book'?'Agenda de horas':'Mis horas';
    var b=dlg.querySelector('.vsBody'),y=b.scrollTop,f=document.activeElement&&document.activeElement.getAttribute&&dlg.contains(document.activeElement)?[document.activeElement.getAttribute('data-a'),document.activeElement.getAttribute('data-v')]:null;
    b.innerHTML=(MSG?'<div class="vsState" role="status">'+MSG+'</div>':'')+(view==='book'?(sess()?'<button type="button" class="vpLink vaMineLink" data-a="mine">Ver mis horas</button>':'')+(PROV?P.bar():'')+paintBook():paintMine())+(ERR?'<p class="vsErr" role="alert">'+esc(ERR)+'</p>':'');
    b.scrollTop=y;if(f&&f[0]){var n=[].filter.call(b.querySelectorAll('[data-a="'+f[0]+'"]'),function(q){return q.getAttribute('data-v')===f[1]})[0];if(n)n.focus()}
  }
  async function mine(msg,id){
    MINE=null;open('mine');MSG=msg||'';paint();await reloadMine();
    if(!id||!window.PMNotices||!MINE)return;   // desde un aviso o un correo: muestra esa hora
    var c=dlg.querySelector('[data-id="'+id+'"]');if(c)PMNotices.light(c);else{ERR=PMNotices.OTHER;paint()}
  }
  async function reloadMine(){if(!sess())return;try{MINE=await V.rpc('list_my_vet_appointments')||[];ERR=''}catch(e){MINE=null;ERR=e.message}paint()}
  function need(f,t){var el=dlg.querySelector('[data-f="'+f+'"]');ERR=t;paint();el=dlg.querySelector('[data-f="'+f+'"]');if(el){el.setAttribute('aria-invalid','true');el.focus()}}
  async function send(){
    var x=place();ERR='';
    if(x.mode==='domicilio'&&String(B.address||'').trim().length<5)return need('address','Escribe la dirección de la visita.');
    if(!String(B.pet||'').trim())return need('pet','Escribe el nombre de tu mascota.');
    if(String(B.phone||'').trim().length<8)return need('phone','Escribe un teléfono para que puedan llamarte.');
    if(!sess()){try{sessionStorage.setItem(KEEP,JSON.stringify(B))}catch(e){}close();openAuth('buyer');return}
    busy=true;paint();
    try{
      await V.rpc('request_vet_appointment',{p_data:{vet_id:x.vet_id,clinic_id:x.clinic_id,mode:x.mode,starts_at:B.time,service:B.service,sector:B.sector,address:B.address,pet_name:B.pet,pet_species:B.species,phone:B.phone,notes:B.notes}});
      busy=false;mine('<b>Solicitud enviada</b>'+(x.vet_id&&x.clinic_id?'La hora quedó reservada mientras el veterinario y la clínica confirman.':'La hora quedó reservada mientras la confirman.'));
    }catch(e){busy=false;ERR=e.message;if(/hora/i.test(ERR)){var m=ERR;B.time='';await loadSlots();ERR=m}paint()}
  }
  async function answer(id,action){
    var a=MINE.filter(function(x){return x.id===id})[0];ERR=MSG='';
    try{await V.rpc('answer_vet_appointment',{p_id:id,p_as:'cliente',p_action:action,p_rev:a.rev});askNo='';
      MSG=action==='accept'?'<b>Aceptaste la nueva hora</b>Te avisamos por correo cuando esté confirmada por todos.':'<b>Hora cancelada</b>Le avisamos a quien te iba a atender.'}catch(e){ERR=e.message}
    var k=ERR;await reloadMine();if(k){ERR=k;paint()}
  }
  function act(k,b){
    var v=b.getAttribute('data-v');ERR='';
    if(k==='close')close();
    else if(k==='place'){B.place=v;B.day=B.time='';SL=null;paint();loadSlots()}
    else if(k==='day'){B.day=v;B.time='';paint()}
    else if(k==='time'){B.time=v;paint()}
    else if(k==='more'){b.disabled=true;loadSlots(true)}
    else if(k==='send')send();
    else if(k==='reload')view==='book'?book():mine();
    else if(k==='join'){close();window.pmVetEnter()}
    else if(k==='mine'){close();mine()}
    else if(k==='new'){close();book()}
    else if(k==='login'){try{sessionStorage.setItem(KEEP,'{"mine":1}')}catch(e){}close();openAuth('buyer')}
    else if(k==='ask'){askNo=v;paint()}
    else if(k==='keep'){askNo='';paint()}
    else if(k==='accept'||k==='cancel'){b.disabled=true;answer(v,k==='accept'?'accept':'decline')}
  }
  /* Al entrar a la cuenta se retoma la hora elegida */
  function resume(){
    var t=null;try{t=JSON.parse(sessionStorage.getItem(KEEP)||'null')}catch(e){}if(!t||!sess())return;try{sessionStorage.removeItem(KEEP)}catch(e){}
    if(t.mine){mine();return}
    book({prov:t.prov,place:t.place}).then(function(){Object.keys(t).forEach(function(k){if(t[k])B[k]=t[k]});if(!B.phone)B.phone=(sess().profile||{}).phone||'';paint()});
  }
  P.onChange(function(){if(!dlg||dlg.hidden||view!=='book')return;var p=provider();if(p&&!P.here(p)){B.prov=B.place=B.day=B.time='';SL=null}paint()});
  window.PMAgenda={on:ON,book:book,mine:mine,slots:slots,esc:esc,when:when,hour:hour,dayKey:dayKey,dayShort:dayShort,dayLong:dayLong,plus:plus,byDay:byDay,checks:checks,who:who};
  if(!ON)return;
  var baseHead=updateAccountHeader;updateAccountHeader=function(){var o=baseHead.apply(this,arguments);if(sess())setTimeout(resume,0);return o};
  /* «Mis horas» en el panel del comprador y desde los correos (pawmart.cl/#mis-horas) */
  function side(){
    document.querySelectorAll('#dashboard .side>button[onclick="showMyOrders()"],#pmBuyerNav>button[data-bgo=orders]').forEach(function(o){
      if(o.nextElementSibling&&o.nextElementSibling.hasAttribute('data-horas'))return;
      var b=document.createElement('button');b.type='button';b.setAttribute('data-horas','');b.textContent='Mis horas veterinarias';b.addEventListener('click',function(){mine()});o.insertAdjacentElement('afterend',b);
    });
  }
  side();var basePanel=openMyProfile;openMyProfile=function(){var o=basePanel.apply(this,arguments);side();setTimeout(side,400);return o};
  if(location.hash==='#mis-horas'){var n=0,w=setInterval(function(){if(sess()||++n>12){clearInterval(w);mine()}},250)}
})();
