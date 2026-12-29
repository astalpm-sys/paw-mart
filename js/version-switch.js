/* Paw Mart: selector de versión (29-12-2026, pedido de Ángelo).
   «Versión verde» = tienda como antes de la franja lila (html.pmApp);
   «Versión lila» = diseño nuevo. La elección se guarda en este equipo
   (localStorage pmVersion) y vale en la web y en la app instalada.
   Sin elección: web en lila y app instalada en verde, como hasta ahora. */
(function(){
  var KEY='pmVersion';
  function current(){return document.documentElement.classList.contains('pmApp')?'verde':'lila';}
  function saved(){try{return localStorage.getItem(KEY);}catch(e){return null;}}
  function choose(v){
    try{localStorage.setItem(KEY,v);sessionStorage.setItem('pmVerFlash','1');}catch(e){}
    if(v===current()){close();flash();return;}
    var u=new URL(location.href);u.searchParams.delete('pmapp');u.hash='';
    location.replace(u.toString());
  }
  /* Hace parpadear 5 segundos el botón «Versión» que se ve, para que se sepa dónde cambiarla */
  function flash(){
    try{sessionStorage.removeItem('pmVerFlash');}catch(e){}
    var bs=[].slice.call(document.querySelectorAll('.pmNavVersion,.pmVerTop,.pmVerNav')).filter(function(b){return b.offsetParent!==null;});
    bs.forEach(function(b){b.classList.remove('pmVerFlash');void b.offsetWidth;b.classList.add('pmVerFlash');setTimeout(function(){b.classList.remove('pmVerFlash');},5100);});
    if(!bs.length)setTimeout(flash,300);
  }
  function close(){var d=document.getElementById('pmVersionSheet');if(d)d.remove();document.removeEventListener('keydown',esc);}
  function esc(e){if(e.key==='Escape')close();}
  window.pmOpenVersion=function(first){
    close();first=first===true;
    var cur=current();
    var d=document.createElement('div');d.id='pmVersionSheet';d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');d.setAttribute('aria-labelledby','pmVersionTitle');
    d.innerHTML='<div class="pmVerBox"><button type="button" class="pmVerX" aria-label="Cerrar">×</button>'+
      '<h3 id="pmVersionTitle">'+(first?'¿Cómo quieres ver Paw Mart?':'Versión')+'</h3><p>'+(first?'Elige una versión. Puedes cambiarla cuando quieras con el botón «🎨 Versión».':'Elige cómo quieres ver Paw Mart en este equipo.')+'</p>'+
      '<div class="pmVerOpts">'+
      '<button type="button" class="pmVerOpt pmVerGreen'+(cur==='verde'?' on':'')+'" data-v="verde"><span class="pmVerSw"></span><b>Versión verde</b><small>El diseño anterior</small>'+(cur==='verde'&&!first?'<em>En uso</em>':'')+'</button>'+
      '<button type="button" class="pmVerOpt pmVerLila'+(cur==='lila'?' on':'')+'" data-v="lila"><span class="pmVerSw"></span><b>Versión lila</b><small>El diseño nuevo</small>'+(cur==='lila'&&!first?'<em>En uso</em>':'')+'</button>'+
      '</div></div>';
    d.addEventListener('click',function(e){
      if(e.target===d||e.target.closest('.pmVerX')){if(first){choose(cur);}else close();return;}
      var o=e.target.closest('.pmVerOpt');if(!o)return;
      var v=o.getAttribute('data-v');if(v===cur&&!first){close();return;}
      choose(v);
    });
    document.body.appendChild(d);document.addEventListener('keydown',esc);
    var bx=d.querySelector('.pmVerBox');bx.setAttribute('tabindex','-1');bx.style.outline='none';var f=first?bx:(d.querySelector('.pmVerOpt.on')||d.querySelector('.pmVerOpt'));if(f)f.focus();
    if(first)[].forEach.call(d.querySelectorAll('.pmVerOpt.on'),function(o){o.classList.remove('on');});
  };
  var css=document.createElement('style');
  css.textContent=
   '#pmVersionSheet{position:fixed;inset:0;z-index:2147483000;background:rgba(43,33,30,.45);display:flex;align-items:center;justify-content:center;padding:16px}'+
   '#pmVersionSheet .pmVerBox{position:relative;width:100%;max-width:460px;background:#faf9f6;border-radius:22px;padding:22px 20px 20px;color:#4b342e;box-shadow:0 18px 40px rgba(0,0,0,.25);font-family:inherit}'+
   '#pmVersionSheet h3{margin:0 0 4px;font-size:22px;color:#4b342e}'+
   '#pmVersionSheet p{margin:0 0 16px;font-size:15px;color:#6b5550}'+
   '#pmVersionSheet .pmVerX{position:absolute;top:10px;right:12px;width:36px;height:36px;border:0;border-radius:50%;background:transparent;font-size:26px;line-height:1;color:#4b342e;cursor:pointer}'+
   '#pmVersionSheet .pmVerOpts{display:grid;grid-template-columns:1fr 1fr;gap:12px}'+
   '#pmVersionSheet .pmVerOpt{position:relative;display:flex;flex-direction:column;align-items:center;gap:4px;padding:14px 10px 12px;border:2px solid #ebe3dc;border-radius:16px;background:#fff;cursor:pointer;font:inherit;color:#4b342e;box-shadow:0 4px 0 #ebc8b4;transition:transform .15s}'+
   '#pmVersionSheet .pmVerOpt:hover{transform:translateY(-2px)}'+
   '#pmVersionSheet .pmVerOpt.on{border-color:#a985c4}'+
   '#pmVersionSheet .pmVerOpt b{font-size:16px}'+
   '#pmVersionSheet .pmVerOpt small{font-size:13px;color:#6b5550}'+
   '#pmVersionSheet .pmVerOpt em{font-style:normal;font-size:12px;font-weight:700;background:#d9cde4;border-radius:999px;padding:2px 10px;margin-top:4px}'+
   '#pmVersionSheet .pmVerSw{display:block;width:64px;height:40px;border-radius:10px;margin-bottom:6px}'+
   '#pmVersionSheet .pmVerGreen .pmVerSw{background:linear-gradient(135deg,#0f766e 0 50%,#f59e0b 50% 100%)}'+
   '#pmVersionSheet .pmVerLila .pmVerSw{background:linear-gradient(135deg,#d9cde4 0 50%,#fdebdd 50% 100%)}'+
   '@media(max-width:380px){#pmVersionSheet .pmVerOpts{grid-template-columns:1fr}}';
  css.textContent+=
   '@keyframes pmVerPulse{0%,100%{box-shadow:0 0 0 0 rgba(169,133,196,.75)}50%{box-shadow:0 0 0 10px rgba(169,133,196,0)}}'+
   '@keyframes pmVerBlink{0%{opacity:1}50%{opacity:0}}'+
   '.pmVerFlash{position:relative!important;z-index:5;overflow:visible!important}'+
   '.pmVerFlash::after{content:"";position:absolute;inset:-4px;border-radius:14px;border:3px solid #7b4fa3;background:rgba(169,133,196,.55);pointer-events:none;animation:pmVerBlink .5s steps(1,end) 10 forwards}'+
   '@media(prefers-reduced-motion:reduce){.pmVerFlash::after{animation:none!important}}';
  document.head.appendChild(css);
  /* Al abrir: si este equipo aún no eligió versión, se pregunta primero; después de elegir, se destaca el botón */
  function start(){
    var forced=/[?&]pmapp=(1|0)/.test(location.search);
    var flag=null;try{flag=sessionStorage.getItem('pmVerFlash');}catch(e){}
    if(flag)setTimeout(flash,400);
    else if(!saved()&&!forced)window.pmOpenVersion(true);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();
