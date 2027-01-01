/* Paw Mart · Veterinarios y clínicas: datos de la inscripción y la aprobación.
   Una sola puerta para la tienda (js/vet-signup.js, js/vet-services.js) y el panel
   (admin/vets-admin.js). Tiene dos modos:
   - PRUEBA: solo en 127.0.0.1 / localhost. Guarda en este navegador, con fichas de
     ejemplo rotuladas. Nunca se activa en pawmart.cl.
   - REAL: con LIVE=true llama a las funciones de Supabase. Hoy está apagado porque
     las tablas aún no existen: en pawmart.cl nada de esto se ve. */
(function(){
  'use strict';
  var LIVE=false;
  var DEMO=!LIVE&&/^(127\.0\.0\.1|localhost)$/.test(location.hostname)&&!/[?&]pmdemo=0/.test(location.search);
  var KEY='pmVetDemo3',mem=null;
  var KINDS={veterinario:'Veterinario',clinica:'Clínica'};   // las dos subdivisiones de «Clínicas y Veterinarios»
  var SPECS=['Medicina general','Medicina felina','Dermatología','Cardiología','Traumatología','Oftalmología','Odontología','Animales exóticos'];
  var ZONES=['Todo Talca','Talca centro','Talca norte','Talca sur','Talca oriente','Talca poniente'];
  var STATUS={submitted:'Por revisar',needs_info:'Falta un dato',approved:'Aprobado',rejected:'Rechazado',suspended:'Suspendido'};
  var PROOF={certificado_profesionales:'Certificado de Profesionales del Registro Civil',titulo_codigo:'Certificado de título con código de verificación',otro:'Otro documento de la universidad'};

  function client(){
    if(typeof SB!=='undefined'&&SB)return SB;
    return typeof sb!=='undefined'&&sb?sb:null;
  }
  function ago(h){return new Date(Date.now()-h*3600e3).toISOString()}
  function seed(){
    return {seq:3,owners:{},items:[
      {id:'ej1',demo:true,status:'submitted',submitted_at:ago(5),kind:'veterinario',display_name:'Veterinaria a domicilio · Ejemplo 4',legal_name:'Nombre de Ejemplo Uno',rut:'11111111-1',
       phone:'+56 9 0000 0001',email:'ejemplo1@ejemplo.invalid',zones:['Talca norte','Talca oriente'],specs:['Medicina general','Medicina felina'],services:'Consulta general, vacunación, control sano',bio:'Ficha de ejemplo para probar la revisión.',
       vet_name:'Nombre de Ejemplo Uno',vet_rut:'11111111-1',university:'Universidad de ejemplo',degree_year:2015,proof_kind:'certificado_profesionales',proof_file:'certificado-ejemplo.pdf',specs_file:'diploma-felina-ejemplo.pdf',college_number:''},
      {id:'ej2',demo:true,status:'submitted',submitted_at:ago(27),kind:'clinica',display_name:'Clínica veterinaria · Ejemplo C',legal_name:'Clínica de Ejemplo SpA',rut:'76000000-0',
       phone:'+56 9 0000 0002',email:'ejemplo2@ejemplo.invalid',address:'Dirección de ejemplo 123',zones:[],home_visits:true,specs:['Medicina general','Traumatología'],services:'Consulta general, cirugía, radiografías',bio:'Ficha de ejemplo para probar la revisión.',
       vet_name:'Nombre de Ejemplo Dos',vet_rut:'22222222-2',university:'Universidad de ejemplo',degree_year:2009,proof_kind:'titulo_codigo',proof_file:'titulo-ejemplo.pdf',license_file:'patente-ejemplo.pdf',specs_file:'',college_number:'0000'}
    ]};
  }
  function load(){
    if(mem)return mem;
    try{mem=JSON.parse(localStorage.getItem(KEY)||'null')}catch(e){}
    if(!mem||!Array.isArray(mem.items))mem=seed();
    return mem;
  }
  function save(){try{localStorage.setItem(KEY,JSON.stringify(mem))}catch(e){}}
  // Cuenta que entró (en la prueba, la cuenta simulada de js/vet-account.js)
  function uid(){var s=typeof getSession==='function'?getSession():null;return s&&s.id||'visita'}
  function find(id){return load().items.filter(function(x){return x.id===id})[0]||null}
  function copy(o){return o?JSON.parse(JSON.stringify(o)):null}
  async function rpc(name,args){
    var c=client();if(!c)throw new Error('No hay conexión con Paw Mart. Recarga la página.');
    var r=await c.rpc(name,args||{});if(r.error)throw r.error;return r.data;
  }

  /* ---------- validación (la misma para el formulario y la prueba; en real la repite la base) ---------- */
  function normRut(v){
    var s=String(v||'').toUpperCase().replace(/[^0-9K]/g,'');
    if(s.length<8||s.length>9)return null;
    var body=s.slice(0,-1),dv=s.slice(-1);if(!/^[0-9]+$/.test(body))return null;
    var sum=0,m=2;for(var i=body.length-1;i>=0;i--){sum+=Number(body[i])*m;m=m===7?2:m+1}
    var r=11-(sum%11),exp=r===11?'0':r===10?'K':String(r);
    return dv===exp?body.replace(/^0+/,'')+'-'+dv:null;
  }
  function fmtRut(n){if(!n||n.indexOf('-')<0)return n||'';var p=n.split('-');return p[0].replace(/\B(?=(\d{3})+(?!\d))/g,'.')+'-'+p[1]}

  window.PMVet={
    NAME:'Clínicas y Veterinarios',KINDS:KINDS,
    on:DEMO||LIVE,demo:DEMO,live:LIVE,SPECS:SPECS,ZONES:ZONES,STATUS:STATUS,PROOF:PROOF,normRut:normRut,fmtRut:fmtRut,
    /* Subdivisiones que tiene la cuenta que entró, en orden: [], ['veterinario'], ['clinica'] o ambas.
       Cada una lleva su propia ficha y su propia revisión. */
    kinds:async function(){
      if(LIVE){var s=typeof getSession==='function'?getSession():null;return (s&&s.profile&&s.profile.vet||[]).map(function(x){return x.kind})}
      var o=load().owners[uid()]||{};return Object.keys(KINDS).filter(function(k){return k in o});
    },
    start:async function(kind){
      if(!KINDS[kind])throw new Error('Elige Veterinario o Clínica.');
      if(LIVE){await rpc('start_my_vet_profile',{p_kind:kind});var s=typeof getSession==='function'?getSession():null;
        if(s&&s.profile){s.profile.vet=s.profile.vet||[];if(!s.profile.vet.some(function(x){return x.kind===kind}))s.profile.vet.push({kind:kind,status:'incomplete'})}return}
      var d=load(),o=d.owners[uid()]||(d.owners[uid()]={});if(!(kind in o)){o[kind]=null;save()}
    },
    /* Quita una subdivisión elegida por error; solo si todavía no hay inscripción. */
    drop:async function(kind){
      if(LIVE){await rpc('drop_my_vet_profile',{p_kind:kind});var s=typeof getSession==='function'?getSession():null;if(s&&s.profile)s.profile.vet=(s.profile.vet||[]).filter(function(x){return x.kind!==kind});return}
      var o=load().owners[uid()]||{};if(o[kind])throw new Error('Esa inscripción ya fue enviada.');delete o[kind];save();
    },
    mine:async function(kind){
      if(LIVE)return rpc('get_my_vet_application',{p_kind:kind});
      return copy(find((load().owners[uid()]||{})[kind]));
    },
    submit:async function(data){
      if(LIVE)return rpc('save_my_vet_application',{p_data:data});
      var d=load(),o=d.owners[uid()]||(d.owners[uid()]={}),cur=find(o[data.kind]);
      var dup=d.items.some(function(x){return x.rut===data.rut&&x.kind===data.kind&&(!cur||x.id!==cur.id)&&x.status!=='rejected'});
      if(dup)throw new Error('Ese RUT ya está inscrito. Si es tuyo, escríbenos desde el Centro de ayuda.');
      if(!cur){cur={id:'p'+(++d.seq),demo:true,email:(typeof getSession==='function'&&getSession()||{}).email||'tucuenta@ejemplo.invalid'};d.items.push(cur);o[data.kind]=cur.id}
      Object.keys(data).forEach(function(k){cur[k]=data[k]});
      cur.status='submitted';cur.submitted_at=new Date().toISOString();cur.notes='';
      save();return copy(cur);
    },
    /* Fichas públicas: solo aprobados y solo datos públicos (sin RUT, documentos ni correo) */
    approved:function(){
      if(!DEMO)return [];
      return load().items.filter(function(x){return x.status==='approved'}).map(function(x){
        return {id:x.id,type:x.kind==='clinica'?'clinica':'domicilio',home:!!x.home_visits,name:x.display_name,zone:x.kind==='clinica'?x.address+', Talca':x.zones.join(' · '),specs:x.specs,bio:x.bio,
          services:String(x.services||'Consulta general').split(',').map(function(s){return s.trim()}).filter(Boolean)};
      });
    },
    /* Panel de administración */
    adminList:async function(){
      if(LIVE)return rpc('admin_list_vet_applications');
      return copy(load().items);
    },
    adminReview:async function(id,decision,notes,method){
      if(LIVE)return rpc('admin_review_vet_application',{p_id:id,p_decision:decision,p_notes:notes||null,p_title_check:method||null});
      var x=find(id);if(!x)throw new Error('Inscripción no encontrada.');
      if(decision==='approved'&&!method)throw new Error('Marca cómo comprobaste el título antes de aprobar.');
      if(decision!=='approved'&&!String(notes||'').trim())throw new Error('Escribe el motivo: la persona lo verá.');
      x.status=decision;x.notes=decision==='approved'?'':notes;x.reviewed_at=new Date().toISOString();
      if(decision==='approved')x.title_check=method;
      save();return copy(x);
    },
    resetDemo:function(){mem=null;try{localStorage.removeItem(KEY)}catch(e){}}
  };
})();
