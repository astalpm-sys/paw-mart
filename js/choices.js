/* Opciones a elección por producto (sabores del Churu, aroma de la arena, etc.).
 * Las opciones vienen de la base (list_product_choices): {label, picks, max_same, unit, options}.
 * Al agregar uno de esos productos se abre un selector; cada combinación es una línea del carrito
 * (línea.choice = la combinación de un pack; si la línea tiene 3 unidades, son 3 packs iguales).
 * checkout.js manda las elecciones al pagar (pmCartChoices) y la base las revisa de nuevo.
 * Con «variants» cada opción tiene su precio, precio normal, stock y vencimiento (tallas del collar,
 * tamaños del tubo): la línea del carrito toma el precio de la opción y la base cobra ese precio. */
(function(){
  var CHOICES=null,LOADING=null,state=null;
  function esc(v){return String(v==null?'':v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;')}
  function cap(s){s=String(s||'');return s.charAt(0).toLocaleUpperCase('es-CL')+s.slice(1)}
  function client(){try{return (typeof sb!=='undefined'&&sb)?sb:null}catch(e){return null}}
  function load(){
    if(CHOICES)return Promise.resolve(CHOICES);
    if(LOADING)return LOADING;
    var c=client();if(!c)return Promise.resolve({});
    LOADING=c.rpc('list_product_choices').then(function(r){
      CHOICES=(!r.error&&r.data&&typeof r.data==='object')?r.data:{};LOADING=null;relabel();return CHOICES;
    },function(){LOADING=null;CHOICES={};return CHOICES});
    return LOADING;
  }
  function specFor(id){return CHOICES&&id?CHOICES[id]:null}
  window.pmChoiceSpec=specFor;
  function picks(s){return Math.max(1,Number(s.picks)||1)}
  function maxSame(s){return Math.max(1,Number(s.max_same)||picks(s))}
  function unitName(s,n){var u=s.unit||'unidad';return n===1?u:(/[aeiouáéíóú]$/i.test(u)?u+'s':u+'es')}
  function sameKey(a){return JSON.stringify((a||[]).slice().sort())}
  /* opciones con precio propio */
  function vars(s){return s&&s.variants&&typeof s.variants==='object'?s.variants:null}
  function vOf(s,o){var v=vars(s);return v&&v[o]?v[o]:null}
  function moneyOf(n){return typeof money==='function'?money(Number(n)||0):'$'+Math.round(Number(n)||0).toLocaleString('es-CL')}
  function expTxt(d){var m=/^(\d{4})-(\d{2})-\d{2}$/.exec(String(d||''));return m?m[2]+'/'+m[1]:''}
  function today(){var t=new Date();return t.getFullYear()+'-'+String(t.getMonth()+1).padStart(2,'0')+'-'+String(t.getDate()).padStart(2,'0')}
  function vExpired(v){return !!(v&&v.expiry&&String(v.expiry)<today())}
  function vStock(v){return Math.max(0,Number(v&&v.stock)||0)}
  function inCartVar(id,o,skip){return (typeof cart!=='undefined'?cart:[]).reduce(function(n,x,i){return n+(x.id===id&&i!==skip&&x.choice&&x.choice[0]===o?(x.qty||1):0)},0)}
  function vLeft(id,s,o,skip){return vStock(vOf(s,o))-inCartVar(id,o,skip)}
  function vPriced(line,s,o){var v=vOf(s,o);if(!v)return line;
    line.price=Number(v.price)||line.price;line.old=Number(v.regular_price)||line.price;line.exp=v.expiry||null;return line}
  // Precio «desde» y vencimientos de las opciones disponibles.
  function vRange(s){
    var list=(s.options||[]).map(function(o){return vOf(s,o)}).filter(function(v){return v&&!vExpired(v)});
    var ok=list.filter(function(v){return vStock(v)>0});if(!ok.length)ok=list;
    var prices=ok.map(function(v){return Number(v.price)||0});
    var min=Math.min.apply(null,prices),max=Math.max.apply(null,prices);
    var low=ok.filter(function(v){return Number(v.price)===min}).map(function(v){return Number(v.regular_price)||min});
    return {min:min,max:max,old:low.length?Math.min.apply(null,low):min,exps:list.filter(function(v){return v.expiry}).length};
  }
  window.pmChoiceVariants=vars;
  window.pmChoicePriceRange=function(s){return vars(s)?vRange(s):null};
  // Texto de una combinación en el orden de la lista: «atún ×2, pollo, pollo con queso».
  function summary(s,choice){
    var counts={};(choice||[]).forEach(function(v){counts[v]=(counts[v]||0)+1});
    return (s.options||[]).filter(function(o){return counts[o]}).map(function(o){return o+(counts[o]>1?' ×'+counts[o]:'')}).join(', ');
  }
  window.pmChoiceSummary=function(item){var s=specFor(item&&item.id);return s&&item.choice?summary(s,item.choice):''};

  /* ---------- estilos ---------- */
  var css=document.createElement('style');
  css.textContent=
    '#pmChoiceModal{z-index:60}#pmChoiceModal .box{max-width:460px;width:min(460px,94vw);max-height:92vh;overflow:auto}'+
    '.pmChHead h2{margin:0 0 4px;color:var(--g);font-size:21px;padding-right:30px}.pmChHead p{margin:0 0 12px;color:var(--muted);font-size:14px;line-height:1.35}'+
    '.pmChCount{display:flex;justify-content:space-between;align-items:center;background:var(--pmGr-f3f7f3,#f3f7f3);border-radius:12px;padding:10px 12px;font-weight:800;color:var(--g);margin-bottom:10px}'+
    '.pmChDots{display:flex;gap:5px}.pmChDots i{width:13px;height:13px;border-radius:50%;background:#dfe8e1;display:block}.pmChDots i.on{background:var(--o)}'+
    '.pmChList{display:grid;gap:8px}.pmChRow{display:flex;align-items:center;justify-content:space-between;gap:10px;border:1px solid var(--line);border-radius:12px;padding:10px 12px}'+
    '.pmChRow.on{border-color:var(--g2);background:var(--pmGr-f4faf6,#f4faf6)}.pmChRow b{font-size:15px}.pmChRow small{display:block;color:var(--muted);font-size:12px;margin-top:2px}'+
    '.pmChStep{display:flex;align-items:center;gap:8px;background:var(--pmGr-f3f7f3,#f3f7f3);border-radius:22px;padding:4px}'+
    '.pmChStep button{width:34px;height:34px;border-radius:50%;background:#fff;color:var(--g);font-weight:900;font-size:18px;border:1px solid #d7e2d9}'+
    '.pmChStep button:disabled{opacity:.35;cursor:default}.pmChStep span{min-width:16px;text-align:center;font-weight:900;color:var(--g)}'+
    '.pmChOne{width:100%;text-align:left;background:#fff;border:1px solid var(--line);border-radius:12px;padding:13px 14px;font-weight:800;color:var(--ink);display:flex;justify-content:space-between;align-items:center}'+
    '.pmChOne.on{border-color:var(--g2);background:var(--pmGr-f4faf6,#f4faf6);color:var(--g)}.pmChOne .pmChTick{width:22px;height:22px;border-radius:50%;border:2px solid #c9d6cc;display:inline-grid;place-items:center;font-size:13px}'+
    '.pmChOne.on .pmChTick{background:var(--g2);border-color:var(--g2);color:#fff}'+
    '.pmChHint{font-size:13px;color:#714314;background:#fff4df;border:1px solid #f4d8ad;border-radius:10px;padding:9px 11px;margin:12px 0 0;min-height:18px}'+
    '.pmChHint.ok{color:var(--pmGr-1d5a3a,#1d5a3a);background:var(--pmGr-e7f2e9,#e7f2e9);border-color:var(--pmGr-cfe2d8,#cfe2d8)}'+
    '.pmChActions{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:14px}.pmChActions .green{width:100%}.pmChActions .green:disabled{opacity:.45;cursor:default}'+
    '.pmChActions .pmChCancel{background:#f3f6f3;color:var(--g);border-radius:12px;padding:13px 16px;font-weight:800}'+
    '.pmCartChoice{font-size:13px;color:var(--g);margin-top:5px;line-height:1.35}.pmCartChoice b{font-weight:800}'+
    '.pmCartChoice button{background:none;color:var(--g2);font-weight:800;font-size:13px;padding:0 0 0 6px;text-decoration:underline}'+
    '.pmChVar{gap:10px}.pmChVar>span:first-child{flex:1}.pmChVar small{display:block;color:var(--muted);font-size:12px;font-weight:600;margin-top:2px}'+
    '.pmChVar:disabled{opacity:.45;cursor:default}.pmChVPrice{text-align:right;white-space:nowrap}.pmChVPrice b{display:block;color:var(--g);font-size:16px}'+
    '.pmChVPrice del{display:block;color:var(--muted);font-size:12px;font-weight:600}'+
    '.pmVarList{margin:8px 0 10px;border:1px solid var(--line);border-radius:12px;overflow:hidden}'+
    '.pmVarList div{display:flex;justify-content:space-between;gap:10px;padding:8px 12px;font-size:14px;border-top:1px solid var(--line)}'+
    '.pmVarList div:first-child{border-top:0}.pmVarList b{color:var(--g)}.pmVarList small{color:var(--muted)}.pmVarList .out{opacity:.5}'+
    '@media(max-width:560px){.pmChActions{grid-template-columns:1fr}}';
  document.head.appendChild(css);

  /* ---------- selector ---------- */
  function modal(){
    var m=document.getElementById('pmChoiceModal');if(m)return m;
    m=document.createElement('div');m.className='modal';m.id='pmChoiceModal';m.setAttribute('role','dialog');m.setAttribute('aria-modal','true');
    m.innerHTML='<div class="box"><button class="close" type="button" aria-label="Cerrar">×</button><div class="pmChBody"></div></div>';
    m.querySelector('.close').addEventListener('click',close);
    m.addEventListener('click',function(e){if(e.target===m)close()});
    m.addEventListener('click',onClick);
    document.body.appendChild(m);return m;
  }
  function close(){var m=document.getElementById('pmChoiceModal');if(m)m.classList.remove('show');state=null}
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&state){e.stopImmediatePropagation();close()}},true);

  function open(p,spec,edit){
    state={p:p,spec:spec,edit:edit==null?null:edit,counts:{}};
    var start=edit!=null&&cart[edit]?cart[edit].choice:null;
    (start||[]).forEach(function(v){state.counts[v]=(state.counts[v]||0)+1});
    paint();modal().classList.add('show');
    var first=modal().querySelector('.pmChBody button');if(first)first.focus();
  }
  function total(){var t=0;for(var k in state.counts)t+=state.counts[k];return t}
  function paint(){
    var s=state.spec,n=picks(s),mx=maxSame(s),t=total(),label=String(s.label||'Opciones'),lc=label.toLocaleLowerCase('es-CL');
    var intro=n===1&&vars(s)?'Elige '+esc(lc)+'. Cada '+esc(lc)+' tiene su precio'+(vRange(s).exps?' y su vencimiento':'')+'.':
      n===1?'Elige 1 por cada '+esc(unitName(s,1))+'.':'Elige '+n+' '+esc(lc)+' para este '+esc(unitName(s,1))+'. Puedes repetir uno hasta '+mx+' veces.';
    var list;
    if(n===1&&vars(s)){
      list=(s.options||[]).map(function(o,i){
        var v=vOf(s,o),on=state.counts[o]?' on':'',exp=vExpired(v),left=v?vLeft(state.p.id,s,o,state.edit):0,off=!v||exp||left<1;
        var reg=Number(v&&v.regular_price)||0,pr=Number(v&&v.price)||0;
        var info=!v?'No disponible':exp?'Vencido':left<1?'Agotado':
          (v.expiry?'Vence '+expTxt(v.expiry)+' · ':'')+'Quedan '+left;
        return '<button type="button" class="pmChOne pmChVar'+on+'" data-ch-one="'+i+'" aria-pressed="'+(on?'true':'false')+'"'+(off&&!on?' disabled':'')+'>'+
          '<span><span class="pmChVName">'+esc(cap(o))+'</span><small>'+esc(info)+'</small></span>'+
          '<span class="pmChVPrice">'+(pr?'<b>'+moneyOf(pr)+'</b>'+(reg>pr?'<del>'+moneyOf(reg)+'</del>':''):'')+'</span>'+
          '<span class="pmChTick">'+(on?'✓':'')+'</span></button>'}).join('');
    }else if(n===1){
      list=(s.options||[]).map(function(o,i){var on=state.counts[o]?' on':'';
        return '<button type="button" class="pmChOne'+on+'" data-ch-one="'+i+'" aria-pressed="'+(on?'true':'false')+'"><span>'+esc(cap(o))+'</span><span class="pmChTick">'+(on?'✓':'')+'</span></button>'}).join('');
    }else{
      list=(s.options||[]).map(function(o,i){var c=state.counts[o]||0;
        return '<div class="pmChRow'+(c?' on':'')+'"><div><b>'+esc(cap(o))+'</b>'+(c>=mx?'<small>Máximo '+mx+'</small>':'')+'</div>'+
          '<div class="pmChStep"><button type="button" data-ch-minus="'+i+'" aria-label="Quitar '+esc(o)+'"'+(c?'':' disabled')+'>−</button><span>'+c+'</span>'+
          '<button type="button" data-ch-plus="'+i+'" aria-label="Agregar '+esc(o)+'"'+(c>=mx||t>=n?' disabled':'')+'>+</button></div></div>'}).join('');
    }
    var dots='';for(var i=0;i<n;i++)dots+='<i class="'+(i<t?'on':'')+'"></i>';
    var done=t===n;
    var pv=done&&vars(s)?vOf(s,pack()[0]):null;
    var hint=done?'Listo: '+esc(summary(s,pack()))+(pv?' · '+moneyOf(pv.price):''):
      (n===1?'Toca una opción.':'Te falta'+(n-t===1?'':'n')+' '+(n-t)+' por elegir.');
    modal().querySelector('.pmChBody').innerHTML=
      '<div class="pmChHead"><h2>'+esc(label)+': '+esc(state.p.name)+'</h2><p>'+intro+'</p></div>'+
      (n>1?'<div class="pmChCount"><span>Llevas '+t+' de '+n+'</span><span class="pmChDots" aria-hidden="true">'+dots+'</span></div>':'')+
      '<div class="pmChList">'+list+'</div>'+
      '<p class="pmChHint'+(done?' ok':'')+'" role="status" aria-live="polite">'+hint+'</p>'+
      '<div class="pmChActions"><button type="button" class="green" data-ch-ok'+(done?'':' disabled')+'>'+(state.edit!=null?'Guardar cambio':'Agregar al carrito')+'</button>'+
      '<button type="button" class="pmChCancel" data-ch-cancel>Cancelar</button></div>';
  }
  function pack(){var s=state.spec,out=[];(s.options||[]).forEach(function(o){for(var i=0;i<(state.counts[o]||0);i++)out.push(o)});return out}
  function onClick(e){
    if(!state)return;var b=e.target.closest('button');if(!b)return;var s=state.spec,o;
    if(b.hasAttribute('data-ch-one')){o=s.options[+b.getAttribute('data-ch-one')];state.counts={};state.counts[o]=1;paint();return}
    if(b.hasAttribute('data-ch-plus')){o=s.options[+b.getAttribute('data-ch-plus')];if((state.counts[o]||0)<maxSame(s)&&total()<picks(s))state.counts[o]=(state.counts[o]||0)+1;paint();refocus('data-ch-plus',b);return}
    if(b.hasAttribute('data-ch-minus')){o=s.options[+b.getAttribute('data-ch-minus')];if(state.counts[o]){state.counts[o]--;if(!state.counts[o])delete state.counts[o]}paint();refocus('data-ch-minus',b);return}
    if(b.hasAttribute('data-ch-cancel')){close();return}
    if(b.hasAttribute('data-ch-ok')){confirm();return}
  }
  function refocus(attr,b){var v=b.getAttribute(attr),n=modal().querySelector('['+attr+'="'+v+'"]');if(n&&!n.disabled)n.focus()}

  function stockOf(id){var p=(products||[]).find(function(x){return x.id===id});return Number(p&&p.stock)||99}
  function inCart(id,skip){return cart.reduce(function(v,x,i){return v+(x.id===id&&i!==skip?(x.qty||1):0)},0)}
  function confirm(){
    var p=state.p,choice=pack(),key=sameKey(choice),edit=state.edit;
    if(choice.length!==picks(state.spec))return;
    var s=state.spec,priced=!!vars(s),o=choice[0];
    if(edit!=null){
      var line=cart[edit];if(!line){close();return}
      if(priced&&vLeft(line.id,s,o,edit)<(line.qty||1)){alert('Solo quedan '+Math.max(0,vLeft(line.id,s,o,edit))+' en '+String(s.label||'').toLocaleLowerCase('es-CL')+' '+o+'.');return}
      var twin=cart.findIndex(function(x,i){return i!==edit&&x.id===line.id&&x.choiceKey===key});
      if(twin>=0){cart[twin].qty+=line.qty||1;cart.splice(edit,1)}else{line.choice=choice;line.choiceKey=key;if(priced)vPriced(line,s,o)}
      close();updateCart();return;
    }
    if(priced){if(vLeft(p.id,s,o,-1)<1){alert('No quedan más unidades en '+String(s.label||'').toLocaleLowerCase('es-CL')+' '+o+'.');return}}
    else if(inCart(p.id)>=stockOf(p.id)){alert('No hay más unidades disponibles.');return}
    var old=cart.find(function(x){return x.id===p.id&&x.choiceKey===key});
    if(old)old.qty++;else{var nl=Object.assign({},p,{qty:1,choice:choice,choiceKey:key});if(priced)vPriced(nl,s,o);cart.push(nl)}
    close();updateCart();
    var a=document.getElementById('pmDetailAdded');
    var detail=a&&a.closest('.modal');
    if(a&&detail&&detail.classList.contains('show'))a.classList.add('show');
    else toast(p.name);
  }
  function toast(name){
    var t=document.getElementById('pmChToast');
    if(!t){t=document.createElement('div');t.id='pmChToast';t.setAttribute('role','status');
      t.style.cssText='position:fixed;left:50%;bottom:84px;transform:translateX(-50%);z-index:70;background:var(--pmGr-063d2b,#063d2b);color:#fff;border-radius:12px;padding:11px 16px;font-weight:800;font-size:14px;box-shadow:0 6px 20px #0003;max-width:90vw;text-align:center';
      document.body.appendChild(t)}
    t.textContent='✓ Agregado al carrito: '+name;t.style.display='block';
    clearTimeout(t._h);t._h=setTimeout(function(){t.style.display='none'},2600);
  }

  /* ---------- carrito ---------- */
  var baseAdd=addCart;
  addCart=function(i){
    var p=products[i];if(!p||!p.id)return baseAdd(i);
    if(!CHOICES){if(!client())return baseAdd(i);load().then(function(){addCart(i)});return}
    var s=specFor(p.id);if(!s)return baseAdd(i);
    if(Number(p.stock)<1)return;
    open(p,s,null);
  };
  window.pmEditChoice=function(i){var l=cart[i],s=l&&specFor(l.id);if(s)open(l,s,i)};

  var baseQty=changeCartQty;
  changeCartQty=function(i,d){
    var l=cart[i];
    var ls=l&&l.choice&&specFor(l.id);
    if(ls&&vars(ls)&&d>0){if(vLeft(l.id,ls,l.choice[0],-1)<1){alert('No quedan más unidades en '+String(ls.label||'').toLocaleLowerCase('es-CL')+' '+l.choice[0]+'.');return}}
    else if(l&&l.choice&&d>0&&inCart(l.id)>=stockOf(l.id)){alert('No hay más unidades disponibles.');return}
    return baseQty(i,d);
  };

  function decorate(root){
    if(!root)return;
    root.querySelectorAll('.cartLine').forEach(function(line,i){
      var item=cart[i];if(!item||!item.choice||line.querySelector('.pmCartChoice'))return;
      var s=specFor(item.id);if(!s)return;
      var q=item.qty||1,txt=summary(s,item.choice);
      var html='<div class="pmCartChoice"><b>'+esc(s.label||'Opciones')+':</b> '+esc(txt)+(q>1&&picks(s)>1?' <small>(cada '+esc(unitName(s,1))+')</small>':'')+
        '<button type="button" onclick="pmEditChoice('+i+')">Cambiar</button></div>';
      var meta=line.querySelector('.cartProductMeta');
      if(meta)meta.insertAdjacentHTML('afterend',html);else line.firstElementChild.insertAdjacentHTML('beforeend',html);
    });
  }
  var baseRender=renderCart;
  renderCart=function(){
    var out=baseRender.apply(this,arguments);
    decorate(document.getElementById('cartItems'));
    decorate(document.getElementById('profileCartItems'));
    return out;
  };
  // Lo que checkout.js manda al pagar: una lista de elecciones por unidad.
  window.pmCartChoices=function(item){
    if(!item||!item.choice)return null;var out=[];for(var i=0;i<(item.qty||1);i++)out.push(item.choice.slice());return out;
  };

  /* ---------- botones «Elegir sabores» ---------- */
  function btnLabel(s){return 'Elegir '+String(s.label||'opciones').toLocaleLowerCase('es-CL')}
  function relabel(){
    if(!CHOICES)return;
    document.querySelectorAll('button[onclick^="addCart("]').forEach(function(b){
      var m=/addCart\((\d+)\)/.exec(b.getAttribute('onclick')||''),p=m&&products[+m[1]],s=p&&specFor(p.id);
      if(s&&b.textContent.indexOf('Agregar')===0)b.textContent=btnLabel(s);
      if(s&&vars(s))cardVariants(b.closest('.product'),s);
    });
    var add=document.querySelector('.pmDetailBuy .pmAdd'),title=document.getElementById('pmDetailTitle');
    if(add&&title){
      var p=(products||[]).find(function(x){return x.name===title.textContent}),s=p&&specFor(p.id);
      if(s&&add.textContent.indexOf('Agregar')===0)add.textContent=btnLabel(s);
      if(s&&vars(s))detailVariants(document.getElementById('pmDetailInfo'),s);
    }
  }
  function lc(s){return String(s.label||'opción').toLocaleLowerCase('es-CL')}
  function priceHtml(s,oldCls){
    var r=vRange(s);if(!isFinite(r.min))return null;
    return (r.max>r.min?'Desde ':'')+moneyOf(r.min)+(r.old>r.min?' '+oldCls(moneyOf(r.old)):'');
  }
  function expLine(s){return vRange(s).exps?'Vence según '+lc(s)+' (lo ves al elegir)':'Sin fecha de vencimiento'}
  function cardVariants(card,s){
    if(!card||card.getAttribute('data-pm-var'))return;card.setAttribute('data-pm-var','1');
    var pr=card.querySelector('.price'),ex=card.querySelector('.expiry'),h=priceHtml(s,function(t){return '<span class="old">'+t+'</span>'});
    if(pr&&h)pr.innerHTML=h;if(ex)ex.textContent=expLine(s);
  }
  function detailVariants(box,s){
    if(!box||box.querySelector('.pmVarList'))return;
    var pr=box.querySelector('.pmDetailPrice'),ex=box.querySelector('.pmDetailExpiry'),h=priceHtml(s,function(t){return '<del>'+t+'</del>'});
    if(pr&&h)pr.innerHTML='<strong>'+h.replace(/ <del>.*$/,'')+'</strong>'+(h.indexOf('<del>')>0?h.slice(h.indexOf(' <del>')):'');
    if(ex)ex.textContent='⏳ '+(vRange(s).exps?'Vencimiento según '+lc(s)+', abajo':'Sin fecha de vencimiento');
    box.querySelectorAll('.pmDetailFacts dt').forEach(function(dt){
      var dd=dt.nextElementSibling;if(!dd)return;
      if(dt.textContent==='Vencimiento')dd.textContent='Según '+lc(s);
    });
    var rows=(s.options||[]).map(function(o){var v=vOf(s,o);if(!v)return '';var out=vExpired(v)||vStock(v)<1;
      return '<div class="'+(out?'out':'')+'"><span><b>'+esc(cap(o))+'</b>'+(v.expiry?' <small>· vence '+expTxt(v.expiry)+'</small>':'')+'</span>'+
        '<span>'+(out?(vExpired(v)?'Vencido':'Agotado'):moneyOf(v.price))+'</span></div>'}).join('');
    if(pr&&rows)pr.insertAdjacentHTML('afterend','<div class="pmVarList" aria-label="'+esc(s.label||'Opciones')+'">'+rows+'</div>');
  }
  var pending=false;
  new MutationObserver(function(){if(pending)return;pending=true;requestAnimationFrame(function(){pending=false;relabel()})})
    .observe(document.documentElement,{childList:true,subtree:true});
  if(document.readyState==='complete')load();else window.addEventListener('load',load);
})();
