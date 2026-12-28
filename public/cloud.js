// ===== Cloud sync (Supabase): trades, settings and screenshots =====
// The browser copy stays the working copy (so Tape works offline). Changes sync in the background.
const CL_SETTINGS=['hyperliquid_wallet','tape_goals_v1','tape_rules_v1','tape_setups_v1','tape_mistakes_v1','tape_weekly_v1','tape_share_v1'];
const CL_EPOCH='1970-01-01T00:00:00.000Z';
const CL={on:false,uid:null,state:null,known:new Set(),status:'off',err:'',fail:0,busy:false,migrating:false,lastSync:0,cloudCount:null,pushT:null,pullT:null,urls:new Map(),onProgress:null};
const clDb=()=>AUTH.client;

// ---------- stable hashing: tells us which trades changed ----------
function clStable(v){ if(Array.isArray(v)) return '['+v.map(clStable).join(',')+']'; if(v&&typeof v==='object') return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+clStable(v[k])).join(',')+'}'; return JSON.stringify(v===undefined?null:v); }
function clHash(s){ let h=2166136261; for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,16777619); } return (h>>>0).toString(36)+s.length.toString(36); }
function clContent(t){ const o={}; Object.keys(t).forEach(k=>{ if(k[0]==='_'||k==='chart') return; o[k]=k==='shots'?(t.shots||[]).map(s=>({id:s.id,label:s.label,path:s.path||null,v:s.v||0})):t[k]; }); return o; }
const clTradeHash=t=>clHash(clStable(clContent(t)));
const clTs=t=>t.closeTs||t.ts||Date.parse((t.date||'')+'T'+(t.time||'00:00'))||0;

// ---------- local sync state (per user) ----------
function clLoadState(uid){ let s={}; try{ s=JSON.parse(localStorage.getItem('tape_cloud_v1:'+uid)||'{}'); }catch(e){} return Object.assign({migrated:false,since:CL_EPOCH,sSince:CL_EPOCH,known:[],smeta:{}},s); }
function clSaveState(){ if(!CL.state) return; CL.state.known=[...CL.known]; try{ localStorage.setItem('tape_cloud_v1:'+CL.uid,JSON.stringify(CL.state)); }catch(e){} }
function clWriteLocal(){ try{ localStorage.setItem(KEY,JSON.stringify(trades)); }catch(e){} }
const clOverlap=iso=>new Date(Math.max(0,Date.parse(iso)-5000)).toISOString();

// ---------- change tracking (called by save() in app.js before it writes) ----------
function cloudTouch(){
  if(!CL.on) return; const now=Date.now();
  trades.forEach(t=>{
    if(t._s&&!CL.known.has(t.id)){ delete t._s; t._u=now; }           // came from a backup or another place: must be uploaded
    const h=clTradeHash(t);
    if(t._c===undefined){ t._c=h; t._u=t._u||clTs(t)||now; }          // first time we see an old trade: treat it as old
    else if(t._c!==h){ t._c=h; t._u=now; }
  });
}
const clTombstones=()=>{ const ids=new Set(trades.map(t=>t.id)); return [...CL.known].filter(id=>!ids.has(id)); };
const clDirty=()=>trades.filter(t=>t._c===undefined||t._s!==t._c);
function clSettingsState(){
  const m=CL.state.smeta, now=Date.now(), dirty=[];
  CL_SETTINGS.forEach(k=>{ const v=localStorage.getItem(k); if(v===null) return; const h=clHash(v), c=m[k]||(m[k]={}); if(c.h!==h){ c.h=h; c.u=now; } if(c.sh!==h) dirty.push(k); });
  return dirty;
}
function clPending(){ if(!CL.on||!CL.state) return 0; return clDirty().length+clTombstones().length+clSettingsState().length; }

// ---------- header badge ----------
function clSetStatus(s,err){
  CL.status=s; if(err!==undefined) CL.err=err;
  const b=document.getElementById('cloudBadge'); if(!b) return;
  const n=clPending(), txt={syncing:'Syncing…',synced:'Synced ✓',offline:`Offline${n?` · ${n} waiting`:''}`,pending:'Set up cloud',setup:'Run cloud SQL',off:'Cloud'}[s]||'Cloud';
  b.dataset.state=s; b.innerHTML=`<i></i><span>${txt}</span>`; b.title=s==='offline'?(CL.err||'Offline. Changes are kept on this device and will sync when you are back online.'):s==='synced'&&CL.lastSync?`Last synced ${new Date(CL.lastSync).toLocaleTimeString()}`:'Cloud sync';
}
function clEnsureBadge(){
  if(document.getElementById('cloudBadge')) return; const seg=document.getElementById('themeSeg'); if(!seg) return;
  const b=document.createElement('button'); b.id='cloudBadge'; b.className='cl-badge'; b.onclick=openCloudPanel; seg.parentElement.insertBefore(b,seg.parentElement.firstChild); clSetStatus(CL.status);
}

// ---------- screenshots: browser copy -> private cloud storage ----------
async function clUploadShots(t){
  if((!t.shots||!t.shots.length)&&typeof t.chart==='string'&&t.chart.startsWith('data:')) t.shots=[{id:'s0',label:'Entry',src:t.chart,v:1}];
  if(!t.shots) return 0; let n=0;
  for(const s of t.shots){
    if(!s.src) continue; if(s.path&&!s.dirty){ delete s.src; continue; }
    const path=`${CL.uid}/${t.id}/${s.id}.jpg`, blob=await (await fetch(s.src)).blob();
    const {error}=await clDb().storage.from('shots').upload(path,blob,{contentType:blob.type||'image/jpeg',upsert:true}); if(error) throw error;
    s.path=path; delete s.src; s.dirty=false; CL.urls.delete(path); n++;
  }
  if(t.shots.length&&t.shots.every(s=>s.path)) t.chart=null;
  return n;
}
async function clSignedUrls(paths){
  const out={}, need=[], now=Date.now(); paths=[...new Set(paths.filter(Boolean))];
  paths.forEach(p=>{ const c=CL.urls.get(p); if(c&&c.exp>now) out[p]=c.url; else need.push(p); });
  if(need.length&&CL.on){ try{ const {data}=await clDb().storage.from('shots').createSignedUrls(need,3600); (data||[]).forEach(r=>{ if(r.signedUrl){ out[r.path]=r.signedUrl; CL.urls.set(r.path,{url:r.signedUrl,exp:now+3300e3}); } }); }catch(e){} }
  return out;
}
async function shotSrc(s){ if(!s) return null; if(s.src) return s.src; if(!s.path) return null; return (await clSignedUrls([s.path]))[s.path]||null; }
async function shotDataUrl(s){
  if(s&&s.src) return s.src; const u=await shotSrc(s); if(!u) return null;
  const b=await (await fetch(u)).blob(); return await new Promise(r=>{ const fr=new FileReader(); fr.onload=()=>r(fr.result); fr.onerror=()=>r(null); fr.readAsDataURL(b); });
}
async function cloudHydrate(root){
  const imgs=[...(root||document).querySelectorAll('img[data-path]')]; if(!imgs.length) return;
  const urls=await clSignedUrls(imgs.map(i=>i.dataset.path));
  imgs.forEach(i=>{ const u=urls[i.dataset.path]; if(u){ i.src=u; i.removeAttribute('data-path'); } else i.alt='Offline: screenshot will load when you are back online'; });
}

// quietly fetch newer changes before the exchange sync merges new data (so merges build on the latest reviews)
async function cloudPullQuiet(){ try{ if(CL.on&&CL.state&&CL.state.migrated&&!CL.busy&&!CL.migrating) await cloudPull(); }catch(e){} }

// ---------- push ----------
async function clPushSettings(){
  const dirty=clSettingsState(); if(!dirty.length) return; const m=CL.state.smeta;
  const rows=dirty.map(k=>({user_id:CL.uid,key:k,value:{v:localStorage.getItem(k)},updated_at:m[k].u}));
  const {error}=await clDb().from('settings').upsert(rows,{onConflict:'user_id,key'}); if(error) throw error;
  dirty.forEach(k=>{ m[k].sh=m[k].h; });
}
async function cloudPush(force){
  if(!CL.on||CL.busy||(!CL.state.migrated&&!force)) return false; CL.busy=true; clSetStatus('syncing');
  try{
    if(!force) await cloudPull();          // always take newer changes from other devices first, so we never overwrite them
    cloudTouch(); const dirty=clDirty().slice(), tombs=clTombstones();
    let done=0; const total=dirty.length, prog=(l)=>{ if(CL.onProgress) CL.onProgress({done,total,label:l}); };
    for(const t of dirty){ await clUploadShots(t); done++; prog('screenshots'); }
    cloudTouch();
    const rows=dirty.map(t=>({user_id:CL.uid,id:t.id,data:clContent(t),updated_at:t._u,deleted:false})).concat(tombs.map(id=>({user_id:CL.uid,id,data:{},updated_at:Date.now(),deleted:true})));
    for(let i=0;i<rows.length;i+=100){ const {error}=await clDb().from('trades').upsert(rows.slice(i,i+100),{onConflict:'user_id,id'}); if(error) throw error; prog('trades'); }
    dirty.forEach(t=>{ t._s=t._c; CL.known.add(t.id); }); tombs.forEach(id=>CL.known.delete(id));
    await clPushSettings(); clWriteLocal(); clSaveState(); CL.fail=0; CL.lastSync=Date.now(); clSetStatus('synced',''); return true;
  }catch(e){ clFail(e); return false; }
  finally{ CL.busy=false; }
}
function clFail(e){
  CL.fail++; const msg=(e&&e.message)||String(e);
  if(/schema cache|does not exist|PGRST205|42P01/i.test(((e&&e.code)||'')+' '+msg)){ clSetStatus('setup','The cloud tables are not created yet. Run supabase/setup.sql in Supabase.'); return; }
  clSetStatus('offline',msg); cloudQueuePush(Math.min(300000,15000*Math.pow(2,Math.min(CL.fail,4))));
}
function cloudQueuePush(ms){ if(!CL.on) return; clearTimeout(CL.pushT); CL.pushT=setTimeout(()=>cloudPush(),ms||1500); if(CL.state&&CL.state.migrated&&CL.status!=='offline') clSetStatus('syncing'); }

// ---------- pull ----------
function clApplyRow(row){
  const i=trades.findIndex(t=>t.id===row.id), local=i>=0?trades[i]:null;
  if(row.deleted){
    if(local&&(local._s===local._c||row.updated_at>=(local._u||0))){ trades.splice(i,1); CL.known.delete(row.id); return 1; }
    if(!local) CL.known.delete(row.id); return 0;
  }
  if(!local&&CL.known.has(row.id)) return 0;                         // deleted on this device, the delete is waiting to upload: don't bring it back
  const rd=sanitizeTrade(Object.assign({},row.data||{},{id:row.id})); if(!rd){ return 0; } CL.known.add(row.id);
  if(!local){ rd._u=row.updated_at; rd._c=clTradeHash(rd); rd._s=rd._c; trades.push(rd); return 1; }
  if(row.updated_at>(local._u||0)){
    const lost=local._s!==local._c; rd._u=row.updated_at; rd._c=clTradeHash(rd); rd._s=rd._c;
    trades[i]=rd; if(lost&&typeof toast==='function') toast('A newer version of a trade from another device replaced your unsynced edit','error'); return 1;
  }
  return 0;
}
async function cloudPull(full){
  cloudTouch();
  let since=full?CL_EPOCH:clOverlap(CL.state.since), max=CL.state.since, changed=0, from=0;
  for(;;){
    const {data,error}=await clDb().from('trades').select('id,data,updated_at,deleted,synced_at').gt('synced_at',since).order('synced_at',{ascending:true}).order('id',{ascending:true}).range(from,from+499);
    if(error) throw error; if(!data||!data.length) break;
    data.forEach(r=>{ changed+=clApplyRow(r); if(r.synced_at>max) max=r.synced_at; });
    if(data.length<500) break; from+=500;
  }
  CL.state.since=max; const sChanged=await clPullSettings(full);
  if(changed||sChanged){ clWriteLocal(); clSaveState(); try{ render(); }catch(e){} }
  return changed+sChanged;
}
async function clPullSettings(full){
  const since=full?CL_EPOCH:clOverlap(CL.state.sSince), m=CL.state.smeta; let max=CL.state.sSince, changed=0;
  const {data,error}=await clDb().from('settings').select('key,value,updated_at,synced_at').gt('synced_at',since).order('synced_at',{ascending:true}).limit(500); if(error) throw error;
  (data||[]).forEach(row=>{
    if(row.synced_at>max) max=row.synced_at; if(!CL_SETTINGS.includes(row.key)||!row.value||typeof row.value.v!=='string') return;
    const c=m[row.key]||(m[row.key]={}), cur=localStorage.getItem(row.key), lh=cur===null?null:clHash(cur), dirty=c.sh!==undefined?lh!==c.sh:cur!==null;
    if(!dirty||row.updated_at>(c.u||0)){ if(cur===row.value.v) { c.h=c.sh=clHash(cur); c.u=row.updated_at; return; }
      try{ localStorage.setItem(row.key,row.value.v); }catch(e){} c.h=c.sh=clHash(row.value.v); c.u=row.updated_at; changed++;
      if(row.key==='tape_goals_v1'){ try{ goals=JSON.parse(row.value.v); }catch(e){} } }
  });
  CL.state.sSince=max; return changed;
}

// ---------- backup / restore ----------
function clDownloadBackup(){
  const snap={}; CL_SETTINGS.forEach(k=>{ const v=localStorage.getItem(k); if(v!==null) snap[k]=v; });
  const data={app:'tape',version:2,exportedAt:new Date().toISOString(),trades:trades.map(t=>{ const o={}; Object.keys(t).forEach(k=>{ if(k[0]!=='_') o[k]=t[k]; }); return o; }),settings:snap};
  const url=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'})), a=document.createElement('a');
  a.href=url; a.download=`tape-backup-${new Date().toISOString().slice(0,10)}.json`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),4000);
}

// ---------- modals ----------
function clModal(html){
  const old=document.getElementById('clModal'); if(old) old.remove();
  const o=document.createElement('div'); o.id='clModal'; o.className='cl-overlay'; o.innerHTML=`<div class="cl-modal">${html}</div>`; document.body.appendChild(o);
  o.addEventListener('mousedown',e=>{ if(e.target===o&&!CL.migrating) o.remove(); }); return o;
}
async function clCloudCount(){ const {count,error}=await clDb().from('trades').select('id',{count:'exact',head:true}).eq('deleted',false); if(error) throw error; return count; }
function clMigrationUI(){
  const shots=trades.reduce((n,t)=>n+((t.shots&&t.shots.length)||(t.chart?1:0)),0);
  const o=clModal(`<h3 class="font-display">Set up cloud sync</h3><p class="cl-p">Tape found <b>${trades.length}</b> trades${shots?` and <b>${shots}</b> screenshots`:''} on this device. They will be copied to your private cloud storage so they are safe and available on any device. <b>Nothing is deleted from this browser.</b></p>
    <ol class="cl-steps"><li data-s="backup"><i></i>Download a backup file to your computer</li><li data-s="upload"><i></i>Upload trades and screenshots <span data-f="prog"></span></li><li data-s="verify"><i></i>Check that the counts match</li></ol><p class="cl-msg" data-f="msg"></p>
    <div class="cl-actions"><button data-a="later">Not now</button><button data-a="start" class="primary">Start</button></div>`);
  const mark=(s,st)=>{ const li=o.querySelector(`[data-s=${s}]`); li.className=st; }, msg=t=>{ o.querySelector('[data-f=msg]').textContent=t; };
  return new Promise(resolve=>{
    o.addEventListener('click',async e=>{
      const a=e.target.closest('[data-a]'); if(!a) return;
      if(a.dataset.a==='later'){ o.remove(); return resolve(false); }
      if(a.dataset.a==='start'||a.dataset.a==='retry'){
        CL.migrating=true; o.querySelector('.cl-actions').style.display='none'; msg('');
        try{
          mark('backup','doing'); clDownloadBackup(); mark('backup','done');
          mark('upload','doing'); CL.onProgress=p=>{ o.querySelector('[data-f=prog]').textContent=`${p.done} of ${p.total}`; };
          const okPush=await cloudPush(true); CL.onProgress=null; if(!okPush) throw new Error(CL.err||'Upload failed'); mark('upload','done');
          mark('verify','doing'); const cnt=await clCloudCount(), local=trades.length;
          if(cnt!==local) throw new Error(`Counts do not match (this device ${local}, cloud ${cnt}). Nothing was changed.`);
          mark('verify','done'); CL.state.migrated=true; clSaveState(); CL.cloudCount=cnt; clSetStatus('synced','');
          msg(`✓ All set. ${cnt} trades${shots?` and ${shots} screenshots`:''} are safe in the cloud. Your browser copy was kept.`);
          o.querySelector('.cl-actions').style.display=''; o.querySelector('.cl-actions').innerHTML='<button data-a="done" class="primary">Done</button>';
        }catch(err){
          ['upload','verify'].forEach(s=>{ const li=o.querySelector(`[data-s=${s}]`); if(li.className==='doing') li.className='fail'; });
          msg(err.message||String(err)); o.querySelector('.cl-actions').style.display=''; o.querySelector('.cl-actions').innerHTML='<button data-a="later">Close</button><button data-a="retry" class="primary">Try again</button>';
        } finally{ CL.migrating=false; }
      } else if(a.dataset.a==='done'){ o.remove(); resolve(true); }
    });
  });
}
async function openCloudPanel(){
  if(!CL.on) return;
  if(CL.status==='setup'||!CL.state.migrated){ if(CL.status==='setup'){ clModal(`<h3 class="font-display">Cloud tables not found</h3><p class="cl-p">Open Supabase, go to <b>SQL Editor</b>, paste the contents of <code>supabase/setup.sql</code> from the project and press <b>Run</b>. Then reload Tape.</p><div class="cl-actions"><button data-a="x">Close</button></div>`).addEventListener('click',e=>{ if(e.target.closest('[data-a]')) document.getElementById('clModal').remove(); }); return; } await clRunSetup(); return; }
  let cnt='…'; try{ cnt=await clCloudCount(); }catch(e){}
  const o=clModal(`<h3 class="font-display">Cloud sync</h3>
    <div class="cl-grid"><div><i>Status</i><b>${{synced:'Synced ✓',syncing:'Syncing…',offline:'Offline',setup:'Not set up',off:'Off'}[CL.status]}</b></div><div><i>Last sync</i><b>${CL.lastSync?new Date(CL.lastSync).toLocaleTimeString():'—'}</b></div><div><i>On this device</i><b>${trades.length} trades</b></div><div><i>In the cloud</i><b>${cnt} trades</b></div><div><i>Waiting to upload</i><b>${clPending()}</b></div><div><i>Browser storage</i><b>${typeof rvStorageMB==='function'?rvStorageMB().toFixed(1):'?'} MB</b></div></div>
    ${CL.err?`<p class="cl-msg">${escHtml(CL.err)}</p>`:''}
    <div class="cl-actions wrap"><button data-a="sync" class="primary">Sync now</button><button data-a="backup">Download backup</button><button data-a="restore" class="danger">Restore from cloud…</button><button data-a="close">Close</button></div>
    <p class="cl-p small">Screenshots live in private cloud storage and load when you open them. Download a backup now and then for your own copy.</p>`);
  o.addEventListener('click',async e=>{
    const a=e.target.closest('[data-a]'); if(!a) return;
    if(a.dataset.a==='close') o.remove();
    else if(a.dataset.a==='backup') clDownloadBackup();
    else if(a.dataset.a==='sync'){ a.textContent='Syncing…'; await cloudSync(true); o.remove(); openCloudPanel(); }
    else if(a.dataset.a==='restore'){ if(!confirm('Replace the trades on this device with the copy in the cloud? Unsynced changes on this device will be lost.')) return; o.remove(); await cloudRestore(); }
  });
}
async function cloudRestore(){
  try{ clSetStatus('syncing'); trades=[]; CL.known.clear(); CL.state.since=CL_EPOCH; CL.state.sSince=CL_EPOCH; await cloudPull(true); clWriteLocal(); clSaveState(); CL.lastSync=Date.now(); clSetStatus('synced',''); try{ render(); }catch(e){} toast('Restored from the cloud'); }
  catch(e){ clFail(e); }
}
async function clRunSetup(){
  const cnt=await clCloudCount().catch(e=>{ clFail(e); return null; }); if(cnt===null) return;
  if(trades.length&&!cnt){ const ok=await clMigrationUI(); if(!ok) clSetStatus('pending',''); return; }
  // cloud already has data (second device) or both empty: just merge both ways
  CL.migrating=true; try{ clSetStatus('syncing'); await cloudPull(true); CL.state.migrated=true; clSaveState(); await cloudPush(true); toast(cnt?'Cloud sync is on. Your cloud data was loaded.':'Cloud sync is on.'); }catch(e){ clFail(e); } finally{ CL.migrating=false; }
}

// ---------- start / stop ----------
async function cloudSync(manual){
  if(!CL.on||CL.busy||CL.migrating||!CL.state.migrated) return;
  try{ clSetStatus('syncing'); await cloudPull(); }catch(e){ clFail(e); return; }
  await cloudPush(); if(manual&&CL.status==='synced') toast('Synced ✓');
}
async function cloudInit(){
  if(typeof DEMO!=='undefined'&&DEMO) return; if(!AUTH.enabled||!AUTH.client||!AUTH.session||!AUTH.session.user) return;
  CL.on=true; CL.uid=AUTH.session.user.id; CL.state=clLoadState(CL.uid); CL.known=new Set(CL.state.known); clEnsureBadge(); clSetStatus('syncing');
  try{
    CL.cloudCount=await clCloudCount();
    if(!CL.state.migrated){ clSetStatus('pending',''); await clRunSetup(); if(!CL.state.migrated&&CL.status!=='setup'&&CL.status!=='offline') clSetStatus('pending',''); }
    else { await cloudPull(); await cloudPush(); }
  }catch(e){ clFail(e); }
  clearInterval(CL.pullT); CL.pullT=setInterval(()=>{ if(!document.hidden&&navigator.onLine!==false) cloudSync(); },60000);
}
function cloudStop(){ CL.on=false; clearInterval(CL.pullT); clearTimeout(CL.pushT); }
document.addEventListener('visibilitychange',()=>{ if(!document.hidden) cloudSync(); });
window.addEventListener('online',()=>cloudSync());
