/* Paw Mart · núcleo de la ruta de reparto (sin pantalla, se puede probar aparte).
   - Distancias: tabla de tiempos de manejo de OSRM (servidor público gratuito,
     sin clave) y, si no responde, distancia en línea recta × 1,35 a 25 km/h.
   - Orden de paradas: exacto (Held-Karp) hasta 11 paradas; con más, vecino más
     cercano + 2-opt + mover paradas (or-opt). Siempre parte del punto de inicio;
     opcionalmente vuelve a él al final.
   - Horarios: si se respetan, primero las paradas de 12-16, luego 16-19, luego 19-21;
     las «por acordar» o sin horario se meten donde alarguen menos el recorrido. */
(function(root){
  'use strict';
  var WINDOW_ORDER={'12-16':0,'12-20':0,'16-19':1,'16-20':1,'19-21':2};
  var SPEED_KMH=25,DETOUR=1.35;

  function haversineKm(a,b){
    var R=6371,toR=Math.PI/180,dLat=(b.lat-a.lat)*toR,dLng=(b.lng-a.lng)*toR;
    var s=Math.sin(dLat/2)*Math.sin(dLat/2)+Math.cos(a.lat*toR)*Math.cos(b.lat*toR)*Math.sin(dLng/2)*Math.sin(dLng/2);
    return 2*R*Math.asin(Math.min(1,Math.sqrt(s)));
  }
  /* Matriz aproximada: segundos y metros entre todos los puntos. */
  function straightMatrix(pts){
    var n=pts.length,dur=[],dist=[];
    for(var i=0;i<n;i++){dur.push([]);dist.push([]);for(var j=0;j<n;j++){
      var km=i===j?0:haversineKm(pts[i],pts[j])*DETOUR;dist[i].push(km*1000);dur[i].push(km/SPEED_KMH*3600)}}
    return {durations:dur,distances:dist,source:'linea'};
  }

  /* Costo de un recorrido abierto que parte en 0: seq son índices de la matriz (sin el 0). */
  function pathCost(seq,M,ret){
    var c=0,prev=0;for(var i=0;i<seq.length;i++){c+=M[prev][seq[i]];prev=seq[i]}
    if(ret)c+=M[prev][0];return c;
  }

  /* Exacto: programación dinámica sobre subconjuntos (n ≤ 11 paradas). */
  function heldKarp(nodes,M,ret,from){
    var n=nodes.length;if(!n)return [];
    var FULL=1<<n,INF=1e18,dp=new Float64Array(FULL*n).fill(INF),par=new Int16Array(FULL*n).fill(-1);
    for(var k=0;k<n;k++)dp[(1<<k)*n+k]=M[from][nodes[k]];
    for(var mask=1;mask<FULL;mask++)for(var last=0;last<n;last++){
      var v=dp[mask*n+last];if(v>=INF||!(mask&(1<<last)))continue;
      for(var nx=0;nx<n;nx++){if(mask&(1<<nx))continue;
        var nm=mask|(1<<nx),c=v+M[nodes[last]][nodes[nx]];
        if(c<dp[nm*n+nx]){dp[nm*n+nx]=c;par[nm*n+nx]=last}}
    }
    var best=INF,bl=-1,fm=FULL-1;
    for(var l=0;l<n;l++){var t=dp[fm*n+l]+(ret?M[nodes[l]][0]:0);if(t<best){best=t;bl=l}}
    var out=[],m2=fm,cur=bl;
    while(cur>=0){out.push(nodes[cur]);var p=par[m2*n+cur];m2&=~(1<<cur);cur=p}
    return out.reverse();
  }

  function nearest(nodes,M,from){
    var left=nodes.slice(),out=[],cur=from;
    while(left.length){var bi=0;for(var i=1;i<left.length;i++)if(M[cur][left[i]]<M[cur][left[bi]])bi=i;
      cur=left.splice(bi,1)[0];out.push(cur)}
    return out;
  }
  /* Mejora local: 2-opt (invertir tramos) y or-opt (mover 1 a 3 paradas seguidas). */
  function improve(seq,M,ret,from){
    var cost=function(s){var c=0,p=from;for(var i=0;i<s.length;i++){c+=M[p][s[i]];p=s[i]}return c+(ret?M[p][0]:0)};
    var best=seq.slice(),bc=cost(best),moved=true,guard=0;
    while(moved&&guard++<200){moved=false;
      for(var i=0;i<best.length-1;i++)for(var j=i+1;j<best.length;j++){
        var s=best.slice(0,i).concat(best.slice(i,j+1).reverse(),best.slice(j+1)),c=cost(s);
        if(c<bc-1e-9){best=s;bc=c;moved=true}}
      for(var len=1;len<=3;len++)for(var a=0;a+len<=best.length;a++){
        var chunk=best.slice(a,a+len),rest=best.slice(0,a).concat(best.slice(a+len));
        for(var b=0;b<=rest.length;b++){if(b===a)continue;
          var s2=rest.slice(0,b).concat(chunk,rest.slice(b)),c2=cost(s2);
          if(c2<bc-1e-9){best=s2;bc=c2;moved=true}}}
    }
    return best;
  }
  function solveSegment(nodes,M,ret,from){
    if(nodes.length<=1)return nodes.slice();
    if(nodes.length<=11)return heldKarp(nodes,M,ret,from);
    return improve(nearest(nodes,M,from),M,ret,from);
  }
  /* Inserta cada parada flexible donde alargue menos el recorrido. */
  function cheapestInsert(seq,flex,M,ret){
    var s=seq.slice();
    flex.forEach(function(f){
      var bestPos=0,bestAdd=Infinity;
      for(var p=0;p<=s.length;p++){
        var prev=p===0?0:s[p-1],next=p<s.length?s[p]:(ret?0:-1);
        var add=M[prev][f]+(next>=0?M[f][next]-M[prev][next]:0);
        if(add<bestAdd){bestAdd=add;bestPos=p}}
      s.splice(bestPos,0,f);
    });
    return s;
  }

  /* points[0] = inicio; points[1..] = paradas con .window. Devuelve el orden (índices de points). */
  function planOrder(points,M,opts){
    opts=opts||{};var ret=!!opts.returnToStart,idx=[];
    for(var i=1;i<points.length;i++)idx.push(i);
    if(!opts.respectWindows)return solveSegment(idx,M,ret,0);
    var groups=[[],[],[]],flex=[];
    idx.forEach(function(i){var w=WINDOW_ORDER[points[i].window];if(w==null)flex.push(i);else groups[w].push(i)});
    var seq=[],from=0;
    groups.forEach(function(g,gi){
      if(!g.length)return;
      var lastGroup=groups.slice(gi+1).every(function(x){return !x.length});
      var part=solveSegment(g,M,ret&&lastGroup,from);
      seq=seq.concat(part);from=part[part.length-1];
    });
    if(!seq.length)return solveSegment(flex,M,ret,0);
    return cheapestInsert(seq,flex,M,ret);
  }

  /* Tiempos de llegada: sale a startMinutes (minutos desde medianoche), 6 min por entrega. */
  function schedule(order,M,startMinutes,serviceMin,ret){
    var t=startMinutes,prev=0,out=[],totalS=0;
    order.forEach(function(i){var leg=M[prev][i];totalS+=leg;t+=leg/60;out.push({idx:i,legSeconds:leg,arrive:t});t+=serviceMin;prev=i});
    var back=ret&&order.length?M[prev][0]:0;
    return {stops:out,driveSeconds:totalS+back,backSeconds:back,end:t+back/60};
  }
  function windowRange(w){var m=/^(\d{1,2})-(\d{1,2})$/.exec(w||'');return m?[Number(m[1])*60,Number(m[2])*60]:null}

  /* Enlaces para el teléfono. Google Maps acepta hasta 9 paradas intermedias por enlace. */
  function ll(p){return p.lat.toFixed(6)+','+p.lng.toFixed(6)}
  function googleLinks(start,stops,ret){
    var all=stops.slice();if(ret)all.push(start);
    var links=[],from=start,i=0;
    while(i<all.length){
      var chunk=all.slice(i,i+10),dest=chunk[chunk.length-1],way=chunk.slice(0,-1);
      var u='https://www.google.com/maps/dir/?api=1&travelmode=driving&origin='+ll(from)+'&destination='+ll(dest)+
        (way.length?'&waypoints='+encodeURIComponent(way.map(ll).join('|')):'');
      links.push({from:i+1,to:i+chunk.length,url:u});from=dest;i+=chunk.length;
    }
    return links;
  }
  function wazeLink(p){return 'https://waze.com/ul?ll='+encodeURIComponent(ll(p))+'&navigate=yes'}

  var api={haversineKm:haversineKm,straightMatrix:straightMatrix,planOrder:planOrder,pathCost:pathCost,
    schedule:schedule,windowRange:windowRange,googleLinks:googleLinks,wazeLink:wazeLink,WINDOW_ORDER:WINDOW_ORDER};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.PMRoute=api;
})(typeof window!=='undefined'?window:this);
