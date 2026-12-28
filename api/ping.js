// Runs once a day (see vercel.json) so a free Supabase project never pauses from inactivity.
const { allow, clientIp } = require('../lib/ratelimit');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (process.env.CRON_SECRET) {
    if (req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) return res.status(401).json({ error: 'Unauthorized' });
  } else if (!allow('ping:' + clientIp(req), 6, 60000)) return res.status(429).json({ error: 'Too many requests' });
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_ANON_KEY) return res.status(200).json({ ok: true, skipped: true });
  try {
    const r = await fetch(`${process.env.SUPABASE_URL.replace(/\/$/, '')}/rest/v1/trades?select=id&limit=1`, {
      headers: { apikey: process.env.SUPABASE_ANON_KEY },
      signal: AbortSignal.timeout(6000),
    });
    res.status(200).json({ ok: true, status: r.status });
  } catch (e) {
    res.status(200).json({ ok: false, error: e.message });
  }
};
