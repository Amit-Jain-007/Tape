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
let SH_TRADE=null;
function cardData(){
  if(SH_TRADE) return SH_TRADE;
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
  if(SH.theme==='anime') return drawAnime(cv,d);
  if(SH.theme==='lines') return drawLines(cv,d);
  const T=SH_THEMES[SH.theme]||SH_THEMES.dark, [W,H]=SH_SIZES[SH.fmt]||SH_SIZES['4:5'];
  cv.width=W; cv.height=H; const c=cv.getContext('2d'), P=72, s=Math.max(.78,Math.min(1.12,H/1350));
  const up=d.net>=0, col=up?T.gain:T.loss;
  // background
  let g=c.createLinearGradient(0,0,W*.4,H); g.addColorStop(0,T.bg1); g.addColorStop(1,T.bg2); c.fillStyle=g; c.fillRect(0,0,W,H);
  const orb=(x,y,r,color,a)=>{ const rg=c.createRadialGradient(x,y,0,x,y,r); rg.addColorStop(0,color+a); rg.addColorStop(1,color+'00'); c.fillStyle=rg; c.fillRect(0,0,W,H); };
  orb(W*.95,H*.08,W*.75,col,'2c'); orb(W*.05,H*.95,W*.7,T.orb2,'18'); orb(W*.1,H*.05,W*.45,T.orb,'10');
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
  const hs=fitFont(c,heroTxt,800,SORA,Math.round(196*s),W-2*P); c.fillStyle=col; c.shadowColor=col; c.shadowBlur=8; c.fillText(heroTxt,P,y+hs*.8); c.shadowBlur=0; y+=hs*.8;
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
    const fg=c.createLinearGradient(0,cy,0,cy+curveH); fg.addColorStop(0,col+'38'); fg.addColorStop(1,col+'00'); c.fillStyle=fg; c.fill();
    path(); c.strokeStyle=col; c.lineWidth=6; c.shadowColor=col; c.shadowBlur=8; c.stroke(); c.shadowBlur=0;
    const lx=X(d.pts[d.pts.length-1].t), ly=Y(d.pts[d.pts.length-1].v);
    c.fillStyle=T.bg1; c.beginPath(); c.arc(lx,ly,13,0,7); c.fill(); c.fillStyle=col; c.beginPath(); c.arc(lx,ly,8,0,7); c.fill();
  } else { c.fillStyle=T.muted; c.font=`500 ${Math.round(30*s)}px ${MAN}`; c.textAlign='center'; c.fillText('No closed trades in this period',W/2,cy+curveH/2); c.textAlign='left'; }
  // stats
  const stats=d.stats||[['TRADES',String(d.n)],['WIN RATE',d.winRate==null?'—':d.winRate.toFixed(0)+'%'],['PROFIT FACTOR',d.pf==null?'—':d.pf===Infinity?'∞':d.pf.toFixed(2)],
    SH.showAmt&&d.best!=null?['BEST DAY',fmtAmt(d.best)]:['WINS / LOSSES',`${d.wins} / ${d.losses}`]];
  const gap=20, bw=(W-2*P-3*gap)/4;
  c.font=`700 ${Math.round(46*s)}px ${SORA}`;
  const vsz=Math.min(...stats.map(([l,v])=>fitFont(c,v,700,SORA,Math.round(46*s),bw-52)));
  stats.forEach(([l,v],i)=>{ const bx=P+i*(bw+gap); c.fillStyle=T.card; rr(c,bx,statsY,bw,statH,26); c.fill(); c.strokeStyle=T.line; c.lineWidth=2; c.stroke();
    c.fillStyle=T.muted; c.letterSpacing='1.5px'; fitFont(c,l,700,MAN,Math.round(20*s),bw-92); c.fillText(l,bx+26,statsY+Math.round(50*s)); c.letterSpacing='0px';
    c.font=`700 ${vsz}px ${SORA}`; c.fillStyle=(l==='BEST DAY')?T.gain:T.text; c.fillText(v,bx+26,statsY+statH-Math.round(34*s)); });
  // footer
  const name=(SH.showHandle&&SH.handle.trim())?SH.handle.trim().replace(/^@?/,'@'):'';
  if(name){ c.fillStyle=T.accent; c.beginPath(); c.arc(P+28,footY+28,28,0,7); c.fill(); c.fillStyle='#fff'; c.font=`800 28px ${SORA}`; c.textAlign='center'; c.fillText(name.charAt(1).toUpperCase(),P+28,footY+38); c.textAlign='left';
    c.fillStyle=T.text; c.font=`700 30px ${MAN}`; c.fillText(name,P+70,footY+38); }
  c.textAlign='right'; c.fillStyle=T.muted; c.font=`600 24px ${MAN}`; c.fillText('Journaled with Tape',W-P,footY+26); c.font=`500 21px ${MAN}`; c.globalAlpha=.8; c.fillText(d.pr.sub,W-P,footY+56); c.globalAlpha=1; c.textAlign='left';
}

// ---------- shared helpers for the artistic styles ----------
let SH_IMG=null;
function shRng(seed){ let x=seed; return ()=>(x=(x*1664525+1013904223)%4294967296)/4294967296; }
function star4(c,x,y,r){ c.beginPath(); c.moveTo(x,y-r); c.quadraticCurveTo(x,y,x+r,y); c.quadraticCurveTo(x,y,x,y+r); c.quadraticCurveTo(x,y,x-r,y); c.quadraticCurveTo(x,y,x,y-r); c.closePath(); }
function petal(c,x,y,r,rot){ c.save(); c.translate(x,y); c.rotate(rot); c.beginPath(); c.moveTo(0,-r); c.bezierCurveTo(r*.9,-r*.6,r*.7,r*.7,0,r); c.bezierCurveTo(-r*.7,r*.7,-r*.9,-r*.6,0,-r); c.fill(); c.restore(); }
function cardText(d){
  const showPct=SH.showPct&&d.pct!=null, showAmt=SH.showAmt||!showPct;
  const fmtAmt=v=>(v>=0?'+':'-')+'$'+Math.abs(v).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
  return {showPct,showAmt,fmtAmt,heroTxt:showPct?`${d.pct>=0?'+':''}${d.pct.toFixed(2)}%`:fmtAmt(d.net),label:showPct?'RETURN':'NET PROFIT & LOSS'};
}
function cardStats(d,fmtAmt){
  if(d.stats) return d.stats;
  return [['TRADES',String(d.n)],['WIN RATE',d.winRate==null?'—':d.winRate.toFixed(0)+'%'],['PROFIT FACTOR',d.pf==null?'—':d.pf===Infinity?'∞':d.pf.toFixed(2)],
    SH.showAmt&&d.best!=null?['BEST DAY',fmtAmt(d.best)]:['WINS / LOSSES',`${d.wins} / ${d.losses}`]];
}
function curveMap(d,x,y,w,h){
  const xs=d.pts.map(p=>p.t), x0=Math.min(...xs), x1=Math.max(...xs)||x0+1, vs=d.pts.map(p=>p.v), lo=Math.min(0,...vs), hi=Math.max(0,...vs), pad=(hi-lo||1)*.14;
  return {X:t=>x+(x1===x0?0:(t-x0)/(x1-x0))*w, Y:v=>y+h-((v-(lo-pad))/((hi+pad)-(lo-pad)))*h, lo, hi};
}
function smoothPath(c,d,m){ c.beginPath(); c.moveTo(m.X(d.pts[0].t),m.Y(d.pts[0].v)); for(let i=1;i<d.pts.length;i++){ const a=d.pts[i-1],b=d.pts[i],mx=(m.X(a.t)+m.X(b.t))/2; c.bezierCurveTo(mx,m.Y(a.v),mx,m.Y(b.v),m.X(b.t),m.Y(b.v)); } }

// ---------- LINE ART ----------
function drawLines(cv,d){
  const [W,H]=SH_SIZES[SH.fmt]||SH_SIZES['4:5']; cv.width=W; cv.height=H; const c=cv.getContext('2d');
  const P=84, s=Math.max(.78,Math.min(1.12,H/1350)), up=d.net>=0, ink='#15110d', acc=up?'#0d8f63':'#c9303f', t=cardText(d);
  const a=al=>`rgba(21,17,13,${al})`;
  let g=c.createLinearGradient(0,0,0,H); g.addColorStop(0,'#f7f2e8'); g.addColorStop(1,'#eee6d6'); c.fillStyle=g; c.fillRect(0,0,W,H);
  // flowing contour lines
  c.lineWidth=1.6; const N=32;
  for(let i=0;i<N;i++){ const k=i/(N-1), y0=H*(.02+.96*k); c.beginPath();
    for(let x=0;x<=W;x+=10){ const y=y0+Math.sin(x*.0062+i*.5)*(46-k*22)+Math.sin(x*.0135-i*.31)*13; x===0?c.moveTo(x,y):c.lineTo(x,y); }
    c.strokeStyle=(i%7===3)?acc:ink; c.globalAlpha=(i%7===3)?.28:(.05+.07*(1-k)); c.stroke(); }
  c.globalAlpha=1;
  // double frame
  c.strokeStyle=a(.55); c.lineWidth=2.5; c.strokeRect(34,34,W-68,H-68); c.strokeStyle=a(.18); c.lineWidth=1.5; c.strokeRect(46,46,W-92,H-92);
  c.textBaseline='alphabetic'; c.textAlign='left'; c.letterSpacing='0px';
  // header
  let y=P+4; c.strokeStyle=ink; c.lineWidth=3; c.beginPath(); c.arc(P+30,y+30,30,0,7); c.stroke();
  c.lineWidth=3.2; c.lineCap='round'; c.lineJoin='round'; c.beginPath(); c.moveTo(P+15,y+38); c.lineTo(P+26,y+27); c.lineTo(P+33,y+34); c.lineTo(P+46,y+20); c.stroke();
  c.fillStyle=ink; c.font=`700 38px ${SORA}`; c.fillText('Tape',P+74,y+42);
  const lab=d.pr.label.toUpperCase(); c.font=`700 23px ${MAN}`; c.letterSpacing='3px'; const lw=c.measureText(lab).width+50;
  c.strokeStyle=a(.7); c.lineWidth=2.2; rr(c,W-P-lw,y+6,lw,48,24); c.stroke(); c.fillStyle=ink; c.textAlign='center'; c.fillText(lab,W-P-lw/2,y+38); c.textAlign='left'; c.letterSpacing='0px';
  y+=60+H*.05;
  // hero
  c.fillStyle=a(.55); c.font=`600 ${Math.round(25*s)}px ${MAN}`; c.letterSpacing='5px'; c.fillText(t.label,P,y+22); c.letterSpacing='0px'; y+=22+Math.round(H*.026);
  const hs=fitFont(c,t.heroTxt,700,SORA,Math.round(180*s),W-2*P); c.fillStyle=ink; c.fillText(t.heroTxt,P,y+hs*.78);
  const tw=c.measureText(t.heroTxt).width; c.strokeStyle=acc; c.lineWidth=9; c.lineCap='round'; c.beginPath(); c.moveTo(P+4,y+hs*.78+Math.round(26*s)); c.lineTo(P+4+Math.min(tw*.5,420),y+hs*.78+Math.round(26*s)); c.stroke();
  y+=hs*.78+Math.round(26*s);
  if(t.showPct&&t.showAmt){ const as=Math.round(56*s); y+=Math.round(22*s); c.font=`600 ${as}px ${SORA}`; c.fillStyle=acc; c.fillText(t.fmtAmt(d.net),P,y+as*.8); y+=as*.8; }
  y+=Math.round(H*.035);
  const footY=H-P-52, statH=Math.round(128*s), statsY=footY-Math.round(H*.035)-statH, cy=y, ch=Math.max(130,Math.min(Math.round(H*(H>1500?.4:.3)),statsY-Math.round(H*.03)-cy)), cx=P, cw=W-2*P;
  // curve
  c.setLineDash([3,12]); c.strokeStyle=a(.35); c.lineWidth=2; for(let i=0;i<=3;i++){ const gy=cy+ch*i/3; c.beginPath(); c.moveTo(cx,gy); c.lineTo(cx+cw,gy); c.stroke(); } c.setLineDash([]);
  if(d.pts.length>=2){ const m=curveMap(d,cx,cy+8,cw,ch-16);
    if(m.lo<0&&m.hi>0){ c.strokeStyle=a(.5); c.lineWidth=2; c.setLineDash([14,9]); c.beginPath(); c.moveTo(cx,m.Y(0)); c.lineTo(cx+cw,m.Y(0)); c.stroke(); c.setLineDash([]); }
    smoothPath(c,d,m); c.lineTo(m.X(d.pts[d.pts.length-1].t),cy+ch); c.lineTo(m.X(d.pts[0].t),cy+ch); c.closePath(); const fg=c.createLinearGradient(0,cy,0,cy+ch); fg.addColorStop(0,acc+'26'); fg.addColorStop(1,acc+'00'); c.fillStyle=fg; c.fill();
    smoothPath(c,d,m); c.strokeStyle=ink; c.lineWidth=3.4; c.stroke();
    if(d.pts.length<=60) d.pts.forEach((p,i)=>{ if(i===0||i===d.pts.length-1) return; c.beginPath(); c.arc(m.X(p.t),m.Y(p.v),5,0,7); c.fillStyle='#f7f2e8'; c.fill(); c.strokeStyle=ink; c.lineWidth=2.4; c.stroke(); });
    const lp=d.pts[d.pts.length-1], lx=m.X(lp.t), ly=m.Y(lp.v); c.strokeStyle=acc; c.lineWidth=3; c.beginPath(); c.arc(lx,ly,15,0,7); c.stroke(); c.fillStyle=acc; c.beginPath(); c.arc(lx,ly,7.5,0,7); c.fill();
  } else { c.fillStyle=a(.5); c.font=`500 ${Math.round(28*s)}px ${MAN}`; c.textAlign='center'; c.fillText('No closed trades in this period',W/2,cy+ch/2); c.textAlign='left'; }
  // stats row: hairlines instead of boxes
  c.strokeStyle=a(.75); c.lineWidth=2.5; c.beginPath(); c.moveTo(P,statsY); c.lineTo(W-P,statsY); c.moveTo(P,statsY+statH); c.lineTo(W-P,statsY+statH); c.stroke();
  const st=cardStats(d,t.fmtAmt), bw=(W-2*P)/4; c.font=`700 ${Math.round(44*s)}px ${SORA}`;
  const vsz=Math.min(...st.map(([l,v])=>fitFont(c,v,700,SORA,Math.round(44*s),bw-40)));
  st.forEach(([l,v],i)=>{ const bx=P+i*bw; if(i){ c.strokeStyle=a(.25); c.lineWidth=2; c.beginPath(); c.moveTo(bx,statsY+20); c.lineTo(bx,statsY+statH-20); c.stroke(); }
    c.fillStyle=a(.55); c.letterSpacing='1.5px'; fitFont(c,l,700,MAN,Math.round(19*s),bw-56); c.fillText(l,bx+(i?24:2),statsY+Math.round(46*s)); c.letterSpacing='0px';
    c.font=`700 ${vsz}px ${SORA}`; c.fillStyle=l==='BEST DAY'?acc:ink; c.fillText(v,bx+(i?24:2),statsY+statH-Math.round(30*s)); });
  // footer
  const name=(SH.showHandle&&SH.handle.trim())?SH.handle.trim().replace(/^@?/,'@'):'';
  if(name){ c.strokeStyle=ink; c.lineWidth=2.5; c.beginPath(); c.arc(P+24,footY+26,24,0,7); c.stroke(); c.fillStyle=ink; c.font=`700 24px ${SORA}`; c.textAlign='center'; c.fillText(name.charAt(1).toUpperCase(),P+24,footY+35); c.textAlign='left'; c.font=`700 28px ${MAN}`; c.fillText(name,P+62,footY+36); }
  c.textAlign='right'; c.fillStyle=a(.6); c.font=`600 23px ${MAN}`; c.fillText('Journaled with Tape',W-P,footY+24); c.font=`500 20px ${MAN}`; c.fillStyle=a(.45); c.fillText(d.pr.sub,W-P,footY+52); c.textAlign='left';
}

// ---------- ANIME (original manga-style artwork, no copyrighted characters) ----------
function drawAnime(cv,d){
  const [W,H]=SH_SIZES[SH.fmt]||SH_SIZES['4:5']; cv.width=W; cv.height=H; const c=cv.getContext('2d');
  const up=d.net>=0, s=Math.max(.78,Math.min(1.12,H/1350)), P=64, R=shRng(7), t=cardText(d), JP='"Noto Sans JP","Yu Gothic","Hiragino Sans","Meiryo",sans-serif';
  const pal=up?{b1:'#140c5a',b2:'#43138c',ray:'#ff4fa3',ray2:'#ffd93d',acc:'#22e6d3',ink:'#0a0620',paper:'#fff6d8',h1:'#ffffff',h2:'#ffe96b',tag:'利益'}
              :{b1:'#1b0a2c',b2:'#5e0f2d',ray:'#ff4d5e',ray2:'#9b5cff',acc:'#ff8e8e',ink:'#0a0620',paper:'#ffe9ee',h1:'#ffffff',h2:'#ffc3cd',tag:'損失'};
  const ink=pal.ink;
  let g=c.createLinearGradient(0,0,W,H); g.addColorStop(0,pal.b1); g.addColorStop(1,pal.b2); c.fillStyle=g; c.fillRect(0,0,W,H);
  const fx=W*.5, fy=H*.25, diag=Math.hypot(W,H);
  // sunburst rays
  for(let i=0;i<40;i+=2){ const a0=i/40*Math.PI*2, a1=(i+1)/40*Math.PI*2; c.fillStyle=pal.ray; c.globalAlpha=.2; c.beginPath(); c.moveTo(fx,fy); c.lineTo(fx+Math.cos(a0)*diag,fy+Math.sin(a0)*diag); c.lineTo(fx+Math.cos(a1)*diag,fy+Math.sin(a1)*diag); c.closePath(); c.fill(); }
  c.globalAlpha=1; const rg=c.createRadialGradient(fx,fy,0,fx,fy,W*.62); rg.addColorStop(0,pal.ray2+'4d'); rg.addColorStop(1,pal.ray2+'00'); c.fillStyle=rg; c.fillRect(0,0,W,H);
  // speed lines
  c.strokeStyle='#fff'; c.lineCap='round';
  for(let i=0;i<120;i++){ const a=R()*Math.PI*2, r0=W*(.6+R()*.22), len=W*(.05+R()*.2); c.globalAlpha=.05+R()*.15; c.lineWidth=1.5+R()*4; c.beginPath(); c.moveTo(fx+Math.cos(a)*r0,fy+Math.sin(a)*r0); c.lineTo(fx+Math.cos(a)*(r0+len),fy+Math.sin(a)*(r0+len)); c.stroke(); }
  c.globalAlpha=1;
  // halftone screentone corners
  const tone=(x0,y0,dx,dy)=>{ const st=24; c.fillStyle=pal.ray; c.globalAlpha=.32; for(let i=0;i<26;i++) for(let j=0;j<26;j++){ const k=1-Math.hypot(i,j)/26; if(k<=0) continue; c.beginPath(); c.arc(x0+dx*i*st,y0+dy*j*st,k*st*.4,0,7); c.fill(); } c.globalAlpha=1; };
  tone(0,H,1,-1); tone(W,H*.55,-1,1);
  // giant kanji watermark
  c.font=`900 ${Math.round(430*s)}px ${JP}`; c.fillStyle='#fff'; c.globalAlpha=.06; c.textAlign='center'; c.fillText(pal.tag,W*.5,H*.66); c.globalAlpha=1; c.textAlign='left';
  // sparkles + sakura petals
  c.fillStyle='#fff'; for(let i=0;i<18;i++){ c.globalAlpha=.45+R()*.55; star4(c,R()*W,R()*H*.92,6+R()*15); c.fill(); }
  c.fillStyle='#ffb3d3'; for(let i=0;i<14;i++){ c.globalAlpha=.6+R()*.4; petal(c,R()*W,R()*H,9+R()*11,R()*6.3); } c.globalAlpha=1;
  // comic panel helper (skewed box with hard shadow)
  const para=(x,y,w,h,sk,fill,lw,off)=>{ const path=(ox,oy)=>{ c.beginPath(); c.moveTo(x+sk+ox,y+oy); c.lineTo(x+w+sk+ox,y+oy); c.lineTo(x+w+ox,y+h+oy); c.lineTo(x+ox,y+h+oy); c.closePath(); };
    path(off,off); c.fillStyle=ink; c.fill(); path(0,0); c.fillStyle=fill; c.fill(); c.lineJoin='round'; c.lineWidth=lw; c.strokeStyle=ink; c.stroke(); };
  c.textBaseline='alphabetic';
  // header labels
  para(P,P,196,64,14,pal.ray2,6,7); c.fillStyle=ink; c.font=`900 38px ${SORA}`; c.textAlign='center'; c.fillText('TAPE',P+98+7,P+45);
  const lab=d.pr.label.toUpperCase(); c.font=`800 24px ${MAN}`; c.letterSpacing='2px'; const lw=c.measureText(lab).width+56; para(W-P-lw-14,P+2,lw,58,14,pal.paper,6,7); c.fillStyle=ink; c.fillText(lab,W-P-lw/2-14+7,P+40); c.letterSpacing='0px'; c.textAlign='left';
  let y=P+64+Math.round(H*.05);
  // tag above number
  c.font=`900 ${Math.round(26*s)}px ${MAN}`; c.letterSpacing='4px'; const tw0=c.measureText(t.label).width+46; para(P+6,y,tw0,Math.round(46*s),10,ink,4,0); c.fillStyle=pal.acc; c.fillText(t.label,P+6+26,y+Math.round(33*s)); c.letterSpacing='0px'; y+=Math.round(46*s)+Math.round(H*.03);
  // number inside an impact burst
  const hs=fitFont(c,t.heroTxt,900,SORA,Math.round(184*s),W-2*P-70), bcx=W/2, bcy=y+hs*.5;
  const burst=(rx,ry,spikes,seed,fill,lw)=>{ const r2=shRng(seed); c.beginPath(); for(let i=0;i<spikes*2;i++){ const a=i/(spikes*2)*Math.PI*2, k=i%2?.8:1+(r2()*.1); const px=bcx+Math.cos(a)*rx*k, py=bcy+Math.sin(a)*ry*k; i?c.lineTo(px,py):c.moveTo(px,py); } c.closePath(); c.fillStyle=fill; c.fill(); c.lineJoin='round'; c.lineWidth=lw; c.strokeStyle=ink; c.stroke(); };
  burst(W*.46,hs*.92,22,3,pal.ray2,8); burst(W*.405,hs*.72,22,3,pal.ray,6);
  c.save(); c.translate(bcx,bcy+hs*.32); c.transform(1,0,-.12,1,0,0); c.textAlign='center'; c.font=`900 ${hs}px ${SORA}`; c.lineJoin='round';
  c.lineWidth=hs*.15; c.strokeStyle=ink; c.strokeText(t.heroTxt,hs*.045,hs*.05); c.fillStyle=ink; c.fillText(t.heroTxt,hs*.045,hs*.05);
  c.strokeText(t.heroTxt,0,0); const tg=c.createLinearGradient(0,-hs*.7,0,hs*.1); tg.addColorStop(0,pal.h1); tg.addColorStop(1,pal.h2); c.fillStyle=tg; c.fillText(t.heroTxt,0,0); c.restore();
  y=bcy+hs*.92+Math.round(H*.012);
  if(t.showPct&&t.showAmt){ const as=Math.round(60*s); c.save(); c.translate(W/2,y+as*.82); c.transform(1,0,-.12,1,0,0); c.textAlign='center'; c.font=`900 ${as}px ${SORA}`; c.lineJoin='round'; c.lineWidth=as*.2; c.strokeStyle=ink; c.strokeText(t.fmtAmt(d.net),0,0); c.fillStyle=pal.paper; c.fillText(t.fmtAmt(d.net),0,0); c.restore(); y+=as*1.05; }
  y+=Math.round(H*.02);
  const footY=H-P-56, statH=Math.round(124*s), statsY=footY-Math.round(H*.035)-statH, cy=y, ch=Math.max(150,Math.min(Math.round(H*(H>1500?.4:.3)),statsY-Math.round(H*.035)-cy)), cx=P+8, cw=W-2*P-16;
  const imgOn=!!(SH_IMG&&(SH_IMG.width||SH_IMG.naturalWidth)), pw=imgOn?Math.round(cw*.6):cw;
  // curve in a tilted comic panel
  c.save(); c.translate(W/2,cy+ch/2); c.rotate(-.012); c.translate(-W/2,-(cy+ch/2));
  c.fillStyle=ink; rr(c,cx+10,cy+10,pw,ch,18); c.fill(); c.fillStyle=pal.paper; rr(c,cx,cy,pw,ch,18); c.fill();
  c.save(); rr(c,cx,cy,pw,ch,18); c.clip(); c.strokeStyle=ink; c.globalAlpha=.07; c.lineWidth=2; for(let k=-ch;k<pw;k+=22){ c.beginPath(); c.moveTo(cx+k,cy+ch); c.lineTo(cx+k+ch,cy); c.stroke(); } c.globalAlpha=1;
  if(d.pts.length>=2){ const m=curveMap(d,cx+34,cy+30,pw-68,ch-60);
    smoothPath(c,d,m); c.lineTo(m.X(d.pts[d.pts.length-1].t),cy+ch); c.lineTo(m.X(d.pts[0].t),cy+ch); c.closePath(); c.fillStyle=pal.acc+'55'; c.fill();
    smoothPath(c,d,m); c.lineJoin='round'; c.lineWidth=17; c.strokeStyle=ink; c.stroke(); c.lineWidth=8; c.strokeStyle=up?'#ff4fa3':'#ff4d5e'; c.stroke();
    const lp=d.pts[d.pts.length-1]; star4(c,m.X(lp.t),m.Y(lp.v),34); c.fillStyle=pal.ray2; c.fill(); c.lineWidth=6; c.strokeStyle=ink; c.stroke();
  } else { c.fillStyle=ink; c.font=`800 ${Math.round(28*s)}px ${MAN}`; c.textAlign='center'; c.fillText('No closed trades yet',W/2,cy+ch/2); c.textAlign='left'; }
  c.restore(); c.lineWidth=8; c.strokeStyle=ink; rr(c,cx,cy,pw,ch,18); c.stroke(); c.restore();
  // optional character image (the user's own art): pops out beside the chart panel
  if(imgOn){ const iw0=SH_IMG.width||SH_IMG.naturalWidth, ih0=SH_IMG.height||SH_IMG.naturalHeight, x0=cx+pw+16, avail=W-P*.5-x0, hmax=ch+Math.round(H*.13), k=Math.min(avail/iw0,hmax/ih0), iw=iw0*k, ih=ih0*k, ix=x0+(avail-iw)/2, iy=cy+ch-ih+Math.round(26*s);
    c.save(); c.shadowColor=ink; c.shadowOffsetX=10; c.shadowOffsetY=10; c.shadowBlur=0; c.drawImage(SH_IMG,ix,iy,iw,ih); c.restore(); }
  // stats as comic parallelograms
  const st=cardStats(d,t.fmtAmt), gap=22, bw=(W-2*P-3*gap-14)/4, fills=[pal.paper,pal.ray2,pal.acc,pal.ray];
  c.font=`900 ${Math.round(42*s)}px ${SORA}`; const vsz=Math.min(...st.map(([l,v])=>fitFont(c,v,900,SORA,Math.round(42*s),bw-44)));
  st.forEach(([l,v],i)=>{ const bx=P+i*(bw+gap); para(bx,statsY,bw,statH,14,fills[i],6,8);
    c.fillStyle=ink; c.letterSpacing='1px'; fitFont(c,l,800,MAN,Math.round(18*s),bw-60); c.fillText(l,bx+30,statsY+Math.round(42*s)); c.letterSpacing='0px'; c.font=`900 ${vsz}px ${SORA}`; c.fillText(v,bx+26,statsY+statH-Math.round(28*s)); });
  // footer
  const name=(SH.showHandle&&SH.handle.trim())?SH.handle.trim().replace(/^@?/,'@'):'';
  if(name){ c.font=`800 28px ${MAN}`; const nw=c.measureText(name).width+50; para(P,footY,nw,52,12,ink,4,0); c.fillStyle=pal.acc; c.fillText(name,P+25+6,footY+36); }
  c.textAlign='right'; c.fillStyle='#fff'; c.font=`800 24px ${MAN}`; c.letterSpacing='1px'; c.fillText('JOURNALED WITH TAPE',W-P,footY+24); c.letterSpacing='0px'; c.globalAlpha=.8; c.font=`600 21px ${MAN}`; c.fillText(d.pr.sub,W-P,footY+52); c.globalAlpha=1; c.textAlign='left';
}

// ---------- modal ----------
let _shRaf=0;
async function renderShare(){
  const cv=document.getElementById('shareCanvas'); if(!cv) return;
  try{ await Promise.all([document.fonts.load('800 100px Sora'),document.fonts.load('700 30px Sora'),document.fonts.load('700 30px Manrope'),document.fonts.load('500 24px Manrope')]); }catch(e){}
  const d=cardData(); drawCard(cv,d);
  const sb=document.getElementById('shStart'); if(sb) sb.placeholder=d.derived?`Auto: $${Math.round(d.derived).toLocaleString()}`:'Optional, for % return';
  const warn=document.getElementById('shWarn'); if(warn) warn.textContent=(SH.showPct&&d.pct==null&&!SH_TRADE)?'Enter your starting balance to show a % return.':'';
}
function queueShare(){ cancelAnimationFrame(_shRaf); _shRaf=requestAnimationFrame(renderShare); }
function closeShare(){ SH_TRADE=null; const o=document.getElementById('shareOverlay'); if(o){ o.classList.add('out'); setTimeout(()=>o.remove(),180); } }
function shBlob(){ return new Promise(r=>document.getElementById('shareCanvas').toBlob(r,'image/png')); }
function openShare(){
  if(document.getElementById('shareOverlay')) return;
  const seg=(k,items)=>`<div class="opt-row">${items.map(([v,l])=>`<button class="opt" data-sh="${k}" data-val="${v}">${l}</button>`).join('')}</div>`;
  const tog=(k,l)=>`<label class="sh-toggle"><input type="checkbox" data-shc="${k}"><span>${l}</span></label>`;
  const o=document.createElement('div'); o.id='shareOverlay'; o.className='share-overlay';
  o.innerHTML=`<div class="share-modal"><div class="share-preview"><canvas id="shareCanvas"></canvas></div>
    <div class="share-controls"><div class="flex items-start justify-between"><h3 class="font-display">${SH_TRADE?'Share this trade':'Share your month'}</h3><button id="shClose" class="sh-x" aria-label="Close">×</button></div>
      <div id="shPeriodWrap"><h4>Period</h4>${seg('period',[['month','This month'],['last','Last month'],['30','30 days'],['custom','Pick…']])}<input type="month" id="shMonth" class="sh-input hidden"></div>
      <h4>Format</h4>${seg('fmt',[['4:5','Post 4:5'],['1:1','Square'],['9:16','Story']])}
      <h4>Style</h4>${seg('theme',[['dark','Dark'],['neon','Neon'],['light','Light'],['lines','Line art'],['anime','Anime']])}
      <div id="shImgRow" class="sh-img hidden"><label class="sh-btn sh-file">Add your character image<input id="shImg" type="file" accept="image/*" hidden></label><button id="shImgClear" class="sh-btn">Remove</button><p class="sh-tip">Tip: a transparent PNG cut-out looks best. Stays on your device.</p></div>
      <h4>Show</h4><div class="sh-toggles">${tog('showAmt','Profit amount')}${tog('showPct','Return %')}${tog('showHandle','Handle')}</div>
      <div class="sh-fields"><label>Handle<input id="shHandle" class="sh-input" placeholder="yourname"></label><label>Starting balance ($)<input id="shStart" type="number" min="0" step="any" class="sh-input"></label></div>
      <p id="shWarn" class="sh-warn"></p>
      <div class="sh-actions"><button id="shDl" class="sh-btn primary">Download PNG</button><button id="shCopy" class="sh-btn">Copy image</button><button id="shShare" class="sh-btn">Share…</button></div></div></div>`;
  document.body.appendChild(o);
  const sync=()=>{ o.querySelectorAll('[data-sh]').forEach(b=>b.setAttribute('aria-pressed',String(SH[b.dataset.sh]===b.dataset.val)));
    o.querySelectorAll('[data-shc]').forEach(c=>{ c.checked=!!SH[c.dataset.shc]; }); document.getElementById('shMonth').classList.toggle('hidden',SH.period!=='custom'); document.getElementById('shImgRow').classList.toggle('hidden',SH.theme!=='anime'); };
  const mi=document.getElementById('shMonth'); if(!SH.month){ const n=new Date(); SH.month=`${n.getFullYear()}-${String(n.getMonth()+1).padStart(2,'0')}`; } mi.value=SH.month;
  document.getElementById('shHandle').value=SH.handle; document.getElementById('shStart').value=SH.startBal;
  o.addEventListener('click',async e=>{
    if(e.target===o||e.target.closest('#shClose')) return closeShare();
    const b=e.target.closest('[data-sh]'); if(b){ SH[b.dataset.sh]=b.dataset.val; shSave(); sync(); queueShare(); return; }
    if(e.target.closest('#shImgClear')){ SH_IMG=null; queueShare(); return; }
    if(e.target.closest('#shDl')){ const bl=await shBlob(), a=document.createElement('a'); a.href=URL.createObjectURL(bl); a.download=`tape-${periodRange().label.toLowerCase().replace(/[^a-z0-9]+/g,'-')}.png`; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),4000); return; }
    if(e.target.closest('#shCopy')){ try{ await navigator.clipboard.write([new ClipboardItem({'image/png':await shBlob()})]); toast('Image copied'); }catch(x){ toast('Copy is not supported here. Use Download instead.','error'); } return; }
    if(e.target.closest('#shShare')){ try{ const f=new File([await shBlob()],'tape-card.png',{type:'image/png'}); if(navigator.canShare&&navigator.canShare({files:[f]})) await navigator.share({files:[f],title:'My trading month'}); else toast('Sharing is not supported here. Use Download instead.','error'); }catch(x){} }
  });
  o.addEventListener('change',e=>{ if(e.target.id==='shImg'&&e.target.files&&e.target.files[0]){ const im=new Image(), url=URL.createObjectURL(e.target.files[0]); im.onload=()=>{ SH_IMG=im; queueShare(); URL.revokeObjectURL(url); }; im.src=url; return; } const c=e.target.closest('[data-shc]'); if(c){ SH[c.dataset.shc]=c.checked; if(!SH.showAmt&&!SH.showPct){ SH.showAmt=true; } shSave(); sync(); queueShare(); } if(e.target===mi){ SH.month=mi.value; shSave(); queueShare(); } });
  o.addEventListener('input',e=>{ if(e.target.id==='shHandle'){ SH.handle=e.target.value; shSave(); queueShare(); } if(e.target.id==='shStart'){ SH.startBal=e.target.value; shSave(); queueShare(); } });
  if(SH_TRADE){ document.getElementById('shPeriodWrap').style.display='none'; }
  sync(); queueShare();
}
function openTradeShare(t,res){
  const p=pnl(t); if(p===null){ toast('Only closed trades can be shared','error'); return; }
  const R=typeof rMultiple==='function'?rMultiple(t):null, ts=t.ts||0, te=t.closeTs||ts, dir=t.direction==='long'?1:-1, pts=[{t:ts,v:0}];
  if(res&&res.candles&&res.candles.length) res.candles.filter(c=>c.t+res.intervalMs>ts&&c.t<te).forEach(c=>pts.push({t:c.t+res.intervalMs/2,v:(c.c-t.entry)*dir*t.qty}));
  pts.push({t:Math.max(te,ts+1),v:p});
  const fp=v=>v==null?'—':v>=100?Number(v).toLocaleString('en-US',{maximumFractionDigits:2}):String(v);
  SH_TRADE={pr:{label:`${t.symbol} ${String(t.direction).toUpperCase()}`,sub:t.date||''},n:1,net:p,wins:p>0?1:0,losses:p<0?1:0,winRate:null,pf:null,best:null,pts,startBal:null,pct:null,derived:null,
    stats:[['ENTRY',fp(t.entry)],['EXIT',fp(t.exit)],['R MULTIPLE',R==null?'—':`${R>=0?'+':''}${R.toFixed(2)}R`],['HELD',t.closeTs&&t.ts?fmtDur(t.closeTs-t.ts):'—']]};
  openShare();
}
document.addEventListener('click',e=>{ if(e.target.closest&&e.target.closest('#shareBtn')) openShare(); });
document.addEventListener('keydown',e=>{ if(e.key==='Escape') closeShare(); });
