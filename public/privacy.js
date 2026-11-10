// Privacy mode: blurs money values (hover a value to peek). Toggle with the eye button or the P key.
const PRIV_KEY='tape_privacy';
const EYE='<svg class="icon" viewBox="0 0 24 24"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_OFF='<svg class="icon" viewBox="0 0 24 24"><path d="M9.9 4.2A10 10 0 0 1 12 4c6.4 0 10 8 10 8a17 17 0 0 1-2.8 3.9M6.6 6.6A16.6 16.6 0 0 0 2 12s3.6 8 10 8a9.7 9.7 0 0 0 4.2-.9M3 3l18 18M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
function privacyOn(){ try{ return localStorage.getItem(PRIV_KEY)==='1'; }catch(e){ return false; } }
function paintPrivacy(){ const on=privacyOn(); document.documentElement.classList.toggle('privacy',on);
  const b=document.getElementById('privacyBtn'); if(b){ b.innerHTML=on?EYE_OFF:EYE; b.setAttribute('aria-pressed',String(on)); b.title=(on?'Show amounts':'Hide amounts')+' (P)'; } }
function togglePrivacy(){ try{ localStorage.setItem(PRIV_KEY,privacyOn()?'0':'1'); }catch(e){} paintPrivacy(); }
(function(){
  const seg=document.getElementById('themeSeg'); if(seg){
    const b=document.createElement('button'); b.id='privacyBtn'; b.setAttribute('aria-label','Privacy mode');
    b.className='inline-flex h-9 w-9 items-center justify-center rounded-md border border-input bg-background shadow-sm hover:bg-accent'; b.onclick=togglePrivacy;
    seg.parentElement.insertBefore(b,seg.previousElementSibling||seg);
  }
  paintPrivacy();
})();
document.addEventListener('keydown',e=>{
  if(e.key.toLowerCase()!=='p'||e.ctrlKey||e.metaKey||e.altKey) return;
  const t=e.target; if(t&&(/^(input|textarea|select)$/i.test(t.tagName||'')||t.isContentEditable)) return; togglePrivacy();
});
