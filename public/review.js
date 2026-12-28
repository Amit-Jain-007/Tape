// ===== Trade review page (replaces the old Edit trade form) =====
const RV_EMOTIONS=[['calm','😌 Calm'],['confident','😎 Confident'],['focused','🎯 Focused'],['fomo','😰 FOMO'],['fear','😨 Fear'],['greed','🤑 Greed'],['revenge','😡 Revenge'],['bored','😴 Bored'],['tired','🥱 Tired']];
const RV_TAGS=['Trend','Range','News','Breakout','Reversal','High volatility','Low volume'];
const RV_RULES_DEFAULT=['Followed my entry rules','Stop placed before entry','Risk within my plan','Within my daily loss limit','Exited by plan (no panic)'];
const RV_MISTAKES_DEFAULT=['Chased entry','Moved stop','Oversized','Exited early','Held too long','No plan','Revenge trade','Overtraded'];
const RV_PROMPTS={wentWell:['I followed my plan when…','The best decision was…','My read of the market was right because…'],wentWrong:['I broke my plan when…','I should have waited for…','The mistake that cost me most was…'],lesson:['Next time I will…','The one thing to remember:'],redo:['I would enter at…','I would size it…']};
const RV_FIELDS=[['wentWell','What went well'],['wentWrong','What went wrong'],['lesson','Lesson in one line'],['redo','If I could redo it'],['notes','Notes']];
const RV_LOCKED=['symbol','direction','entry','exit','qty','fees','entryAt','exitAt'];
const RV_HIST=['symbol','direction','asset_class','timeframe','entry','exit','qty','fees','stop','target','plannedEntry','strategy','grade','tags','emotions','rules','mistakes','noMistakes','execRating','wentWell','wentWrong','lesson','redo','notes'];
let RV=null, _rvT=null;
const rvEl=id=>document.getElementById(id);
const rvGetList=(k,d)=>{ try{ const v=JSON.parse(localStorage.getItem(k)); if(Array.isArray(v)&&v.length) return v; }catch(e){} return d.slice(); };
const rvSetList=(k,v)=>{ try{ localStorage.setItem(k,JSON.stringify(v)); }catch(e){} };
const rvRules=()=>rvGetList('tape_rules_v1',RV_RULES_DEFAULT), rvMistakes=()=>rvGetList('tape_mistakes_v1',RV_MISTAKES_DEFAULT);
const rvSetups=()=>[...new Set([...rvGetList('tape_setups_v1',[]).filter(Boolean),...trades.map(t=>t.strategy).filter(Boolean)])];
const rvSynced=t=>!!(t&&t.broker&&t.broker!=='Manual');
const rvUnreviewed=t=>pnl(t)!==null&&(t.notes===null||t.notes===undefined)&&!t.reviewed;
const rvChip=(g,v,on,label,extra)=>`<button type="button" class="rv-chip${extra||''}" data-g="${g}" data-v="${escHtml(v)}" aria-pressed="${!!on}">${label==null?escHtml(v):label}</button>`;
const rvFmt=v=>{ v=rvNum(v); return v==null?'—':v>=100?v.toLocaleString('en-US',{maximumFractionDigits:2}):v.toLocaleString('en-US',{maximumFractionDigits:6}); };

function rvMakeDraft(t){
  const d=t?JSON.parse(JSON.stringify(t)):{symbol:'',direction:'long',asset_class:'crypto',timeframe:'intraday',entry:'',exit:'',qty:'',fees:0,broker:'Manual',notes:''};
  d.entryAt=t?(t.ts?toLocalInput(new Date(t.ts)):`${t.date}T${t.time||'00:00'}`):toLocalInput(new Date());
  d.exitAt=t?(t.closeTs?toLocalInput(new Date(t.closeTs)):(t.exitAt||'')):'';
  d.emotions=Object.assign({pre:[],during:[],after:[]},d.emotions||{}); d.rules=d.rules||{}; d.mistakes=d.mistakes||[]; d.tags=d.tags||[];
  d.shots=d.shots&&d.shots.length?d.shots:(d.chart?[{id:'s0',src:d.chart,label:'Entry',v:1}]:[]);
  d.notes=d.notes||''; ['wentWell','wentWrong','lesson','redo','strategy'].forEach(k=>{ d[k]=d[k]||''; });
  ['stop','target','plannedEntry'].forEach(k=>{ if(d[k]==null) d[k]=''; }); if(d.exit==null) d.exit='';
  return d;
}
function rvNumsChanged(){ const o=RV.orig,d=RV.draft; return !o||['entry','exit','qty','fees'].some(k=>rvNum(o[k])!==rvNum(d[k]))||o.direction!==d.direction; }
function rvPnl(d){
  const o=RV.orig; if(o&&rvSynced(o)&&o.pnl_override!=null&&!rvNumsChanged()) return {v:o.pnl_override,src:'exchange'};
  const e=rvNum(d.entry),x=rvNum(d.exit),q=rvNum(d.qty),f=rvNum(d.fees)||0; if(e==null||x==null||q==null) return {v:null,src:''};
  return {v:(d.direction==='long'?(x-e):(e-x))*q-f,src:'calc'};
}
function rvMetrics(){
  const d=RV.draft, p=rvPnl(d), e=rvNum(d.entry), q=rvNum(d.qty), sl=rvNum(d.stop), tp=rvNum(d.target), pl=rvNum(d.plannedEntry);
  const ts=d.entryAt?new Date(d.entryAt).getTime():null, te=d.exitAt?new Date(d.exitAt).getTime():null;
  const risk=sl!=null&&e!=null&&q!=null?Math.abs(e-sl)*q:null, bal=(typeof capitalSlices==='function'?capitalSlices().reduce((s,x)=>s+x.v,0):0)||null;
  return {pnl:p.v,src:p.src,R:p.v!=null&&risk?p.v/risk:null,risk,riskPct:risk&&bal?risk/bal*100:null,rr:sl!=null&&tp!=null&&e!=null&&e!==sl?Math.abs(tp-e)/Math.abs(e-sl):null,
    dur:ts&&te&&te>ts?te-ts:null,session:ts?(d.session||sessionFor(utcTimeStr(ts))):null,slip:pl!=null&&e!=null&&q!=null?(d.direction==='long'?(e-pl):(pl-e))*q:null};
}

// ---------- shell ----------
function rvBuildShell(){
  if(rvEl('rvOverlay')) return;
  const o=document.createElement('div'); o.id='rvOverlay'; o.className='rv-overlay';
  o.innerHTML=`<div id="rvPanel" class="rv-panel" role="dialog" aria-modal="true" aria-label="Trade review">
    <header class="rv-head"><div class="rv-ring" id="rvRing"></div><div class="rv-headtxt"><h2 class="font-display" id="rvTitle"></h2><p id="rvSub"></p></div>
      <div class="rv-headbtns"><button data-rv="prev" title="Newer trade (Alt+←)">‹</button><button data-rv="next" title="Older trade (Alt+→)">›</button>
        <button data-rv="quick" class="quick" title="Followed my plan, no mistakes (Q)">✓ Followed plan</button><button data-rv="mistake" title="Jump to mistakes">✗ Mistake</button><button data-rv="habits">Habits</button><button data-rv="close" aria-label="Close">×</button></div></header>
    <div class="rv-body"><aside class="rv-left"><section class="rv-card" id="rvSummary"></section><section class="rv-card" id="rvData"></section><section class="rv-card" id="rvChart"></section><section class="rv-card" id="rvShots"></section></aside>
      <div class="rv-right"><section class="rv-card" id="rvSetup"></section><section class="rv-card" id="rvPsych"></section><section class="rv-card" id="rvExec"></section><section class="rv-card" id="rvNotes"></section><section class="rv-card" id="rvInsights"></section></div></div>
    <footer class="rv-foot"><span class="rv-status" id="rvStatus"></span><div class="rv-footbtns"><span class="relative"><button data-rv="history">History</button><div id="rvHist" class="rv-menu hidden"></div></span><button data-rv="share">Share trade</button><button data-rv="pdf">Export PDF</button><button data-rv="delete" class="danger">Delete</button>
      <button data-rv="save" class="ghost">Save</button><button data-rv="savenext" class="primary">Save &amp; next</button></div></footer>
    <input type="file" id="rvFile" accept="image/*" multiple hidden></div>`;
  document.body.appendChild(o);
  const P=rvEl('rvPanel');
  o.addEventListener('mousedown',e=>{ if(e.target===o) rvClose(); });
  P.addEventListener('click',rvOnClick); P.addEventListener('input',rvOnInput); P.addEventListener('change',rvOnChange);
  P.addEventListener('paste',e=>{ const items=[...(e.clipboardData&&e.clipboardData.items||[])].filter(i=>i.type.startsWith('image/')); if(items.length){ e.preventDefault(); rvAddFiles(items.map(i=>i.getAsFile()).filter(Boolean)); } });
  P.addEventListener('dragover',e=>{ if(e.dataTransfer&&[...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
  P.addEventListener('drop',e=>{ if(e.dataTransfer&&e.dataTransfer.files.length){ e.preventDefault(); rvAddFiles([...e.dataTransfer.files]); } });
  rvEl('rvFile').addEventListener('change',e=>{ rvAddFiles([...e.target.files]); e.target.value=''; });
  document.addEventListener('keydown',rvOnKey);
}

// ---------- open / close ----------
function openForm(id){ openReview(id||null); }
function openReview(id){
  const t=id?trades.find(x=>x.id===id):null; if(id&&!t) return;
  rvBuildShell(); rvFlushDraft();
  const unrev=trades.filter(rvUnreviewed).sort((a,b)=>hbTs(a)-hbTs(b));
  const order=(t&&rvUnreviewed(t))?unrev:trades.filter(x=>pnl(x)!==null).sort((a,b)=>hbTs(b)-hbTs(a));
  RV={id:t?t.id:null,isNew:!t,orig:t?JSON.parse(JSON.stringify(t)):null,draft:rvMakeDraft(t),locked:rvSynced(t),order:order.map(x=>x.id),restored:false,res:null,chartErr:'',insights:null};
  try{ const sd=JSON.parse(localStorage.getItem('tape_rvdraft_'+(RV.id||'new'))||'null'); if(sd&&sd.d){ const keep=RV.draft.shots; Object.assign(RV.draft,sd.d); RV.draft.shots=keep; RV.restored=true; } }catch(e){}
  RV.insights=RV.isNew?null:{similar:similarTrades(RV.draft),patterns:detectPatterns()};
  rvRenderAll(); rvEl('rvOverlay').classList.add('open'); document.body.classList.add('rv-open'); rvEl('rvPanel').scrollTop=0; rvEl('rvPanel').querySelector('.rv-body').scrollTop=0;
  rvLoadChart();
}
function rvClose(){ rvFlushDraft(); const o=rvEl('rvOverlay'); if(o) o.classList.remove('open'); document.body.classList.remove('rv-open'); closeHabits(); RV=null; }
function rvScheduleDraft(){ clearTimeout(_rvT); _rvT=setTimeout(rvFlushDraft,500); const s=rvEl('rvStatus'); if(s) s.textContent='Saving draft…'; }
function rvFlushDraft(){ clearTimeout(_rvT); if(!RV||!RV.dirty) return; try{ const d=Object.assign({},RV.draft); delete d.shots; localStorage.setItem('tape_rvdraft_'+(RV.id||'new'),JSON.stringify({t:Date.now(),d})); const s=rvEl('rvStatus'); if(s) s.textContent='Draft saved on this device ✓'; }catch(e){} }
function rvChanged(){ RV.dirty=true; rvRefreshSummary(); rvRefreshProgress(); rvRefreshMatrix(); rvScheduleDraft(); }

// ---------- rendering ----------
function rvRenderAll(){ rvRenderHead(); rvRefreshSummary(); rvRenderData(); rvRenderChart(); rvRenderShots(); rvRenderSetup(); rvRenderPsych(); rvRenderExec(); rvRenderNotes(); rvRenderInsights(); rvRefreshProgress(); rvRefreshMatrix();
  const s=rvEl('rvStatus'); s.innerHTML=RV.restored?'Unsaved draft restored · <button class="rv-link" data-rv="discard">Discard</button>':''; }
function rvRenderHead(){
  const d=RV.draft, i=RV.order.indexOf(RV.id), unrev=RV.orig&&rvUnreviewed(RV.orig);
  rvEl('rvTitle').textContent=RV.isNew?'Log a trade':`${d.symbol} · ${d.direction==='long'?'Long':'Short'}`;
  const st=reviewStreak(), pos=i>=0?`${unrev?'Review':'Trade'} ${i+1} of ${RV.order.length}${unrev?' to review':''}`:'New trade';
  rvEl('rvSub').textContent=`${pos}${st?` · 🔥 ${st}-day review streak`:''}`;
}
function rvRefreshSummary(){
  const d=RV.draft, m=rvMetrics(), tone=m.pnl==null?'':m.pnl>=0?'text-gain':'text-loss';
  const chips=[['R',m.R!=null?`${m.R>=0?'+':''}${m.R.toFixed(2)}R`:null],['Held',m.dur?fmtDur(m.dur):null],['Session',m.session],['Risk',m.risk!=null?fmtMoney(m.risk):null],['Risk % of balance',m.riskPct!=null?m.riskPct.toFixed(2)+'%':null],['Planned R:R',m.rr!=null?'1 : '+m.rr.toFixed(2):null],['Slippage',m.slip!=null?fmtMoney(-m.slip):null]].filter(c=>c[1]);
  rvEl('rvSummary').innerHTML=`<div class="rv-sum-top"><div><div class="rv-sym">${escHtml(d.symbol||'New trade')}</div><div class="rv-badges"><span class="rv-badge ${d.direction==='long'?'long':'short'}">${escHtml(d.direction)}</span><span class="rv-badge">${escHtml(d.broker||'Manual')}</span>${m.pnl==null?'<span class="rv-badge">Open</span>':''}</div></div>
    <div class="rv-pnlwrap"><div class="rv-pnl rv-money font-display ${tone}">${m.pnl==null?'—':(m.pnl>0?'+':'')+fmtMoney(m.pnl)}</div><small>${m.src==='exchange'?'Net P&amp;L from your exchange':m.src==='calc'?'Calculated from your numbers':''}</small></div></div>
    <div class="rv-metrics">${chips.map(([l,v])=>`<span><i>${l}</i><b class="${l==='R'?tone:''}">${escHtml(v)}</b></span>`).join('')}</div>`;
}
function rvInput(f,label,opts){
  opts=opts||{}; const locked=RV.locked&&RV_LOCKED.includes(f), v=RV.draft[f]==null?'':RV.draft[f];
  const attrs=`data-f="${f}" ${locked?'readonly disabled':''} ${opts.step?`step="${opts.step}"`:''}`;
  if(opts.select) return `<label class="rv-fld"><span>${label}${locked?' 🔒':''}</span><select class="rv-input" data-f="${f}" ${locked?'disabled':''}>${opts.select.map(([val,t])=>`<option value="${val}" ${v===val?'selected':''}>${t}</option>`).join('')}</select></label>`;
  return `<label class="rv-fld"><span>${label}${locked?' 🔒':''}</span><input class="rv-input" type="${opts.type||'text'}" value="${escHtml(v)}" ${attrs} ${opts.ph?`placeholder="${opts.ph}"`:''}></label>`;
}
function rvRenderData(){
  const sel=(a)=>a.map(x=>[x,x[0].toUpperCase()+x.slice(1)]);
  rvEl('rvData').innerHTML=`<div class="rv-cardhead"><h3>Trade data</h3>${RV.locked?'<button class="rv-link" data-rv="unlock">🔓 Unlock to edit</button>':''}</div>
    ${RV.locked?'<p class="rv-note">Entry, exit, size and fees come from your exchange and are locked so they can\'t be changed by accident.</p>':''}
    <div class="rv-grid">${rvInput('symbol','Symbol')}${rvInput('direction','Direction',{select:[['long','Long'],['short','Short']]})}${rvInput('asset_class','Asset class',{select:sel(['crypto','stocks','forex','futures','options','indices'])})}${rvInput('timeframe','Timeframe',{select:sel(['scalp','intraday','swing','position'])})}
    ${rvInput('entry','Entry price',{type:'number',step:'any'})}${rvInput('exit','Exit price',{type:'number',step:'any'})}${rvInput('qty','Quantity',{type:'number',step:'any'})}${rvInput('fees','Fees',{type:'number',step:'any'})}
    ${rvInput('entryAt','Entry time',{type:'datetime-local'})}${rvInput('exitAt','Exit time',{type:'datetime-local'})}${rvInput('stop','Stop loss',{type:'number',step:'any'})}${rvInput('target','Target',{type:'number',step:'any'})}${rvInput('plannedEntry','Planned entry',{type:'number',step:'any',ph:'optional'})}</div>`;
}
function rvRenderSetup(){
  const d=RV.draft, setups=rvSetups(), sug=rvSuggest();
  rvEl('rvSetup').innerHTML=`<div class="rv-cardhead"><h3>Setup</h3><button class="rv-link" data-rv="copylast">Copy from last review</button></div>
    <div class="rv-chips">${setups.map(s=>rvChip('setup',s,d.strategy===s,(s===sug&&!d.strategy?'✨ ':'')+escHtml(s))).join('')}<button class="rv-chip add" data-add="setup">+ Add</button></div>
    <div class="rv-row"><span class="rv-lbl">Setup grade</span>${['A','B','C'].map(g=>rvChip('grade',g,d.grade===g,'Grade '+g)).join('')}</div>
    <h4>Market conditions</h4><div class="rv-chips">${RV_TAGS.map(t=>rvChip('tag',t,d.tags.includes(t))).join('')}</div>`;
}
function rvSuggest(){
  if(!RV||RV.isNew) return null; const d=RV.draft, ses=d.session||'', m={};
  trades.filter(t=>t.id!==RV.id&&t.strategy&&t.symbol===d.symbol&&(t.session||'')===ses).forEach(t=>{ m[t.strategy]=(m[t.strategy]||0)+1; });
  const top=Object.entries(m).sort((a,b)=>b[1]-a[1])[0]; return top&&top[1]>=2?top[0]:null;
}
function rvRenderPsych(){
  const d=RV.draft, tab=RV.emoTab||'pre', tabs=[['pre','Before entry'],['during','During'],['after','After exit']];
  const others=tabs.filter(([k])=>k!==tab&&d.emotions[k].length).map(([k,l])=>`${l}: ${d.emotions[k].map(v=>(RV_EMOTIONS.find(e=>e[0]===v)||[0,v])[1].replace(/^\S+\s/,'')).join(', ')}`);
  rvEl('rvPsych').innerHTML=`<div class="rv-cardhead"><h3>Psychology</h3></div>
    <div class="rv-tabs">${tabs.map(([k,l])=>`<button type="button" data-emotab="${k}" aria-pressed="${tab===k}">${l}${d.emotions[k].length?` <b>${d.emotions[k].length}</b>`:''}</button>`).join('')}</div>
    <div class="rv-chips">${RV_EMOTIONS.map(([v,t])=>rvChip('emo-'+tab,v,d.emotions[tab].includes(v),t)).join('')}</div>${others.length?`<p class="rv-note rv-emosum">${escHtml(others.join(' · '))}</p>`:''}`;
}
function rvMistakeStat(m){ const l=trades.filter(t=>t.id!==(RV&&RV.id)&&(t.mistakes||[]).includes(m)&&pnl(t)!==null); return l.length?{n:l.length,total:l.reduce((s,t)=>s+pnl(t),0)}:null; }
function rvRenderExec(){
  const d=RV.draft, rules=rvRules(), mist=rvMistakes();
  rvEl('rvExec').innerHTML=`<div class="rv-cardhead"><h3>Execution</h3><span class="rv-score" id="rvScore"></span></div>
    <div class="rv-row"><span class="rv-lbl">Rate your execution <small>(process, not result)</small></span><span class="rv-stars">${[1,2,3,4,5].map(n=>`<button type="button" data-star="${n}" aria-pressed="${d.execRating>=n}" aria-label="${n} stars">★</button>`).join('')}</span></div><div id="rvMatrix" class="rv-matrix"></div>
    <h4>Rules checklist</h4><div class="rv-rules">${rules.map((r,i)=>`<div class="rv-rule"><span>${escHtml(r)}</span><span class="yn"><button type="button" data-rule="${i}" data-ans="1" aria-pressed="${d.rules[r]===true}" title="Yes">✓</button><button type="button" data-rule="${i}" data-ans="0" aria-pressed="${d.rules[r]===false}" title="No">✗</button></span></div>`).join('')}<button class="rv-chip add" data-add="rule">+ Add rule</button></div>
    <h4 id="rvMistH">Mistakes</h4><div class="rv-chips">${mist.map(m=>{ const s=rvMistakeStat(m); return rvChip('mistake',m,d.mistakes.includes(m),escHtml(m)+(s?` <small class="${s.total<0?'neg':''}">${s.n}× · ${fmtMoney(s.total)}</small>`:'')); }).join('')}<button class="rv-chip add" data-add="mistake">+ Add</button>${rvChip('nomistake','none',d.noMistakes,'✓ No mistakes','ok')}</div>`;
}
function rvRenderNotes(){
  const d=RV.draft;
  rvEl('rvNotes').innerHTML=`<div class="rv-cardhead"><h3>Your notes</h3></div>${RV_FIELDS.map(([f,l])=>`<div class="rv-nf"><div class="rv-nfh"><span class="rv-lbl">${l}</span><button type="button" class="rv-mic" data-dict="${f}" title="Dictate with your voice">🎙</button></div>
    <textarea class="rv-input rv-ta" rows="${f==='notes'?4:2}" data-f="${f}" placeholder="${l}…">${escHtml(d[f])}</textarea>${RV_PROMPTS[f]?`<div class="rv-prompts">${RV_PROMPTS[f].map(p=>`<button type="button" data-prompt="${f}" data-p="${escHtml(p)}">${escHtml(p)}</button>`).join('')}</div>`:''}</div>`).join('')}`;
  rvEl('rvNotes').querySelectorAll('textarea').forEach(rvGrow);
}
function rvGrow(ta){ ta.style.height='auto'; ta.style.height=Math.min(240,ta.scrollHeight+2)+'px'; }
function rvRenderInsights(){
  const el=rvEl('rvInsights'), ins=RV.insights; if(!ins){ el.innerHTML=''; el.style.display='none'; return; } el.style.display='';
  const s=ins.similar, pats=ins.patterns;
  el.innerHTML=`<div class="rv-cardhead"><h3>Insights</h3></div>
    ${s?`<div class="rv-sim"><p class="rv-note">Your last <b>${s.stats.n}</b> ${escHtml(s.label)}:</p><div class="rv-simstats"><span><i>Win rate</i><b>${s.stats.wr.toFixed(0)}%</b></span><span><i>Avg P&amp;L</i><b class="${s.stats.avg>=0?'text-gain':'text-loss'}">${fmtMoney(s.stats.avg)}</b></span>${s.stats.avgR!=null?`<span><i>Avg R</i><b>${s.stats.avgR>=0?'+':''}${s.stats.avgR.toFixed(2)}R</b></span>`:''}<span><i>Total</i><b class="${s.stats.total>=0?'text-gain':'text-loss'}">${fmtMoney(s.stats.total)}</b></span></div>
      <div class="rv-simlist">${s.list.slice(0,5).map(t=>`<button type="button" data-open="${t.id}"><span>${escHtml(t.date||'')}</span><span>${t.direction}</span><b class="${pnl(t)>=0?'text-gain':'text-loss'}">${fmtMoney(pnl(t))}</b></button>`).join('')}</div></div>`:'<p class="rv-note">Similar trades will show up here once you have a few more on this setup or symbol.</p>'}
    ${pats.length?`<h4>Patterns to watch</h4>${pats.map(p=>`<p class="hb-pat ${p.level}">${p.level==='warn'?'⚠️':'💡'} ${escHtml(p.text)}</p>`).join('')}`:''}`;
}
function rvRenderShots(){
  const d=RV.draft;
  rvEl('rvShots').innerHTML=`<div class="rv-cardhead"><h3>Screenshots</h3><button class="rv-link" data-rv="addshot">+ Add</button></div>
    <p class="rv-note">Browser storage in use: <b>${rvStorageMB().toFixed(1)} MB</b> of about 5 MB. Images are shrunk automatically.</p>
    <div class="rv-drop" data-rv="addshot">Paste with <b>Ctrl+V</b>, drop images here, or click to choose</div>
    ${d.shots.length?`<div class="rv-shots">${d.shots.map(s=>`<figure data-shot="${s.id}">${s.src?`<img src="${s.src}"`:`<img data-path="${escHtml(s.path||'')}"`} alt="${escHtml(s.label)} screenshot" data-view="${s.id}"><figcaption><select data-shot-label="${s.id}">${['Before','Entry','Exit','Other'].map(l=>`<option ${s.label===l?'selected':''}>${l}</option>`).join('')}</select><button type="button" data-shot-edit="${s.id}" title="Draw on it">✎</button><button type="button" data-shot-del="${s.id}" title="Remove">×</button></figcaption></figure>`).join('')}</div>`:''}`;
  if(typeof cloudHydrate==='function') cloudHydrate(rvEl('rvShots'));
}
async function rvAddFiles(files){
  const ok=files.filter(f=>f&&f.type&&f.type.startsWith('image/')); if(!ok.length) return;
  for(const f of ok){ if(RV.draft.shots.length>=8){ toast('Max 8 screenshots per trade','error'); break; } const src=await rvCompress(f); if(src) RV.draft.shots.push({id:'s'+Date.now().toString(36)+Math.random().toString(36).slice(2,5),src,label:RV.draft.shots.length?'Exit':'Entry',v:Date.now()}); }
  rvRenderShots(); RV.dirty=true; rvRefreshProgress();
}

// ---------- chart ----------
async function rvLoadChart(){
  const id=RV.id; if(RV.isNew||!rvSynced(RV.orig)&&!DEMO){ RV.chartErr=RV.isNew?'':'Charts draw automatically for Bitunix and Hyperliquid trades. Paste a screenshot for other trades.'; rvRenderChart(); return; }
  try{ const res=await rvLoadCandles(RV.draft); if(!RV||RV.id!==id) return; RV.res=res; RV.chartErr=res?'':'No price data found for this trade.'; }catch(e){ if(!RV||RV.id!==id) return; RV.chartErr='Could not load the chart ('+e.message+').'; }
  rvRenderChart();
}
function rvRenderChart(){
  const el=rvEl('rvChart'), d=RV.draft; if(RV.isNew){ el.style.display='none'; return; } el.style.display='';
  let body;
  if(RV.res&&RV.res.candles.length){ const ex=rvExcursions(RV.res,{...d,ts:RV.orig.ts,closeTs:RV.orig.closeTs}), m=rvMetrics(), q=rvNum(d.qty);
    const R1=m.risk?v=>` (${(v/m.risk).toFixed(1)}R)`:()=>'', left=ex&&m.pnl!=null?Math.max(0,ex.mfe-Math.max(0,m.pnl+(rvNum(d.fees)||0))):0;
    body=rvChartSvg(RV.res,{...d,ts:RV.orig.ts,closeTs:RV.orig.closeTs})+(ex?`<div class="rv-exc"><span><i>Best move</i><b class="text-gain rv-money">+${fmtMoney(ex.mfe)}${R1(ex.mfe)}</b></span><span><i>Worst heat</i><b class="text-loss rv-money">-${fmtMoney(ex.mae)}${m.risk?` · ${Math.round(ex.mae/m.risk*100)}% of stop`:''}</b></span><span><i>Left on the table</i><b class="rv-money">${left>0.005?fmtMoney(left)+R1(left):'nothing'}</b></span></div>`:'');
  } else body=RV.chartErr?`<p class="rv-note">${escHtml(RV.chartErr)} ${RV.chartErr.startsWith('Could')?'<button class="rv-link" data-rv="retrychart">Retry</button>':''}</p>`:'<div class="rv-skel"></div>';
  el.innerHTML=`<div class="rv-cardhead"><h3>Trade chart</h3>${RV.res?`<span class="rv-badge">${RV.res.interval} candles</span>`:''}</div>${body}`;
}

// ---------- progress ring, matrix, score ----------
function rvRefreshProgress(){
  const d=RV.draft, rules=rvRules(), answered=rules.filter(r=>d.rules[r]!==undefined).length;
  const checks=[!!d.strategy,!!d.grade,d.emotions.pre.length>0,d.execRating>0,answered>=Math.ceil(rules.length/2),d.mistakes.length>0||!!d.noMistakes,!!d.lesson.trim(),!!(d.wentWell.trim()||d.wentWrong.trim()),d.shots.length>0||!!RV.res];
  const pct=Math.round(checks.filter(Boolean).length/checks.length*100), C=2*Math.PI*17;
  rvEl('rvRing').innerHTML=`<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" class="bg"/><circle cx="20" cy="20" r="17" class="fg" stroke-dasharray="${(C*pct/100).toFixed(1)} ${C.toFixed(1)}"/></svg><b>${pct}%</b>`;
  const yes=rules.filter(r=>d.rules[r]===true).length, sc=rvEl('rvScore'); if(sc) sc.textContent=answered?`Rule adherence ${Math.round(yes/rules.length*100)}%`:'';
}
function rvRefreshMatrix(){
  const el=rvEl('rvMatrix'); if(!el) return; const d=RV.draft, m=rvMetrics(); if(m.pnl==null||!d.execRating){ el.textContent=''; el.className='rv-matrix'; return; }
  const good=d.execRating>=4, win=m.pnl>=0;
  const [cls,txt]=good&&win?['ok','✓ Good process, good result. Repeat this.']:good?['info','Good process, bad outcome. That is just variance, keep doing it.']:win?['warn','⚠ Bad process, lucky win. Don\'t let this one teach you bad habits.']:['bad','Bad process, bad result. Worth fixing before the next trade.'];
  el.className='rv-matrix '+cls; el.textContent=txt;
}

// ---------- events ----------
function rvToggle(arr,v){ const i=arr.indexOf(v); if(i>=0) arr.splice(i,1); else arr.push(v); }
function rvOnClick(e){
  if(!RV) return; const d=RV.draft, T=e.target;
  const et=T.closest('[data-emotab]'); if(et){ RV.emoTab=et.dataset.emotab; return rvRenderPsych(); }
  const chip=T.closest('[data-g]');
  if(chip){ const g=chip.dataset.g, v=chip.dataset.v;
    if(g==='setup') d.strategy=d.strategy===v?'':v; else if(g==='grade') d.grade=d.grade===v?'':v; else if(g==='tag') rvToggle(d.tags,v);
    else if(g.startsWith('emo-')) rvToggle(d.emotions[g.slice(4)],v);
    else if(g==='mistake'){ rvToggle(d.mistakes,v); if(d.mistakes.length) d.noMistakes=false; }
    else if(g==='nomistake'){ d.noMistakes=!d.noMistakes; if(d.noMistakes) d.mistakes=[]; }
    if(g==='mistake'||g==='nomistake') rvRenderExec();
    else if(g==='setup'||g==='grade') rvRenderSetup();
    else if(g.startsWith('emo-')) rvRenderPsych();
    else chip.setAttribute('aria-pressed',String(!(chip.getAttribute('aria-pressed')==='true')));
    return rvChanged(); }
  const st=T.closest('[data-star]'); if(st){ const n=Number(st.dataset.star); d.execRating=d.execRating===n?0:n; rvEl('rvExec').querySelectorAll('[data-star]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.star)<=d.execRating))); return rvChanged(); }
  const ru=T.closest('[data-rule]'); if(ru){ const name=rvRules()[Number(ru.dataset.rule)], ans=ru.dataset.ans==='1'; d.rules[name]=d.rules[name]===ans?undefined:ans; if(d.rules[name]===undefined) delete d.rules[name]; rvRenderExec(); return rvChanged(); }
  const add=T.closest('[data-add]'); if(add) return rvStartAdd(add);
  const pr=T.closest('[data-prompt]'); if(pr){ const ta=rvEl('rvNotes').querySelector(`textarea[data-f="${pr.dataset.prompt}"]`); ta.value=(ta.value?ta.value.replace(/\s*$/,'\n'):'')+pr.dataset.p+' '; ta.focus(); d[pr.dataset.prompt]=ta.value; rvGrow(ta); return rvChanged(); }
  const mic=T.closest('[data-dict]'); if(mic) return rvDictate(rvEl('rvNotes').querySelector(`textarea[data-f="${mic.dataset.dict}"]`),mic);
  const del=T.closest('[data-shot-del]'); if(del){ d.shots=d.shots.filter(s=>s.id!==del.dataset.shotDel); rvRenderShots(); return rvChanged(); }
  const ed=T.closest('[data-shot-edit]'); if(ed){ const s=d.shots.find(x=>x.id===ed.dataset.shotEdit); if(s) shotDataUrl(s).then(full=>{ if(!full){ toast('Could not load this screenshot (are you offline?)','error'); return; } rvAnnotate(full,src=>{ s.src=src; s.v=Date.now(); s.dirty=true; rvRenderShots(); rvChanged(); }); }); return; }
  const vw=T.closest('[data-view]'); if(vw){ const s=d.shots.find(x=>x.id===vw.dataset.view); if(s) shotSrc(s).then(u=>{ if(!u){ toast('Could not load this screenshot (are you offline?)','error'); return; } const lb=document.createElement('div'); lb.className='lightbox-in rv-lightbox'; lb.innerHTML=`<img src="${u}">`; lb.onclick=()=>lb.remove(); document.body.appendChild(lb); }); return; }
  const op=T.closest('[data-open]'); if(op) return openReview(op.dataset.open);
  const hi=T.closest('[data-hist]'); if(hi) return rvRestore(Number(hi.dataset.hist));
  const a=T.closest('[data-rv]'); if(!a) { if(!T.closest('#rvHist')) rvEl('rvHist').classList.add('hidden'); return; }
  const act=a.dataset.rv; if(act!=='history') rvEl('rvHist').classList.add('hidden');
  ({close:rvClose,prev:()=>rvGo(-1),next:()=>rvGo(1),save:()=>rvSave(false),savenext:()=>rvSave(true),quick:rvQuick,habits:openHabits,
    mistake:()=>{ const h=rvEl('rvMistH'); h.scrollIntoView({behavior:'smooth',block:'center'}); h.classList.remove('flash'); void h.offsetWidth; h.classList.add('flash'); },
    unlock:()=>{ RV.locked=false; rvRenderData(); },copylast:rvCopyLast,addshot:()=>rvEl('rvFile').click(),retrychart:()=>{ RV.chartErr=''; RV.res=null; rvRenderChart(); rvLoadChart(); },
    history:rvShowHistory,share:rvShare,pdf:rvPdf,delete:rvDelete,discard:()=>{ try{ localStorage.removeItem('tape_rvdraft_'+(RV.id||'new')); }catch(x){} openReview(RV.id); }}[act]||(()=>{}))();
}
function rvOnInput(e){
  if(!RV) return; const f=e.target.dataset.f; if(!f) return; RV.draft[f]=e.target.value;
  if(e.target.tagName==='TEXTAREA') rvGrow(e.target); if(f==='symbol') rvRenderHead(); rvChanged();
}
function rvOnChange(e){
  if(!RV) return; const sl=e.target.dataset.shotLabel; if(sl){ const s=RV.draft.shots.find(x=>x.id===sl); if(s) s.label=e.target.value; return rvChanged(); }
  const f=e.target.dataset.f; if(f&&e.target.tagName==='SELECT'){ RV.draft[f]=e.target.value; if(f==='direction') rvRenderChart(); rvChanged(); }
}
function rvStartAdd(btn){
  const kind=btn.dataset.add, inp=document.createElement('input'); inp.className='rv-addinput'; inp.placeholder=kind==='rule'?'New rule':kind==='setup'?'New setup':'New mistake'; btn.replaceWith(inp); inp.focus();
  let done=false; const fin=ok=>{ if(done) return; done=true; const v=inp.value.trim(); if(ok&&v){ const key=kind==='rule'?'tape_rules_v1':kind==='setup'?'tape_setups_v1':'tape_mistakes_v1', list=kind==='rule'?rvRules():kind==='setup'?rvGetList(key,[]):rvMistakes(); if(!list.includes(v)) list.push(v); rvSetList(key,list); if(kind==='setup') RV.draft.strategy=v; if(kind==='mistake'){ RV.draft.mistakes.push(v); RV.draft.noMistakes=false; } rvChanged(); }
    kind==='setup'?rvRenderSetup():rvRenderExec(); };
  inp.addEventListener('keydown',ev=>{ if(ev.key==='Enter'){ ev.preventDefault(); fin(true); } else if(ev.key==='Escape'){ ev.stopPropagation(); fin(false); } }); inp.addEventListener('blur',()=>fin(true));
}
function rvOnKey(e){
  if(!RV||!rvEl('rvOverlay').classList.contains('open')||rvEl('rvAnno')) return;
  const typing=/^(input|textarea|select)$/i.test((e.target.tagName||''));
  if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){ e.preventDefault(); rvSave(false); }
  else if(e.altKey&&e.key==='Enter'){ e.preventDefault(); rvSave(true); }
  else if(e.altKey&&e.key==='ArrowLeft'){ e.preventDefault(); rvGo(-1); } else if(e.altKey&&e.key==='ArrowRight'){ e.preventDefault(); rvGo(1); }
  else if(e.key==='Escape'&&!document.getElementById('hbOverlay')&&!document.querySelector('.lightbox-in')&&!document.getElementById('shareOverlay')){ rvClose(); }
  else if(!typing&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&e.key.toLowerCase()==='q'){ rvQuick(); }
}

// ---------- actions ----------
function rvGo(delta){ if(RV.isNew) return; const i=RV.order.indexOf(RV.id), j=i+delta; if(i<0||j<0||j>=RV.order.length) return; openReview(RV.order[j]); }
function rvQuick(){ const d=RV.draft; rvRules().forEach(r=>{ d.rules[r]=true; }); if(!d.execRating) d.execRating=4; d.mistakes=[]; d.noMistakes=true; rvSave(true); }
function rvCopyLast(){
  const last=trades.filter(t=>t.id!==RV.id&&t.reviewed).sort((a,b)=>(b.reviewedAt||0)-(a.reviewedAt||0))[0]; if(!last){ toast('No earlier review to copy','error'); return; }
  const d=RV.draft; d.strategy=last.strategy||d.strategy; d.grade=last.grade||d.grade; d.tags=[...(last.tags||[])]; d.rules=Object.assign({},last.rules||{}); rvRenderSetup(); rvRenderExec(); rvChanged(); toast('Copied setup, grade, market tags and rules from your last review');
}
function rvNormalize(d){
  const n=JSON.parse(JSON.stringify(d)); ['entry','exit','qty','fees','stop','target','plannedEntry'].forEach(k=>{ n[k]=rvNum(n[k]); }); n.fees=n.fees||0; n.symbol=String(n.symbol||'').trim().toUpperCase(); return n;
}
function rvSave(goNext){
  if(!RV) return; const d=rvNormalize(RV.draft);
  if(!d.symbol){ toast('Add a symbol first','error'); return; }
  if(RV.isNew||!RV.locked){ if(d.entry==null||d.qty==null){ toast('Entry price and quantity are needed','error'); return; } }
  const prev=RV.orig; let t;
  if(RV.isNew){ t={id:Date.now().toString(36)+Math.random().toString(36).slice(2,7),broker:'Manual',chart:null}; trades.push(t); } else t=trades.find(x=>x.id===RV.id);
  if(!t){ toast('This trade no longer exists','error'); return; }
  const changes={}; if(prev) RV_HIST.forEach(k=>{ if(JSON.stringify(prev[k])!==JSON.stringify(d[k])&&!(prev[k]==null&&(d[k]===null||d[k]===''))) changes[k]=prev[k]===undefined?null:prev[k]; });
  ['symbol','direction','asset_class','timeframe','stop','target','plannedEntry','strategy','grade','tags','emotions','rules','mistakes','noMistakes','execRating','wentWell','wentWrong','lesson','redo'].forEach(k=>{ t[k]=d[k]; });
  if(RV.isNew||!RV.locked){ const numsChanged=!RV.isNew&&rvNumsChanged(); t.entry=d.entry; t.exit=d.exit; t.qty=d.qty; t.fees=d.fees;
    if(d.entryAt){ const ts=new Date(d.entryAt).getTime(); if(isFinite(ts)){ t.ts=ts; t.date=d.entryAt.slice(0,10); t.time=d.entryAt.slice(11,16); t.session=sessionFor(utcTimeStr(ts)); } }
    if(d.exitAt){ const te=new Date(d.exitAt).getTime(); if(isFinite(te)){ t.closeTs=te; t.exitAt=d.exitAt; } } else if(RV.isNew){ t.exitAt=null; }
    if(numsChanged&&rvSynced(t)) delete t.pnl_override; }
  t.shots=d.shots; t.chart=d.shots[0]?(d.shots[0].src||null):null; t.notes=d.notes||''; t.reviewed=true; t.reviewedAt=Date.now();
  if(Object.keys(changes).length){ t.edits=[{t:Date.now(),prev:changes},...(t.edits||[])].slice(0,15); }
  try{ localStorage.removeItem('tape_rvdraft_'+(RV.id||'new')); }catch(e){}
  const savedId=t.id; RV.dirty=false; if(rvStorageMB()>4) toast('Browser storage is nearly full. Export a backup and remove old screenshots soon.','error'); save(); render();
  if(DEMO) toast('Demo mode: changes are not saved','error'); else toast('Review saved ✓');
  const order=RV.order; rvClose();
  if(goNext){ const next=trades.filter(rvUnreviewed).sort((a,b)=>hbTs(a)-hbTs(b)).find(x=>x.id!==savedId); if(next) openReview(next.id); else toast('All caught up 🎉 No more trades to review'); }
}
function rvDelete(){ if(RV.isNew||!confirm('Delete this trade? This cannot be undone.')) return; trades=trades.filter(x=>x.id!==RV.id); try{ localStorage.removeItem('tape_rvdraft_'+RV.id); }catch(e){} save(); render(); rvClose(); toast('Trade deleted'); }
function rvShowHistory(){
  const m=rvEl('rvHist'), t=RV.orig?trades.find(x=>x.id===RV.id):null, ed=(t&&t.edits)||[];
  m.innerHTML=ed.length?ed.map((h,i)=>`<div><span>${new Date(h.t).toLocaleString([], {month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})}<small>${Object.keys(h.prev).map(k=>escHtml(k)).join(', ')}</small></span><button data-hist="${i}">Restore</button></div>`).join(''):'<p>No edits yet.</p>';
  m.classList.toggle('hidden');
}
function rvRestore(i){ const t=trades.find(x=>x.id===RV.id), h=t&&t.edits&&t.edits[i]; if(!h) return; Object.entries(h.prev).forEach(([k,v])=>{ RV.draft[k]=v===null?(Array.isArray(RV.draft[k])?[]:''):v; }); rvEl('rvHist').classList.add('hidden'); RV.dirty=true; rvRenderAll(); rvScheduleDraft(); toast('Restored. Press Save to keep it.'); }
function rvSavedTrade(){ if(RV.isNew){ toast('Save the trade first','error'); return null; } return Object.assign({},trades.find(x=>x.id===RV.id),rvNormalize(RV.draft)); }
async function rvPdf(){ const t=rvSavedTrade(); if(!t) return; const w=window.open('','_blank'); const shots=[]; for(const s of (t.shots||[])){ const src=await shotDataUrl(s).catch(()=>null); if(src) shots.push(Object.assign({},s,{src})); } exportTradePdf(Object.assign({},t,{shots}),w); }
function rvShare(){ const t=rvSavedTrade(); if(t&&typeof openTradeShare==='function') openTradeShare(t,RV.res); }

// ---------- review queue badge in the header ----------
function updateReviewBadge(){
  const n=trades.filter(rvUnreviewed).length, seg=rvEl('themeSeg'); const bn=rvEl('bnBadge'); if(bn){ bn.textContent=n||''; bn.style.display=n?'':'none'; } if(!seg) return;
  let b=rvEl('reviewQueueBtn');
  if(!b){ b=document.createElement('button'); b.id='reviewQueueBtn'; b.className='rv-queue'; b.onclick=()=>{ const f=trades.filter(rvUnreviewed).sort((a,c)=>hbTs(a)-hbTs(c))[0]; if(f) openReview(f.id); }; seg.parentElement.insertBefore(b,seg.parentElement.firstChild); }
  b.style.display=n?'':'none'; b.innerHTML=`<i></i>${n} to review`;
}
updateReviewBadge();
