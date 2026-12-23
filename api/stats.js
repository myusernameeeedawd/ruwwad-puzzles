const { rpc } = require('./_db');
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const k = String((req.query && req.query.k) || '');
  if (!process.env.ADMIN_KEY || k !== process.env.ADMIN_KEY) return res.status(403).json({ ok: false });
  try {
    const rows = await rpc('rwd_log_list', { p_app: 'puzzles', p_lim: 20000 });
    res.status(200).json({ ok: true, items: (rows || []).map(r => ({ at: r.t, ...r.data })) });
  } catch (e) { console.error(e); res.status(500).json({ ok: false, error: String(e.message || e) }); }
};
