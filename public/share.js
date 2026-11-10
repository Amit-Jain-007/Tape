// Monthly performance share card: drawn on a canvas, exported as a PNG you can post anywhere.
const SHARE_KEY='tape_share_v1';
const SH={fmt:'4:5',theme:'dark',period:'month',month:'',showAmt:true,showPct:true,showHandle:true,handle:'',startBal:''};
try{ Object.assign(SH,JSON.parse(localStorage.getItem(SHARE_KEY)||'{}')); }catch(e){}
const SH_SIZES={'4:5':[1080,1350],'1:1':[1080,1080],'9:16':[1080,1920]};
const SH_THEMES={
  dark:{bg1:'#0b0d11',bg2:'#161b24',text:'#f4f6fa',muted:'#8c96a8',card:'rgba(255,255,255,.055)',line:'rgba(255,255,255,.1)',gain:'#2ee59d',loss:'#ff5c6c',accent:'#19c3ad',orb:'#19c3ad',orb2:'#6d5dfc'},
  neon:{bg1:'#05061a',bg2:'#111a46',text:'#ffffff',muted:'#8fa0d6',card:'rgba(130,150,255,.11)',line:'rgba(160,180,255,.25)',gain:'#35f0c0',loss:'#ff5fa2',accent:'#7c6cff',orb:'#7c6cff',orb2:'#35f0c0'},
  light:{bg1:'#f3f5fa',bg2:'#ffffff',text:'#10131a',muted:'#6a7384',card:'rgba(16,19,26,.045)',line:'rgba(16,19,26,.1)',gain:'#10a764',loss:'#e5384a',accent:'#0fa593',orb:'#19c3ad',orb2:'#7c6cff'}
};
function shSave(){ try{ localStorage.setItem(SHARE_KEY,JSON.stringify(SH)); }catch(e){} }
const shDay=d=>localDay(d.getTime());
function periodRange(){
  const now=new Date(), y=now.getFullYear(), m=now.getMonth(), mon=(yy,mm)=>new Date(yy,mm,1).toLocaleDateString('en-US',{month:'long',year:'numeric'});
  if(SH.period==='last'){ const a=new Date(y,m-1,1), b=new Date(y,m,0); return {from:shDay(a),to:shDay(b),label:mon(a.getFullYear(),a.getMonth()),sub:'Full month'}; }
  if(SH.period==='30'){ const a=new Date(now.getTime()-29*864e5); return {from:shDay(a),to:shDay(now),label:'Last 30 days',sub:`${a.toLocaleDateString('en-US',{month:'short',day:'numeric'})} – ${now.toLocaleDateString('en-US',{month:'short',day:'numeric'})}`}; }
  if(SH.period==='custom'&&/^\d{4}-\d{2}$/.test(SH.month)){ const [yy,mm]=SH.month.split('-').map(Number), a=new Date(yy,mm-1,1), b=new Date(yy,mm,0); return {from:shDay(a),to:shDay(b),label:mon(yy,mm-1),sub:'Full month'}; }
  const a=new Date(y,m,1); return {from:shDay(a),to:shDay(now),label:mon(y,m),sub:`${a.toLocaleDateString('en-US',{month:'short',day:'numeric'})} – ${now.toLocaleDateString('en-US',{month:'short',day:'numeric'})}`};
}
function cardData(){
  const pr=periodRange(), closed=(typeof heroClosed!=='undefined'?heroClosed:[]);
  const t0=t=>t.closeTs||t.ts||Date.parse(t.date)||0;
  const list=closed.filter(t=>{ const d=closeDay(t); return d>=pr.from&&d<=pr.to; }).sort((a,b)=>t0(a)-t0(b));
  const ps=list.map(pnl), net=ps.reduce((s,x)=>s+x,0), wins=ps.filter(x=>x>0), losses=ps.filter(x=>x<0);
  const gw=wins.reduce((s,x)=>s+x,0), gl=Math.abs(losses.reduce((s,x)=>s+x,0));
  const byDay={}; list.forEach(t=>{ const d=closeDay(t); byDay[d]=(byDay[d]||0)+pnl(t); });
  const best=Object.values(byDay).reduce((a,b)=>Math.max(a,b),-Infinity);
  let cum=0; const pts=[{t:Date.parse(pr.from+'T00:00:00'),v:0}]; list.forEach((t,i)=>{ cum+=ps[i]; pts.push({t:t0(t),v:cum}); });
  const bal=(typeof capitalSlices==='function'?capitalSlices().reduce((s,x)=>s+x.v,0):0)||null;
  const since=closed.filter(t=>closeDay(t)>=pr.from).reduce((s,t)=>s+pnl(t),0);
  const manual=Number(SH.startBal), startBal=manual>0?manual:(bal?bal-since:null);
  return {pr,n:list.length,net,wins:wins.length,losses:losses.length,winRate:list.length?wins.length/list.length*100:null,pf:gl>0?gw/gl:(gw>0?Infinity:null),best:isFinite(best)?best:null,pts,startBal:startBal>0?startBal:null,pct:startBal>0?net/startBal*100:null,derived:bal?bal-since:null};
}

// ---------- canvas drawing ----------
function rr(c,x,y,w,h,r){ c.beginPath(); c.moveTo(x+r,y); c.arcTo(x+w,y,x+w,y+h,r); c.arcTo(x+w,y+h,x,y+h,r); c.arcTo(x,y+h,x,y,r); c.arcTo(x,y,x+w,y,r); c.closePath(); }
function fitFont(c,txt,weight,family,max,maxW){ let s=max; do{ c.font=`${weight} ${s}px ${family}`; if(c.measureText(txt).width<=maxW||s<=24) break; s-=4; }while(true); return s; }
const SORA="Sora, ui-sans-serif, system-ui, sans-serif", MAN="Manrope, ui-sans-serif, system-ui, sans-serif";
function drawCard(cv,d){
  const T=SH_THEMES[SH.theme]||SH_THEMES.dark, [W,H]=SH_SIZES[SH.fmt]||SH_SIZES['4:5'];
  cv.width=W; cv.height=H; const c=cv.getContext('2d'), P=72, s=Math.max(.78,Math.min(1.12,H/1350));
  const up=d.net>=0, col=up?T.gain:T.loss;
  // background
  let g=c.createLinearGradient(0,0,W*.4,H); g.addColorStop(0,T.bg1); g.addColorStop(1,T.bg2); c.fillStyle=g; c.fillRect(0,0,W,H);
  const orb=(x,y,r,color,a)=>{ const rg=c.createRadialGradient(x,y,0,x,y,r); rg.addColorStop(0,color+a); rg.addColorStop(1,color+'00'); c.fillStyle=rg; c.fillRect(0,0,W,H); };
  orb(W*.95,H*.08,W*.75,col,'4a'); orb(W*.05,H*.95,W*.7,T.orb2,'26'); orb(W*.1,H*.05,W*.45,T.orb,'22');
  c.strokeStyle=T.line; c.lineWidth=2; rr(c,1,1,W-2,H-2,44); c.stroke();
  c.textBaseline='alphabetic'; c.letterSpacing='0px';
  // header
  let y=P; const gl=c.createLinearGradient(P,y,P+60,y+60); gl.addColorStop(0,T.accent); gl.addColorStop(1,T.orb2);
  c.fillStyle=gl; rr(c,P,y,60,60,17); c.fill();
  c.strokeStyle='#fff'; c.lineWidth=4.5; c.lineCap='round'; c.lineJoin='round'; c.beginPath(); c.moveTo(P+16,P+15); c.lineTo(P+16,P+45); c.lineTo(P+46,P+45); c.moveTo(P+44,P+22); c.lineTo(P+34,P+32); c.lineTo(P+28,P+26); c.lineTo(P+19,P+36); c.stroke();
  c.fillStyle=T.text; c.font=`700 40px ${SORA}`; c.textAlign='left'; c.fillText('Tape',P+78,y+43);
  const lab=d.pr.label.toUpperCase(); c.font=`700 24px ${MAN}`; c.letterSpacing='2px'; const lw=c.measureText(lab).width+52;
  c.fillStyle=T.card; rr(c,W-P-lw,y+6,lw,48,24); c.fill(); c.strokeStyle=T.line; c.lineWidth=2; c.stroke();
  c.fillStyle=T.text; c.textAlign='center'; c.fillText(lab,W-P-lw/2,y+39); c.textAlign='left'; c.letterSpacing='0px';
  y+=60+H*.04;
  // hero
  const showPct=SH.showPct&&d.pct!=null, showAmt=SH.showAmt||!showPct;
  c.fillStyle=T.muted; c.font=`600 ${Math.round(27*s)}px ${MAN}`; c.letterSpacing='3px';
  c.fillText(showPct?'RETURN':'NET PROFIT & LOSS',P,y+24); c.letterSpacing='0px'; y+=24+Math.round(H*.03);
  const fmtAmt=v=>(v>=0?'+':'-')+'$'+Math.abs(v).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
  const heroTxt=showPct?`${d.pct>=0?'+':''}${d.pct.toFixed(2)}%`:fmtAmt(d.net);
  const hs=fitFont(c,heroTxt,800,SORA,Math.round(196*s),W-2*P); c.fillStyle=col; c.shadowColor=col; c.shadowBlur=32; c.fillText(heroTxt,P,y+hs*.8); c.shadowBlur=0; y+=hs*.8;
  if(showPct&&showAmt){ y+=Math.round(34*s); const as=Math.round(66*s); c.font=`700 ${as}px ${SORA}`; c.fillStyle=T.text; c.globalAlpha=.92; c.fillText(fmtAmt(d.net),P,y+as*.8); c.globalAlpha=1; y+=as*.8; }
  y+=Math.round(H*.035);
  // footer + stats positions
  const footY=H-P-56, statH=Math.round(150*s), statsY=footY-Math.round(H*.03)-statH, curveTop=y, curveH=Math.max(120,Math.min(Math.round(H*(H>1500?.42:.3)),statsY-Math.round(H*.03)-curveTop));
  // equity curve
  const cx=P, cw=W-2*P, cy=curveTop;
  if(d.pts.length>=2){
    const xs=d.pts.map(p=>p.t), x0=Math.min(...xs), x1=Math.max(...xs)||x0+1, vs=d.pts.map(p=>p.v), lo=Math.min(0,...vs), hi=Math.max(0,...vs), pad=(hi-lo||1)*.12;
    const X=t=>cx+(x1===x0?0:(t-x0)/(x1-x0))*cw, Y=v=>cy+curveH-((v-(lo-pad))/((hi+pad)-(lo-pad)))*curveH;
    if(lo<0&&hi>0){ c.setLineDash([10,10]); c.strokeStyle=T.line; c.lineWidth=2; c.beginPath(); c.moveTo(cx,Y(0)); c.lineTo(cx+cw,Y(0)); c.stroke(); c.setLineDash([]); }
    const path=()=>{ c.beginPath(); c.moveTo(X(d.pts[0].t),Y(d.pts[0].v)); for(let i=1;i<d.pts.length;i++){ const a=d.pts[i-1],b=d.pts[i],mx=(X(a.t)+X(b.t))/2; c.bezierCurveTo(mx,Y(a.v),mx,Y(b.v),X(b.t),Y(b.v)); } };
    path(); c.lineTo(X(d.pts[d.pts.length-1].t),cy+curveH); c.lineTo(X(d.pts[0].t),cy+curveH); c.closePath();
    const fg=c.createLinearGradient(0,cy,0,cy+curveH); fg.addColorStop(0,col+'55'); fg.addColorStop(1,col+'00'); c.fillStyle=fg; c.fill();
    path(); c.strokeStyle=col; c.lineWidth=7; c.shadowColor=col; c.shadowBlur=26; c.stroke(); c.shadowBlur=0;
    const lx=X(d.pts[d.pts.length-1].t), ly=Y(d.pts[d.pts.length-1].v);
    c.fillStyle=T.bg1; c.beginPath(); c.arc(lx,ly,13,0,7); c.fill(); c.fillStyle=col; c.beginPath(); c.arc(lx,ly,8,0,7); c.fill();
  } else { c.fillStyle=T.muted; c.font=`500 ${Math.round(30*s)}px ${MAN}`; c.textAlign='center'; c.fillText('No closed trades in this period',W/2,cy+curveH/2); c.textAlign='left'; }
  // stats
  const stats=[['TRADES',String(d.n)],['WIN RATE',d.winRate==null?'—':d.winRate.toFixed(0)+'%'],['PROFIT FACTOR',d.pf==null?'—':d.pf===Infinity?'∞':d.pf.toFixed(2)],
    SH.showAmt&&d.best!=null?['BEST DAY',fmtAmt(d.best)]:['WINS / LOSSES',`${d.wins} / ${d.losses}`]];
  const gap=20, bw=(W-2*P-3*gap)/4;
  c.font=`700 ${Math.round(46*s)}px ${SORA}`;
  const vsz=Math.min(...stats.map(([l,v])=>fitFont(c,v,700,SORA,Math.round(46*s),bw-52)));
  stats.forEach(([l,v],i)=>{ const bx=P+i*(bw+gap); c.fillStyle=T.card; rr(c,bx,statsY,bw,statH,26); c.fill(); c.strokeStyle=T.line; c.lineWidth=2; c.stroke();
    c.fillStyle=T.muted; c.letterSpacing='1.5px'; fitFont(c,l,700,MAN,Math.round(20*s),bw-70); c.fillText(l,bx+26,statsY+Math.round(50*s)); c.letterSpacing='0px';
    c.font=`700 ${vsz}px ${SORA}`; c.fillStyle=(l==='BEST DAY')?T.gain:T.text; c.fillText(v,bx+26,statsY+statH-Math.round(34*s)); });
  // footer
  const name=(SH.showHandle&&SH.handle.trim())?SH.handle.trim().replace(/^@?/,'@'):'';
  if(name){ c.fillStyle=T.accent; c.beginPath(); c.arc(P+28,footY+28,28,0,7); c.fill(); c.fillStyle='#fff'; c.font=`800 28px ${SORA}`; c.textAlign='center'; c.fillText(name.charAt(1).toUpperCase(),P+28,footY+38); c.textAlign='left';
    c.fillStyle=T.text; c.font=`700 30px ${MAN}`; c.fillText(name,P+70,footY+38); }
  c.textAlign='right'; c.fillStyle=T.muted; c.font=`600 24px ${MAN}`; c.fillText('Journaled with Tape',W-P,footY+26); c.font=`500 21px ${MAN}`; c.globalAlpha=.8; c.fillText(d.pr.sub,W-P,footY+56); c.globalAlpha=1; c.textAlign='left';
}

// ---------- modal ----------
let _shRaf=0;
async function renderShare(){
  const cv=document.getElementById('shareCanvas'); if(!cv) return;
  try{ await Promise.all([document.fonts.load('800 100px Sora'),document.fonts.load('700 30px Sora'),document.fonts.load('700 30px Manrope'),document.fonts.load('500 24px Manrope')]); }catch(e){}
  const d=cardData(); drawCard(cv,d);
  const sb=document.getElementById('shStart'); if(sb) sb.placeholder=d.derived?`Auto: $${Math.round(d.derived).toLocaleString()}`:'Optional, for % return';
  const warn=document.getElementById('shWarn'); if(warn) warn.textContent=(SH.showPct&&d.pct==null)?'Enter your starting balance to show a % return.':'';
}
function queueShare(){ cancelAnimationFrame(_shRaf); _shRaf=requestAnimationFrame(renderShare); }
function closeShare(){ const o=document.getElementById('shareOverlay'); if(o){ o.classList.add('out'); setTimeout(()=>o.remove(),180); } }
function shBlob(){ return new Promise(r=>document.getElementById('shareCanvas').toBlob(r,'image/png')); }
function openShare(){
  if(document.getElementById('shareOverlay')) return;
  const seg=(k,items)=>`<div class="opt-row">${items.map(([v,l])=>`<button class="opt" data-sh="${k}" data-val="${v}">${l}</button>`).join('')}</div>`;
  const tog=(k,l)=>`<label class="sh-toggle"><input type="checkbox" data-shc="${k}"><span>${l}</span></label>`;
  const o=document.createElement('div'); o.id='shareOverlay'; o.className='share-overlay';
  o.innerHTML=`<div class="share-modal"><div class="share-preview"><canvas id="shareCanvas"></canvas></div>
    <div class="share-controls"><div class="flex items-start justify-between"><h3 class="font-display">Share your month</h3><button id="shClose" class="sh-x" aria-label="Close">×</button></div>
      <h4>Period</h4>${seg('period',[['month','This month'],['last','Last month'],['30','30 days'],['custom','Pick…']])}<input type="month" id="shMonth" class="sh-input hidden">
      <h4>Format</h4>${seg('fmt',[['4:5','Post 4:5'],['1:1','Square'],['9:16','Story']])}
      <h4>Style</h4>${seg('theme',[['dark','Dark'],['neon','Neon'],['light','Light']])}
      <h4>Show</h4><div class="sh-toggles">${tog('showAmt','Profit amount')}${tog('showPct','Return %')}${tog('showHandle','Handle')}</div>
      <div class="sh-fields"><label>Handle<input id="shHandle" class="sh-input" placeholder="yourname"></label><label>Starting balance ($)<input id="shStart" type="number" min="0" step="any" class="sh-input"></label></div>
      <p id="shWarn" class="sh-warn"></p>
      <div class="sh-actions"><button id="shDl" class="sh-btn primary">Download PNG</button><button id="shCopy" class="sh-btn">Copy image</button><button id="shShare" class="sh-btn">Share…</button></div></div></div>`;
  document.body.appendChild(o);
  const sync=()=>{ o.querySelectorAll('[data-sh]').forEach(b=>b.setAttribute('aria-pressed',String(SH[b.dataset.sh]===b.dataset.val)));
    o.querySelectorAll('[data-shc]').forEach(c=>{ c.checked=!!SH[c.dataset.shc]; }); document.getElementById('shMonth').classList.toggle('hidden',SH.period!=='custom'); };
  const mi=document.getElementById('shMonth'); if(!SH.month){ const n=new Date(); SH.month=`${n.getFullYear()}-${String(n.getMonth()+1).padStart(2,'0')}`; } mi.value=SH.month;
  document.getElementById('shHandle').value=SH.handle; document.getElementById('shStart').value=SH.startBal;
  o.addEventListener('click',async e=>{
    if(e.target===o||e.target.closest('#shClose')) return closeShare();
    const b=e.target.closest('[data-sh]'); if(b){ SH[b.dataset.sh]=b.dataset.val; shSave(); sync(); queueShare(); return; }
    if(e.target.closest('#shDl')){ const bl=await shBlob(), a=document.createElement('a'); a.href=URL.createObjectURL(bl); a.download=`tape-${periodRange().label.toLowerCase().replace(/[^a-z0-9]+/g,'-')}.png`; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),4000); return; }
    if(e.target.closest('#shCopy')){ try{ await navigator.clipboard.write([new ClipboardItem({'image/png':await shBlob()})]); toast('Image copied'); }catch(x){ toast('Copy is not supported here. Use Download instead.','error'); } return; }
    if(e.target.closest('#shShare')){ try{ const f=new File([await shBlob()],'tape-card.png',{type:'image/png'}); if(navigator.canShare&&navigator.canShare({files:[f]})) await navigator.share({files:[f],title:'My trading month'}); else toast('Sharing is not supported here. Use Download instead.','error'); }catch(x){} }
  });
  o.addEventListener('change',e=>{ const c=e.target.closest('[data-shc]'); if(c){ SH[c.dataset.shc]=c.checked; if(!SH.showAmt&&!SH.showPct){ SH.showAmt=true; } shSave(); sync(); queueShare(); } if(e.target===mi){ SH.month=mi.value; shSave(); queueShare(); } });
  o.addEventListener('input',e=>{ if(e.target.id==='shHandle'){ SH.handle=e.target.value; shSave(); queueShare(); } if(e.target.id==='shStart'){ SH.startBal=e.target.value; shSave(); queueShare(); } });
  sync(); queueShare();
}
document.addEventListener('click',e=>{ if(e.target.closest&&e.target.closest('#shareBtn')) openShare(); });
document.addEventListener('keydown',e=>{ if(e.key==='Escape') closeShare(); });
