const { rpc } = require('./_db');
const s = (v, n) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n);
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ ok: false });
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
  if (Buffer.isBuffer(b)) { try { b = JSON.parse(b.toString('utf8')); } catch (e) { b = {}; } }
  b = b || {};
  const t = s(b.t, 20);
  if (!/^(visit|solve|maze_end)$/.test(t)) return res.status(400).json({ ok: false });
  const data = { t, p: s(b.p, 80), n: s(b.n, 60), cid: s(b.cid, 20), dev: s(b.dev, 20) };
  try { await rpc('rwd_log_add', { p_app: 'puzzles', p_data: data }); res.status(200).json({ ok: true }); }
  catch (e) { console.error(e); res.status(500).json({ ok: false }); }
};
