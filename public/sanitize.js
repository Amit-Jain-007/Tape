// Cleans anything that comes from OUTSIDE the app (backup files, cloud rows) before it is stored or shown.
// It removes dangerous keys, forces the right types, and caps sizes, so a bad file cannot smuggle in code or break the page.
const SAN_BAD=new Set(['__proto__','constructor','prototype']);
const SAN_IMG=/^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/;
const SAN_PATH=/^[0-9a-f-]{36}\/[A-Za-z0-9_.:@-]{1,100}\/[A-Za-z0-9_-]{1,100}\.jpg$/;
const SAN_LABELS=['Before','Entry','Exit','Other'];
function sanStr(v,max){ return (v===null||v===undefined)?'':String(v).slice(0,max); }
function sanNum(v){ if(v===null||v===undefined||v==='') return null; const n=Number(v); return Number.isFinite(n)?n:null; }
function sanDeep(v,depth){
  if(depth>6) return null;
  if(Array.isArray(v)) return v.slice(0,300).map(x=>sanDeep(x,depth+1));
  if(v&&typeof v==='object'){ const o={}; Object.keys(v).slice(0,100).forEach(k=>{ if(SAN_BAD.has(k)||k.length>60) return; o[k]=sanDeep(v[k],depth+1); }); return o; }
  if(typeof v==='string') return v.slice(0,20000);
  if(typeof v==='number') return Number.isFinite(v)?v:null;
  return (typeof v==='boolean'||v===null)?v:null;
}
function sanitizeTrade(t,fromBackup){
  if(!t||typeof t!=='object'||Array.isArray(t)) return null;
  const o=sanDeep(t,0);
  if(typeof o.id!=='string'||!/^[A-Za-z0-9_.:@-]{1,100}$/.test(o.id)) return null;
  o.symbol=sanStr(o.symbol,30).trim(); if(!o.symbol) return null;
  o.direction=o.direction==='short'?'short':'long';
  ['entry','exit','qty','fees','stop','target','plannedEntry','pnl_override','ts','closeTs','reviewedAt','execRating'].forEach(k=>{ if(k in o) o[k]=sanNum(o[k]); });
  if(o.entry==null) o.entry=0; if(o.qty==null) o.qty=0; if(o.fees==null) o.fees=0;
  [['strategy',80],['broker',30],['timeframe',20],['asset_class',20],['session',20],['grade',2],['lesson',2000],['redo',2000],['wentWell',20000],['wentWrong',20000],['exitAt',25]].forEach(([k,m])=>{ if(k in o) o[k]=sanStr(o[k],m); });
  o.date=/^\d{4}-\d{2}-\d{2}$/.test(String(o.date||''))?o.date:''; o.time=/^\d{2}:\d{2}$/.test(String(o.time||''))?o.time:'';
  if(o.notes!==null&&o.notes!==undefined) o.notes=sanStr(o.notes,20000);
  if(o.chart!==null&&o.chart!==undefined) o.chart=(typeof o.chart==='string'&&SAN_IMG.test(o.chart)&&o.chart.length<3e6)?o.chart:null;
  if(Array.isArray(o.shots)) o.shots=o.shots.slice(0,12).filter(s=>s&&typeof s==='object').map(s=>({id:sanStr(s.id,40).replace(/[^A-Za-z0-9_-]/g,'')||'s'+Math.random().toString(36).slice(2,7),label:SAN_LABELS.includes(s.label)?s.label:'Other',v:sanNum(s.v)||0,
    ...(typeof s.src==='string'&&SAN_IMG.test(s.src)&&s.src.length<3e6?{src:s.src}:{}),...(typeof s.path==='string'&&SAN_PATH.test(s.path)?{path:s.path}:{})})).filter(s=>s.src||s.path);
  ['tags','mistakes'].forEach(k=>{ if(k in o) o[k]=Array.isArray(o[k])?o[k].slice(0,30).map(x=>sanStr(x,60)):[]; });
  if('rules' in o){ const r={}; if(o.rules&&typeof o.rules==='object') Object.keys(o.rules).slice(0,40).forEach(k=>{ if(typeof o.rules[k]==='boolean') r[k.slice(0,80)]=o.rules[k]; }); o.rules=r; }
  if('emotions' in o){ const e={pre:[],during:[],after:[]}; if(o.emotions&&typeof o.emotions==='object') ['pre','during','after'].forEach(k=>{ if(Array.isArray(o.emotions[k])) e[k]=o.emotions[k].slice(0,12).map(x=>sanStr(x,30)); }); o.emotions=e; }
  if(Array.isArray(o.edits)) o.edits=o.edits.slice(0,15).filter(h=>h&&typeof h==='object'&&h.prev&&typeof h.prev==='object');
  if(fromBackup) Object.keys(o).forEach(k=>{ if(k[0]==='_') delete o[k]; });   // sync marks never travel in backups
  return o;
}
