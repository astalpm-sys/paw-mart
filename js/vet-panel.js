/* Agenda en el panel «Clínicas y Veterinarios» (02-01-2027): solicitudes, horarios por lugar,
   vínculo entre veterinario y clínica, y box de la clínica. Lo monta js/vet-account.js
   cuando la ficha está aprobada. Todo se revisa otra vez en la base. */
(function(){
  'use strict';
  var V=window.PMVet,P=window.PMAgenda;if(!V||!P||!P.on)return;
  var esc=P.esc,DAYS=['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'];
  var root=null,K='',A=null,ERR={},OPEN='',F={},SL=null,DAY='',LIST=null,seq=0;
  var TIMES=[];for(var i=14;i<=44;i++)TIMES.push(('0'+Math.floor(i/2)).slice(-2)+(i%2?':30':':00'));
  function clinic(){return K==='clinica'}
  function opt(v,t,cur,off){return '<option value="'+esc(v)+'"'+(String(v)===String(cur)?' selected':'')+(off?' disabled':'')+'>'+esc(t)+'</option>'}
  function err(k){return ERR[k]?'<p class="vsErr" role="alert">'+esc(ERR[k])+'</p>':''}
  function soonD(n){var k=P.dayKey(Date.now()),o=[];for(var j=0;j<n;j++)o.push(P.plus(k,j));return o}
  function noon(k){return k+'T15:00:00Z'}
  function live(a){return !a.past&&(a.status==='pending'||a.status==='confirmed')}
  function mineOk(a){return clinic()?a.clinic_ok:a.vet_ok}
  function hit(s,e,a,b){return new Date(s)<new Date(b)&&new Date(a)<new Date(e)}
  function boxBusy(n,a){
    return A.appointments.some(function(x){return x.id!==a.id&&live(x)&&x.box===n&&hit(x.starts_at,x.ends_at,a.starts_at,a.ends_at)})||
      A.blocks.some(function(k){return (k.box===null||k.box===n)&&hit(k.s,k.e,a.starts_at,a.ends_at)});
  }
  function boxes(){var o=[];for(var n=1;n<=(A.boxes||1);n++)o.push(n);return o}

  /* ---------- solicitudes ---------- */
  function reqCard(a){
    var ok=mineOk(a),todo=a.status==='pending'&&!ok,f=OPEN.split(':'),on=f[1]===a.id?f[0]:'',h;
    var T={pending:todo?['warn','Por responder']:['','Esperando a los demás'],confirmed:['ok',a.past?'Atendida':'Confirmada'],declined:['bad','Rechazada'],cancelled:['bad','Cancelada'],expired:['bad','Venció sin respuesta']}[a.status];
    h='<article class="vaCard '+T[0]+'" data-id="'+a.id+'"><span class="vaBadge">'+T[1]+'</span><h3>'+esc(P.when(a.starts_at))+' a '+P.hour(a.ends_at)+'</h3>'+
      '<p>'+(clinic()?(a.mode==='domicilio'?'Visita a domicilio'+(a.sector?', '+esc(a.sector):''):a.vet_name?'Con '+esc(a.vet_name):'Con el equipo de la clínica')+(a.box?' · Box '+a.box:''):(a.mode==='domicilio'?'A domicilio'+(a.sector?', '+esc(a.sector):''):'En '+esc(a.clinic_name)))+'</p>'+
      '<p>'+esc(a.service)+' · '+esc(a.pet_species||'Mascota')+(a.pet_name?', '+esc(a.pet_name):'')+(a.notes?' · «'+esc(a.notes)+'»':'')+'</p>';
    if(a.status==='confirmed')h+='<p>'+esc(a.customer_name||'Cliente')+(a.phone?' · <b>'+esc(a.phone)+'</b>':'')+(a.address?'<br>'+esc(a.address)+(a.sector?', '+esc(a.sector):''):'')+'</p>';
    if(a.status==='pending'){
      h+=P.checks(a,K);
      if(a.moved_by)h+='<p>'+(a.moved_by===K?'Propusiste esta hora':'«'+esc(P.who(a,a.moved_by))+'» propuso esta hora')+(a.reason?': '+esc(a.reason):'.')+'</p>';
      h+='<p class="vpHint">'+(todo?'Responde':'Se espera respuesta')+' hasta el '+esc(P.dayLong(a.answer_by)+', '+P.hour(a.answer_by))+'.</p>';
    }else if(a.reason&&a.closed_by)h+='<p>'+(a.closed_by===K?'Escribiste':'«'+esc(P.who(a,a.closed_by))+'» escribió')+': '+esc(a.reason)+'</p>';
    if(!live(a))return h+'</article>';
    if(on==='move'){
      h+='<div class="vaForm">';
      if(!SL)h+='<p class="vpHint" role="status">Buscando horas libres…</p>';
      else if(!SL.length)h+='<p>No quedan horas libres en los próximos 14 días. Agrega horarios o rechaza la solicitud.</p>';
      else{
        var ds=P.byDay(SL),d=ds.filter(function(x){return x.key===F.day})[0]||ds[0];
        h+='<div class="vsTwo"><label class="vsF"><span>Nuevo día</span><select data-f="day">'+ds.map(function(x){return opt(x.key,P.dayShort(x.at),d.key)}).join('')+'</select></label><label class="vsF"><span>Nueva hora</span><select data-f="time">'+d.items.map(function(x){return opt(x.s,P.hour(x.s),F.time)}).join('')+'</select></label></div>'+
          '<label class="vsF"><span>Mensaje (opcional)</span><input data-f="reason" maxlength="300" value="'+esc(F.reason||'')+'" placeholder="Ej.: a esa hora no hay box"></label>';
      }
      h+=err('req')+'<div class="vsBtns"><button type="button" class="vsBtn sec" data-p="shut">Volver</button>'+(SL&&SL.length?'<button type="button" class="vsBtn" data-p="move" data-v="'+a.id+'">Proponer esta hora</button>':'')+'</div></div>';
    }else if(on==='no'){
      h+='<div class="vaForm"><label class="vsF"><span>Motivo (lo verá el cliente)</span><input data-f="reason" maxlength="300" value="'+esc(F.reason||'')+'"></label>'+err('req')+'<div class="vsBtns"><button type="button" class="vsBtn sec" data-p="shut">Volver</button><button type="button" class="vsBtn" data-p="no" data-v="'+a.id+'">'+(a.status==='confirmed'?'Cancelar la hora':'Rechazar')+'</button></div></div>';
    }else{
      var pick='';
      if(todo&&clinic()&&a.mode==='clinica'){
        var fr=boxes().filter(function(n){return !boxBusy(n,a)}),cur=F['box'+a.id]||fr[0];
        pick=fr.length?'<label class="vaBoxPick"><span>Box</span><select data-f="box'+a.id+'">'+boxes().map(function(n){var b=boxBusy(n,a);return opt(n,'Box '+n+(b?' (ocupado)':' (libre)'),cur,b)}).join('')+'</select></label>':'<p class="vsErr">No queda un box libre a esa hora. Propón otra.</p>';
        if(!fr.length)todo=false;
      }
      h+=pick+(ERR.req&&ERR.id===a.id?err('req'):'')+'<div class="vsBtns"><button type="button" class="vaQuiet" data-p="openno" data-v="'+a.id+'">'+(a.status==='confirmed'?'Cancelar':'Rechazar')+'</button><button type="button" class="vsBtn sec" data-p="openmove" data-v="'+a.id+'">Proponer otra hora</button>'+(todo?'<button type="button" class="vsBtn" data-p="yes" data-v="'+a.id+'">Confirmar</button>':'')+'</div>';
    }
    return h+'</article>';
  }
  function requests(){
    var l=A.appointments,t=l.filter(function(a){return live(a)&&a.status==='pending'&&!mineOk(a)}),w=l.filter(function(a){return live(a)&&a.status==='pending'&&mineOk(a)}),c=l.filter(function(a){return live(a)&&a.status==='confirmed'}),o=l.filter(function(a){return !live(a)}).reverse();
    function g(n,x){return x.length?'<h3>'+n+' ('+x.length+')</h3>'+x.map(reqCard).join(''):''}
    return '<section class="vpCard" id="vpSolic"><h2>Solicitudes de hora'+(t.length?' <span class="vaCount">'+t.length+' por responder</span>':'')+'</h2>'+
      (t.length+w.length+c.length?'':'<p>Todavía no tienes solicitudes. Llegan cuando marcas tus horas y un cliente elige una.</p>')+
      g('Por responder',t)+g('Esperando a los demás',w)+g('Próximas confirmadas',c)+(o.length?'<details class="vaOld"><summary>Últimos 30 días ('+o.length+')</summary>'+o.map(reqCard).join('')+'</details>':'')+'</section>';
  }

  /* ---------- horarios por lugar ---------- */
  function places(){
    var o=[];
    if(clinic()){o.push({k:'clinica|',mode:'clinica',id:null,t:'Con el equipo de la clínica',d:'Estas horas las confirma solo la clínica.'});if(A.home)o.push({k:'domicilio|',mode:'domicilio',id:null,t:'Visitas a domicilio',d:'Las hace el equipo de la clínica.'})}
    else{o.push({k:'domicilio|',mode:'domicilio',id:null,t:'A domicilio',d:'Estas horas las confirmas solo tú.'});A.links.filter(function(l){return l.status==='active'}).forEach(function(l){o.push({k:'clinica|'+l.other_id,mode:'clinica',id:l.other_id,t:l.name,d:l.ok?l.address+' · Confirman tú y la clínica.':'Esta ficha no está visible en este momento.',off:!l.ok})})}
    return o;
  }
  function hoursOf(p){return A.hours.filter(function(h){return h.mode===p.mode&&(h.clinic_id||null)===p.id})}
  function names(d){return d.length===7?'Todos los días':d.map(function(n){return DAYS[n-1]}).join(', ')}
  function placeCard(p){
    var hs=hoursOf(p),g={},on=OPEN==='hours:'+p.k,min=hs[0]?hs[0].minutes:p.mode==='domicilio'?60:30;
    hs.forEach(function(h){var k=h.starts+'|'+h.ends;(g[k]=g[k]||[]).push(h.weekday)});
    return '<div class="vaPlace"><div class="vaPlaceHead"><div><b>'+esc(p.t)+'</b><small>'+esc(p.d)+'</small></div>'+(on||p.off?'':'<button type="button" class="vsBtn sec" data-p="openhours" data-v="'+p.k+'">Agregar horas</button>')+'</div>'+
      (hs.length?'<ul class="vaHours">'+Object.keys(g).sort().map(function(k){var q=k.split('|');return '<li><span><b>'+names(g[k])+'</b> de '+q[0]+' a '+q[1]+'</span><button type="button" class="vaQuiet" data-p="delhours" data-v="'+p.k+'" data-h="'+k+'">Quitar</button></li>'}).join('')+'</ul><p class="vpHint">Cada hora dura '+min+' minutos.</p>':'<p class="vpHint">Sin horas marcadas: los clientes todavía no pueden pedir hora aquí.</p>')+
      (on?'<div class="vaForm"><fieldset class="vsF"><legend>Días</legend><div class="vsPills">'+DAYS.map(function(d,n){return '<label class="vsPill"><input type="checkbox" data-day="'+(n+1)+'"'+((F.days||[]).indexOf(n+1)>=0?' checked':'')+'><span>'+d+'</span></label>'}).join('')+'</div></fieldset>'+
        '<div class="vaThree"><label class="vsF"><span>Desde</span><select data-f="from">'+TIMES.map(function(t){return opt(t,t,F.from||'10:00')}).join('')+'</select></label><label class="vsF"><span>Hasta</span><select data-f="to">'+TIMES.map(function(t){return opt(t,t,F.to||'13:00')}).join('')+'</select></label><label class="vsF"><span>Cada hora dura</span><select data-f="min">'+[15,20,30,45,60,90,120].map(function(n){return opt(n,n+' min',F.min||min)}).join('')+'</select></label></div>'+
        err('hours')+'<div class="vsBtns"><button type="button" class="vsBtn sec" data-p="shut">Listo</button><button type="button" class="vsBtn" data-p="addhours" data-v="'+p.k+'">Agregar</button></div></div>':(ERR.at===p.k?err('hours'):''))+'</div>';
  }
  function hoursSec(){return '<section class="vpCard" id="vpHoras"><h2>'+(clinic()?'Horarios de la clínica':'Mis horarios')+'</h2><p>'+(clinic()?'Marca cuándo atiende tu propio equipo. Los veterinarios que atienden aquí marcan sus horas en su panel.':'Marca tus horas en cada lugar. Si tomas una hora en uno, se cierra sola en los demás.')+'</p>'+places().map(placeCard).join('')+blocks()+'</section>'}
  function blocks(){
    var on=OPEN==='block';
    return '<div class="vaPlace"><div class="vaPlaceHead"><div><b>'+(clinic()?'Horas ocupadas o cerradas':'Días u horas en que no atiendes')+'</b><small>'+(clinic()?'Bloquea un box que usas por fuera, o toda la clínica.':'Vacaciones, feriados o una hora puntual. Vale para todos tus lugares.')+'</small></div>'+(on?'':'<button type="button" class="vsBtn sec" data-p="openblock">Bloquear</button>')+'</div>'+
      (A.blocks.length?'<ul class="vaHours">'+A.blocks.map(function(k){var all=P.hour(k.s)==='00:00'&&P.hour(k.e)==='00:00';return '<li><span><b>'+esc(P.dayShort(k.s))+'</b> '+(all?'todo el día':'de '+P.hour(k.s)+' a '+P.hour(k.e))+(clinic()?' · '+(k.box?'Box '+k.box:'Toda la clínica'):'')+'</span><button type="button" class="vaQuiet" data-p="delblock" data-v="'+k.id+'">Quitar</button></li>'}).join('')+'</ul>':'')+
      (on?'<div class="vaForm"><div class="vaThree"><label class="vsF"><span>Día</span><input type="date" data-f="bday" min="'+P.dayKey(Date.now())+'" value="'+esc(F.bday||'')+'"></label><label class="vsF"><span>Desde</span><select data-f="bfrom">'+opt('','Todo el día',F.bfrom||'')+TIMES.map(function(t){return opt(t,t,F.bfrom)}).join('')+'</select></label><label class="vsF"><span>Hasta</span><select data-f="bto"'+(F.bfrom?'':' disabled')+'>'+TIMES.map(function(t){return opt(t,t,F.bto||'13:00')}).join('')+'</select></label></div>'+
        (clinic()?'<label class="vsF"><span>Qué se bloquea</span><select data-f="bbox">'+opt('','Toda la clínica',F.bbox||'')+boxes().map(function(n){return opt(n,'Box '+n,F.bbox)}).join('')+'</select></label>':'')+err('block')+'<div class="vsBtns"><button type="button" class="vsBtn sec" data-p="shut">Volver</button><button type="button" class="vsBtn" data-p="addblock">Bloquear</button></div></div>':'')+'</div>';
  }

  /* ---------- vínculos ---------- */
  function linksSec(){
    var c=clinic(),on=OPEN==='link',h='<section class="vpCard" id="vpLinks"><h2>'+(c?'Veterinarios que atienden aquí':'Clínicas donde atiendes')+'</h2><p>'+(c?'Cuando un cliente pide hora con ellos en tu clínica, confirman los dos: el veterinario que puede y tú que hay box.':'Los dos tienen que aceptar. Después marcas tus horas en esa clínica y cada hora la confirman ambos.')+'</p>';
    if(A.links.length)h+='<ul class="vaHours">'+A.links.map(function(l){
      var t=l.status==='active'?(l.ok?'Activo':'Su ficha no está visible'):l.mine?'Esperando que acepte':'Te invitó';
      return '<li><span><b>'+esc(l.name)+'</b> · '+t+'</span><span class="vaLinkBtns">'+(l.status==='pending'&&!l.mine?'<button type="button" class="vsBtn" data-p="linkyes" data-v="'+l.other_id+'">Aceptar</button>':'')+'<button type="button" class="vaQuiet" data-p="linkend" data-v="'+l.other_id+'">'+(l.status==='active'?'Terminar':l.mine?'Anular':'Rechazar')+'</button></span></li>'}).join('')+'</ul>';
    if(on){
      var l=(LIST||[]).filter(function(p){return (p.type==='clinica')!==c&&p.id!==A.id&&!A.links.some(function(x){return x.other_id===p.id})});
      h+='<div class="vaForm">'+(LIST===null?'<p class="vpHint" role="status">Cargando…</p>':l.length?'<label class="vsF"><span>'+(c?'Veterinario':'Clínica')+'</span><select data-f="other">'+opt('','Elige',F.other||'')+l.map(function(p){return opt(p.id,p.name+(c?'':', '+p.zone),F.other)}).join('')+'</select></label>':'<p>No hay '+(c?'otros veterinarios aprobados':'otras clínicas aprobadas')+' en Paw Mart por ahora.</p>')+err('link')+'<div class="vsBtns"><button type="button" class="vsBtn sec" data-p="shut">Volver</button>'+(l.length?'<button type="button" class="vsBtn" data-p="linkask">Enviar invitación</button>':'')+'</div></div>';
    }else h+=err('link')+'<button type="button" class="vsBtn sec" data-p="openlink">'+(c?'Invitar a un veterinario':'Agregar una clínica')+'</button>';
    return h+'</section>';
  }

  /* ---------- box de la clínica ---------- */
  function boxSec(){
    if(!clinic())return '';
    var ds=soonD(7);if(ds.indexOf(DAY)<0)DAY=ds[0];
    var l=A.appointments.filter(function(a){return live(a)&&a.mode==='clinica'&&P.dayKey(a.starts_at)===DAY}),bl=A.blocks.filter(function(k){return P.dayKey(k.s)<=DAY&&P.dayKey(new Date(new Date(k.e)-1))>=DAY});
    function blk(b){var all=P.hour(b.s)==='00:00'&&P.hour(b.e)==='00:00';return '<li class="off"><b>'+(all?'Todo el día':P.hour(b.s)+' a '+P.hour(b.e))+'</b>Bloqueado</li>'}
    function item(a){return '<li class="'+(a.status==='confirmed'?'ok':'')+'"><b>'+P.hour(a.starts_at)+' a '+P.hour(a.ends_at)+'</b>'+esc(a.vet_name||'Equipo')+'<small>'+(a.status==='confirmed'?'Confirmada':'Por confirmar')+'</small></li>'}
    function col(t,x,k){return '<div class="vaBox"><h4>'+t+'</h4>'+(x.length+k.length?'<ul>'+k.map(function(b){return [b.s,blk(b)]}).concat(x.map(function(a){return [a.starts_at,item(a)]})).sort(function(m,n){return new Date(m[0])-new Date(n[0])}).map(function(m){return m[1]}).join('')+'</ul>':'<p>Libre todo el día</p>')+'</div>'}
    var un=l.filter(function(a){return !a.box});
    return '<section class="vpCard" id="vpBoxes"><h2>Box de la clínica</h2><div class="vaBoxTop"><label class="vaBoxPick"><span>¿Cuántos box tienes?</span><select data-f="boxes">'+Array.apply(null,Array(20)).map(function(_,n){return opt(n+1,n+1,A.boxes)}).join('')+'</select></label></div>'+err('boxes')+
      '<div class="vaChips" role="group" aria-label="Día">'+ds.map(function(k){return '<button type="button" class="vaChip" data-p="day" data-v="'+k+'" aria-pressed="'+(k===DAY)+'"><b>'+P.dayShort(noon(k))+'</b></button>'}).join('')+'</div><div class="vaBoxes">'+
      boxes().map(function(n){return col('Box '+n,l.filter(function(a){return a.box===n}),bl.filter(function(k){return k.box===null||k.box===n}))}).join('')+(un.length?col('Sin box todavía',un,[]):'')+'</div></section>';
  }

  /* ---------- pintar y actuar ---------- */
  function paint(){
    if(!root||!root.isConnected)return;
    root.innerHTML=requests()+boxSec()+hoursSec()+linksSec();
    var n=document.querySelector('.vpNav [data-go=vpSolic]'),t=A.appointments.filter(function(a){return live(a)&&a.status==='pending'&&!mineOk(a)}).length;if(n)n.innerHTML='Solicitudes'+(t?' <span class="vaCount">'+t+'</span>':'');
  }
  async function load(){
    var my=++seq;try{var a=await V.rpc('get_my_vet_agenda',{p_kind:K});if(my!==seq)return;A=a;paint()}
    catch(e){if(my===seq&&root)root.innerHTML='<section class="vpCard vpState bad"><h2>No pudimos cargar tu agenda</h2><p role="alert">'+esc(e.message)+'</p><button type="button" class="vsBtn" data-p="reload">Intentar de nuevo</button></section>'}
  }
  async function run(k,name,args,keep){
    ERR={};try{await V.rpc(name,args);if(!keep){OPEN='';F={}}}catch(e){ERR[k]=e.message}
    await load();return !ERR[k];
  }
  function appt(id){return A.appointments.filter(function(a){return a.id===id})[0]}
  async function reply(id,action,extra){
    var a=appt(id),args=Object.assign({p_id:id,p_as:K,p_action:action,p_rev:a.rev},extra||{}),open=OPEN;
    if(!await run('req','answer_vet_appointment',args)){ERR.id=id;OPEN=open;paint()}
  }
  function saveHours(p,list,min,keep){return run('hours','save_my_vet_hours',{p_kind:K,p_mode:p.mode,p_clinic:p.id,p_minutes:Number(min),p_hours:list},keep).then(function(ok){if(!ok){ERR.at=p.k;paint()}return ok})}
  function slim(h){return {weekday:h.weekday,starts:h.starts,ends:h.ends}}
  function onClick(e){
    var b=e.target.closest('[data-p]');if(!b||!root.contains(b))return;
    var k=b.getAttribute('data-p'),v=b.getAttribute('data-v'),p=places?places().filter(function(x){return x.k===v})[0]:null;
    if(k==='reload')return load();
    if(k==='shut'){OPEN='';ERR={};F={};return paint()}
    if(k==='day'){DAY=v;return paint()}
    if(k==='openno'){OPEN='no:'+v;ERR={};F={};paint();root.querySelector('[data-f=reason]').focus();return}
    if(k==='openmove'){OPEN='move:'+v;ERR={};F={};SL=null;paint();var a=appt(v);P.slots(a,null,14).then(function(l){if(OPEN!=='move:'+v)return;SL=l.filter(function(x){return new Date(x.s).getTime()!==new Date(a.starts_at).getTime()});paint()},function(x){SL=[];ERR.req=x.message;paint()});return}
    if(k==='openhours'){OPEN='hours:'+v;ERR={};F={days:[]};return paint()}
    if(k==='openblock'){OPEN='block';ERR={};F={};return paint()}
    if(k==='openlink'){OPEN='link';ERR={};F={};LIST=null;paint();V.approved().then(function(l){LIST=l;paint()},function(x){LIST=[];ERR.link=x.message;paint()});return}
    b.disabled=true;
    if(k==='yes'){var s=root.querySelector('[data-f="box'+v+'"]');return reply(v,'accept',s?{p_box:Number(s.value)}:null)}
    if(k==='no')return reply(v,'decline',{p_reason:F.reason||''});
    if(k==='move')return reply(v,'propose',{p_start:root.querySelector('[data-f=time]').value,p_reason:F.reason||''});
    if(k==='addhours'){
      var from=root.querySelector('[data-f=from]').value,to=root.querySelector('[data-f=to]').value,min=root.querySelector('[data-f=min]').value;
      if(!(F.days||[]).length){ERR={hours:'Marca al menos un día.'};return paint()}
      return saveHours(p,hoursOf(p).map(slim).concat(F.days.map(function(d){return {weekday:d,starts:from,ends:to}})),min,true).then(function(ok){if(ok){F.days=[];paint()}});
    }
    if(k==='delhours'){var q=b.getAttribute('data-h').split('|'),hs=hoursOf(p);return saveHours(p,hs.filter(function(h){return !(h.starts===q[0]&&h.ends===q[1])}).map(slim),hs[0].minutes,true)}
    if(k==='addblock'){if(!F.bday){ERR={block:'Elige el día.'};return paint()}return run('block','add_my_vet_block',{p_kind:K,p_day:F.bday,p_from:F.bfrom||null,p_to:F.bfrom?F.bto||'13:00':null,p_box:F.bbox?Number(F.bbox):null})}
    if(k==='delblock')return run('block','remove_my_vet_block',{p_id:v},true);
    if(k==='linkask'){if(!F.other){ERR={link:'Elige una opción de la lista.'};return paint()}return run('link','set_my_vet_link',{p_kind:K,p_other:F.other,p_action:'ask'})}
    if(k==='linkyes'||k==='linkend')return run('link','set_my_vet_link',{p_kind:K,p_other:v,p_action:k==='linkyes'?'accept':'end'},true);
  }
  function onChange(e){
    var f=e.target.getAttribute('data-f'),d=e.target.getAttribute('data-day');
    if(d){d=Number(d);F.days=(F.days||[]).filter(function(x){return x!==d});if(e.target.checked)F.days.push(d);return}
    if(!f)return;F[f]=e.target.value;
    if(f==='boxes')run('boxes','save_my_vet_boxes',{p_boxes:Number(e.target.value)});
    else if(f==='day'||f==='bfrom')paint();
  }
  window.PMAgendaPanel={mount:function(el,kind){
    if(K!==kind){OPEN='';ERR={};F={};A=null}root=el;K=kind;
    el.addEventListener('click',onClick);el.addEventListener('change',onChange);el.addEventListener('input',function(e){var f=e.target.getAttribute('data-f');if(f==='reason')F[f]=e.target.value});
    el.innerHTML='<section class="vpCard"><p class="vpHint" role="status">Cargando tu agenda…</p></section>';load();
  }};
})();
