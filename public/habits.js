// Insights for the review page: similar trades, pattern warnings, habit report, weekly review, PDF export.
const HB_WEEK_KEY='tape_weekly_v1';
const hbClosed=t=>pnl(t)!==null;
const hbTs=t=>t.closeTs||t.ts||Date.parse((t.date||'')+'T'+(t.time||'00:00'))||0;
const hbR=t=>(typeof rMultiple==='function'?rMultiple(t):null);
const hbEmo=t=>{ const e=t.emotions||{}; return [...new Set([...(e.pre||[]),...(e.during||[])])]; };
function hbStats(list){
  const ps=list.map(pnl), n=ps.length, wins=ps.filter(x=>x>0).length, total=ps.reduce((s,x)=>s+x,0), rs=list.map(hbR).filter(x=>x!==null);
  return {n,wins,wr:n?wins/n*100:null,total,avg:n?total/n:null,avgR:rs.length?rs.reduce((a,b)=>a+b,0)/rs.length:null};
}
function similarTrades(t){
  const closed=trades.filter(x=>x.id!==t.id&&hbClosed(x));
  const tries=[
    [`the same setup on ${t.symbol}`,x=>t.strategy&&x.strategy===t.strategy&&x.symbol===t.symbol],
    ['the same setup',x=>t.strategy&&x.strategy===t.strategy],
    [`${t.direction==='long'?'longs':'shorts'} on ${t.symbol}`,x=>x.symbol===t.symbol&&x.direction===t.direction],
    [`trades on ${t.symbol}`,x=>x.symbol===t.symbol]];
  for(const [label,fn] of tries){ const list=closed.filter(fn); if(list.length>=3) return {label,list:list.sort((a,b)=>hbTs(b)-hbTs(a)),stats:hbStats(list)}; }
  return null;
}
function detectPatterns(){
  const out=[], closed=trades.filter(hbClosed).sort((a,b)=>hbTs(a)-hbTs(b)); if(closed.length<6) return out;
  const overall=hbStats(closed).wr;
  const after=[]; for(let i=2;i<closed.length;i++) if(pnl(closed[i-1])<0&&pnl(closed[i-2])<0) after.push(closed[i]);
  if(after.length>=5){ const s=hbStats(after); if(s.wr<overall-15) out.push({level:'warn',text:`After two losses in a row you win only ${s.wr.toFixed(0)}% of trades (vs ${overall.toFixed(0)}% normally). Consider stopping for the day.`}); }
  const wk=Date.now()-7*864e5, recent=closed.filter(t=>hbTs(t)>=wk);
  [['revenge','revenge'],['fomo','FOMO'],['fear','fear-driven'],['greed','greedy']].forEach(([k,l])=>{ const n=recent.filter(t=>hbEmo(t).includes(k)).length; if(n>=2) out.push({level:'warn',text:`${n} ${l} trades in the last 7 days.`}); });
  const rv=closed.filter(t=>t.rules&&Object.keys(t.rules).length).slice(-15);
  if(rv.length>=5){ const names=new Set(); rv.forEach(t=>Object.keys(t.rules).forEach(k=>names.add(k)));
    names.forEach(k=>{ const ans=rv.filter(t=>t.rules[k]!==undefined), no=ans.filter(t=>t.rules[k]===false).length; if(ans.length>=5&&no/ans.length>=.3) out.push({level:'info',text:`You broke "${k}" on ${no} of your last ${ans.length} reviewed trades.`}); }); }
  const today=localDay(Date.now()), todayN=closed.filter(t=>closeDay(t)===today).length, days={}; closed.forEach(t=>{ const d=closeDay(t); days[d]=(days[d]||0)+1; });
  const avgDay=closed.length/Math.max(1,Object.keys(days).length);
  if(todayN>=Math.max(5,Math.ceil(avgDay*1.8))) out.push({level:'warn',text:`${todayN} trades today, well above your usual ${avgDay.toFixed(1)} per day. Possible overtrading.`});
  const ses={}; closed.forEach(t=>{ const s=t.session||(typeof sessionFor==='function'?sessionFor(t.time):'?'); (ses[s]=ses[s]||[]).push(t); });
  const worst=Object.entries(ses).filter(([s,l])=>l.length>=5).map(([s,l])=>[s,hbStats(l)]).filter(([s,st])=>st.total<0).sort((a,b)=>a[1].total-b[1].total)[0];
  if(worst) out.push({level:'info',text:`Your ${worst[0]} session trades are net ${fmtMoney(worst[1].total)} over ${worst[1].n} trades.`});
  return out.slice(0,5);
}
function reviewStreak(){
  const days=new Set(trades.filter(t=>t.reviewedAt).map(t=>localDay(t.reviewedAt))); let n=0, d=Date.now();
  if(!days.has(localDay(d))) d-=864e5;
  while(days.has(localDay(d))){ n++; d-=864e5; } return n;
}

// ---------- habit report + weekly review ----------
function hbGroup(list,keyFn){ const m={}; list.forEach(t=>{ (keyFn(t)||[]).forEach(k=>{ (m[k]=m[k]||[]).push(t); }); }); return Object.entries(m).map(([k,l])=>({k,...hbStats(l)})).sort((a,b)=>a.total-b.total); }
function hbBars(rows,labelFn){
  if(!rows.length) return '<p class="hb-empty">Nothing here yet. Fill in this part of your reviews to see it.</p>';
  const max=Math.max(...rows.map(r=>Math.abs(r.total)),1);
  return rows.map(r=>`<div class="hb-row"><span class="hb-k">${labelFn?labelFn(r.k):escHtml(r.k)}<small>${r.n} trade${r.n===1?'':'s'} · ${r.wr.toFixed(0)}% win</small></span><span class="hb-bar"><i class="${r.total>=0?'pos':'neg'}" style="width:${Math.max(3,Math.abs(r.total)/max*100).toFixed(1)}%"></i></span><b class="hb-v ${r.total>=0?'text-gain':'text-loss'}">${fmtMoney(r.total)}</b></div>`).join('');
}
function openHabits(){
  closeHabits();
  const closed=trades.filter(hbClosed), rev=closed.filter(t=>t.reviewed||t.notes);
  const pct=closed.length?Math.round(rev.length/closed.length*100):0;
  const ratings=rev.map(t=>t.execRating).filter(Boolean), avgEx=ratings.length?ratings.reduce((a,b)=>a+b,0)/ratings.length:null;
  const emoLabel=k=>{ const m=(typeof RV_EMOTIONS!=='undefined'?RV_EMOTIONS:[]).find(e=>e[0]===k); return m?m[1]:escHtml(k); };
  const mistakes=hbGroup(rev,t=>t.mistakes), emos=hbGroup(rev,t=>(t.emotions&&t.emotions.pre)||[]), grades=hbGroup(rev,t=>t.grade?[t.grade]:[]), setups=hbGroup(rev,t=>t.strategy?[t.strategy]:[]);
  const ruleNames=new Set(); rev.forEach(t=>Object.keys(t.rules||{}).forEach(k=>ruleNames.add(k)));
  const rules=[...ruleNames].map(k=>{ const ans=rev.filter(t=>t.rules&&t.rules[k]!==undefined), yes=ans.filter(t=>t.rules[k]===true).length; return {k,n:ans.length,pct:ans.length?yes/ans.length*100:0}; });
  const wk=Date.now()-7*864e5, week=rev.filter(t=>hbTs(t)>=wk), lessons=week.filter(t=>t.lesson);
  let goals=''; try{ goals=(JSON.parse(localStorage.getItem(HB_WEEK_KEY)||'{}').goals)||''; }catch(e){}
  const pats=detectPatterns();
  const o=document.createElement('div'); o.id='hbOverlay'; o.className='rv-overlay hb';
  o.innerHTML=`<div class="rv-panel hb-panel"><header class="rv-head"><div class="rv-headtxt"><h2 class="font-display">Habits &amp; weekly review</h2><p>${rev.length} reviewed trades · ${pct}% of all closed trades · 🔥 ${reviewStreak()}-day review streak${avgEx?` · avg execution ${avgEx.toFixed(1)}/5`:''}</p></div><div class="rv-headbtns"><button data-hb="close" aria-label="Close">×</button></div></header>
    <div class="hb-body">
      <section class="rv-card"><h3>Warnings</h3>${pats.length?pats.map(p=>`<p class="hb-pat ${p.level}">${p.level==='warn'?'⚠️':'💡'} ${escHtml(p.text)}</p>`).join(''):'<p class="hb-empty">No warning patterns found. Keep reviewing to unlock more.</p>'}</section>
      <section class="rv-card"><h3>Your mistakes, ranked by P&amp;L</h3>${hbBars(mistakes,escHtml)}</section>
      <section class="rv-card"><h3>P&amp;L by emotion before entry</h3>${hbBars(emos,emoLabel)}</section>
      <section class="rv-card"><h3>Setup grade</h3>${hbBars(grades,k=>'Grade '+escHtml(k))}</section>
      <section class="rv-card"><h3>Setups</h3>${hbBars(setups.slice(-8),escHtml)}</section>
      <section class="rv-card"><h3>Rule adherence</h3>${rules.length?rules.map(r=>`<div class="hb-row"><span class="hb-k">${escHtml(r.k)}<small>${r.n} answered</small></span><span class="hb-bar"><i class="${r.pct>=70?'pos':'neg'}" style="width:${Math.max(3,r.pct).toFixed(0)}%"></i></span><b class="hb-v">${r.pct.toFixed(0)}%</b></div>`).join(''):'<p class="hb-empty">Answer the rules checklist in your reviews to see this.</p>'}</section>
      <section class="rv-card hb-wide"><h3>This week's lessons</h3>${lessons.length?lessons.map(t=>`<p class="hb-lesson"><b>${escHtml(t.symbol)} ${escHtml(t.direction)}</b> <span class="${pnl(t)>=0?'text-gain':'text-loss'}">${fmtMoney(pnl(t))}</span><br>${escHtml(t.lesson)}</p>`).join(''):'<p class="hb-empty">No lessons written in the last 7 days.</p>'}
        <h3 style="margin-top:16px">Goals for next week</h3><textarea id="hbGoals" class="rv-input rv-ta" rows="3" placeholder="e.g. Max 3 trades a day. No trades after two losses.">${escHtml(goals)}</textarea></section>
    </div></div>`;
  document.body.appendChild(o);
  o.addEventListener('click',e=>{ if(e.target===o||e.target.closest('[data-hb=close]')) closeHabits(); });
  o.querySelector('#hbGoals').addEventListener('input',e=>{ try{ localStorage.setItem(HB_WEEK_KEY,JSON.stringify({goals:e.target.value})); }catch(x){} });
}
function closeHabits(){ const o=document.getElementById('hbOverlay'); if(o) o.remove(); }
document.addEventListener('keydown',e=>{ if(e.key==='Escape') closeHabits(); });

// ---------- export one review as a printable page (save as PDF from the print dialog) ----------
function exportTradePdf(t,win){
  const p=pnl(t), R=hbR(t), rules=Object.entries(t.rules||{}), emo=t.emotions||{};
  const sec=(h,v)=>v?`<h3>${h}</h3><p>${escHtml(v).replace(/\n/g,'<br>')}</p>`:'';
  const html=`<!doctype html><html><head><meta charset="utf-8"><title>${escHtml(t.symbol)} review</title><style>
    body{font:14px/1.5 -apple-system,Segoe UI,Roboto,sans-serif;color:#111;margin:32px auto;max-width:760px}h1{margin:0}h3{margin:18px 0 4px;font-size:13px;text-transform:uppercase;letter-spacing:.06em;color:#666}
    .pnl{font-size:34px;font-weight:800;color:${p>=0?'#0a8f5b':'#d2354a'}}.g{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:12px 0}.g div{border:1px solid #ddd;border-radius:8px;padding:8px}.g small{display:block;color:#777;font-size:11px;text-transform:uppercase}
    img{max-width:100%;border:1px solid #ddd;border-radius:8px;margin:6px 0}.chip{display:inline-block;border:1px solid #ccc;border-radius:99px;padding:2px 9px;margin:2px;font-size:12px}</style></head><body>
    <h1>${escHtml(t.symbol)} · ${escHtml(t.direction)}</h1><div style="color:#777">${escHtml(t.broker||'Manual')} · ${escHtml(t.date||'')} ${escHtml(t.time||'')}</div>
    <div class="pnl">${p==null?'Open':fmtMoney(p)}${R!=null?` <span style="font-size:16px">(${R>=0?'+':''}${R.toFixed(2)}R)</span>`:''}</div>
    <div class="g"><div><small>Entry</small>${escHtml(t.entry)}</div><div><small>Exit</small>${t.exit==null?'—':escHtml(t.exit)}</div><div><small>Quantity</small>${escHtml(t.qty)}</div><div><small>Fees</small>${escHtml(t.fees||0)}</div></div>
    ${t.strategy?`<h3>Setup</h3><span class="chip">${escHtml(t.strategy)}</span>${t.grade?`<span class="chip">Grade ${escHtml(t.grade)}</span>`:''}${(t.tags||[]).map(x=>`<span class="chip">${escHtml(x)}</span>`).join('')}`:''}
    ${(emo.pre||[]).length||(emo.during||[]).length||(emo.after||[]).length?`<h3>Mindset</h3>${['pre','during','after'].map(k=>(emo[k]||[]).length?`<div><b>${k}:</b> ${(emo[k]).map(x=>`<span class="chip">${escHtml(x)}</span>`).join('')}</div>`:'').join('')}`:''}
    ${t.execRating?`<h3>Execution</h3><div>${'★'.repeat(t.execRating)}${'☆'.repeat(5-t.execRating)}</div>`:''}
    ${rules.length?`<h3>Rules</h3>${rules.map(([k,v])=>`<div>${v?'✅':'❌'} ${escHtml(k)}</div>`).join('')}`:''}
    ${(t.mistakes||[]).length?`<h3>Mistakes</h3>${t.mistakes.map(x=>`<span class="chip">${escHtml(x)}</span>`).join('')}`:''}
    ${sec('What went well',t.wentWell)}${sec('What went wrong',t.wentWrong)}${sec('Lesson',t.lesson)}${sec('If I could redo it',t.redo)}${sec('Notes',t.notes)}
    ${(t.shots||[]).map(s=>`<img src="${s.src}">`).join('')}
    </body></html>`;
  const w=win||window.open('','_blank'); if(!w){ toast('Allow pop-ups to export the PDF','error'); return; } w.document.write(html); w.document.close(); setTimeout(()=>{ try{ w.focus(); w.print(); }catch(e){} },500);
}
