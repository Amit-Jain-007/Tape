// Public sign-in settings for the page. The Supabase anon key is designed to be public.
const { authEnabled } = require('../lib/auth');
module.exports = (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!authEnabled()) return res.status(200).json({ auth: false });
  res.status(200).json({ auth: true, supabaseUrl: process.env.SUPABASE_URL, supabaseAnonKey: process.env.SUPABASE_ANON_KEY });
};
