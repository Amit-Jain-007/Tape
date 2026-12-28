// /api/klines — price candles around a trade, so the review page can draw the trade without a screenshot.
//   GET /api/klines?broker=Bitunix|Hyperliquid&symbol=BTCUSDT&from=<ms>&to=<ms>
// Both exchanges' candle endpoints are public (no keys needed).

const requireAccess = require('../lib/access');
const { safeMsg } = require('../lib/ratelimit');

// interval name -> milliseconds
const STEPS = [['1m', 60e3], ['5m', 300e3], ['15m', 900e3], ['30m', 1800e3], ['1h', 3600e3], ['4h', 14400e3], ['1d', 86400e3]];

function pickInterval(spanMs, maxCandles) {
  for (const [name, ms] of STEPS) if (spanMs / ms <= maxCandles) return [name, ms];
  return STEPS[STEPS.length - 1];
}

async function bitunixCandles(symbol, interval, from, to) {
  const url = `https://fapi.bitunix.com/api/v1/futures/market/kline?symbol=${encodeURIComponent(symbol)}&interval=${interval}&startTime=${from}&endTime=${to}&limit=200`;
  const res = await fetch(url, { signal: AbortSignal.timeout(7000) });
  const body = await res.json();
  if (body?.code !== undefined && String(body.code) !== '0') throw new Error(`Bitunix: ${body.msg ?? body.code}`);
  return (Array.isArray(body?.data) ? body.data : []).map((k) => ({ t: Number(k.time), o: Number(k.open), h: Number(k.high), l: Number(k.low), c: Number(k.close) }));
}

async function hyperliquidCandles(coin, interval, from, to) {
  const res = await fetch('https://api.hyperliquid.xyz/info', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'candleSnapshot', req: { coin, interval, startTime: from, endTime: to } }),
    signal: AbortSignal.timeout(7000),
  });
  const body = await res.json();
  if (!res.ok || !Array.isArray(body)) throw new Error(`Hyperliquid: ${body?.error ?? res.status}`);
  return body.map((k) => ({ t: Number(k.t), o: Number(k.o), h: Number(k.h), l: Number(k.l), c: Number(k.c) }));
}

module.exports = async (req, res) => {
  if (!(await requireAccess(req, res))) return;
  const broker = String(req.query.broker ?? '');
  const symbol = String(req.query.symbol ?? '').toUpperCase();
  const from = Number(req.query.from);
  const to = Number(req.query.to);
  if (!/^[A-Z0-9._-]{2,30}$/.test(symbol) || !Number.isFinite(from) || !Number.isFinite(to) || to < from) {
    return res.status(400).json({ error: 'Need broker, symbol, from and to' });
  }
  // show some context on both sides of the trade
  const span = Math.max(to - from, 5 * 60e3);
  const pad = Math.max(span * 0.35, 10 * 60e3);
  const start = Math.floor(from - pad);
  const end = Math.ceil(to + pad);
  const [interval, ms] = pickInterval(end - start, 170);
  try {
    let candles;
    if (broker === 'Bitunix') candles = await bitunixCandles(symbol, interval, start, end);
    else if (broker === 'Hyperliquid') candles = await hyperliquidCandles(symbol, interval, start, end);
    else return res.status(400).json({ error: 'Charts are only available for Bitunix and Hyperliquid trades' });
    candles = candles.filter((c) => Number.isFinite(c.t) && Number.isFinite(c.h)).sort((a, b) => a.t - b.t);
    res.status(200).json({ interval, intervalMs: ms, candles });
  } catch (e) {
    console.error('klines failed:', e && e.message);
    res.status(502).json({ error: safeMsg(e, 'Could not load price data') });
  }
};
