// Tells the page whether the signed-in Google account is allowed in.
const requireAccess = require('../lib/auth');
module.exports = async (req, res) => {
  if (!(await requireAccess(req, res))) return;
  res.status(200).json({ email: req.userEmail || null });
};
