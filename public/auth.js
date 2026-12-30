// Google sign-in gate (Supabase). If the server has no sign-in configured, the app simply opens.
var DEMO=false; try{ DEMO=sessionStorage.getItem('tape_demo')==='1'; }catch(e){}
const AUTH={enabled:false,client:null,session:null,email:null,unlocked:false,verifying:false,initError:''};
function authHeaders(){ const t=AUTH.session&&AUTH.session.access_token; return t?{Authorization:'Bearer '+t}:{}; }
async function authFetch(url,opts){
  opts=opts||{}; opts.headers=Object.assign({},opts.headers,authHeaders());
  const r=await fetch(url,opts);
  if(r.status===401&&AUTH.enabled&&!DEMO&&AUTH.unlocked){ AUTH.unlocked=false; showGate('expired'); }   // only once you were actually signed in
  return r;
}

// ---------- the splash / login screen ----------
const G_LOGO='<svg viewBox="0 0 48 48" width="20" height="20"><path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z"/></svg>';
function buildGate(){
  let g=document.getElementById('authGate'); if(g) return g;
  g=document.createElement('div'); g.id='authGate';
  g.innerHTML=`<div class="gate-bg"><i class="gate-orb o1"></i><i class="gate-orb o2"></i>
    <svg class="gate-lines" viewBox="0 0 1440 500" preserveAspectRatio="none"><path pathLength="1" d="M0 430 C 140 410, 200 300, 330 330 S 520 420, 650 300 S 860 160, 980 230 S 1260 120, 1440 70" stroke="var(--primary)"/><path pathLength="1" style="animation-delay:.5s" d="M0 470 C 160 450, 240 380, 380 400 S 600 330, 740 360 S 1000 280, 1160 300 S 1340 230, 1440 210" stroke="var(--gain)" opacity=".5"/><path pathLength="1" style="animation-delay:1s" d="M0 390 C 180 380, 260 440, 420 420 S 700 360, 820 400 S 1080 440, 1440 330" stroke="var(--loss)" opacity=".3"/></svg></div>
    <div class="gate-card"><div class="gate-logo"><svg class="icon" viewBox="0 0 24 24"><path d="M3 3v18h18"/><path d="M18.7 8 12 14.7 8.7 11.4 3 17.1"/></svg></div>
      <h1 class="font-display">Tape</h1><p class="gate-tag" data-f="tag">Your trading journal. Private by design.</p>
      <div class="gate-body" data-f="body"></div>
      <p class="gate-foot">Only the owner's Google account can sign in.</p></div>`;
  document.body.appendChild(g); g._body=g.querySelector('[data-f=body]'); g._tag=g.querySelector('[data-f=tag]');
  g.addEventListener('click',e=>{
    if(e.target.closest('[data-g=google]')) signInGoogle();
    else if(e.target.closest('[data-g=demo]')) startDemo();
    else if(e.target.closest('[data-g=out]')) signOut();
    else if(e.target.closest('[data-g=retry]')) location.reload();
  });
  return g;
}
function showGate(state,info){
  document.documentElement.classList.add('locked'); const g=buildGate(); g.classList.remove('gate-out'); g.style.display='';
  const b=g._body, spin='<div class="gspin"></div>';
  if(state==='checking'){ g._tag.textContent='Checking access…'; b.innerHTML=spin; }
  else if(state==='denied'){ g._tag.textContent='This journal is private.'; b.innerHTML=`<p class="gate-note">${escHtml(AUTH.email||'This account')} doesn't have access.</p><button class="gbtn" data-g="out">Use a different account</button>`; }
  else if(state==='error'){ g._tag.textContent='Something went wrong.'; b.innerHTML=`<p class="gate-note">${escHtml(info||'Could not reach the server.')}</p><button class="gbtn" data-g="retry">Try again</button>`; }
  else { g._tag.textContent=state==='expired'?'Your session expired. Sign in again.':'Your trading journal. Private by design.';
    b.innerHTML=`<button class="gbtn" data-g="google">${G_LOGO}<span>Continue with Google</span></button><button class="gbtn ghost" data-g="demo">Explore the demo</button>`; }
}
function unlockGate(){
  AUTH.unlocked=true; document.documentElement.classList.remove('locked');
  const g=document.getElementById('authGate'); if(g){ g.classList.add('gate-out'); setTimeout(()=>g.remove(),520); }
}
function replayEntrance(){
  try{ entered=false; Object.keys(numSeen).forEach(k=>delete numSeen[k]);
    ['chartsSection','heroSection'].forEach(id=>{ const e=document.getElementById(id); if(e) delete e.dataset.fxSig; }); render(); }catch(e){}
}

// ---------- actions ----------
async function signInGoogle(){
  if(!AUTH.client){ showGate('error','Sign-in is not ready'+(AUTH.initError?': '+AUTH.initError:'. Reload the page and try again.')); return; }
  showGate('checking');
  const {error}=await AUTH.client.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+location.pathname,queryParams:{prompt:'select_account'}}});
  if(error) showGate('error',error.message);
}
async function signOut(){ try{ if(AUTH.client) await AUTH.client.auth.signOut(); }catch(e){} try{ sessionStorage.removeItem('tape_demo'); }catch(e){} location.reload(); }
function startDemo(){ try{ sessionStorage.setItem('tape_demo','1'); }catch(e){} location.reload(); }
function exitDemo(){ try{ sessionStorage.removeItem('tape_demo'); }catch(e){} location.reload(); }

function addHeaderButtons(){
  const seg=document.getElementById('themeSeg'); if(!seg||document.getElementById('signOutBtn')) return;
  if(AUTH.enabled&&!DEMO){
    const b=document.createElement('button'); b.id='signOutBtn'; b.title=`Sign out${AUTH.email?' ('+AUTH.email+')':''}`; b.setAttribute('aria-label','Sign out');
    b.className='inline-flex h-9 w-9 items-center justify-center rounded-md border border-input bg-background shadow-sm hover:bg-accent';
    b.innerHTML='<svg class="icon" viewBox="0 0 24 24"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/></svg>'; b.onclick=signOut;
    const ref=document.getElementById('privacyBtn')||seg; ref.parentElement.insertBefore(b,ref);
  }
  if(DEMO&&!document.getElementById('demoBar')){
    const d=document.createElement('div'); d.id='demoBar'; d.innerHTML='<span>Demo data</span><button>Sign in →</button>'; d.querySelector('button').onclick=exitDemo; document.body.appendChild(d);
  }
}

async function verifySession(){
  if(AUTH.verifying||AUTH.unlocked) return; AUTH.verifying=true; showGate('checking');
  try{
    const r=await fetch('/api/me',{headers:authHeaders(),cache:'no-store'});
    if(r.status===403){ const j=await r.json().catch(()=>({})); AUTH.email=j.email||null; showGate('denied'); return; }
    if(r.status===401){ showGate('login'); return; }
    if(!r.ok) throw new Error('Server answered '+r.status);
    const j=await r.json(); AUTH.email=j.email; unlockGate(); addHeaderButtons(); replayEntrance();
    if(typeof pollPositions==='function') pollPositions();
    if(typeof cloudInit==='function') cloudInit();
  }catch(e){ showGate('error',e.message); }
  finally{ AUTH.verifying=false; }
}
function loadSupabase(){
  return new Promise((res,rej)=>{ if(window.supabase) return res();
    const s=document.createElement('script'); s.src='/vendor/supabase.js'; s.onload=res; s.onerror=()=>rej(new Error('Could not load the sign-in library')); document.head.appendChild(s); });
}
(async function initAuth(){
  if(DEMO){ unlockGate(); addHeaderButtons(); return; }
  let cfg;
  try{ const r=await fetch('/api/config',{cache:'no-store'}); if(!r.ok){ AUTH.initError=r.status===503?'the server has no sign-in settings (SUPABASE_URL / SUPABASE_ANON_KEY in Vercel)':'the server answered '+r.status+' for /api/config'; showGate('error','Sign-in is not set up on the server yet ('+AUTH.initError+'), so the site stays locked.'); return; } cfg=await r.json(); }catch(e){ AUTH.initError='no connection to the server'; showGate('error','Could not reach the server. Check your connection and try again.'); return; }
  try{ localStorage.setItem('tape_auth_on',cfg.auth?'1':'0'); }catch(e){}
  if(!cfg.auth){ unlockGate(); return; }
  AUTH.enabled=true; showGate('checking');
  try{
    await loadSupabase();
    AUTH.client=window.supabase.createClient(cfg.supabaseUrl,cfg.supabaseAnonKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
    AUTH.client.auth.onAuthStateChange((ev,s)=>{ AUTH.session=s; if(ev==='SIGNED_OUT'){ AUTH.unlocked=false; showGate('login'); } else if(ev==='SIGNED_IN') verifySession(); });
    const {data}=await AUTH.client.auth.getSession(); AUTH.session=data.session;
    if(AUTH.session) verifySession(); else showGate('login');
  }catch(e){ AUTH.initError=e.message; showGate('error',e.message); }
})();
