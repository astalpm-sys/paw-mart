/* Paw Mart · Marca tu casa en el mapa (despacho a domicilio en Talca).
   Al comprar con despacho a domicilio, el comprador escribe su dirección y la confirma
   en un mapa: elige una sugerencia, toca el mapa, arrastra el punto o usa su ubicación.
   El punto (lat, lng) se envía con el pedido y sirve para armar la ruta de reparto.
   Servicios gratuitos y sin clave, solo desde el navegador del comprador:
   - Sugerencias mientras escribe: Photon (komoot), datos de OpenStreetMap.
   - Botón «Buscar en el mapa»: Nominatim de OpenStreetMap (una búsqueda por clic).
   - Mapa: teselas de OpenStreetMap (Leaflet 1.9.4 guardado en /vendor).
   Solo se envía el texto de la dirección; nunca nombre, RUT, teléfono ni correo.
   Si el mapa no carga, el pedido se puede registrar igual con la dirección escrita. */
(function(){
  'use strict';
  var CENTER=[-35.4264,-71.6554],BOX={w:-71.80,s:-35.55,e:-71.50,n:-35.33};
  var S={attached:false,map:null,marker:null,L:null,mapOk:false,failed:false,point:null,shown:true,timer:0,seq:0,input:null,base:'/vendor/leaflet-1.9.4/'};
  function $(id){return document.getElementById(id)}
  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function inBox(p){return p&&p.lat>=-35.70&&p.lat<=-35.20&&p.lng>=-71.95&&p.lng<=-71.35}
  function clean(t){t=String(t||'').replace(/\s*(,|\s)\s*(depto\.?|dpto\.?|departamento|depa|casa|block|torre|of\.?|oficina|piso|#)\s*.*$/i,'').replace(/\s+/g,' ').trim();
    // En OpenStreetMap las calles numeradas de Talca se llaman «Calle 4 Oriente», «Calle 1 Sur»…
    return t.replace(/^(\d{1,2})\s+(norte|sur|oriente|poniente)\b/i,'Calle $1 $2')}
  function msg(t,warn){var m=$('coGeoMsg');if(m){m.textContent=t||'';m.classList.toggle('pmGeoWarn',!!warn)}}

  function css(){
    if($('pmGeoCss'))return;
    var st=document.createElement('style');st.id='pmGeoCss';
    st.textContent='.pmGeo{border:1px solid #E2E8F0;border-radius:12px;padding:12px;margin:4px 0 12px;background:#F8FAFC}'+
      '.pmGeo b{display:block}.pmGeo small{display:block;color:#475569;margin:2px 0 8px}'+
      '.pmGeoMap{height:240px;border-radius:10px;overflow:hidden;background:#e9eef0;touch-action:pan-y}'+
      '.pmGeoBtns{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}.pmGeoBtns button{min-height:40px;padding:8px 12px;border-radius:9px;border:1px solid #CBD5E1;background:#fff;font-weight:700;cursor:pointer}'+
      '.pmGeoSug{border:1px solid #CBD5E1;border-radius:10px;background:#fff;margin-top:4px;overflow:hidden}.pmGeoSug button{display:block;width:100%;text-align:left;padding:10px 12px;border:0;border-bottom:1px solid #F1F5F9;background:#fff;font-size:15px;cursor:pointer}.pmGeoSug button:last-child{border-bottom:0}.pmGeoSug button:hover,.pmGeoSug button:focus{background:var(--pmGr-ecfdf5,#ECFDF5)}'+
      '.pmGeoSug small{display:block;color:#64748b;margin:0}'+
      '.pmGeoWarn{color:#B45309;font-weight:700}.pmGeoOk{color:var(--pmGr-0f766e,#0F766E);font-weight:700}'+
      '.pmGeoPin{background:none;border:0}.pmGeoPin span{display:block;width:26px;height:26px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:var(--pmGr-0f766e,#0F766E);border:3px solid #fff;box-shadow:0 1px 5px rgba(0,0,0,.45)}';
    document.head.appendChild(st);
  }
  function loadLeaflet(){
    if(window.L)return Promise.resolve(window.L);
    if(S.lprom)return S.lprom;
    S.lprom=new Promise(function(ok,bad){
      var c=document.createElement('link');c.rel='stylesheet';c.href=S.base+'leaflet.css';document.head.appendChild(c);
      var s=document.createElement('script');s.src=S.base+'leaflet.js';s.onload=function(){ok(window.L)};s.onerror=function(){S.lprom=null;bad(new Error('mapa'))};
      document.head.appendChild(s);
    });
    return S.lprom;
  }

  function setPoint(p,how,zoom){
    if(!inBox(p)){msg('Ese punto queda fuera de Talca. Por ahora despachamos solo en Talca.',true);return}
    S.point={lat:Number(p.lat.toFixed(6)),lng:Number(p.lng.toFixed(6))};
    if(S.map&&S.L){
      if(!S.marker){S.marker=S.L.marker([p.lat,p.lng],{draggable:true,icon:S.L.divIcon({className:'pmGeoPin',html:'<span></span>',iconSize:[26,26],iconAnchor:[13,26]}),title:'Tu casa'}).addTo(S.map);
        S.marker.on('dragend',function(){var q=S.marker.getLatLng();setPoint({lat:q.lat,lng:q.lng},'drag')})}
      else S.marker.setLatLng([p.lat,p.lng]);
      if(zoom)S.map.setView([p.lat,p.lng],17);
    }
    var m=$('coGeoMsg');
    if(m){m.classList.remove('pmGeoWarn');m.innerHTML='<span class="pmGeoOk">✓ Punto marcado.</span> '+(how==='drag'||how==='tap'?'Si no es tu casa, mueve el punto.':'Revisa que el punto quede sobre tu casa; si no, arrástralo o toca el lugar correcto.')}
  }

  /* Sugerencias mientras escribe (Photon). */
  function sugLabel(f){
    var p=f.properties||{},street=p.street||p.name||'',num=p.housenumber?' '+p.housenumber:'';
    var main=(p.street?street+num:(p.name||'')+num).trim()||p.name||'';
    var sub=[p.district||p.locality,p.city||p.county].filter(Boolean).join(', ');
    return {main:main,sub:sub,lat:f.geometry.coordinates[1],lng:f.geometry.coordinates[0],exact:!!p.housenumber};
  }
  async function suggest(){
    var box=$('coGeoSug'),t=clean(S.input&&S.input.value);
    if(!box)return;
    if(t.length<5){box.hidden=true;box.innerHTML='';return}
    var n=++S.seq;
    try{
      var u='https://photon.komoot.io/api/?limit=5&lat='+CENTER[0]+'&lon='+CENTER[1]+'&bbox='+[BOX.w,BOX.s,BOX.e,BOX.n].join(',')+'&q='+encodeURIComponent(t+', Talca');
      var r=await fetch(u);if(!r.ok)throw new Error(String(r.status));
      var d=await r.json();if(n!==S.seq)return;
      var list=(d.features||[]).map(sugLabel).filter(function(x){return x.main&&inBox(x)});
      if(!list.length){box.hidden=true;box.innerHTML='';return}
      box.innerHTML=list.map(function(x,i){return '<button type="button" data-geosug="'+i+'">'+esc(x.main)+(x.sub?'<small>'+esc(x.sub)+(x.exact?'':' · sin número exacto: ajusta el punto')+'</small>':'')+'</button>'}).join('');
      box.hidden=false;S.sugs=list;
    }catch(x){box.hidden=true}
  }
  async function find(){
    var t=clean(S.input&&S.input.value);
    if(t.length<4){msg('Escribe primero tu calle y número.',true);if(S.input)S.input.focus();return}
    msg('Buscando…');
    try{
      var u='https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=cl&accept-language=es&bounded=1&viewbox='+[BOX.w,BOX.n,BOX.e,BOX.s].join(',')+'&q='+encodeURIComponent(t+', Talca, Chile');
      var r=await fetch(u,{headers:{'Accept':'application/json'}});if(!r.ok)throw new Error(String(r.status));
      var d=await r.json();
      if(!d||!d.length){msg('No encontré esa dirección. Toca en el mapa el lugar de tu casa.',true);return}
      setPoint({lat:Number(d[0].lat),lng:Number(d[0].lon)},'search',true);
      if(d[0].addresstype!=='house')msg('Encontré tu calle, pero no el número: toca tu casa en el mapa o arrastra el punto hasta ella.',true);
    }catch(x){msg('La búsqueda no respondió. Toca en el mapa el lugar de tu casa.',true)}
  }
  function gps(){
    if(!navigator.geolocation){msg('Tu navegador no entrega la ubicación. Toca en el mapa el lugar de tu casa.',true);return}
    msg('Buscando tu ubicación…');
    navigator.geolocation.getCurrentPosition(function(pos){setPoint({lat:pos.coords.latitude,lng:pos.coords.longitude},'gps',true)},
      function(){msg('No se pudo leer tu ubicación. Toca en el mapa el lugar de tu casa.',true)},{enableHighAccuracy:true,timeout:15000});
  }

  async function initMap(){
    if(S.map||S.failed)return;
    try{S.L=await loadLeaflet()}catch(x){S.failed=true;var mb=$('coGeoMap');if(mb)mb.innerHTML='<p class="pmHint" style="padding:12px">No se pudo cargar el mapa. Puedes seguir: entregaremos con la dirección escrita.</p>';msg('');return}
    var box=$('coGeoMap');if(!box)return;
    S.map=S.L.map(box,{scrollWheelZoom:false}).setView(CENTER,14);
    S.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap'}).addTo(S.map);
    S.map.on('click',function(ev){setPoint({lat:ev.latlng.lat,lng:ev.latlng.lng},'tap')});
    S.mapOk=true;
    if(S.point)setPoint(S.point,'keep',true);
  }

  window.pmAddrMap={
    attach:function(input){
      if(!input||$('coGeo'))return;css();
      S.input=input;S.attached=true;S.point=null;S.map=null;S.marker=null;S.mapOk=false;S.failed=false;
      var lbl=input.closest('label');
      lbl.insertAdjacentHTML('beforeend','<div id="coGeoSug" class="pmGeoSug" role="listbox" hidden></div>');
      lbl.insertAdjacentHTML('afterend','<div id="coGeo" class="pmGeo"><b>📍 Marca tu casa en el mapa</b><small>Así llegamos directo. Elige una sugerencia al escribir tu dirección, toca el mapa o arrastra el punto hasta tu casa.</small>'+
        '<div id="coGeoMap" class="pmGeoMap" aria-label="Mapa para marcar tu casa"></div>'+
        '<div class="pmGeoBtns"><button type="button" id="coGeoFind">Buscar mi dirección en el mapa</button><button type="button" id="coGeoGps">Usar mi ubicación</button></div>'+
        '<p id="coGeoMsg" class="pmHint" aria-live="polite"></p><small>Mapa: © OpenStreetMap. Solo se usa la dirección para ubicarla.</small></div>');
      input.addEventListener('input',function(){clearTimeout(S.timer);S.timer=setTimeout(suggest,500)});
      input.addEventListener('blur',function(){setTimeout(function(){var b=$('coGeoSug');if(b&&!b.contains(document.activeElement))b.hidden=true},200)});
      $('coGeoSug').addEventListener('click',function(ev){var b=ev.target.closest('[data-geosug]');if(!b)return;var x=S.sugs[Number(b.dataset.geosug)];
        $('coGeoSug').hidden=true;setPoint(x,'suggest',true);if(!x.exact)msg('Esa sugerencia no trae el número exacto: arrastra el punto hasta tu casa.',true)});
      $('coGeoFind').addEventListener('click',find);$('coGeoGps').addEventListener('click',gps);
      initMap();
    },
    show:function(on){S.shown=!!on;var g=$('coGeo');if(g)g.style.display=on?'':'none';if(on&&S.map)setTimeout(function(){S.map.invalidateSize()},50)},
    attached:function(){return S.attached&&!!$('coGeo')},
    value:function(){return S.point?{lat:S.point.lat,lng:S.point.lng}:null},
    /* Pedimos el punto solo si el mapa cargó; si no, basta la dirección escrita. */
    required:function(){return S.attached&&S.shown&&S.mapOk&&!S.failed},
    focus:function(){var g=$('coGeo');if(g&&g.scrollIntoView)g.scrollIntoView({behavior:'smooth',block:'center'});msg('Marca tu casa en el mapa para continuar.',true)}
  };
})();
