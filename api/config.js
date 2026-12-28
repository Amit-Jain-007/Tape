// Public sign-in settings for the page. The Supabase anon key is designed to be public.
const { authEnabled, openAllowed } = require('../lib/access');
const { allow, clientIp } = require('../lib/ratelimit');
module.exports = (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (!allow('cfg:' + clientIp(req), 120, 60000)) return res.status(429).json({ error: 'Too many requests' });
  if (!authEnabled()) return openAllowed() ? res.status(200).json({ auth: false }) : res.status(503).json({ error: 'not_configured' });
  res.status(200).json({ auth: true, supabaseUrl: process.env.SUPABASE_URL, supabaseAnonKey: process.env.SUPABASE_ANON_KEY });
};
