// Tiny in-memory rate limiter. It is best-effort (each server instance counts on its own),
// which is still enough to stop casual abuse and password-guessing style floods.
const buckets = new Map();

function allow(key, max, windowMs) {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b || b.reset < now) { b = { n: 0, reset: now + windowMs }; buckets.set(key, b); }
  b.n += 1;
  if (buckets.size > 5000) for (const [k, v] of buckets) if (v.reset < now) buckets.delete(k);
  return b.n <= max;
}

// Vercel sets x-forwarded-for itself (a visitor cannot forge it), the first value is the real client.
function clientIp(req) {
  const xf = String((req.headers && (req.headers['x-forwarded-for'] || req.headers['x-real-ip'])) || '');
  return xf.split(',')[0].trim() || 'unknown';
}

// Short, single-line, length-limited text that is safe to show to a user (never raw upstream dumps).
function safeMsg(e, fallback) {
  const m = String((e && e.message) || e || '').replace(/[\r\n\t]+/g, ' ').replace(/[<>]/g, '').slice(0, 140);
  return m || fallback || 'Something went wrong';
}

module.exports = { allow, clientIp, safeMsg };
