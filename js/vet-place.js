/* Región y comuna en «Servicios veterinarios» (02-01-2027, pedido de Ángelo: que alguien de Viña
   entienda que por ahora solo hay colegas de Talca).
   Una barra «Estás viendo: Talca, Región del Maule · Cambiar» en las listas y en la agenda. Al
   cambiar se elige región y comuna; las que tienen colegas aprobados van primero. Si en la comuna
   elegida no hay, se dice y se ofrece ver las que sí. No se pide la ubicación del teléfono: la
   comuna la elige la persona y queda guardada solo en su navegador. */
(function(){
  'use strict';
  var V=window.PMVet;if(!V)return;
  var HOME={region:'Maule',commune:'Talca'},KEY='pmVetPlace';
  // Las 346 comunas de Chile, de norte a sur (mismos nombres de región que usa el despacho)
  var C={
    'Arica y Parinacota':'Arica|Camarones|General Lagos|Putre',
    'Tarapacá':'Alto Hospicio|Camiña|Colchane|Huara|Iquique|Pica|Pozo Almonte',
    'Antofagasta':'Antofagasta|Calama|María Elena|Mejillones|Ollagüe|San Pedro de Atacama|Sierra Gorda|Taltal|Tocopilla',
    'Atacama':'Alto del Carmen|Caldera|Chañaral|Copiapó|Diego de Almagro|Freirina|Huasco|Tierra Amarilla|Vallenar',
    'Coquimbo':'Andacollo|Canela|Combarbalá|Coquimbo|Illapel|La Higuera|La Serena|Los Vilos|Monte Patria|Ovalle|Paihuano|Punitaqui|Río Hurtado|Salamanca|Vicuña',
    'Valparaíso':'Algarrobo|Cabildo|Calera|Calle Larga|Cartagena|Casablanca|Catemu|Concón|El Quisco|El Tabo|Hijuelas|Isla de Pascua|Juan Fernández|La Cruz|La Ligua|Limache|Llaillay|Los Andes|Nogales|Olmué|Panquehue|Papudo|Petorca|Puchuncaví|Putaendo|Quillota|Quilpué|Quintero|Rinconada|San Antonio|San Esteban|San Felipe|Santa María|Santo Domingo|Valparaíso|Villa Alemana|Viña del Mar|Zapallar',
    'Metropolitana':'Alhué|Buin|Calera de Tango|Cerrillos|Cerro Navia|Colina|Conchalí|Curacaví|El Bosque|El Monte|Estación Central|Huechuraba|Independencia|Isla de Maipo|La Cisterna|La Florida|La Granja|La Pintana|La Reina|Lampa|Las Condes|Lo Barnechea|Lo Espejo|Lo Prado|Macul|Maipú|María Pinto|Melipilla|Ñuñoa|Padre Hurtado|Paine|Pedro Aguirre Cerda|Peñaflor|Peñalolén|Pirque|Providencia|Pudahuel|Puente Alto|Quilicura|Quinta Normal|Recoleta|Renca|San Bernardo|San Joaquín|San José de Maipo|San Miguel|San Pedro|San Ramón|Santiago|Talagante|Tiltil|Vitacura',
    "O'Higgins":'Chépica|Chimbarongo|Codegua|Coinco|Coltauco|Doñihue|Graneros|La Estrella|Las Cabras|Litueche|Lolol|Machalí|Malloa|Marchigüe|Nancagua|Navidad|Olivar|Palmilla|Paredones|Peralillo|Peumo|Pichidegua|Pichilemu|Placilla|Pumanque|Quinta de Tilcoco|Rancagua|Rengo|Requínoa|San Fernando|San Francisco de Mostazal|San Vicente|Santa Cruz',
    'Maule':'Cauquenes|Chanco|Colbún|Constitución|Curepto|Curicó|Empedrado|Hualañé|Licantén|Linares|Longaví|Maule|Molina|Parral|Pelarco|Pelluhue|Pencahue|Rauco|Retiro|Río Claro|Romeral|Sagrada Familia|San Clemente|San Javier|San Rafael|Talca|Teno|Vichuquén|Villa Alegre|Yerbas Buenas',
    'Ñuble':'Bulnes|Chillán|Chillán Viejo|Cobquecura|Coelemu|Coihueco|El Carmen|Ninhue|Ñiquén|Pemuco|Pinto|Portezuelo|Quillón|Quirihue|Ránquil|San Carlos|San Fabián|San Ignacio|San Nicolás|Treguaco|Yungay',
    'Biobío':'Alto Biobío|Antuco|Arauco|Cabrero|Cañete|Chiguayante|Concepción|Contulmo|Coronel|Curanilahue|Florida|Hualpén|Hualqui|Laja|Lebu|Los Álamos|Los Ángeles|Lota|Mulchén|Nacimiento|Negrete|Penco|Quilaco|Quilleco|San Pedro de la Paz|San Rosendo|Santa Bárbara|Santa Juana|Talcahuano|Tirúa|Tomé|Tucapel|Yumbel',
    'La Araucanía':'Angol|Carahue|Cholchol|Collipulli|Cunco|Curacautín|Curarrehue|Ercilla|Freire|Galvarino|Gorbea|Lautaro|Loncoche|Lonquimay|Los Sauces|Lumaco|Melipeuco|Nueva Imperial|Padre Las Casas|Perquenco|Pitrufquén|Pucón|Purén|Renaico|Saavedra|Temuco|Teodoro Schmidt|Toltén|Traiguén|Victoria|Vilcún|Villarrica',
    'Los Ríos':'Corral|Futrono|La Unión|Lago Ranco|Lanco|Los Lagos|Máfil|Mariquina|Paillaco|Panguipulli|Río Bueno|Valdivia',
    'Los Lagos':'Ancud|Calbuco|Castro|Chaitén|Chonchi|Cochamó|Curaco de Vélez|Dalcahue|Fresia|Frutillar|Futaleufú|Hualaihué|Llanquihue|Los Muermos|Maullín|Osorno|Palena|Puerto Montt|Puerto Octay|Puerto Varas|Puqueldón|Purranque|Puyehue|Queilén|Quellón|Quemchi|Quinchao|Río Negro|San Juan de la Costa|San Pablo',
    'Aysén':'Aysén|Chile Chico|Cisnes|Cochrane|Coyhaique|Guaitecas|Lago Verde|O’Higgins|Río Ibáñez|Tortel',
    'Magallanes':'Antártica|Cabo de Hornos|Laguna Blanca|Natales|Porvenir|Primavera|Punta Arenas|Río Verde|San Gregorio|Timaukel|Torres del Paine'
  };
  var LIST={};Object.keys(C).forEach(function(r){LIST[r]=C[r].split('|')});
  var PIN='<svg class="pmPin" viewBox="0 0 20 24" width="15" height="18" aria-hidden="true" focusable="false"><path d="M10 1C5 1 1.5 4.7 1.5 9.4 1.5 15.6 10 23 10 23s8.5-7.4 8.5-13.6C18.5 4.7 15 1 10 1z" fill="#e58a4e"/><circle cx="10" cy="9.3" r="3.4" fill="#fff"/></svg>';
  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function regionName(r){return r==='Metropolitana'?'Región Metropolitana':'Región '+(r==='Maule'||r==='Biobío'?'del ':'de ')+r}
  function label(p){return p.commune+', '+regionName(p.region)}
  function valid(p){return !!(p&&LIST[p.region]&&LIST[p.region].indexOf(p.commune)>=0)}
  function same(a,b){return a.region===b.region&&a.commune===b.commune}

  var PROV=[],subs=[],edit=false,tmp='',chosen=null;
  try{chosen=JSON.parse(localStorage.getItem(KEY)||'null')}catch(e){}if(!valid(chosen))chosen=null;
  /* Comunas con colegas aprobados: [{region,commune,n}] , la de más colegas primero */
  function covered(){
    var at={},out=[];PROV.forEach(function(p){(p.cover||[]).forEach(function(c){var k=c.region+'|'+c.commune;if(!at[k]){at[k]={region:c.region,commune:c.commune,n:0};out.push(at[k])}at[k].n++})});
    return out.sort(function(a,b){return b.n-a.n||a.commune.localeCompare(b.commune,'es')});
  }
  function areas(){var c=covered();return c.length?c:[HOME]}
  function get(){return chosen||areas()[0]}
  function here(p){var g=get();return (p.cover||[]).some(function(c){return same(c,g)})}
  function covers(g){return areas().some(function(c){return same(c,g)})}
  function names(l){return l.length<2?l.join(''):l.slice(0,-1).join(', ')+' y '+l[l.length-1]}
  function where(){var a=areas();return a.length===1?label(a[0]):names(a.slice(0,3).map(function(c){return c.commune}))+(a.length>3?' y otras comunas':'')}
  function set(p){chosen={region:p.region,commune:p.commune};edit=false;try{localStorage.setItem(KEY,JSON.stringify(chosen))}catch(e){}changed()}
  function changed(){subs.forEach(function(f){f()})}

  function group(t,l){return l.length?'<optgroup label="'+t+'">'+l.join('')+'</optgroup>':''}
  function opt(v,t,on){return '<option value="'+esc(v)+'"'+(on?' selected':'')+'>'+esc(t)+'</option>'}
  function regionOpts(cur,first){
    var on=areas().map(function(c){return c.region}),R=Object.keys(LIST);
    if(!first)return R.map(function(r){return opt(r,regionName(r),r===cur)}).join('');
    return group('Con atención hoy',R.filter(function(r){return on.indexOf(r)>=0}).map(function(r){return opt(r,regionName(r),r===cur)}))+group('Todavía sin atención',R.filter(function(r){return on.indexOf(r)<0}).map(function(r){return opt(r,regionName(r),r===cur)}));
  }
  function communeOpts(region,cur,first){
    var l=LIST[region]||[],head='<option value="">Elige la comuna</option>';
    if(!first)return head+l.map(function(c){return opt(c,c,c===cur)}).join('');
    var on=areas().filter(function(c){return c.region===region}).map(function(c){return c.commune});
    return head+(on.length?group('Con atención hoy',on.map(function(c){return opt(c,c,c===cur)}))+group('Todavía sin atención',l.filter(function(c){return on.indexOf(c)<0}).map(function(c){return opt(c,c,c===cur)})):l.map(function(c){return opt(c,c,c===cur)}).join(''));
  }
  function bar(){
    var g=get();
    if(!edit)return '<div class="pmPlace">'+PIN+'<span>Estás viendo: <b>'+esc(label(g))+'</b></span><button type="button" data-place="edit">Cambiar</button></div>';
    return '<div class="pmPlace pmPlaceEdit"><label><span>Región</span><select data-place="region">'+regionOpts(tmp||g.region,true)+'</select></label><label><span>Comuna</span><select data-place="commune">'+communeOpts(tmp||g.region,tmp&&tmp!==g.region?'':g.commune,true)+'</select></label><button type="button" data-place="cancel">Cancelar</button></div>';
  }
  /* Comuna sin colegas: se dice con claridad y se ofrece la que sí tiene */
  function empty(){
    var g=get(),a=areas(),j=window.pmVetEnter?'<p class="pmServJoin">¿Atiendes en '+esc(g.commune)+'? <button type="button" data-place="join">Inscríbete aquí</button></p>':'';
    return '<div class="pmServSoon"><b>Todavía no llegamos a '+esc(g.commune)+'</b><p>Por ahora los veterinarios y clínicas de Paw Mart son de '+esc(where())+'.</p><div class="pmPlaceGo">'+a.slice(0,3).map(function(c){return '<button type="button" class="pmServBtn" data-place="go" data-r="'+esc(c.region)+'" data-c="'+esc(c.commune)+'">Ver los de '+esc(c.commune)+'</button>'}).join('')+'</div></div>'+j;
  }
  function focusBar(root,sel){var x=root&&root.querySelector(sel);if(x)x.focus()}
  document.addEventListener('click',function(e){
    var b=e.target.closest&&e.target.closest('button[data-place]');if(!b)return;
    var k=b.getAttribute('data-place'),root=b.closest('[role=dialog]')||document;
    if(k==='edit'){edit=true;tmp='';changed();focusBar(root,'[data-place=region]')}
    else if(k==='cancel'){edit=false;changed();focusBar(root,'[data-place=edit]')}
    else if(k==='go'){set({region:b.getAttribute('data-r'),commune:b.getAttribute('data-c')});focusBar(root,'[data-place=edit]')}
    else if(k==='join'){var x=root.querySelector('.pmServClose,[data-a=close]');if(x)x.click();window.pmVetEnter()}
  });
  document.addEventListener('change',function(e){
    var k=e.target.getAttribute&&e.target.getAttribute('data-place');if(!k)return;
    var root=e.target.closest('.pmPlace'),dlg=e.target.closest('[role=dialog]');
    if(k==='region'){tmp=e.target.value;root.querySelector('[data-place=commune]').innerHTML=communeOpts(tmp,'',true)}
    else if(e.target.value){set({region:root.querySelector('[data-place=region]').value,commune:e.target.value});focusBar(dlg,'[data-place=edit]')}
  });
  window.PMVetPlace={HOME:HOME,PIN:PIN,LIST:LIST,regionName:regionName,label:label,valid:valid,get:get,set:set,here:here,covers:covers,where:where,bar:bar,empty:empty,
    regionOpts:regionOpts,communeOpts:communeOpts,onChange:function(f){subs.push(f)},reset:function(){edit=false},
    providers:function(l){PROV=l||[]}};
})();
