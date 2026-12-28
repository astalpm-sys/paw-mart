/* Paw Mart admin: «Ruta de reparto» (grupo Compradores).
   Toma los pedidos con despacho a domicilio en Talca que Paw Mart tiene que llevar
   (pagados, en preparación o en reparto), los ubica en el mapa y arma el orden de
   entrega más corto desde el punto de partida (por defecto 4 Oriente 831, Talca;
   se puede cambiar por otra dirección o por la ubicación actual del teléfono).
   Servicios gratuitos y sin clave que usa (solo desde el navegador del administrador):
   - Ubicar direcciones sin punto: Nominatim de OpenStreetMap (una búsqueda por segundo).
     Solo se envía la calle y el número, nunca nombre, teléfono ni correo.
   - Tiempos de manejo y trazado: servidor público de OSRM (solo coordenadas).
     Si no responde, usa distancia en línea recta y lo avisa.
   - Mapa: teselas de OpenStreetMap.
   Solo lee pedidos con admin_list_orders; guarda un punto corregido con
   admin_set_order_location. Se carga después de route-core.js y antes de admin-layout.js. */
(function(){
  'use strict';
  var R=window.PMRoute;if(!R)return;
  var LS_START='pmRouteStart',DEFAULT_START='4 Oriente 831, Talca',SERVICE_MIN=6;
  var BOX={w:-71.80,s:-35.55,e:-71.50,n:-35.33};
  var WIN_LABEL={'12-16':'12 a 16 h','16-19':'16 a 19 h','19-21':'19 a 21 h','acordar':'Por acordar','16-20':'16 a 20 h','12-20':'12 a 20 h'};
  var STATUS_TODO=['paid','processing'],STATUS_ROUTE=['dispatched'];

  function e(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function hhmm(min){min=Math.round(min);var h=Math.floor(min/60)%24,m=min%60;return (h<10?'0':'')+h+':'+(m<10?'0':'')+m}
  function durTxt(s){var m=Math.round(s/60);if(m<60)return m+' min';return Math.floor(m/60)+' h'+(m%60?' '+(m%60)+' min':'')}
  function kmTxt(m){return (m/1000).toFixed(1).replace('.',',')+' km'}
  function sleep(ms){return new Promise(function(r){setTimeout(r,ms)})}
  function inBox(p){return p&&p.lat>=-35.70&&p.lat<=-35.20&&p.lng>=-71.95&&p.lng<=-71.35}
  /* Para buscar: sin depto, casa, block ni indicaciones. */
  function searchText(addr){
    var t=String(addr||'').replace(/\s*(,|\s)\s*(depto\.?|dpto\.?|departamento|depa|casa|block|torre|of\.?|oficina|piso|#)\s*.*$/i,'').replace(/\s+/g,' ').trim();
    // En OpenStreetMap las calles numeradas de Talca se llaman «Calle 4 Oriente», «Calle 1 Sur»…
    return t.replace(/^(\d{1,2})\s+(norte|sur|oriente|poniente)\b/i,'Calle $1 $2');
  }

  /* ---------- Servicios en vivo ---------- */
  var NOMI_LAST=0;
  var LIVE={
    loadOrders:async function(){
      var r=await SB.rpc('admin_list_orders',{p_status:null});
      if(r.error)throw r.error;return r.data||[];
    },
    saveLocation:async function(id,lat,lng){
      var r=await SB.rpc('admin_set_order_location',{p_order_id:id,p_lat:Number(lat.toFixed(6)),p_lng:Number(lng.toFixed(6))});
      if(r.error)throw r.error;return r.data;
    },
    geocode:async function(text){
      var wait=NOMI_LAST+1100-Date.now();if(wait>0)await sleep(wait);NOMI_LAST=Date.now();
      var u='https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=cl&accept-language=es&bounded=1&viewbox='+
        [BOX.w,BOX.n,BOX.e,BOX.s].join(',')+'&q='+encodeURIComponent(text);
      var res=await fetch(u,{headers:{'Accept':'application/json'}});if(!res.ok)throw new Error('Búsqueda no disponible ('+res.status+')');
      var d=await res.json();if(!d||!d.length)return null;
      var x=d[0];return {lat:Number(x.lat),lng:Number(x.lon),exact:x.addresstype==='house'||x.type==='house'||/^\d/.test(x.display_name||'')};
    },
    matrix:async function(pts){
      var coords=pts.map(function(p){return p.lng.toFixed(6)+','+p.lat.toFixed(6)}).join(';');
      var res=await fetch('https://router.project-osrm.org/table/v1/driving/'+coords+'?annotations=duration,distance');
      if(!res.ok)throw new Error('OSRM '+res.status);
      var d=await res.json();if(d.code!=='Ok'||!d.durations)throw new Error('OSRM sin tabla');
      return {durations:d.durations,distances:d.distances,source:'osrm'};
    },
    geometry:async function(pts){
      var coords=pts.map(function(p){return p.lng.toFixed(6)+','+p.lat.toFixed(6)}).join(';');
      var res=await fetch('https://router.project-osrm.org/route/v1/driving/'+coords+'?overview=full&geometries=geojson');
      if(!res.ok)throw new Error('OSRM '+res.status);
      var d=await res.json();if(d.code!=='Ok'||!d.routes||!d.routes[0])throw new Error('OSRM sin ruta');
      return d.routes[0].geometry.coordinates.map(function(c){return [c[1],c[0]]});
    },
    leaflet:function(){return loadLeaflet('/vendor/leaflet-1.9.4/')},
    tiles:function(L){return L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'})},
    friendly:function(x){return typeof friendly==='function'?friendly(x):(x&&x.message)||String(x)},
    store:window.localStorage
  };
  var LPROM=null;
  function loadLeaflet(base){
    if(window.L)return Promise.resolve(window.L);
    if(LPROM)return LPROM;
    LPROM=new Promise(function(ok,bad){
      var c=document.createElement('link');c.rel='stylesheet';c.href=base+'leaflet.css';document.head.appendChild(c);
      var s=document.createElement('script');s.src=base+'leaflet.js';s.onload=function(){ok(window.L)};s.onerror=function(){LPROM=null;bad(new Error('No cargó el mapa'))};
      document.head.appendChild(s);
    });
    return LPROM;
  }

  /* ---------- Pantalla (la misma en el panel y en la vista previa) ---------- */
  function mount(root,env){
    var S={orders:null,error:'',todo:true,route:true,win:'all',respect:true,ret:false,depart:'',
      sel:{},geo:{},start:null,result:null,busy:'',pick:null,msg:''};
    var map=null,L=null,layer=null,tilesOn=false;

    function store(k,v){try{if(v===undefined)return JSON.parse(env.store.getItem(k)||'null');env.store.setItem(k,JSON.stringify(v))}catch(x){return null}}
    S.start=store(LS_START)||{label:DEFAULT_START,lat:null,lng:null,kind:'default'};
    (function(){var d=new Date(),m=d.getHours()*60+d.getMinutes();m=Math.ceil(m/5)*5;S.depart=hhmm(Math.max(m,12*60))})();

    function isDelivery(o){return o.delivery_mode==='talca'&&o.delivery_method!=='retiro'}
    function wanted(o){
      if(!isDelivery(o))return false;
      var okSt=(S.todo&&STATUS_TODO.indexOf(o.status)>=0)||(S.route&&STATUS_ROUTE.indexOf(o.status)>=0);
      if(!okSt)return false;
      if(S.win==='all')return true;
      if(S.win==='acordar')return !o.delivery_window||o.delivery_window==='acordar';
      return o.delivery_window===S.win;
    }
    function point(o){
      var sd=o.shipping_data||{},g=S.geo[o.id];
      if(g&&g.lat!=null)return g;
      if(sd.lat!=null&&sd.lng!=null)return {lat:Number(sd.lat),lng:Number(sd.lng),src:sd.geo_source==='admin'?'admin':'comprador'};
      return g||null;
    }
    function srcTxt(p){
      if(!p)return '';
      return p.src==='comprador'?'Punto marcado por el comprador':p.src==='admin'?'Punto corregido por ti':
        p.src==='buscado'?(p.exact?'Ubicado por la dirección':'Ubicado por la calle, sin el número exacto: revisa el punto'):'';
    }

    async function loadOrders(){
      S.orders=null;S.error='';paint();
      try{S.orders=(await env.loadOrders()).filter(isDelivery);S.orders.forEach(function(o){if(S.sel[o.id]==null)S.sel[o.id]=true})}
      catch(x){S.orders=[];S.error=env.friendly(x)}
      paint();
    }

    /* --- Partida --- */
    async function locateStart(){
      if(S.start.lat!=null)return true;
      S.busy='Ubicando el punto de partida…';paintStatus();
      try{var g=await env.geocode(searchText(S.start.label)+', Talca, Chile');
        if(g&&inBox(g)){S.start.lat=g.lat;S.start.lng=g.lng;S.start.approx=!g.exact;if(S.start.kind!=='gps')store(LS_START,S.start);return true}}
      catch(x){}
      S.busy='';S.msg='No pude ubicar «'+S.start.label+'». Toca «Marcar en el mapa» y elige el punto de partida.';paint();return false;
    }

    /* --- Armar la ruta --- */
    async function build(){
      if(S.busy)return;
      var list=(S.orders||[]).filter(function(o){return wanted(o)&&S.sel[o.id]});
      S.msg='';S.result=null;
      if(!list.length){S.msg='Elige al menos un pedido para repartir.';paint();return}
      if(!(await locateStart()))return;
      // Ubicar los pedidos que no tienen punto (una búsqueda por segundo).
      var missing=list.filter(function(o){return !point(o)});
      for(var i=0;i<missing.length;i++){
        var o=missing[i],sd=o.shipping_data||{};
        S.busy='Ubicando direcciones '+(i+1)+' de '+missing.length+'…';paintStatus();
        var g=null;
        try{g=await env.geocode(searchText(sd.address)+', '+(sd.commune||'Talca')+', Chile')}catch(x){}
        S.geo[o.id]=g&&inBox(g)?{lat:g.lat,lng:g.lng,src:'buscado',exact:g.exact}:{lat:null,failed:true};
      }
      await plan(list);
    }
    async function plan(list){
      list=list||(S.orders||[]).filter(function(o){return wanted(o)&&S.sel[o.id]});
      var ok=list.filter(function(o){var p=point(o);return p&&p.lat!=null}),lost=list.filter(function(o){var p=point(o);return !p||p.lat==null});
      if(!ok.length){S.busy='';S.result={stops:[],lost:lost};paint();return}
      var pts=[{lat:S.start.lat,lng:S.start.lng}].concat(ok.map(function(o){var p=point(o);return {lat:p.lat,lng:p.lng,window:o.delivery_window}}));
      S.busy='Calculando el mejor orden…';paintStatus();
      var M;
      try{M=await env.matrix(pts);
        var sm=R.straightMatrix(pts);
        for(var a=0;a<pts.length;a++)for(var b=0;b<pts.length;b++)if(M.durations[a][b]==null){M.durations[a][b]=sm.durations[a][b];if(M.distances)M.distances[a][b]=sm.distances[a][b];M.partial=true}
        if(!M.distances)M.distances=sm.distances;
      }catch(x){M=R.straightMatrix(pts)}
      var order=R.planOrder(pts,M.durations,{respectWindows:S.respect,returnToStart:S.ret});
      var dm=/^(\d{1,2}):(\d{2})$/.exec(S.depart||''),dep=dm?Number(dm[1])*60+Number(dm[2]):12*60;
      var sch=R.schedule(order,M.durations,dep,SERVICE_MIN,S.ret);
      // Si llega antes del horario del comprador, la entrega queda para el inicio de su horario.
      var tt=dep,pv=0;sch.stops.forEach(function(st){var w=R.windowRange(pts[st.idx].window);tt+=M.durations[pv][st.idx]/60;st.drive=tt;
        if(w&&tt<w[0]){st.wait=w[0]-tt;tt=w[0]}st.arrive=tt;tt+=SERVICE_MIN;pv=st.idx});
      sch.end=tt+(S.ret&&order.length?M.durations[pv][0]/60:0);
      var dist=0,prev=0;order.forEach(function(i){dist+=M.distances[prev][i];prev=i});if(S.ret&&order.length)dist+=M.distances[prev][0];
      var stops=sch.stops.map(function(s){var o=ok[s.idx-1],p=point(o),w=R.windowRange(o.delivery_window);
        return {o:o,p:p,arrive:s.arrive,leg:s.legSeconds,late:!!(w&&s.arrive>w[1]),wait:s.wait||0}});
      var ordered=[pts[0]].concat(order.map(function(i){return pts[i]}));if(S.ret)ordered.push(pts[0]);
      var line=null;try{line=await env.geometry(ordered)}catch(x){}
      S.busy='';
      S.result={stops:stops,lost:lost,source:M.source,partial:!!M.partial,drive:sch.driveSeconds,dist:dist,end:sch.end,dep:dep,
        line:line||ordered.map(function(p){return [p.lat,p.lng]}),straightLine:!line,
        links:R.googleLinks(pts[0],stops.map(function(s){return s.p}),S.ret)};
      paint();
    }

    /* --- Pintar --- */
    function startTxt(){
      var s=S.start;
      return s.kind==='gps'?'Tu ubicación actual':s.kind==='map'?'Punto marcado en el mapa':e(s.label)+(s.lat==null?' <span class="pmRtMuted">(se ubica al armar la ruta)</span>':s.approx?' <span class="pmRtMuted">(ubicado por la calle; si no calza, márcalo en el mapa)</span>':'');
    }
    function orderRow(o){
      var sd=o.shipping_data||{},p=point(o),st=STATUS_ROUTE.indexOf(o.status)>=0?'En reparto':'Por despachar';
      return '<label class="pmRtOrd"><input type="checkbox" data-rtsel="'+e(o.id)+'"'+(S.sel[o.id]?' checked':'')+'>'+
        '<span><b>'+e(o.code)+'</b> · '+e(o.buyer_name||'Comprador')+' <span class="pmRtTag">'+e(WIN_LABEL[o.delivery_window]||'Sin horario')+'</span> <span class="pmRtTag soft">'+st+'</span>'+
        '<small>'+e(sd.address||'Sin dirección')+(sd.notes?' · '+e(sd.notes):'')+(p&&p.lat!=null?' · <span class="pmRtOk">'+(p.src==='buscado'?'ubicado':'con punto')+'</span>':'')+'</small></span></label>';
    }
    function stopRow(s,i){
      var o=s.o,sd=o.shipping_data||{},w=WIN_LABEL[o.delivery_window]||'Sin horario',phone=String(o.buyer_phone||'').replace(/[^\d+]/g,'');
      var warn=s.late?'<span class="pmRtWarn">Llega después de su horario ('+e(w)+')</span>':s.wait>=5?'<span class="pmRtWarn">Llegas a las '+hhmm(s.arrive-s.wait)+', antes de su horario: entregas a las '+hhmm(s.arrive)+' o llama para adelantar</span>':'';
      var check=s.p.src==='buscado'&&!s.p.exact;
      return '<li class="pmRtStop'+(S.pick&&S.pick.id===o.id?' picking':'')+'"><span class="pmRtNum w'+(R.WINDOW_ORDER[o.delivery_window]==null?'x':R.WINDOW_ORDER[o.delivery_window])+'">'+(i+1)+'</span><div>'+
        '<div><b>'+e(sd.address||'')+'</b>'+(sd.notes?' <span class="pmRtMuted">· '+e(sd.notes)+'</span>':'')+'</div>'+
        '<div>'+e(o.code)+' · '+e(o.buyer_name||'')+(phone?' · <a href="tel:'+e(phone)+'">'+e(o.buyer_phone)+'</a>':'')+'</div>'+
        '<div><span class="pmRtTag">'+e(w)+'</span> Entrega aprox. <b>'+hhmm(s.arrive)+'</b> · '+durTxt(s.leg)+' desde la parada anterior '+warn+'</div>'+
        '<div class="pmRtMuted'+(check?' pmRtWarn':'')+'">'+e(srcTxt(s.p))+'</div>'+
        '<div class="pmRtBtns"><a class="btnGhost" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&travelmode=driving&destination='+s.p.lat.toFixed(6)+','+s.p.lng.toFixed(6)+'">Google Maps</a>'+
        '<a class="btnGhost" target="_blank" rel="noopener" href="'+e(R.wazeLink(s.p))+'">Waze</a>'+
        '<button type="button" class="btnGhost" data-rtfix="'+e(o.id)+'">'+(check?'Ajustar punto':'Corregir punto')+'</button></div></div></li>';
    }
    function resultHtml(){
      var r=S.result;if(!r)return '';
      var lost=r.lost.length?'<div class="pmRtLost"><b>'+r.lost.length+' '+(r.lost.length===1?'pedido quedó':'pedidos quedaron')+' fuera de la ruta porque no pude ubicar la dirección.</b> Toca «Ubicar en el mapa» y luego el lugar en el mapa.'+
        r.lost.map(function(o){var sd=o.shipping_data||{};return '<div class="pmRtLostRow'+(S.pick&&S.pick.id===o.id?' picking':'')+'"><span><b>'+e(o.code)+'</b> · '+e(sd.address||'Sin dirección')+(sd.notes?' · '+e(sd.notes):'')+'</span><button type="button" class="btnGhost" data-rtfix="'+e(o.id)+'">Ubicar en el mapa</button></div>'}).join('')+'</div>':'';
      if(!r.stops.length)return lost;
      var links=r.links.map(function(l,k){return '<a class="btnOk" target="_blank" rel="noopener" href="'+e(l.url)+'">'+(r.links.length>1?'Google Maps · paradas '+l.from+' a '+Math.min(l.to,r.stops.length)+(l.to>r.stops.length?' y regreso':''):'Abrir la ruta en Google Maps')+'</a>'}).join('');
      var src=r.source==='osrm'?(r.partial?'Tiempos de manejo por calles (algunos tramos estimados en línea recta).':'Tiempos de manejo por calles, sin tráfico.'):'No respondió el servicio de rutas: tiempos estimados en línea recta a 25 km/h.';
      return '<section class="card pmRtRes"><h2>Orden de entrega</h2>'+
        '<div class="pmRtSum"><div><strong>'+r.stops.length+'</strong><span>'+(r.stops.length===1?'parada':'paradas')+'</span></div><div><strong>'+kmTxt(r.dist)+'</strong><span>recorrido</span></div><div><strong>'+durTxt(r.drive)+'</strong><span>manejando</span></div><div><strong>'+hhmm(r.end)+'</strong><span>'+(S.ret?'de vuelta en la partida':'termina la última entrega')+'</span></div></div>'+
        '<p class="pmRtMuted">'+src+' Sales a las '+hhmm(r.dep)+', se cuentan '+SERVICE_MIN+' minutos en cada entrega y, si llegas antes del horario de un comprador, la hora de entrega pasa al inicio de su horario.'+(S.respect?' Primero 12 a 16 h, luego 16 a 19 h y 19 a 21 h; los «por acordar» van donde menos alargan.':'')+'</p>'+
        '<div class="pmRtBtns pmRtMain">'+links+'</div>'+(r.links.length>1?'<p class="pmRtMuted">Google Maps abre hasta 10 paradas por enlace, por eso la ruta va en tramos: abre el siguiente al terminar el anterior.</p>':'')+
        lost+'<ol class="pmRtList"><li class="pmRtStop start"><span class="pmRtNum p">P</span><div><b>Partida</b> · '+startTxt()+'</div></li>'+r.stops.map(stopRow).join('')+
        (S.ret?'<li class="pmRtStop start"><span class="pmRtNum p">P</span><div><b>Regreso</b> a la partida</div></li>':'')+'</ol></section>';
    }
    function paint(){
      var list=S.orders||[],shown=list.filter(wanted),nSel=shown.filter(function(o){return S.sel[o.id]}).length;
      var orders=S.orders==null?'<div class="pmRtMuted">Cargando pedidos…</div>':S.error?'<div class="notice"><span>ⓘ</span><div>No pude cargar los pedidos: '+e(S.error)+'</div></div>':
        !shown.length?'<div class="pmRtEmpty">No hay pedidos con despacho a domicilio '+(S.win==='all'?'':'en ese horario ')+'por repartir. Los pedidos con retiro en el local no entran en la ruta.</div>':
        '<div class="pmRtOrds">'+shown.map(orderRow).join('')+'</div>';
      root.innerHTML='<div class="pmRt">'+
        '<section class="card"><h2>Punto de partida</h2><div class="pmRtStart">📍 <span id="pmRtStartTxt">'+startTxt()+'</span></div>'+
        '<div class="pmRtRow"><input id="pmRtStartIn" maxlength="200" placeholder="Otra dirección de partida en Talca" aria-label="Otra dirección de partida"><button type="button" class="btnGhost" data-rt="startSearch">Usar esta dirección</button></div>'+
        '<div class="pmRtBtns"><button type="button" class="btnGhost" data-rt="gps">Usar mi ubicación actual</button><button type="button" class="btnGhost" data-rt="startPick">Marcar en el mapa</button>'+
        (S.start.kind!=='default'||S.start.label!==DEFAULT_START?'<button type="button" class="btnGhost" data-rt="startReset">Volver a '+e(DEFAULT_START)+'</button>':'')+'</div>'+
        (S.start.approx&&S.start.lat!=null?'<div class="pmRtLost">El mapa de Talca no tiene el número de la dirección de partida, así que la «P» quedó solo en la calle. Toca «Marcar en el mapa» y elige el lugar exacto: queda guardado en este equipo.</div>':'')+
        '<label class="pmRtChk"><input type="checkbox" id="pmRtRet"'+(S.ret?' checked':'')+'> Volver al punto de partida al terminar</label></section>'+
        '<section class="card"><h2>Pedidos para repartir</h2>'+
        '<div class="pmRtFilters"><label class="pmRtChk"><input type="checkbox" id="pmRtTodo"'+(S.todo?' checked':'')+'> Pagados por despachar</label><label class="pmRtChk"><input type="checkbox" id="pmRtRoute"'+(S.route?' checked':'')+'> En reparto</label>'+
        '<label>Horario <select id="pmRtWin">'+[['all','Todos'],['12-16','12 a 16 h'],['16-19','16 a 19 h'],['19-21','19 a 21 h'],['acordar','Por acordar']].map(function(w){return '<option value="'+w[0]+'"'+(S.win===w[0]?' selected':'')+'>'+w[1]+'</option>'}).join('')+'</select></label>'+
        '<label>Salida <input type="time" id="pmRtDep" value="'+e(S.depart)+'"></label></div>'+
        '<label class="pmRtChk"><input type="checkbox" id="pmRtResp"'+(S.respect?' checked':'')+'> Respetar los horarios que eligieron los compradores</label>'+
        orders+'<div class="pmRtBtns pmRtMain"><button type="button" class="btnOk" data-rt="build"'+(nSel?'':' disabled')+'>Armar ruta'+(nSel?' con '+nSel+' '+(nSel===1?'pedido':'pedidos'):'')+'</button><button type="button" class="btnGhost" data-rt="reload">Actualizar pedidos</button></div>'+
        '<div class="pmRtStatus" aria-live="polite">'+e(S.busy||'')+(S.msg?'<span class="pmRtWarn">'+e(S.msg)+'</span>':'')+'</div></section>'+
        '<section class="card pmRtMapCard"><div id="pmRtPick" class="pmRtPick"'+(S.pick?'':' hidden')+'>'+(S.pick?e(S.pick.text)+' <button type="button" class="btnGhost" data-rt="cancelPick">Cancelar</button>':'')+'</div><div id="pmRtMap" class="pmRtMap"></div>'+
        '<p class="pmRtMuted pmRtCredit">Mapa y direcciones: OpenStreetMap. Tiempos de manejo: OSRM. Solo se envían la calle, el número y las coordenadas.</p></section>'+
        resultHtml()+'</div>';
      drawMap();
    }
    function paintStatus(){var b=root.querySelector('.pmRtStatus');if(b)b.textContent=S.busy||'';var btn=root.querySelector('[data-rt="build"]');if(btn)btn.disabled=!!S.busy}

    /* --- Mapa --- */
    function icon(txt,cls){return L.divIcon({className:'pmRtPin '+cls,html:'<span>'+txt+'</span>',iconSize:[30,30],iconAnchor:[15,15]})}
    async function drawMap(){
      var box=root.querySelector('#pmRtMap');if(!box)return;
      try{L=await env.leaflet()}catch(x){box.innerHTML='<div class="pmRtEmpty">No se pudo cargar el mapa. La lista y los enlaces a Google Maps funcionan igual.</div>';return}
      if(map){map.remove();map=null}
      if(!root.contains(box))return;
      map=L.map(box,{scrollWheelZoom:false,tap:true}).setView([-35.4264,-71.6554],13);
      env.tiles(L).addTo(map);
      layer=L.layerGroup().addTo(map);
      var bounds=[];
      if(S.start.lat!=null){L.marker([S.start.lat,S.start.lng],{icon:icon('P','start'),title:'Partida'}).addTo(layer);bounds.push([S.start.lat,S.start.lng])}
      var r=S.result;
      if(r&&r.stops.length){
        L.polyline(r.line,{color:'#0F766E',weight:5,opacity:.8,dashArray:r.straightLine?'8 8':null}).addTo(layer);
        r.stops.forEach(function(s,i){var w=R.WINDOW_ORDER[s.o.delivery_window];
          L.marker([s.p.lat,s.p.lng],{icon:icon(i+1,'w'+(w==null?'x':w)+(s.late?' late':'')),title:s.o.code}).addTo(layer)
            .bindPopup('<b>'+(i+1)+'. '+e((s.o.shipping_data||{}).address||'')+'</b><br>'+e(s.o.code)+' · entrega aprox. '+hhmm(s.arrive));
          bounds.push([s.p.lat,s.p.lng])});
      }else{
        (S.orders||[]).filter(function(o){return wanted(o)&&S.sel[o.id]}).forEach(function(o){var p=point(o);if(p&&p.lat!=null){L.marker([p.lat,p.lng],{icon:icon('•','wx')}).addTo(layer);bounds.push([p.lat,p.lng])}});
      }
      if(bounds.length>1)map.fitBounds(bounds,{padding:[30,30]});else if(bounds.length===1)map.setView(bounds[0],15);
      map.on('click',onMapClick);
    }
    async function onMapClick(ev){
      if(!S.pick)return;
      var p={lat:ev.latlng.lat,lng:ev.latlng.lng},pick=S.pick;
      if(!inBox(p)){S.msg='Ese punto queda fuera de Talca.';paint();return}
      S.pick=null;
      if(pick.type==='start'){S.start={label:'Punto marcado en el mapa',lat:p.lat,lng:p.lng,kind:'map'};store(LS_START,S.start);S.msg='';
        if(S.result)return plan();return paint()}
      S.geo[pick.id]={lat:p.lat,lng:p.lng,src:'admin'};S.busy='Guardando el punto…';paint();
      try{await env.saveLocation(pick.id,p.lat,p.lng);S.msg=''}
      catch(x){S.msg='El punto se usa en esta ruta, pero no se guardó: '+env.friendly(x)}
      S.busy='';
      if(S.result)await plan();else paint();
    }
    function startPick(type,id){
      var o=id&&(S.orders||[]).filter(function(x){return x.id===id})[0];
      S.pick={type:type,id:id,text:type==='start'?'Toca en el mapa el punto de partida.':'Toca en el mapa dónde queda '+((o&&(o.shipping_data||{}).address)||'la entrega')+' ('+(o?o.code:'')+').'};
      paint();var c=root.querySelector('.pmRtMapCard');if(c&&c.scrollIntoView)c.scrollIntoView({behavior:'smooth',block:'start'});
    }

    /* --- Eventos --- */
    root.addEventListener('click',async function(ev){
      var b=ev.target.closest('[data-rt],[data-rtfix]');if(!b)return;
      if(b.dataset.rtfix){startPick('order',b.dataset.rtfix);return}
      var a=b.dataset.rt;
      if(a==='build')return build();
      if(a==='reload'){S.result=null;return loadOrders()}
      if(a==='cancelPick'){S.pick=null;return paint()}
      if(a==='startPick')return startPick('start');
      if(a==='startReset'){S.start={label:DEFAULT_START,lat:null,lng:null,kind:'default'};store(LS_START,S.start);S.result=null;return paint()}
      if(a==='startSearch'){
        var t=(root.querySelector('#pmRtStartIn').value||'').trim();if(!t){S.msg='Escribe la dirección de partida.';return paint()}
        S.start={label:t,lat:null,lng:null,kind:'address'};S.msg='';
        if(await locateStart()){S.busy='';if(S.result)return plan();paint()}return;
      }
      if(a==='gps'){
        if(!navigator.geolocation){S.msg='Este navegador no entrega la ubicación.';return paint()}
        S.busy='Buscando tu ubicación…';paintStatus();
        navigator.geolocation.getCurrentPosition(function(pos){
          S.busy='';var p={lat:pos.coords.latitude,lng:pos.coords.longitude};
          if(!inBox(p)){S.msg='Tu ubicación actual queda fuera de Talca; sigo con el punto anterior.';return paint()}
          S.start={label:'Tu ubicación actual',lat:p.lat,lng:p.lng,kind:'gps'};S.msg='';
          if(S.result)plan();else paint();
        },function(){S.busy='';S.msg='No se pudo leer tu ubicación. Revisa el permiso de ubicación del navegador.';paint()},{enableHighAccuracy:true,timeout:15000});
      }
    });
    root.addEventListener('change',function(ev){
      var t=ev.target;
      if(t.dataset.rtsel){S.sel[t.dataset.rtsel]=t.checked;S.result=null;return paint()}
      if(t.id==='pmRtTodo'){S.todo=t.checked;S.result=null;return paint()}
      if(t.id==='pmRtRoute'){S.route=t.checked;S.result=null;return paint()}
      if(t.id==='pmRtWin'){S.win=t.value;S.result=null;return paint()}
      if(t.id==='pmRtResp'){S.respect=t.checked;if(S.result)return plan();return}
      if(t.id==='pmRtRet'){S.ret=t.checked;if(S.result)return plan();return}
      if(t.id==='pmRtDep'){S.depart=t.value;if(S.result)return plan()}
    });
    loadOrders();
    return {reload:loadOrders};
  }
  window.PMRouteUI={mount:mount,searchText:searchText,loadLeaflet:loadLeaflet};

  /* ---------- Pestaña del panel ---------- */
  if(typeof render!=='function'||typeof titles==='undefined')return;
  titles.route='Ruta de reparto';
  descriptions.route='Ordena las entregas a domicilio en Talca desde el punto de partida y ábrelas en Google Maps o Waze.';
  var anchor=document.querySelector('.navBtn[data-page="orders"]');
  if(anchor&&!document.querySelector('.navBtn[data-page="route"]')){
    var nb=document.createElement('button');nb.className='navBtn';nb.dataset.page='route';
    nb.innerHTML='<span class="ico">⇢</span><span class="navText">Ruta de reparto</span>';
    anchor.insertAdjacentElement('afterend',nb);
    nb.addEventListener('click',function(){render('route')});
  }
  var baseRender=render;
  render=function(key){
    if(key!=='route')return baseRender(key);
    CURRENT='route';document.getElementById('crumbName').textContent=titles.route;
    var c=document.getElementById('pageContent');
    c.innerHTML=pageHead('route')+'<div id="pmRtRoot"></div>';
    document.querySelectorAll('.navBtn[data-page]').forEach(function(x){x.classList.toggle('active',x.dataset.page==='route')});
    if(SB&&ADMIN)mount(document.getElementById('pmRtRoot'),LIVE);
  };
})();
