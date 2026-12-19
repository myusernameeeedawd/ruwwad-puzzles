// واجهة رواد المسار المكثف — كل البيانات خلف كلمة السر، ومحفوظة في Vercel Blob
const crypto = require('crypto');
const { put } = require('@vercel/blob');

const COOKIE = '__Host-rwd';
const SESSION_TTL = 12 * 60 * 60 * 1000;
const MAX_BODY = 64 * 1024, MAX_NOTE = 3000, MAX_WEEK = 520, MAX_STUDENTS = 200;
const N_ACH = 2, N_ATT = 2;
const DEFAULT_LABELS = ['المقرر الأول', 'المقرر الثاني'];
const SECRET = () => process.env.SESSION_SECRET || '';

const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const hmac = s => crypto.createHmac('sha256', SECRET()).update(s).digest('base64url');
const safeEq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ——— التخزين: ملف واحد في Vercel Blob باسم سري. القراءة برابط مباشر (عملية بسيطة)، والكتابة put واحدة لكل دفعة ———
const DATA_PATH = () => 'd/' + (process.env.DATA_KEY || 'x') + '.json';
function baseUrl() { const m = /^vercel_blob_rw_([A-Za-z0-9]+)_/.exec(process.env.BLOB_READ_WRITE_TOKEN || ''); return m ? `https://${m[1].toLowerCase()}.public.blob.vercel-storage.com` : ''; }
async function readDoc() {
  const r = await fetch(baseUrl() + '/' + DATA_PATH() + '?t=' + Date.now(), { cache: 'no-store' });
  if (r.status === 404 || r.status === 403) return { students: [], settings: {}, records: {} };
  if (!r.ok) throw new Error('blob_read_' + r.status);
  const d = await r.json();
  return { students: Array.isArray(d.students) ? d.students : [], settings: d.settings || {}, records: d.records && typeof d.records === 'object' ? d.records : {} };
}
async function writeDoc(d) { await put(DATA_PATH(), JSON.stringify(d), { access: 'public', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true, cacheControlMaxAge: 60 }); }
// ——— أدوات ———
function cleanName(v) {
  if (typeof v !== 'string') return null;
  const n = v.replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim();
  return n.length >= 1 && n.length <= 60 ? n : null;
}
const fixN = (a, n) => Array.from({ length: n }, (_, i) => (Array.isArray(a) && [1, 2, 3].includes(a[i])) ? a[i] : 0);
const cleanWeek = r => ({ ach: fixN(r && r.ach, N_ACH), att: fixN(r && r.att, N_ATT), note: typeof (r && r.note) === 'string' ? r.note.slice(0, MAX_NOTE) : '', hifz: { done: [1, 2, 3].includes(r && r.hifz && r.hifz.done) ? r.hifz.done : 0 } });
function readCookie(req, name) { for (const part of String(req.headers.cookie || '').split(';')) { const i = part.indexOf('='); if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim(); } return null; }
const ipOf = req => String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
const fails = new Map();
const parentToken = st => hmac('parent:' + st.id + ':' + (st.pv || 0)).slice(0, 32);
const sessionToken = () => { const exp = Date.now() + SESSION_TTL; return exp + '.' + hmac('sess:' + exp); };
const sessionOk = t => { if (!t || !/^\d{13,}\.[A-Za-z0-9_-]{43}$/.test(t)) return false; const [exp, sig] = t.split('.'); return +exp > Date.now() && safeEq(sig, hmac('sess:' + exp)); };

module.exports = async (req, res) => {
  const send = (status, body, extra = {}) => { res.statusCode = status; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store, max-age=0'); res.setHeader('X-Robots-Tag', 'noindex, nofollow'); for (const [k, v] of Object.entries(extra)) res.setHeader(k, v); res.end(JSON.stringify(body)); };
  try {
    if (!SECRET() || !process.env.ADMIN_PASSWORD_SHA256 || !process.env.DATA_KEY) return send(500, { error: 'not_configured' });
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
    const labelsOf = d => Array.isArray(d.settings && d.settings.achLabels) && d.settings.achLabels.length === N_ACH ? d.settings.achLabels.map(String) : DEFAULT_LABELS.slice();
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
      return send(200, { name: st.name, weeks, settings: { achLabels: labelsOf(d) } });
    }

    if (!sessionOk(readCookie(req, COOKIE))) return send(401, { error: 'auth' });

    if (route === 'logout' && req.method === 'POST') return send(200, { ok: true }, { 'Set-Cookie': `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0` });

    if (route === 'data' && req.method === 'GET') {
      const d = await readDoc(), ids = new Set(d.students.map(x => x.id)), records = {};
      for (const [id, v] of Object.entries(d.records)) if (ids.has(id) && v) records[id] = v;
      return send(200, { students: pub(d.students), records, settings: { achLabels: labelsOf(d) } });
    }

    if (req.method !== 'POST') return send(404, { error: 'not_found' });
    const d = await readDoc(), l = d.students;

    if (route === 'parent-link') {
      const i = l.findIndex(x => x.id === b.sid);
      if (typeof b.sid !== 'string' || i < 0) return send(400, { error: 'invalid' });
      if (b.rotate === true) { l[i].pv = (l[i].pv || 0) + 1; await writeDoc(d); }
      return send(200, { ok: true, token: parentToken(l[i]) });
    }
    if (route === 'settings') {
      if (!Array.isArray(b.achLabels) || b.achLabels.length !== N_ACH) return send(400, { error: 'invalid' });
      const labels = b.achLabels.map(cleanName); if (labels.some(x => x === null)) return send(400, { error: 'invalid' });
      d.settings = { achLabels: labels }; await writeDoc(d); return send(200, { ok: true, settings: d.settings });
    }
    if (route === 'student-add') {
      const names = (Array.isArray(b.names) ? b.names : [b.name]).map(cleanName).filter(Boolean);
      if (!names.length) return send(400, { error: 'invalid' });
      if (l.length + names.length > MAX_STUDENTS) return send(400, { error: 'too_many' });
      let ord = l.reduce((m, x) => Math.max(m, x.order || 0), 0);
      for (const name of names) l.push({ id: 's' + crypto.randomBytes(5).toString('hex'), name, order: ++ord });
      await writeDoc(d); return send(200, { ok: true, students: pub(l) });
    }
    if (route === 'student-rename' || route === 'student-delete') {
      const i = l.findIndex(x => x.id === b.sid);
      if (typeof b.sid !== 'string' || i < 0) return send(400, { error: 'invalid' });
      if (route === 'student-rename') { const name = cleanName(b.name); if (!name) return send(400, { error: 'invalid' }); l[i].name = name; }
      else { l.splice(i, 1); delete d.records[b.sid]; }
      await writeDoc(d); return send(200, { ok: true, students: pub(l) });
    }
    if (route === 'batch') {
      const ops = Array.isArray(b.ops) ? b.ops : null;
      if (!ops || !ops.length || ops.length > 400) return send(400, { error: 'invalid' });
      const ids = new Set(l.map(x => x.id));
      const okW = o => o && ids.has(o.sid) && Number.isInteger(o.w) && o.w >= 1 && o.w <= MAX_WEEK;
      let n = 0;
      for (const o of ops) {
        if (!okW(o)) continue;
        const valid = o.t === 'mark' ? ((o.k === 'ach' && Number.isInteger(o.i) && o.i >= 0 && o.i < N_ACH) || (o.k === 'att' && Number.isInteger(o.i) && o.i >= 0 && o.i < N_ATT)) && Number.isInteger(o.v) && o.v >= 0 && o.v <= 3
          : o.t === 'hifz' ? Number.isInteger(o.done) && o.done >= 0 && o.done <= 3
          : o.t === 'note' ? typeof o.note === 'string' && o.note.length <= MAX_NOTE : false;
        if (!valid) continue;
        const rec = d.records[o.sid] = d.records[o.sid] || { weeks: {} };
        rec.weeks = rec.weeks && typeof rec.weeks === 'object' ? rec.weeks : {};
        const wk = cleanWeek(rec.weeks[o.w]);
        if (o.t === 'mark') wk[o.k][o.i] = o.v; else if (o.t === 'hifz') wk.hifz = { done: o.done }; else wk.note = o.note;
        rec.weeks[o.w] = wk; n++;
      }
      if (n) await writeDoc(d);
      return send(200, { ok: true, applied: n });
    }
    return send(404, { error: 'not_found' });
  } catch (e) { console.error(e); return send(500, { error: 'server' }); }
};
