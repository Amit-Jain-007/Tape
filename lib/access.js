// Server-side access check for every API call.
//  * The caller must send a valid Google sign-in (Supabase session) in the Authorization header.
//  * That sign-in must really be a Google identity with a verified email that is listed in ALLOWED_EMAILS.
//  * It FAILS CLOSED: if sign-in is not configured, the API refuses to answer (unless TAPE_ALLOW_OPEN=true is set on purpose).
const { allow, clientIp } = require('./ratelimit');

const good = new Map(); // token -> { email, exp }   (valid sessions, re-checked every minute)
const bad = new Map();  // token -> exp               (invalid sessions, remembered briefly so floods do not reach Supabase)

const authEnabled = () => Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY);
const openAllowed = () => process.env.TAPE_ALLOW_OPEN === 'true';
const allowedList = () => String(process.env.ALLOWED_EMAILS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);

async function emailFor(token) {
  const now = Date.now();
  const hit = good.get(token);
  if (hit && hit.exp > now) return hit.email;
  const miss = bad.get(token);
  if (miss && miss > now) return null;

  const res = await fetch(`${process.env.SUPABASE_URL.replace(/\/$/, '')}/auth/v1/user`, {
    headers: { apikey: process.env.SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(6000),
  });
  let email = null;
  if (res.ok) {
    const user = await res.json();
    const meta = (user && user.app_metadata) || {};
    const providers = Array.isArray(meta.providers) ? meta.providers : [meta.provider];
    const gid = ((user && user.identities) || []).find((i) => i && i.provider === 'google');
    const data = (gid && gid.identity_data) || {};
    // Only a verified GOOGLE identity counts. A password/email sign-up that merely claims your address does not.
    if (providers.includes('google') && gid && data.email_verified !== false) email = String(data.email || user.email || '').toLowerCase() || null;
  }
  if (good.size > 300) good.clear();
  if (bad.size > 300) bad.clear();
  if (email) good.set(token, { email, exp: now + 60000 }); else bad.set(token, now + 20000);
  return email;
}

async function requireAccess(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') { res.setHeader('Allow', 'GET, HEAD'); res.status(405).json({ error: 'Method not allowed' }); return false; }
  const ip = clientIp(req);
  if (!allow('ip:' + ip, 300, 60000)) { res.setHeader('Retry-After', '30'); res.status(429).json({ error: 'Too many requests. Slow down.' }); return false; }

  if (!authEnabled()) {
    if (openAllowed()) return true;
    res.status(503).json({ error: 'Sign-in is not set up on the server, so the API is switched off.' });
    return false;
  }
  const h = String(req.headers.authorization || '');
  const token = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
  if (!token || token.length > 4096 || !/^[A-Za-z0-9._~+/=-]+$/.test(token)) {
    if (!allow('bad:' + ip, 30, 60000)) { res.status(429).json({ error: 'Too many failed attempts.' }); return false; }
    res.status(401).json({ error: 'Sign in required' });
    return false;
  }
  let email = null;
  try { email = await emailFor(token); } catch { /* treated as invalid below */ }
  if (!email) {
    if (!allow('bad:' + ip, 30, 60000)) { res.status(429).json({ error: 'Too many failed attempts.' }); return false; }
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
    return false;
  }
  const list = allowedList();
  if (!list.length || !list.includes(email)) { res.status(403).json({ error: 'This Google account is not allowed.', email }); return false; }
  req.userEmail = email;
  return true;
}

module.exports = requireAccess;
module.exports.authEnabled = authEnabled;
module.exports.openAllowed = openAllowed;
