// Server-side access check. When SUPABASE_URL + SUPABASE_ANON_KEY are set, every API call must carry
// a valid Google sign-in (Supabase session) belonging to an email listed in ALLOWED_EMAILS.
// When they are NOT set, the API stays open exactly as before, so nothing breaks before you set it up.
const cache = new Map(); // token -> { email, exp }

const authEnabled = () => Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY);
const allowedList = () => String(process.env.ALLOWED_EMAILS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);

async function emailFor(token) {
  const hit = cache.get(token);
  if (hit && hit.exp > Date.now()) return hit.email;
  const res = await fetch(`${process.env.SUPABASE_URL.replace(/\/$/, '')}/auth/v1/user`, {
    headers: { apikey: process.env.SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) return null;
  const user = await res.json();
  const email = String((user && user.email) || '').toLowerCase();
  if (!email) return null;
  if (cache.size > 200) cache.clear();
  cache.set(token, { email, exp: Date.now() + 60000 }); // re-checked every minute
  return email;
}

async function requireAccess(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!authEnabled()) return true;
  const h = String(req.headers.authorization || '');
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!token) { res.status(401).json({ error: 'Sign in required' }); return false; }
  let email = null;
  try { email = await emailFor(token); } catch { /* treated as invalid below */ }
  if (!email) { res.status(401).json({ error: 'Session expired. Please sign in again.' }); return false; }
  if (!allowedList().includes(email)) { res.status(403).json({ error: 'This Google account is not allowed.', email }); return false; }
  req.userEmail = email;
  return true;
}

module.exports = requireAccess;
module.exports.authEnabled = authEnabled;
