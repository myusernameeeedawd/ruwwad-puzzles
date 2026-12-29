// واجهة رواد المسار المكثف — كل البيانات خلف كلمة السر، ومحفوظة في Vercel Blob
const crypto = require('crypto');

const COOKIE = '__Host-rwd';
const SESSION_TTL = 12 * 60 * 60 * 1000;
const MAX_BODY = 64 * 1024, MAX_NOTE = 3000, MAX_WEEK = 520, MAX_STUDENTS = 200;
const N_ACH = 10, N_ATT = 7; // الحد الأعلى للمقررات وأيام الدوام في الأسبوع
const DEFAULT_LABELS = ['المقرر الأول', 'المقرر الثاني'];
const SECRET = () => process.env.SESSION_SECRET || '';

const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const hmac = s => crypto.createHmac('sha256', SECRET()).update(s).digest('base64url');
const safeEq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ——— التخزين: Supabase. الجداول مقفولة عن المفتاح العام، والخادم يكلم دوال تتحقق من DB_KEY ———
async function rpc(fn, args = {}) {
  const url = (process.env.SUPABASE_URL || '').replace(/\/+$/, '') + '/rest/v1/rpc/' + fn;
  const r = await fetch(url, { method: 'POST', headers: { apikey: process.env.SUPABASE_PUBLISHABLE_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ k: process.env.DB_KEY, ...args }) });
  if (!r.ok) throw new Error('sb_' + r.status + ' ' + (await r.text()).slice(0, 300));
  const t = await r.text(); return t ? JSON.parse(t) : null;
}
async function readDoc() {
  const d = await rpc('rwd_read');
  const settings = ((d.meta || []).find(m => m.k === 'settings') || {}).v || {}, records = {};
  for (const c of d.cells || []) {
    const r = records[c.sid] = records[c.sid] || { weeks: {} };
    const wk = r.weeks[c.w] = r.weeks[c.w] || { ach: [0, 0], att: [0, 0], note: '', hifz: { done: 0 } };
    if (c.f === 'note') wk.note = String(c.v || ''); else if (c.f === 'achx') wk.achx = String(c.v || ''); else if (c.f === 'foln' || c.f === 'folp') wk[c.f] = c.v === true; else if (c.f === 'achp') wk.achp = Array.isArray(c.v) ? c.v.filter(n => Number.isInteger(n) && n >= 0 && n < N_ACH) : []; else if (c.f === 'hifz') wk.hifz = { done: +c.v || 0 }; else { const m = /^(ach|att)(\d{1,2})$/.exec(c.f); if (m) { const arr = wk[m[1]], i = +m[2]; while (arr.length <= i) arr.push(0); arr[i] = +c.v || 0; } }
  }
  return { students: (d.students || []).map(x => ({ id: x.id, name: x.name, order: x.ord, pv: x.pv || 0 })), settings, records };
}
// ——— أدوات ———
function cleanName(v) {
  if (typeof v !== 'string') return null;
  const n = v.replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim();
  return n.length >= 1 && n.length <= 60 ? n : null;
}
const fixN = (a, n, late) => Array.from({ length: n }, (_, i) => (Array.isArray(a) && ([1, 2, 3, 4, 5].includes(a[i]))) ? a[i] : 0);
const cleanCourses = a => Array.isArray(a) ? a.map(x => typeof x === 'string' ? x.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) : '').filter(Boolean).slice(0, 10) : [];
const lenOf = (a, max) => Math.min(max, Math.max(2, Array.isArray(a) ? a.length : 0));
const cleanWeek = r => ({ ach: fixN(r && r.ach, lenOf(r && r.ach, N_ACH)), att: fixN(r && r.att, lenOf(r && r.att, N_ATT), true), note: typeof (r && r.note) === 'string' ? r.note.slice(0, MAX_NOTE) : '', achx: typeof (r && r.achx) === 'string' ? r.achx.slice(0, 200) : '', achp: Array.isArray(r && r.achp) ? r.achp.filter(n => Number.isInteger(n) && n >= 0 && n < N_ACH) : [], hifz: { done: [1, 2, 3].includes(r && r.hifz && r.hifz.done) ? r.hifz.done : 0 } });
function readCookie(req, name) { for (const part of String(req.headers.cookie || '').split(';')) { const i = part.indexOf('='); if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim(); } return null; }
const ipOf = req => String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
const fails = new Map();
const parentToken = st => hmac('parent:' + st.id + ':' + (st.pv || 0)).slice(0, 32);
const sessionToken = () => { const exp = Date.now() + SESSION_TTL; return exp + '.' + hmac('sess:' + exp); };
const sessionOk = t => { if (!t || !/^\d{13,}\.[A-Za-z0-9_-]{43}$/.test(t)) return false; const [exp, sig] = t.split('.'); return +exp > Date.now() && safeEq(sig, hmac('sess:' + exp)); };

module.exports = async (req, res) => {
  const send = (status, body, extra = {}) => { res.statusCode = status; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store, max-age=0'); res.setHeader('X-Robots-Tag', 'noindex, nofollow'); for (const [k, v] of Object.entries(extra)) res.setHeader(k, v); res.end(JSON.stringify(body)); };
  try {
    if (!SECRET() || !process.env.ADMIN_PASSWORD_SHA256 || !process.env.SUPABASE_URL || !process.env.SUPABASE_PUBLISHABLE_KEY || !process.env.DB_KEY) return send(500, { error: 'not_configured' });
    const url = new URL(req.url, 'https://x');
    const route = String(url.searchParams.get('route') || url.pathname.replace(/^\/api\/?/, '')).replace(/^\/+|\/+$/g, '');
    if (req.method !== 'GET') {
      const origin = req.headers.origin, host = req.headers['x-forwarded-host'] || req.headers.host;
      if (!origin || origin !== 'https://' + host) return send(403, { error: 'bad_origin' });
    }
    let b = {};
    if (req.method === 'POST') {
      if (!String(req.headers['content-type'] || '').startsWith('application/json')) return send(415, { error: 'bad_request' });
      b = req.body; if (typeof b === 'string') { if (b.length > MAX_BODY) return send(413, { error: 'too_big' }); try { b = JSON.parse(b); } catch (e) { return send(400, { error: 'bad_request' }); } }
      if (!b || typeof b !== 'object' || Array.isArray(b) || JSON.stringify(b).length > MAX_BODY) return send(400, { error: 'bad_request' });
    }
    const labelsOf = d => Array.isArray(d.settings && d.settings.achLabels) && d.settings.achLabels.length >= 1 ? d.settings.achLabels.slice(0, N_ACH).map(String) : DEFAULT_LABELS.slice();
    const cfgsOf = d => { const o = {}, c = (d.settings && d.settings.weekCfg) || {}; for (const [w, v] of Object.entries(c)) if (/^\d{1,3}$/.test(w) && v) { o[w] = { ach: Math.min(N_ACH, Math.max(1, +v.ach || 2)), att: Math.min(N_ATT, Math.max(1, +v.att || 2)) }; const cs = cleanCourses(v.courses); if (cs.length) o[w].courses = cs; } return o; };
    const pubSettings = d => ({ achLabels: labelsOf(d), weekCfg: cfgsOf(d) });
    const pub = l => l.map(({ pv, ...x }) => x);

    if (route === 'health' && req.method === 'GET') { const d = await readDoc(); return send(200, { ok: true, students: d.students.length }); }

    if (route === 'login' && req.method === 'POST') {
      const ip = ipOf(req), f = fails.get(ip) || { n: 0, until: 0 };
      if (f.until > Date.now()) return send(429, { error: 'locked', retryAfter: Math.ceil((f.until - Date.now()) / 1000) });
      const pw = typeof b.password === 'string' ? b.password.trim() : '';
      if (!(pw.length > 0 && pw.length <= 200 && safeEq(sha(pw), process.env.ADMIN_PASSWORD_SHA256))) {
        f.n++; if (f.n >= 5) { f.until = Date.now() + 15 * 60 * 1000; f.n = 0; } fails.set(ip, f);
        await sleep(500 + Math.random() * 400); return send(401, { error: 'wrong_password' });
      }
      fails.delete(ip);
      return send(200, { ok: true }, { 'Set-Cookie': `${COOKIE}=${sessionToken()}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${SESSION_TTL / 1000}` });
    }

    if (route === 'parent' && req.method === 'POST') {
      const t = typeof b.token === 'string' ? b.token : '';
      const d = /^[A-Za-z0-9_-]{32}$/.test(t) ? await readDoc() : null;
      const st = d ? d.students.find(x => safeEq(parentToken(x), t)) : null;
      if (!st) { await sleep(300 + Math.random() * 300); return send(404, { error: 'not_found' }); }
      const rec = d.records[st.id] || { weeks: {} }, weeks = {};
      for (const [w, v] of Object.entries(rec.weeks || {})) { const c = cleanWeek(v); delete c.note; weeks[w] = c; }
      return send(200, { name: st.name, weeks, settings: pubSettings(d) });
    }

    // بطلب أبو خالد: الموقع مفتوح بدون كلمة سر


    if (route === 'logout' && req.method === 'POST') return send(200, { ok: true }, { 'Set-Cookie': `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0` });

    if (route === 'data' && req.method === 'GET') {
      const d = await readDoc(), ids = new Set(d.students.map(x => x.id)), records = {};
      for (const [id, v] of Object.entries(d.records)) if (ids.has(id) && v) records[id] = v;
      return send(200, { students: pub(d.students), records, settings: pubSettings(d) });
    }

    if (req.method !== 'POST') return send(404, { error: 'not_found' });
    const d = await readDoc(), l = d.students;

    if (route === 'parent-link') {
      const i = l.findIndex(x => x.id === b.sid);
      if (typeof b.sid !== 'string' || i < 0) return send(400, { error: 'invalid' });
      if (b.rotate === true) { l[i].pv = (l[i].pv || 0) + 1; await rpc('rwd_student_set', { sid: l[i].id, nm: null, npv: l[i].pv }); }
      return send(200, { ok: true, token: parentToken(l[i]) });
    }
    if (route === 'settings') {
      if (!Array.isArray(b.achLabels) || b.achLabels.length < 1 || b.achLabels.length > N_ACH) return send(400, { error: 'invalid' });
      const labels = b.achLabels.map(cleanName); if (labels.some(x => x === null)) return send(400, { error: 'invalid' });
      const mv = { achLabels: labels, weekCfg: cfgsOf(d) };
      await rpc('rwd_meta_set', { mk: 'settings', mv }); return send(200, { ok: true, settings: mv });
    }
    if (route === 'week-cfg') {
      if (!(Number.isInteger(b.w) && b.w >= 1 && b.w <= MAX_WEEK && Number.isInteger(b.ach) && b.ach >= 1 && b.ach <= N_ACH && Number.isInteger(b.att) && b.att >= 1 && b.att <= N_ATT)) return send(400, { error: 'invalid' });
      const wc = cfgsOf(d); wc[b.w] = { ach: b.ach, att: b.att }; const cs = cleanCourses(b.courses); if (cs.length) wc[b.w].courses = cs;
      const mv = { achLabels: labelsOf(d), weekCfg: wc };
      await rpc('rwd_meta_set', { mk: 'settings', mv }); return send(200, { ok: true, settings: mv });
    }
    if (route === 'student-add') {
      const names = (Array.isArray(b.names) ? b.names : [b.name]).map(cleanName).filter(Boolean);
      if (!names.length) return send(400, { error: 'invalid' });
      if (l.length + names.length > MAX_STUDENTS) return send(400, { error: 'too_many' });
      let ord = l.reduce((m, x) => Math.max(m, x.order || 0), 0);
      const add = names.map(name => ({ id: 's' + crypto.randomBytes(5).toString('hex'), name, order: ++ord }));
      await rpc('rwd_students_add', { rows: add.map(x => ({ id: x.id, name: x.name, ord: x.order })) });
      l.push(...add); return send(200, { ok: true, students: pub(l) });
    }
    if (route === 'student-rename' || route === 'student-delete') {
      const i = l.findIndex(x => x.id === b.sid);
      if (typeof b.sid !== 'string' || i < 0) return send(400, { error: 'invalid' });
      if (route === 'student-rename') { const name = cleanName(b.name); if (!name) return send(400, { error: 'invalid' }); l[i].name = name; await rpc('rwd_student_set', { sid: b.sid, nm: name, npv: null }); }
      else { l.splice(i, 1); await rpc('rwd_student_del', { sid: b.sid }); }
      return send(200, { ok: true, students: pub(l) });
    }
    if (route === 'batch') {
      const ops = Array.isArray(b.ops) ? b.ops : null;
      if (!ops || !ops.length || ops.length > 400) return send(400, { error: 'invalid' });
      const ids = new Set(l.map(x => x.id));
      const okW = o => o && ids.has(o.sid) && Number.isInteger(o.w) && o.w >= 1 && o.w <= MAX_WEEK;
      let n = 0; const rows = {};
      for (const o of ops) {
        if (!okW(o)) continue;
        const valid = o.t === 'mark' ? ((o.k === 'ach' && Number.isInteger(o.i) && o.i >= 0 && o.i < N_ACH) || (o.k === 'att' && Number.isInteger(o.i) && o.i >= 0 && o.i < N_ATT)) && Number.isInteger(o.v) && o.v >= 0 && o.v <= (o.k === 'att' ? 5 : 4)
          : o.t === 'hifz' ? Number.isInteger(o.done) && o.done >= 0 && o.done <= 3
          : o.t === 'note' ? typeof o.note === 'string' && o.note.length <= MAX_NOTE
          : o.t === 'fol' ? (o.k === 'n' || o.k === 'p') && typeof o.done === 'boolean'
          : o.t === 'achx' ? typeof o.text === 'string' && o.text.length <= 200
          : o.t === 'achp' ? Array.isArray(o.list) && o.list.length <= N_ACH && o.list.every(n => Number.isInteger(n) && n >= 0 && n < N_ACH) : false;
        if (!valid) continue;
        const f = o.t === 'mark' ? o.k + o.i : o.t === 'fol' ? 'fol' + o.k : o.t;
        rows[o.sid + '|' + o.w + '|' + f] = { sid: o.sid, w: o.w, f, v: o.t === 'mark' ? o.v : o.t === 'hifz' || o.t === 'fol' ? o.done : o.t === 'achx' ? o.text : o.t === 'achp' ? [...new Set(o.list)].sort((a, b) => a - b) : o.note, updated_at: new Date().toISOString() }; n++;
      }
      if (n) await rpc('rwd_cells_set', { rows: Object.values(rows).map(({ updated_at, ...x }) => x) });
      return send(200, { ok: true, applied: n });
    }
    return send(404, { error: 'not_found' });
  } catch (e) { console.error(e); return send(500, { error: 'server' }); }
};
