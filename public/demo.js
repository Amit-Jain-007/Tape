// Demo data: lets anyone explore the UI without touching real trades. Nothing is saved.
function demoRand(seed){ let s=seed; return ()=>(s=(s*1664525+1013904223)%4294967296)/4294967296; }
function demoTrades(){
  const r=demoRand(11), now=Date.now(), out=[];
  const syms=[['BTCUSDT',66000],['ETHUSDT',3500],['SOLUSDT',170],['XRPUSDT',0.62],['DOGEUSDT',0.16]];
  const strats=['Big Bar','ORB','VMC + RSI','EMA Pullback'];
  for(let i=0;i<64;i++){
    const [symbol,base]=syms[Math.floor(r()*syms.length)], price=base*(0.93+r()*0.14);
    const long=r()<0.58, win=r()<0.56, dist=price*(0.004+r()*0.008), risk=40+r()*90, qty=risk/dist;
    const hold=(20+r()*340)*60000, ts=now-(r()*78*864e5)-hold-36e5, closeTs=ts+hold, dir=long?1:-1;
    const exit=win?price+dir*dist*(0.8+r()*1.9):price-dir*dist*(0.6+r()*0.4);
    const iso=new Date(ts).toISOString();
    out.push({id:'demo'+i,symbol,direction:long?'long':'short',ts,closeTs,date:iso.slice(0,10),time:iso.slice(11,16),entry:+price.toFixed(4),exit:+exit.toFixed(4),qty:+qty.toFixed(4),fees:+(price*qty*0.0006).toFixed(2),broker:'Bitunix',asset_class:'crypto',strategy:strats[Math.floor(r()*strats.length)],timeframe:'1H',notes:'Demo trade',stop:+(price-dir*dist).toFixed(4),target:+(price+dir*dist*2).toFixed(4)});
  }
  return out;
}
function demoConn(){ return {Bitunix:{balance:5240.8,count:64,date:'demo'}}; }
let _dp=null;
function demoPositions(){
  if(!_dp) _dp=[{id:'demo:btc',symbol:'BTCUSDT',side:'long',qty:0.12,entry:66900,mark:66900,lev:10,sl:65800,tp:69400,liq:60500},{id:'demo:eth',symbol:'ETH',side:'short',qty:2.4,entry:3600,mark:3600,lev:5,sl:null,tp:null,liq:4100}];
  return _dp.map(p=>{ p.mark*=1+(Math.random()-0.48)*0.0012; const d=p.side==='long'?1:-1, upnl=(p.mark-p.entry)*d*p.qty, notional=p.entry*p.qty, margin=notional/p.lev;
    return {id:p.id,broker:'Bitunix',account:null,symbol:p.symbol,side:p.side,qty:p.qty,entry:p.entry,mark:+p.mark.toFixed(2),upnl:+upnl.toFixed(2),roe:+(upnl/margin*100).toFixed(2),leverage:p.lev,margin:+margin.toFixed(2),notional:+notional.toFixed(2),liq:p.liq,openedAt:Date.now()-5400000,fees:1.2,sl:p.sl,tp:p.tp}; });
}
