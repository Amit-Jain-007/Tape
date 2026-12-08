// Mobile app shell: bottom navigation + "More" sheet (theme, privacy, accounts, cloud...) and install support.
(function(){
  const I=p=>`<svg class="icon" viewBox="0 0 24 24">${p}</svg>`;
  const ICON={journal:I('<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>'),calendar:I('<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>'),plus:I('<path d="M12 5v14M5 12h14"/>'),review:I('<path d="M20 6 9 17l-5-5"/>'),more:I('<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>')};
  const nav=document.createElement('nav'); nav.id='bottomNav'; nav.setAttribute('aria-label','Main');
  nav.innerHTML=`<button data-bn="journal" aria-current="true">${ICON.journal}<span>Journal</span></button><button data-bn="calendar">${ICON.calendar}<span>Calendar</span></button>
    <button data-bn="log" class="bn-add" aria-label="Log a trade">${ICON.plus}</button><button data-bn="review">${ICON.review}<span>Review</span><i id="bnBadge" style="display:none"></i></button><button data-bn="more">${ICON.more}<span>More</span></button>`;
  document.body.appendChild(nav);
  const $=id=>document.getElementById(id), click=el=>el&&el.click();
  function home(){ if($('view-conn')&&!$('view-conn').classList.contains('hidden')) click($('backToJournal')); }
  function sync(){
    const conn=$('view-conn')&&!$('view-conn').classList.contains('hidden'), cal=$('calPanel')&&!$('calPanel').classList.contains('hidden');
    nav.querySelectorAll('[data-bn]').forEach(b=>{ const k=b.dataset.bn; if(k==='journal') b.setAttribute('aria-current',String(!conn&&!cal)); else if(k==='calendar') b.setAttribute('aria-current',String(!conn&&cal)); else b.removeAttribute('aria-current'); });
  }
  nav.addEventListener('click',e=>{
    const b=e.target.closest('[data-bn]'); if(!b) return; const k=b.dataset.bn;
    if(k==='journal'||k==='calendar'){ home(); click(document.querySelector(`#modeSeg [data-mode=${k==='calendar'?'calendar':'list'}]`)); window.scrollTo({top:0,behavior:'smooth'}); }
    else if(k==='log') openForm(null);
    else if(k==='review'){ const q=$('reviewQueueBtn'); if(q&&q.style.display!=='none') q.click(); else if(typeof toast==='function') toast('All caught up 🎉 Nothing to review'); }
    else if(k==='more') openMore();
    setTimeout(sync,0);
  });
  document.addEventListener('click',()=>setTimeout(sync,0)); sync();

  // ---------- "More" bottom sheet ----------
  function closeMore(){ const o=$('moreSheet'); if(o){ o.classList.add('out'); setTimeout(()=>o.remove(),180); } }
  function openMore(){
    if($('moreSheet')) return;
    const email=(typeof AUTH!=='undefined'&&AUTH.enabled&&AUTH.email)?AUTH.email:'';
    const mode=typeof themeMode==='function'?themeMode():'auto', acc=(()=>{ try{ return localStorage.getItem('tape_accent')||'teal'; }catch(e){ return 'teal'; } })();
    const tile=(a,ic,l)=>`<button data-m="${a}" class="m-tile">${ic}<span>${l}</span></button>`;
    const o=document.createElement('div'); o.id='moreSheet'; o.className='m-overlay';
    o.innerHTML=`<div class="m-sheet" role="dialog" aria-label="Menu"><div class="m-grab"></div>
      <div class="m-top"><h3 class="font-display">Menu</h3><button data-m="close" aria-label="Close">×</button></div>${email?`<p class="m-mail">Signed in as <b>${escHtml(email)}</b></p>`:''}
      <div class="m-tiles">${tile('accounts',I('<path d="M9 2v6M15 2v6M6 8h12l-1 5a5 5 0 0 1-10 0Z"/><path d="M12 17v5"/>'),'Accounts')}${tile('habits',I('<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/>'),'Habits')}${tile('cloud',I('<path d="M17.5 19a4.5 4.5 0 0 0 .5-8.97A6 6 0 0 0 6.2 9.2 4.8 4.8 0 0 0 7 19Z"/>'),'Cloud sync')}${tile('share',I('<path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M16 6l-4-4-4 4M12 2v14"/>'),'Share month')}</div>
      <h4>Appearance</h4><div class="opt-row m-seg">${[['light','Light'],['dark','Dark'],['auto','Auto']].map(([v,l])=>`<button data-mtheme="${v}" aria-pressed="${mode===v}">${l}</button>`).join('')}</div>
      <div class="m-acc">${[['teal','oklch(0.62 0.1 188)'],['violet','oklch(0.62 0.15 295)'],['amber','oklch(0.75 0.15 75)'],['rose','oklch(0.65 0.18 10)']].map(([n,c])=>`<button data-macc="${n}" aria-label="${n}" aria-pressed="${acc===n}" style="background:${c};color:${c}"></button>`).join('')}</div>
      <h4>Cards</h4><div class="opt-row">${[['soft','Soft'],['glass','Glass'],['outline','Outline'],['terminal','Terminal'],['sections','Sections']].map(([v,l])=>`<button class="opt" data-pref="cards" data-val="${v}">${l}</button>`).join('')}</div>
      <h4>Privacy</h4><button data-m="privacy" class="m-switch" aria-pressed="${typeof privacyOn==='function'&&privacyOn()}"><span>Hide amounts</span><i></i></button>
      ${(typeof AUTH!=='undefined'&&AUTH.enabled&&!DEMO)?'<button data-m="signout" class="m-out">Sign out</button>':''}</div>`;
    document.body.appendChild(o); if(typeof applyPrefs==='function') applyPrefs();
    o.addEventListener('click',e=>{
      if(e.target===o) return closeMore();
      const t=e.target.closest('button'); if(!t) return;
      if(t.dataset.mtheme){ if(typeof setTheme==='function') setTheme(t.dataset.mtheme,t); o.querySelectorAll('[data-mtheme]').forEach(x=>x.setAttribute('aria-pressed',String(x===t))); return; }
      if(t.dataset.macc){ try{ localStorage.setItem('tape_accent',t.dataset.macc); }catch(x){} if(typeof paintAccent==='function') paintAccent(); o.querySelectorAll('[data-macc]').forEach(x=>x.setAttribute('aria-pressed',String(x===t))); return; }
      const a=t.dataset.m; if(!a) return;
      if(a==='privacy'){ if(typeof togglePrivacy==='function') togglePrivacy(); t.setAttribute('aria-pressed',String(privacyOn())); return; }
      closeMore();
      if(a==='accounts') click($('connBtn')); else if(a==='habits'&&typeof openHabits==='function') openHabits(); else if(a==='cloud'&&typeof openCloudPanel==='function') openCloudPanel(); else if(a==='share'&&typeof openShare==='function') openShare(); else if(a==='signout'&&typeof signOut==='function') signOut();
    });
  }
  document.addEventListener('keydown',e=>{ if(e.key==='Escape') closeMore(); });
  window.openMore=openMore; window.closeMore=closeMore;

  // installable app (home screen): tiny service worker that never caches, so updates always arrive instantly
  if('serviceWorker' in navigator&&location.protocol==='https:') window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}));
})();
