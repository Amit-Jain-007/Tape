// Review page media: auto-drawn trade chart (+ excursions), screenshots, annotation editor, voice dictation.
const RV_KCACHE=new Map();
const RV_IV={'1m':60e3,'5m':300e3,'15m':900e3,'30m':1800e3,'1h':3600e3,'4h':14400e3,'1d':86400e3};
const rvNum=v=>(v===''||v==null||!isFinite(Number(v)))?null:Number(v);

function rvDemoCandles(d){
  const t1=d.closeTs||d.ts+3600e3, t0=d.ts-30*60e3, tEnd=t1+30*60e3, step=300e3, out=[], n=Math.max(14,Math.ceil((tEnd-t0)/step));
  let seed=(d.ts%1000)+7; const rnd=()=>(seed=(seed*1664525+1013904223)%4294967296)/4294967296;
  const entry=Number(d.entry)||100, exit=rvNum(d.exit)??entry; let p=entry*(1+(rnd()-.5)*.003);
  for(let i=0;i<n;i++){ const t=t0+i*step, prog=(t-d.ts)/Math.max(1,t1-d.ts), target=prog<=0?entry:prog>=1?exit:entry+(exit-entry)*prog, o=p, c=o+(target-o)*.4+(rnd()-.5)*entry*.0016;
    out.push({t,o,h:Math.max(o,c)+rnd()*entry*.0009,l:Math.min(o,c)-rnd()*entry*.0009,c}); p=c; }
  return {interval:'5m',intervalMs:step,candles:out};
}
async function rvLoadCandles(d){
  if(!d.id||!d.ts) return null;
  if(RV_KCACHE.has(d.id)) return RV_KCACHE.get(d.id);
  let res=null; const from=d.ts, to=d.closeTs||(d.exitAt?new Date(d.exitAt).getTime():d.ts+3600e3);
  if(DEMO) res=rvDemoCandles(d);
  else if(d.broker==='Bitunix'||d.broker==='Hyperliquid'){
    const r=await authFetch(`/api/klines?broker=${d.broker}&symbol=${encodeURIComponent(d.symbol)}&from=${from}&to=${to}`);
    const j=await r.json().catch(()=>({})); if(!r.ok) throw new Error(j.error||('HTTP '+r.status));
    res={interval:j.interval,intervalMs:j.intervalMs||RV_IV[j.interval]||60e3,candles:j.candles||[]};
  } else return null;
  if(res&&res.candles.length) RV_KCACHE.set(d.id,res);
  return res;
}
function rvExcursions(res,d){
  const e=rvNum(d.entry), q=rvNum(d.qty); if(!res||!res.candles.length||e==null||q==null) return null;
  const t0=d.ts, t1=d.closeTs||t0, cs=res.candles.filter(c=>c.t<t1&&c.t+res.intervalMs>t0); if(!cs.length) return null;
  const hi=Math.max(...cs.map(c=>c.h)), lo=Math.min(...cs.map(c=>c.l)), long=d.direction==='long';
  return {hi,lo,mfe:Math.max(0,(long?hi-e:e-lo)*q),mae:Math.max(0,(long?e-lo:hi-e)*q)};
}
function rvChartSvg(res,d){
  const W=640,H=280,L=8,R=64,T=12,B=24,w=W-L-R,h=H-T-B, cs=res.candles, ms=res.intervalMs, x0=cs[0].t, x1=cs[cs.length-1].t+ms;
  const lv={entry:rvNum(d.entry),exit:rvNum(d.exit),stop:rvNum(d.stop),target:rvNum(d.target)};
  let lo=Math.min(...cs.map(c=>c.l)), hi=Math.max(...cs.map(c=>c.h)); Object.values(lv).forEach(v=>{ if(v!=null){ lo=Math.min(lo,v); hi=Math.max(hi,v); } });
  const pad=(hi-lo||1)*.07; lo-=pad; hi+=pad;
  const X=t=>L+(t-x0)/(x1-x0)*w, Y=p=>T+h-(p-lo)/(hi-lo)*h, bw=Math.max(2,w/cs.length*.62), fp=v=>v>=100?v.toFixed(2):v>=1?v.toFixed(4):v.toFixed(6);
  let s=`<svg viewBox="0 0 ${W} ${H}" class="rv-chart-svg" role="img" aria-label="Trade chart">`;
  for(let i=0;i<=4;i++){ const p=lo+(hi-lo)*i/4, y=Y(p); s+=`<line x1="${L}" x2="${L+w}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" class="g"/><text x="${L+w+6}" y="${(y+3).toFixed(1)}" class="t">${fp(p)}</text>`; }
  if(d.ts&&d.closeTs) s+=`<rect x="${X(d.ts).toFixed(1)}" y="${T}" width="${Math.max(2,X(d.closeTs)-X(d.ts)).toFixed(1)}" height="${h}" class="span"/>`;
  cs.forEach(c=>{ const up=c.c>=c.o, x=X(c.t)+(w/cs.length)/2, col=up?'var(--gain)':'var(--loss)';
    s+=`<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${Y(c.h).toFixed(1)}" y2="${Y(c.l).toFixed(1)}" stroke="${col}" stroke-width="1.2"/><rect x="${(x-bw/2).toFixed(1)}" y="${Math.min(Y(c.o),Y(c.c)).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1,Math.abs(Y(c.o)-Y(c.c))).toFixed(1)}" fill="${col}" rx="1"/>`; });
  const line=(v,cls,label)=>{ if(v==null) return ''; const y=Y(v); return `<line x1="${L}" x2="${L+w}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" class="lv ${cls}"/><rect x="${L+w+1}" y="${(y-8).toFixed(1)}" width="${R-3}" height="16" rx="4" class="tag ${cls}"/><text x="${L+w+5}" y="${(y+3.5).toFixed(1)}" class="tt">${label}</text>`; };
  s+=line(lv.stop,'sl','SL')+line(lv.target,'tp','TP')+line(lv.entry,'en','IN')+line(lv.exit,'ex','OUT');
  const long=d.direction==='long';
  if(d.ts&&lv.entry!=null){ const x=X(d.ts), y=Y(lv.entry); s+=`<path d="${long?`M${x} ${y-2} l-6 11 h12z`:`M${x} ${y+2} l-6 -11 h12z`}" class="mk en"/>`; }
  if(d.closeTs&&lv.exit!=null){ const x=X(d.closeTs), y=Y(lv.exit); s+=`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5" class="mk ex"/>`; }
  const tl=t=>{ const dt=new Date(t); return `${String(dt.getHours()).padStart(2,'0')}:${String(dt.getMinutes()).padStart(2,'0')}`; };
  [0,.5,1].forEach(f=>{ const t=x0+(x1-x0)*f; s+=`<text x="${(L+w*f).toFixed(1)}" y="${H-6}" class="t" text-anchor="${f===0?'start':f===1?'end':'middle'}">${tl(t)}</text>`; });
  return s+'</svg>';
}

// ---------- screenshots ----------
function rvCompress(file){
  return new Promise(res=>{ const fr=new FileReader(); fr.onerror=()=>res(null);
    fr.onload=()=>{ const raw=fr.result; try{ const im=new Image(); im.onload=()=>{ const k=Math.min(1,1100/Math.max(im.width,im.height)), c=document.createElement('canvas'); c.width=Math.round(im.width*k); c.height=Math.round(im.height*k); const g=c.getContext&&c.getContext('2d'); if(!g) return res(raw); g.drawImage(im,0,0,c.width,c.height); res(c.toDataURL('image/jpeg',.72)); }; im.onerror=()=>res(raw); im.src=raw; }catch(e){ res(raw); } };
    fr.readAsDataURL(file); });
}
function rvStorageMB(){ let n=0; try{ for(let i=0;i<localStorage.length;i++){ const k=localStorage.key(i); n+=k.length+(localStorage.getItem(k)||'').length; } }catch(e){} return n*2/1048576; }
function rvAnnotate(src,onSave){
  const o=document.createElement('div'); o.className='rv-overlay anno'; o.id='rvAnno';
  o.innerHTML=`<div class="rv-anno"><div class="anno-tools"><button data-t="pen" aria-pressed="true">✎ Pen</button><button data-t="arrow">➚ Arrow</button><button data-t="rect">▭ Box</button><button data-t="text">T Text</button>
    <span class="sw">${['#ff3b5c','#ffd23f','#22e6a0','#ffffff'].map((c,i)=>`<button data-c="${c}" style="background:${c}" aria-pressed="${i===0}"></button>`).join('')}</span><button data-a="undo">↶ Undo</button><button data-a="clear">Clear</button></div>
    <div class="anno-stage"><canvas id="annoCv"></canvas></div><div class="anno-foot"><button data-a="cancel">Cancel</button><button data-a="save" class="primary">Save</button></div></div>`;
  document.body.appendChild(o);
  const cv=o.querySelector('#annoCv'), ctx=cv.getContext&&cv.getContext('2d'); let img=new Image(), tool='pen', color='#ff3b5c', strokes=[], cur=null;
  const draw=()=>{ if(!ctx) return; ctx.clearRect(0,0,cv.width,cv.height); ctx.drawImage(img,0,0,cv.width,cv.height); [...strokes,cur].filter(Boolean).forEach(s=>{
    ctx.strokeStyle=s.c; ctx.fillStyle=s.c; ctx.lineWidth=Math.max(3,cv.width/260); ctx.lineCap='round'; ctx.lineJoin='round';
    if(s.t==='pen'){ ctx.beginPath(); s.p.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y)); ctx.stroke(); }
    else if(s.t==='rect'){ ctx.strokeRect(s.a[0],s.a[1],s.b[0]-s.a[0],s.b[1]-s.a[1]); }
    else if(s.t==='arrow'){ const [x1,y1]=s.a,[x2,y2]=s.b,an=Math.atan2(y2-y1,x2-x1),hl=cv.width/32; ctx.beginPath(); ctx.moveTo(x1,y1); ctx.lineTo(x2,y2); ctx.moveTo(x2,y2); ctx.lineTo(x2-hl*Math.cos(an-.45),y2-hl*Math.sin(an-.45)); ctx.moveTo(x2,y2); ctx.lineTo(x2-hl*Math.cos(an+.45),y2-hl*Math.sin(an+.45)); ctx.stroke(); }
    else if(s.t==='text'){ ctx.font=`800 ${Math.round(cv.width/26)}px sans-serif`; ctx.lineWidth=Math.max(3,cv.width/200); ctx.strokeStyle='#000'; ctx.strokeText(s.x,s.a[0],s.a[1]); ctx.fillText(s.x,s.a[0],s.a[1]); } }); };
  img.onload=()=>{ const k=Math.min(1,1400/Math.max(img.width,img.height)); cv.width=Math.round(img.width*k); cv.height=Math.round(img.height*k); draw(); }; img.src=src;
  const pt=e=>{ const r=cv.getBoundingClientRect(); return [(e.clientX-r.left)*cv.width/r.width,(e.clientY-r.top)*cv.height/r.height]; };
  cv.addEventListener('pointerdown',e=>{ const p=pt(e);
    if(tool==='text'){ const x=prompt('Text'); if(x){ strokes.push({t:'text',c:color,a:p,x}); draw(); } return; }
    cur=tool==='pen'?{t:'pen',c:color,p:[p]}:{t:tool,c:color,a:p,b:p}; cv.setPointerCapture&&cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove',e=>{ if(!cur) return; const p=pt(e); if(cur.t==='pen') cur.p.push(p); else cur.b=p; draw(); });
  const end=()=>{ if(cur){ strokes.push(cur); cur=null; draw(); } }; cv.addEventListener('pointerup',end); cv.addEventListener('pointercancel',end);
  o.addEventListener('click',e=>{ const b=e.target.closest('button'); if(!b) return;
    if(b.dataset.t){ tool=b.dataset.t; o.querySelectorAll('[data-t]').forEach(x=>x.setAttribute('aria-pressed',String(x===b))); }
    else if(b.dataset.c){ color=b.dataset.c; o.querySelectorAll('[data-c]').forEach(x=>x.setAttribute('aria-pressed',String(x===b))); }
    else if(b.dataset.a==='undo'){ strokes.pop(); draw(); } else if(b.dataset.a==='clear'){ strokes=[]; draw(); }
    else if(b.dataset.a==='cancel') o.remove();
    else if(b.dataset.a==='save'){ try{ onSave(cv.toDataURL('image/jpeg',.85)); }catch(x){} o.remove(); } });
}

// ---------- voice dictation ----------
function rvDictate(ta,btn){
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition; if(!SR){ toast('Voice input is not supported in this browser','error'); return; }
  if(btn._rec){ btn._rec.stop(); return; }
  const r=new SR(); r.lang=navigator.language||'en-US'; r.continuous=true; r.interimResults=false; btn._rec=r; btn.classList.add('on');
  r.onresult=ev=>{ let txt=''; for(let i=ev.resultIndex;i<ev.results.length;i++) if(ev.results[i].isFinal) txt+=ev.results[i][0].transcript+' '; if(txt){ ta.value=(ta.value?ta.value.replace(/\s*$/,' '):'')+txt.trim(); ta.dispatchEvent(new Event('input',{bubbles:true})); } };
  r.onend=()=>{ btn.classList.remove('on'); btn._rec=null; }; r.onerror=()=>{}; r.start();
}
