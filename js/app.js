'use strict';
const $=id=>document.getElementById(id);
const KEY='telacalc-v1';
const COLORS=['#f2765a','#1b8a9c','#e0a526','#6c5bb8','#2e5e8c','#d45087','#8d6e63','#4fb3bf','#b5523b','#7d8a99'];
const def={W:140,rot:false,fold:false,seamOn:true,s:1.5,R:10,pieces:[
  {name:'Delantero',w:45,l:45,q:1},{name:'Trasera solapa',w:45,l:30,q:2},{name:'Vivo',w:5,l:90,q:2}]};
let st;
try{st=JSON.parse(localStorage.getItem(KEY))}catch(e){}
if(!st||!Array.isArray(st.pieces))st=JSON.parse(JSON.stringify(def));
else $('sample').style.display='none';
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(st))}catch(e){}};
const num=v=>{const n=parseFloat(String(v).replace(',','.'));return isFinite(n)?n:0};
const fmt=(n,d=0)=>n.toLocaleString('es-ES',{minimumFractionDigits:d,maximumFractionDigits:d});
const meters=cm=>fmt(cm/100,2)+' m';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* ---------- form ---------- */
$('W').value=st.W;$('S').value=st.s;$('seamOn').value=st.seamOn?'1':'0';$('R').value=String(st.R);
const HINT_OPEN=$('pHint').innerHTML,HINT_FOLD='Medidas de cada rectángulo <b>sobre la tela doblada</b>. <b>Ancho</b> va desde el doblez hacia los orillos; <b>largo</b> va a lo largo de la tela, en el sentido del estampado. Marca <b>Doblez</b> en las piezas que van pegadas al doblez: pon la mitad de su ancho, se colocan contra el doblez y no llevan margen en ese lado.';
const canRot=()=>st.rot&&!st.fold;
const syncSeg=()=>{const r=canRot();$('oFix').setAttribute('aria-pressed',!r);$('oFree').setAttribute('aria-pressed',r);
  $('fNo').setAttribute('aria-pressed',!st.fold);$('fYes').setAttribute('aria-pressed',!!st.fold);
  $('oFree').disabled=!!st.fold;$('oFix').disabled=!!st.fold;$('rotWrap').classList.toggle('locked',!!st.fold);
  $('rotHint').textContent=st.fold?'Bloqueado: al cortar al doblez las piezas deben ir alineadas con el doblez':'No, si el estampado o el material (pelo, brillo) tienen sentido';
  $('pHint').innerHTML=st.fold?HINT_FOLD:HINT_OPEN;document.querySelector('section.form').classList.toggle('folding',!!st.fold);$('lgFold').hidden=!st.fold;$('sWrap').style.opacity=st.seamOn?1:.4;$('S').disabled=!st.seamOn};
$('oFix').onclick=()=>{st.rot=false;syncSeg();run()};
$('oFree').onclick=()=>{st.rot=true;syncSeg();run()};
$('fNo').onclick=()=>{st.fold=false;syncSeg();run()};
$('fYes').onclick=()=>{st.fold=true;syncSeg();run()};
$('W').oninput=e=>{st.W=num(e.target.value);run()};
$('S').oninput=e=>{st.s=num(e.target.value);run()};
$('seamOn').onchange=e=>{st.seamOn=e.target.value==='1';syncSeg();run()};
$('R').onchange=e=>{st.R=num(e.target.value);run()};

function rows(){
  const TRASH='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3"/></svg>';
  $('list').innerHTML=st.pieces.map((p,i)=>`<div class="pc" data-i="${i}">
    <span class="sw" style="background:${COLORS[i%COLORS.length]}"></span>
    <input type="text" class="nm" data-k="name" value="${esc(p.name)}" aria-label="Nombre de la pieza ${i+1}">
    <button type="button" class="del" aria-label="Eliminar pieza" title="Eliminar pieza">${TRASH}</button>
    <div class="nums">
    <label class="f"><span>Ancho (cm)</span><input type="number" data-k="w" min="0" step="0.1" inputmode="decimal" value="${p.w}"></label>
    <label class="f"><span>Largo (cm)</span><input type="number" data-k="l" min="0" step="0.1" inputmode="decimal" value="${p.l}"></label>
    <label class="f"><span>Cant.</span><input type="number" data-k="q" min="1" step="1" inputmode="numeric" value="${p.q}"></label>
    <label class="f fc" title="Pieza pegada al doblez: sin margen de costura en ese lado"><span>Doblez</span><input type="checkbox" data-k="f"${p.f?' checked':''}></label>
    </div></div>`).join('');
}
$('list').addEventListener('input',e=>{
  const r=e.target.closest('.pc');if(!r)return;const p=st.pieces[+r.dataset.i],k=e.target.dataset.k;
  p[k]=k==='f'?e.target.checked:k==='name'?e.target.value:k==='q'?Math.max(0,Math.round(num(e.target.value))):num(e.target.value);run();
});
$('list').addEventListener('click',e=>{
  const d=e.target.closest('.del');if(!d)return;st.pieces.splice(+d.closest('.pc').dataset.i,1);rows();run();
});
$('add').onclick=()=>{st.pieces.push({name:'Pieza '+(st.pieces.length+1),w:20,l:20,q:1});rows();run();
  const ins=$('list').querySelectorAll('.pc:last-child input');if(ins[1]){ins[1].focus();ins[1].select()}};

/* ---------- packing (MaxRects, bottom-left, strip of fixed width) ---------- */
const E=1e-6;
function packOnce(items,W,rot){
  let free=[{x:0,y:0,w:W,h:1e9}],out=[],len=0;
  for(const it of items){
    let b=null;
    const opts=rot&&Math.abs(it.w-it.h)>E?[[it.w,it.h,false],[it.h,it.w,true]]:[[it.w,it.h,false]];
    for(const f of free)for(const[w,h,r]of opts){
      if(w>f.w+E||h>f.h+E||(it.f&&f.x>E))continue;
      const s1=f.y+h,s2=f.x;
      if(!b||s1<b.s1-E||(Math.abs(s1-b.s1)<E&&s2<b.s2))b={x:f.x,y:f.y,w,h,r,s1,s2};
    }
    if(!b)return null;
    const P={x:b.x,y:b.y,w:b.w,h:b.h,r:b.r,it};out.push(P);len=Math.max(len,P.y+P.h);
    const nf=[];
    for(const f of free){
      if(P.x>=f.x+f.w-E||P.x+P.w<=f.x+E||P.y>=f.y+f.h-E||P.y+P.h<=f.y+E){nf.push(f);continue}
      if(P.x>f.x+E)nf.push({x:f.x,y:f.y,w:P.x-f.x,h:f.h});
      if(P.x+P.w<f.x+f.w-E)nf.push({x:P.x+P.w,y:f.y,w:f.x+f.w-P.x-P.w,h:f.h});
      if(P.y>f.y+E)nf.push({x:f.x,y:f.y,w:f.w,h:P.y-f.y});
      if(P.y+P.h<f.y+f.h-E)nf.push({x:f.x,y:P.y+P.h,w:f.w,h:f.y+f.h-P.y-P.h});
    }
    free=nf.filter((a,i)=>!nf.some((c,j)=>j!==i&&a.x>=c.x-E&&a.y>=c.y-E&&a.x+a.w<=c.x+c.w+E&&a.y+a.h<=c.y+c.h+E&&(j<i||!(c.x>=a.x-E&&c.y>=a.y-E&&c.x+c.w<=a.x+a.w+E&&c.y+c.h<=a.y+a.h+E))));
  }
  return{out,len};
}
function pack(items,W,rot){
  const keys=[(a,b)=>b.h-a.h||b.w-a.w,(a,b)=>b.w-a.w||b.h-a.h,(a,b)=>b.w*b.h-a.w*a.h,
    (a,b)=>Math.max(b.w,b.h)-Math.max(a.w,a.h),(a,b)=>(b.w+b.h)-(a.w+a.h)];
  let best=null;const tryO=o=>{const r=packOnce(o,W,rot);if(r&&(!best||r.len<best.len-E))best=r};
  keys.forEach(k=>tryO([...items].sort(k)));
  let seed=12345;const rnd=()=>(seed=(seed*1103515245+12345)%2147483648)/2147483648;
  const tries=items.length<2?0:Math.min(400,Math.round(6000/items.length));
  for(let t=0;t<tries;t++){const o=[...items].sort(keys[t%keys.length]);
    for(let i=o.length-1;i>0;i--){if(rnd()<.35){const j=Math.floor(rnd()*(i+1));[o[i],o[j]]=[o[j],o[i]]}}tryO(o)}
  return best;
}

/* ---------- compute + draw ---------- */
let last=null;
function run(){
  save();
  const fold=!!st.fold,rot=canRot(),W=fold?st.W/2:st.W,s=st.seamOn?Math.max(0,st.s):0,err=[];
  const items=[];
  st.pieces.forEach((p,i)=>{
    if(p.w<=0||p.l<=0||p.q<=0)return;
    const pf=fold&&!!p.f,w=p.w+(pf?1:2)*s,h=p.l+2*s,nm=p.name||'Pieza '+(i+1);
    if(W<=0)return;
    if(rot?Math.min(w,h)>W+E:w>W+E)err.push(`«${nm}» mide ${fmt(rot?Math.min(w,h):w,1)} cm de ancho con margen y no cabe en `+(fold?`la tela doblada (${fmt(W,1)} cm, la mitad de ${fmt(st.W)} cm).`:`una tela de ${fmt(W)} cm.`+(st.rot?'':' Si la orientación no importa, prueba a permitir girar.')));
    for(let k=0;k<p.q;k++)items.push({w,h,i,n:k+1,q:p.q,nm,fw:p.w,fl:p.l,f:pf});
  });
  if(W<=0)err.push('Indica el ancho de la tela.');
  $('err').style.display=err.length?'block':'none';$('err').innerHTML=err.map(esc).join('<br>');
  const res=!err.length&&items.length?pack(items,W,rot):null;
  if(!res){last=null;['buy','used','eff','cnt'].forEach(k=>$(k).textContent='–');$('cnt').textContent=items.length||'–';draw();return}
  const R=st.R||1,buy=Math.ceil(res.len/R-1e-9)*R,area=items.reduce((a,b)=>a+b.w*b.h,0);
  $('buy').textContent=meters(buy);$('used').textContent=fmt(res.len,1)+' cm';
  $('eff').textContent=fmt(100*area/(W*res.len))+' %';$('cnt').textContent=items.length;
  last={res,buy,W,s,fold,rot};draw();
}
function draw(){
  const svg=$('svg'),cw=svg.clientWidth||600;
  if(!last){svg.setAttribute('viewBox',`0 0 ${cw} 120`);svg.style.height='120px';
    svg.innerHTML=`<text x="${cw/2}" y="64" text-anchor="middle" fill="currentColor" opacity=".6" font-size="14">Añade piezas para ver el plano de corte</text>`;return}
  const{res,buy,W,s,fold,rot}=last,L=Math.max(buy,res.len),narrow=cw<520,padL=44,padT=narrow?46:30,padR=12,padB=16;
  const k=(cw-padL-padR)/W,H=padT+L*k+padB,X=x=>padL+x*k,Y=y=>padT+y*k;
  const cs=getComputedStyle(document.body),ink=cs.color,acc=cs.getPropertyValue('--co'),fab=cs.getPropertyValue('--fab');
  let g=`<defs><pattern id="weave" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="6" height="6" fill="${fab}"/><path d="M0 6L6 0" stroke="${ink}" stroke-opacity=".06"/></pattern></defs>`;
  g+=`<rect x="${X(0)}" y="${Y(0)}" width="${W*k}" height="${buy*k}" fill="url(#weave)" stroke="${ink}" stroke-opacity=".35"/>`;
  if(fold){
    g+=`<rect x="${X(W)-3}" y="${Y(0)}" width="3" height="${buy*k}" fill="${ink}" fill-opacity=".18"/>`;
    g+=`<line x1="${X(0)}" x2="${X(0)}" y1="${Y(0)}" y2="${Y(buy)}" stroke="${ink}" stroke-width="3" stroke-dasharray="10 4 2 4"/>`;
    g+=`<text x="${X(0)}" y="18" font-size="12" fill="${ink}" font-weight="600" opacity=".85">← doblez</text><text x="${X(W)}" y="18" font-size="12" text-anchor="end" fill="${ink}" opacity=".7">orillos →</text>`;
    g+=`<text x="${X(W/2)}" y="${narrow?38:18}" font-size="12" text-anchor="middle" fill="${ink}" font-weight="600">${narrow?fmt(W,1)+' cm doblada · ↓':fmt(W,1)+' cm doblada ('+fmt(W*2)+' cm abierta) · ↓ sentido'}</text>`;
  }else{
  g+=`<text x="${X(0)}" y="18" font-size="12" fill="${ink}" opacity=".7">← orillo</text><text x="${X(W)}" y="18" font-size="12" text-anchor="end" fill="${ink}" opacity=".7">orillo →</text>`;
  g+=`<text x="${X(W/2)}" y="${narrow?38:18}" font-size="12" text-anchor="middle" fill="${ink}" font-weight="600">${fmt(W)} cm${rot?'':' · ↓ sentido del estampado'}</text>`;
  }
  const step=L>400?50:L>150?20:10;
  for(let y=0;y<=L+E;y+=step){const big=y%(step*5)===0||y%100===0;
    g+=`<line x1="${padL-(big?10:5)}" x2="${padL}" y1="${Y(y)}" y2="${Y(y)}" stroke="${ink}" stroke-opacity=".5"/>`;
    if(big||step>=20)g+=`<text x="${padL-13}" y="${Y(y)+4}" font-size="11" text-anchor="end" fill="${ink}" opacity=".7">${y%100===0?fmt(y/100)+' m':fmt(y)}</text>`}
  for(const P of res.out){
    const c=COLORS[P.it.i%COLORS.length],x=X(P.x),y=Y(P.y),w=P.w*k,h=P.h*k;
    g+=`<g><title>${esc(P.it.nm)} ${P.it.q>1?P.it.n+'/'+P.it.q:''} · ${fmt(P.it.fw,1)} × ${fmt(P.it.fl,1)} cm${s?' (+'+fmt(s,1)+' cm de margen'+(P.it.f?', sin margen en el doblez':'')+')':''}${P.it.f?' · al doblez: abierta mide '+fmt(P.it.fw*2,1)+' cm de ancho':''}${P.r?' · girada':''}</title>`;
    g+=`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" fill-opacity=".22" stroke="${c}" stroke-width="1.5"/>`;
    const sl=P.it.f?0:s*k;
    if(s>0&&s*k>=1.5)g+=`<rect x="${x+sl}" y="${y+s*k}" width="${w-sl-s*k}" height="${h-2*s*k}" fill="${c}" fill-opacity=".28" stroke="${c}" stroke-width="1.2" stroke-dasharray="5 3"/>`;
    const fs=Math.max(9,Math.min(14,w/9,h/3.2));
    if(w>34&&h>fs*2.4){const lab=esc(P.it.nm)+(P.it.q>1?' '+P.it.n:'');
      g+=`<text x="${x+w/2}" y="${y+h/2-2}" text-anchor="middle" font-size="${fs}" font-weight="600" fill="${ink}">${lab.length*fs*.55>w-6?lab.slice(0,Math.max(2,Math.floor((w-6)/(fs*.55))))+'…':lab}</text>`;
      g+=`<text x="${x+w/2}" y="${y+h/2+fs}" text-anchor="middle" font-size="${fs*.85}" fill="${ink}" opacity=".75">${fmt(P.it.fw,1)}×${fmt(P.it.fl,1)}${P.it.f?' · doblez':''}${P.r?' ↻':''}</text>`}
    g+='</g>'}
  g+=`<line x1="${X(0)}" x2="${X(W)}" y1="${Y(res.len)}" y2="${Y(res.len)}" stroke="${ink}" stroke-opacity=".5" stroke-dasharray="2 3"/>`;
  g+=`<line x1="${X(0)-6}" x2="${X(W)+6}" y1="${Y(buy)}" y2="${Y(buy)}" stroke="${acc}" stroke-width="2.5"/>`;
  g+=`<text x="${X(W)}" y="${Y(buy)-6}" text-anchor="end" font-size="12" font-weight="700" fill="${acc}">comprar ${meters(buy)}</text>`;
  svg.setAttribute('viewBox',`0 0 ${cw} ${H}`);svg.style.height=H+'px';svg.innerHTML=g;
}
const ro=new ResizeObserver(draw);ro.observe($('svg'));
new MutationObserver(draw).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
syncSeg();rows();run();
