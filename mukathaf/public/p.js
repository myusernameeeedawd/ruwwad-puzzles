'use strict';
// صفحة ولي الأمر: تعرض طالباً واحداً فقط عبر رابطه الخاص، للعرض فقط
{
const START = new Date(2026, 11, 15, 12); // الثلاثاء ١٥ ديسمبر: أسابيع من الثلاثاء إلى الاثنين
const DAY = 864e5;
const ORD = ['الأول','الثاني','الثالث','الرابع','الخامس','السادس','السابع','الثامن','التاسع','العاشر','الحادي عشر','الثاني عشر','الثالث عشر','الرابع عشر','الخامس عشر','السادس عشر','السابع عشر','الثامن عشر','التاسع عشر','العشرون'];
const MON = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
const ATT = ['اليوم الأول','اليوم الثاني'];
const app = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today = () => { const d = new Date(); d.setHours(12,0,0,0); return d; };
const CUR = Math.max(1, Math.floor((today() - START + DAY) / (7*DAY)) + 1);
const wName = w => 'الأسبوع ' + (ORD[w-1] || w);
const wDates = w => { const a = new Date(START.getTime() + (w-1)*7*DAY), b = new Date(a.getTime() + 6*DAY);
  return a.getMonth() === b.getMonth() ? `${a.getDate()} – ${b.getDate()} ${MON[b.getMonth()]} ${b.getFullYear()}` : `${a.getDate()} ${MON[a.getMonth()]} – ${b.getDate()} ${MON[b.getMonth()]} ${b.getFullYear()}`; };
const HF = (() => { try { return new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return null; } })();
const hDates = w => { if (!HF) return ''; try { const p = d => { const o = {}; HF.formatToParts(d).forEach(x => o[x.type] = x.value); return o; };
  const a = p(new Date(START.getTime() + (w-1)*7*DAY)), b = p(new Date(START.getTime() + ((w-1)*7+6)*DAY)), y = s => String(s).replace(/\s*هـ\s*/, '');
  return a.month === b.month ? `${a.day} – ${b.day} ${b.month} ${y(b.year)}هـ` : `${a.day} ${a.month} – ${b.day} ${b.month} ${y(b.year)}هـ`; } catch (e) { return ''; } };
const ymd = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const store = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };

// ——— نفس حسابات صفحة المشرفين ———
let name = '', weeksData = {}, achLabels = ['المقرر الأول','المقرر الثاني'], weekCfg = {};
const ORDF = ['الأول','الثاني','الثالث','الرابع','الخامس','السادس','السابع','الثامن','التاسع','العاشر'];
const cfgOf = w => { let c = { ach: 2, att: 2 }; Object.keys(weekCfg).map(Number).filter(k => k <= w).sort((a, b) => a - b).forEach(k => { c = { ach: +weekCfg[k].ach || 2, att: +weekCfg[k].att || 2 }; }); c.n = c.ach; if (w >= 2) c.ach = 1; return c; };
const crsList = w => crsOf(w).length ? crsOf(w) : Array.from({ length: cfgOf(w).n }, (_, i) => 'المقرر ' + ORDF[i]);
const partFrac = (k, w) => { const n = crsList(w).length || 1; return Math.min(1, k.achp.filter(i => i < n).length / n); };
const crsOf = w => (weekCfg[w] && Array.isArray(weekCfg[w].courses)) ? weekCfg[w].courses : [];
const achL = w => w >= 2 ? [crsOf(w).length ? 'مقررات الأسبوع: ' + crsOf(w).join('، ') : 'مقررات الأسبوع'] : Array.from({ length: cfgOf(w).ach }, (_, i) => achLabels[i] || 'المقرر ' + ORDF[i]);
const attL = w => Array.from({ length: cfgOf(w).att }, (_, i) => 'اليوم ' + ORDF[i]);
const fix = (a, n) => Array.from({ length: n }, (_, i) => (Array.isArray(a) && [1,2,3,4,5].includes(a[i])) ? a[i] : 0);
const numOk = v => typeof v === 'number' && isFinite(v) && v >= 0 ? v : null;
const TYPES = {};
const hz = h => { h = h || {}; return { done: [1,2,3].includes(h.done) ? h.done : 0 }; };
const weekOf = w => { const r = weeksData[w] || {}, c = cfgOf(w); return { ach: fix(r.ach, c.ach), att: fix(r.att, c.att), achx: typeof r.achx === 'string' ? r.achx : '', achp: Array.isArray(r.achp) ? r.achp : [], hifz: hz(r.hifz) }; };
const typeOf = () => '';
const EXC = 12;
const hifzScore = w => { const d = weekOf(w).hifz.done; return d === 1 ? 100 : d === 2 ? 0 : d === 3 ? 100 - EXC : null; };
const mean = xs => { const v = xs.filter(x => x !== null && x !== undefined); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null; };
function aggregate(weeks) {
  const ratio = key => { let y = 0, n = 0, e = 0; weeks.forEach(w => { const wk = weekOf(w); (key === 'att' ? wk[key].map(v => v === 3 ? 1 : v) : wk[key]).forEach(v => { if (v === 1 || v === 2 || v === 4 || v === 5) n++; if (v === 1 || v === 5) y++; if (v === 4) y += key === 'ach' && w >= 2 ? partFrac(wk, w) : 0.5; if (v === 3) e++; }); }); if (!n && !e) return null; return Math.max(0, Math.round((n ? y / n * 100 : 100) - EXC * e / weeks.length)); };
  const a = ratio('ach'), t = ratio('att'), h = mean(weeks.map(hifzScore));
  return { a, t, h, g: mean([a, t, h]) };
}
const pf = v => v === null || v === undefined ? '—' : v + '%';
const LV = p => p === null || p === undefined ? '' : p >= 80 ? 'lv1' : p >= 60 ? 'lv2' : 'lv3';
const cnt = a => a.filter(v => v === 1 || v === 4 || v === 5).length;
const MARK = { 1: '✓', 2: '✗', 3: 'عذر', 4: 'تأخر', 5: 'تأخر بعذر' }, MC = { 1: 'y', 2: 'n', 3: 'e', 4: 'l', 5: 'x' };
const fmt = n => n === null ? '' : String(n);

// ——— الفترة ———
const PERIODS = { week: 'آخر أسبوع', month: 'آخر شهر', all: 'مسيرته كاملة', custom: 'من تاريخ لتاريخ' };
let period = PERIODS[store.get('rwd-p-period')] ? store.get('rwd-p-period') : 'week';
let pFrom = store.get('rwd-p-from') || '', pTo = store.get('rwd-p-to') || '';
const weekAt = str => { const p = String(str).split('-').map(Number); if (p.length !== 3 || p.some(isNaN)) return null; return Math.floor((new Date(p[0], p[1]-1, p[2], 12) - START) / (7*DAY)) + 1; };
function periodWeeks() {
  const range = (a, b) => { const r = []; for (let w = b; w >= a; w--) r.push(w); return r; };
  if (period === 'month') return range(Math.max(1, CUR - 3), CUR);
  if (period === 'all') return range(1, CUR);
  if (period === 'custom') { const a = weekAt(pFrom), b = weekAt(pTo); if (a === null || b === null) return null;
    const lo = Math.max(1, Math.min(a, b)), hi = Math.min(CUR, Math.max(a, b)); return hi < lo ? [] : range(lo, hi); }
  return [CUR];
}

// ——— العرض ———
function mrow(l, chip, p, k) {
  return `<span class="mr ${k}"><span class="ml">${l}</span><span class="mc">${chip}</span><span class="mb"><i data-p="${p ?? 0}"></i></span><span class="mp">${pf(p)}</span></span>`;
}
function pages() { return ''; }
function weekCard(w) {
  const k = weekOf(w), ag = aggregate([w]), hd = k.hifz.done;
  const item = (l, v) => `<div class="pit"><span>${esc(l)}</span><span class="mk ${MC[v] || ''}">${MARK[v] || '—'}</span></div>`;
  const tot = cnt(k.ach) + cnt(k.att) + (hd === 1 ? 1 : 0), pg = pages(w);
  return `<section class="pweek"><h3>${wName(w)}${w === CUR ? ' <small class="pkick">(الأسبوع الحالي)</small>' : ''}</h3><p class="dts">${wDates(w)} · ${hDates(w)}</p>
    <div class="pbars">${mrow('إنجاز', cnt(k.ach) + '/' + k.ach.length, ag.a, 'k-a')}${mrow('حضور', cnt(k.att) + '/' + k.att.length, ag.t, 'k-t')}${mrow('تحفيظ', MARK[hd] || '—', ag.h, 'k-h')}${mrow('الإجمالي', tot + '/5', ag.g, 'k-g ' + LV(ag.g))}</div>
    <div class="pdet"><div><h4>الإنجاز</h4>${achL(w).map((l, i) => item(l, k.ach[i]).replace('>تأخر<', '>جزئي<')).join('')}${w >= 2 && k.ach[0] === 4 ? `<p class="pnote">أنجز ${k.achp.length} من ${crsList(w).length}: ${esc(crsList(w).filter((_, i) => k.achp.includes(i)).join('، ') || '—')}${k.achx ? '<br>ملاحظة: ' + esc(k.achx) : ''}</p>` : ''}</div><div><h4>الحضور</h4>${attL(w).map((l, i) => item(l, k.att[i])).join('')}</div>
    <div class="phz"><div class="pit"><span><b>التحفيظ</b></span><span class="mk ${MC[hd] || ''}">${MARK[hd] || '—'}</span></div>${pg ? `<div class="pg">${pg}</div>` : ''}</div></div>
  </section>`;
}
function view() {
  const weeks = periodWeeks(), t = ymd(today());
  const chips = `<div class="chips" role="group" aria-label="الفترة">${Object.entries(PERIODS).map(([k, v]) => `<button type="button" class="chip${k === period ? ' on' : ''}" data-per="${k}" aria-pressed="${k === period}">${v}</button>`).join('')}</div>
    ${period === 'custom' ? `<div class="prange"><label>من <input type="date" id="pFrom" value="${esc(pFrom)}" min="${ymd(START)}" max="${t}"></label><label>إلى <input type="date" id="pTo" value="${esc(pTo)}" min="${ymd(START)}" max="${t}"></label></div>` : ''}`;
  let body;
  if (!weeks || !weeks.length) body = `<p class="empty">${weeks === null ? 'اختر التاريخين.' : 'لا توجد أسابيع في هذه الفترة.'}</p>`;
  else {
    const ag = aggregate(weeks), n = weeks.length, first = weeks[n - 1], last = weeks[0];
    const sum = key => weeks.reduce((s, w) => s + cnt(weekOf(w)[key]), 0), hdn = weeks.reduce((s, w) => s + (weekOf(w).hifz.done === 1 ? 1 : 0), 0);
    const span = n === 1 ? `${wName(first)} · ${wDates(first)}` : `من ${wName(first)} إلى ${wName(last)} · ${n} أسابيع`;
    const trend = n > 1 ? `<section class="trend"><h3 class="h">المسيرة أسبوعاً بأسبوع</h3><div class="tbars">${weeks.slice().reverse().map(w => { const g = aggregate([w]).g; return `<div class="tb"><b>${pf(g)}</b><i class="${LV(g)}" data-h="${g ?? 0}"></i><small>${w}</small></div>`; }).join('')}</div></section>` : '';
    body = `<p class="pspan">${span}</p>
      <div class="bento"><div class="hero"><small>نسبة الالتزام العامة</small><b>${pf(ag.g)}</b><small>${PERIODS[period]}</small></div>
      <div class="tiles"><div class="tile t2"><b>${pf(ag.a)}</b><small>الإنجاز</small><i>${sum('ach')} من ${weeks.reduce((x, w) => x + cfgOf(w).ach, 0)}</i></div><div class="tile t1"><b>${pf(ag.t)}</b><small>الحضور</small><i>${sum('att')} من ${weeks.reduce((x, w) => x + cfgOf(w).att, 0)}</i></div><div class="tile t3"><b>${pf(ag.h)}</b><small>التحفيظ</small><i>${hdn} من ${n}</i></div></div></div>
      ${trend}${weeks.map(weekCard).join('')}`;
  }
  return `<h2 class="pname">${esc(name)}</h2><p class="pkick">متابعة الإنجاز والحضور والتحفيظ</p>${chips}${body}`;
}
function render() {
  app.innerHTML = view();
  app.querySelectorAll('.mb i[data-p]').forEach(i => { i.style.width = Math.max(0, Math.min(100, +i.dataset.p)) + '%'; });
  app.querySelectorAll('.tb i[data-h]').forEach(i => { i.style.height = Math.max(3, Math.min(100, +i.dataset.h)) + '%'; });
}
const fail = (title, text) => { app.innerHTML = `<div class="perr"><b>${title}</b><p class="pkick">${text}</p></div>`; };

app.addEventListener('click', e => { const c = e.target.closest('[data-per]'); if (!c) return; period = c.dataset.per; store.set('rwd-p-period', period); render(); });
app.addEventListener('change', e => { const t = e.target; if (t.id !== 'pFrom' && t.id !== 'pTo') return; if (t.id === 'pFrom') pFrom = t.value; else pTo = t.value; store.set('rwd-p-from', pFrom); store.set('rwd-p-to', pTo); render(); });
document.getElementById('themeBtn').addEventListener('click', () => { const cur = document.documentElement.getAttribute('data-theme'), t = cur === 'light' ? 'blue' : cur === 'blue' ? 'dark' : 'light'; document.documentElement.setAttribute('data-theme', t); store.set('rwd-theme', t); });

async function load() {
  const m = location.pathname.match(/^\/p\/([A-Za-z0-9_-]{32})\/?$/);
  if (!m) { fail('الرابط غير صحيح', 'تأكد من الرابط اللي وصلك من المشرف.'); return; }
  try {
    const r = await fetch('/api/parent', { method: 'POST', cache: 'no-store', credentials: 'omit', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: m[1] }) });
    if (r.status === 404) { fail('الرابط ما عاد يشتغل', 'يمكن المشرف غيّره. اطلب منه الرابط الجديد.'); return; }
    if (r.status === 429) { fail('محاولات كثيرة', 'حاول بعد ربع ساعة.'); return; }
    if (!r.ok) throw 0;
    const d = await r.json();
    name = d.name || ''; weeksData = d.weeks && typeof d.weeks === 'object' ? d.weeks : {};
    if (d.settings && Array.isArray(d.settings.achLabels) && d.settings.achLabels.length) achLabels = d.settings.achLabels.map(String);
    if (d.settings && d.settings.weekCfg && typeof d.settings.weekCfg === 'object') weekCfg = d.settings.weekCfg;
    document.title = 'رواد المسار المكثف · ' + name;
    render();
  } catch (e) { fail('تعذّر التحميل', 'تأكد من الإنترنت وحاول مرة ثانية.'); }
}
load();
document.addEventListener('visibilitychange', () => { if (!document.hidden && name) load(); });
}
