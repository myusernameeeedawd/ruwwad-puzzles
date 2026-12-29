'use strict';
{
// الأسبوع من الثلاثاء إلى الاثنين. يوم الاثنين (يوم تسجيل الإنجاز) يُعدّ ضمن الأسبوع الجديد، فيظهر ما سُجّل فيه «الأسبوع الماضي».
const START = new Date(2026, 11, 15, 12); // الثلاثاء ١٥ ديسمبر ٢٠٢٦ = الأسبوع الأول (١٥–٢١)
const DAY = 864e5;
const ORD = ['الأول','الثاني','الثالث','الرابع','الخامس','السادس','السابع','الثامن','التاسع','العاشر','الحادي عشر','الثاني عشر','الثالث عشر','الرابع عشر','الخامس عشر','السادس عشر','السابع عشر','الثامن عشر','التاسع عشر','العشرون'];
const MON = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
const ACH = ['المقرر الأول','المقرر الثاني'];
const ATT = ['اليوم الأول','اليوم الثاني'];
const $ = id => document.getElementById(id);
const app = $('app'), gate = $('gate'), main = $('main');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const today = () => { const d = new Date(); d.setHours(12,0,0,0); return d; };
let CUR = Math.max(1, Math.floor((today() - START + DAY) / (7*DAY)) + 1);
const wName = w => 'الأسبوع ' + (ORD[w-1] || w);
const wDates = w => {
  const a = new Date(START.getTime() + (w-1)*7*DAY), b = new Date(a.getTime() + 6*DAY);
  return a.getMonth() === b.getMonth()
    ? `${a.getDate()} – ${b.getDate()} ${MON[b.getMonth()]} ${b.getFullYear()}`
    : `${a.getDate()} ${MON[a.getMonth()]} – ${b.getDate()} ${MON[b.getMonth()]} ${b.getFullYear()}`;
};
const HF = (() => { try { return new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return null; } })();
const hp = d => { const o = {}; HF.formatToParts(d).forEach(p => o[p.type] = p.value); return o; };
const hDates = w => {
  if (!HF) return '';
  try {
    const a = hp(new Date(START.getTime() + (w-1)*7*DAY)), b = hp(new Date(START.getTime() + ((w-1)*7+6)*DAY));
    const y = s => String(s).replace(/\s*هـ\s*/, '');
    return a.month === b.month ? `${a.day} – ${b.day} ${b.month} ${y(b.year)}هـ` : `${a.day} ${a.month} – ${b.day} ${b.month} ${y(b.year)}هـ`;
  } catch (e) { return ''; }
};

let students = [], records = {}, ready = false, busyNotes = {};
let settings = { achLabels: ACH.slice(), weekCfg: {} }, panel = null, confirmDel = null, plink = null, confirmRot = false;
const store = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };
let sortMode = store.get('rwd-sort') || 'order';
let period = store.get('rwd-period') || 'week', pFrom = store.get('rwd-pfrom') || '', pTo = store.get('rwd-pto') || '';
const applySettings = st => { if (!st) return; if (Array.isArray(st.achLabels) && st.achLabels.length) settings.achLabels = st.achLabels.map(String); if (st.weekCfg && typeof st.weekCfg === 'object') settings.weekCfg = st.weekCfg; };
// ——— عدد المقررات وأيام الدوام لكل أسبوع: الأسبوع بلا إعداد يأخذ إعداد آخر أسبوع قبله، والبداية مقرّران ويومان ———
const MAXA = 10, MAXT = 7;
const ORDF = ['الأول','الثاني','الثالث','الرابع','الخامس','السادس','السابع','الثامن','التاسع','العاشر'];
// من الأسبوع الثاني: الإنجاز بند واحد يجمع مقررات الأسبوع (أنجز / لم ينجز / معذور / غير ذلك)
const ONE_FROM = 2, isOne = w => w >= ONE_FROM;
const coursesOf = w => { const v = (settings.weekCfg || {})[w]; return v && Array.isArray(v.courses) ? v.courses : []; };
const cfgOf = w => { let c = { ach: 2, att: 2 }; const keys = Object.keys(settings.weekCfg || {}).map(Number).filter(k => k <= w).sort((a, b) => a - b); for (const k of keys) { const v = settings.weekCfg[k]; c = { ach: Math.min(MAXA, Math.max(1, +v.ach || 2)), att: Math.min(MAXT, Math.max(1, +v.att || 2)) }; } c.n = c.ach; if (isOne(w)) c.ach = 1; return c; };
const achName = i => settings.achLabels[i] || 'المقرر ' + ORDF[i];
const crsList = w => { const cs = coursesOf(w); return cs.length ? cs : Array.from({ length: cfgOf(w).n }, (_, i) => 'المقرر ' + ORDF[i]); };
// نسبة الإنجاز الجزئي («غير ذلك»): عدد المقررات المؤشّرة من مجموعها
const partFrac = (k, w) => { const n = crsList(w).length || 1; return Math.min(1, (k.achp || []).filter(i => i < n).length / n); };
const achL = w => isOne(w) ? ['مقررات الأسبوع'] : Array.from({ length: cfgOf(w).ach }, (_, i) => achName(i));
const coursesHTML = w => { const cs = coursesOf(w); return cs.length ? `<ol class="crs">${cs.map(c => `<li>${esc(c)}</li>`).join('')}</ol>` : `<p class="crs none">لم تُكتب مقررات هذا الأسبوع بعد — من «إعدادات الأسبوع».</p>`; };
const attL = w => Array.from({ length: cfgOf(w).att }, (_, i) => 'اليوم ' + ORDF[i]);

// ——— الاتصال بالخادم ———
async function api(path, data) {
  const opt = data === undefined
    ? { credentials: 'same-origin', cache: 'no-store' }
    : { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) };
  const r = await fetch('/api/' + path, opt);
  if (r.status === 401 && path !== 'login') { showGate(); throw new Error('auth'); }
  let j = null; try { j = await r.json(); } catch (e) {}
  if (!r.ok) { const err = new Error((j && j.error) || 'http'); err.status = r.status; err.body = j; throw err; }
  return j;
}
// ——— طابور الحفظ: نجمع التعديلات ونرسلها دفعة واحدة كل ثانيتين تقريباً ———
const Q = []; let qT = null, qBusy = false; const qDone = [];
function enqueue(op, onSaved) { Q.push(op); if (onSaved) qDone.push(onSaved); clearTimeout(qT); qT = setTimeout(flush, 1800); }
async function flush() {
  if (qBusy) { clearTimeout(qT); qT = setTimeout(flush, 800); return; }
  const ops = Q.splice(0), cbs = qDone.splice(0); if (!ops.length) return;
  qBusy = true;
  try { await api('batch', { ops }); cbs.forEach(f => { try { f(true); } catch (e) {} }); }
  catch (err) { if (err.message !== 'auth') { Q.unshift(...ops); qDone.unshift(...cbs); toast('تعذّر الحفظ، بنحاول مرة ثانية…'); clearTimeout(qT); qT = setTimeout(flush, 5000); } }
  qBusy = false;
}
addEventListener('pagehide', () => { if (!Q.length) return; try { fetch('/api/batch', { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ops: Q.splice(0) }) }); } catch (e) {} });
document.addEventListener('visibilitychange', () => { if (document.hidden && Q.length) flush(); });
function toast(t) { const el = $('toast'); el.textContent = t; el.classList.remove('hidden'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.add('hidden'), 3000); }

function showGate() {
  main.classList.add('hidden'); gate.classList.remove('hidden');
  students = []; records = {}; ready = false; app.textContent = '';
  setTimeout(() => $('pw').focus(), 50);
}
async function load() {
  try {
    const d = await api('data');
    students = Array.isArray(d.students) ? d.students : [];
    records = d.records && typeof d.records === 'object' ? d.records : {};
    applySettings(d.settings);
    ready = true;
    gate.classList.add('hidden'); main.classList.remove('hidden');
    render(); intro();
  } catch (e) {
    if (e.message !== 'auth') { gate.classList.add('hidden'); main.classList.remove('hidden'); app.innerHTML = '<p class="empty">تعذّر تحميل البيانات، حاول بعد قليل.</p>'; }
  }
}

$('loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const pw = $('pw'), btn = $('loginBtn'), msg = $('msg');
  if (!pw.value.trim()) return;
  btn.disabled = true; msg.textContent = '';
  try {
    await api('login', { password: pw.value });
    pw.value = '';
    await load();
  } catch (err) {
    pw.value = '';
    if (err.status === 429) msg.textContent = 'محاولات كثيرة. حاول بعد ' + Math.ceil(((err.body && err.body.retryAfter) || 900) / 60) + ' دقيقة.';
    else if (err.status === 401) msg.textContent = 'كلمة السر غير صحيحة.';
    else msg.textContent = 'تعذّر الدخول، حاول مرة أخرى.';
  }
  btn.disabled = false;
});
$('themeBtn').addEventListener('click', () => {
  const cur = document.documentElement.getAttribute('data-theme'), t = cur === 'light' ? 'blue' : cur === 'blue' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', t); store.set('rwd-theme', t);
});
$('logout').addEventListener('click', async () => { try { await api('logout', {}); } catch (e) {} showGate(); location.hash = ''; });

// ——— الحسابات ———
const fix = (a, n) => Array.from({ length: n }, (_, i) => (Array.isArray(a) && [1,2,3,4,5].includes(a[i])) ? a[i] : 0);
const numOk = v => typeof v === 'number' && isFinite(v) && v >= 0 ? v : null;
// التحفيظ: نوع (قرآن q / منهاج m / الاثنين qm) ولكل مسار مقدار ومطلوب. الحقول القديمة amount/target تُعامل كقرآن.
const TYPES = {};
const hz = h => { h = h || {}; return { done: [1,2,3].includes(h.done) ? h.done : 0 }; };
const weekOf = (sid, w) => { const r = records[sid]?.weeks?.[w] || {}, c = cfgOf(w); return { ach: fix(r.ach, c.ach), att: fix(r.att, c.att), note: typeof r.note === 'string' ? r.note : '', achx: typeof r.achx === 'string' ? r.achx : '', foln: r.foln === true, folp: r.folp === true, achp: Array.isArray(r.achp) ? r.achp.slice() : [], hifz: hz(r.hifz) }; };
const hifzPct = () => null;
const hifzText = () => '';
const typeOf = () => '';
const fmt = n => n === null ? '' : String(n);
// يقبل الأرقام العربية والفاصلة العربية: ١٫٥ أو 1,5 أو 1.5
const toNum = v => String(v).trim().replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٫,،]/g, '.').replace(/\s+/g, '');
// القيم: 0 فاضي، 1 منجز، 2 غير منجز، 3 معذور
// كل عذر ينقص النسبة 12% (النسبة الأساسية تُحسب من غير خانات العذر)
const EXC = 12;
// التأخر (٤) في الحضور: يُحسب حضورًا بنصف الدرجة
const LATE = 0.5;
const pct = a0 => { const a = a0.map(v => v === 5 ? 1 : v), n = a.filter(v => v === 1 || v === 2 || v === 4).length, e = a.filter(v => v === 3).length; if (!n && !e) return null; const base = n ? (a.filter(v => v === 1).length + LATE * a.filter(v => v === 4).length) / n * 100 : 100; return Math.max(0, Math.round(base - EXC * e)); };
// درجة التحفيظ في الالتزام العام: المقدار من المطلوب، وإلا علامة الإنجاز
const hifzScore = (sid, w) => { const d = weekOf(sid, w).hifz.done; return d === 1 ? 100 : d === 2 ? 0 : d === 3 ? 100 - EXC : null; };
const mean = xs => { const v = xs.filter(x => x !== null && x !== undefined); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null; };
const stats = (sid, w) => { const k = weekOf(sid, w), a = isOne(w) && k.ach[0] === 4 ? Math.round(partFrac(k, w) * 100) : pct(k.ach), t = pct(k.att.map(v => v === 3 ? 1 : v)), h = hifzScore(sid, w); return { a, t, h, g: mean([a, t, h]), k }; };
const pf = v => v === null || v === undefined ? '—' : v + '%';
const CLS = v => v === 1 ? 'y' : v === 2 ? 'n' : v === 3 ? 'e' : v === 4 ? 'l' : v === 5 ? 'x' : '';
const dots = a => `<span class="dots">${a.map(v => `<i class="d ${CLS(v)}"></i>`).join('')}</span>`;
const seg = (sid, w, key, i, v, label) => `<span class="seg" role="group" aria-label="${label}">${(key === 'att' ? [[1,'✓','حاضر'],[4,'تأخر','متأخر'],[5,'تأخر بعذر','تأخر بعذر'],[2,'✗','غائب'],[3,'عذر','معذور']] : isOne(w) && key === 'ach' ? [[1,'✓','أنجز'],[2,'✗','لم ينجز'],[3,'عذر','معذور'],[4,'غير ذلك','غير ذلك']] : [[1,'✓','منجز'],[2,'✗','غير منجز'],[3,'عذر','معذور']]).map(([val, t, al]) => `<button type="button" class="opt o${val}${v === val ? ' on' : ''}" data-sid="${esc(sid)}" data-w="${w}" data-k="${key}" data-i="${i}" data-v="${val}" aria-pressed="${v === val}" aria-label="${al}">${t}</button>`).join('')}</span>`;
function setLocal(sid, w, fn) {
  const rec = records[sid] || { weeks: {} }; rec.weeks = rec.weeks || {};
  const k = weekOf(sid, w); fn(k); rec.weeks[w] = k; records[sid] = rec;
}

// ——— العرض ———
function hAvg_unused() { const v = students.map(s => hifzPct(s.id, CUR)).filter(x => x !== null); return v.length ? 'تحفيظ ' + Math.round(v.reduce((a, b) => a + b, 0) / v.length) + '%' : 'تحفيظ —'; }
function hifzCell(sid) {
  const k = weekOf(sid, CUR).hifz, mark = `<i class="d ${CLS(k.done)}"></i>`;
  const txt = hifzText(sid, CUR);
  return `<span class="dots">${mark}</span><span class="pc">تحفيظ ${txt}</span>`;
}
const SORTS = { order: 'الترتيب الأصلي', high: 'الأعلى التزاماً', low: 'الأقل التزاماً', name: 'حسب الاسم' };
function sorted(list, weeks = [CUR]) {
  const cache = {}, ag = s => cache[s.id] || (cache[s.id] = aggregate(s.id, weeks));
  const g = s => ag(s).g ?? -1, h = s => ag(s).h ?? -1;
  const by = { order: (a, b) => (a.order || 0) - (b.order || 0),
    high: (a, b) => g(b) - g(a) || h(b) - h(a) || (a.order || 0) - (b.order || 0),
    low: (a, b) => g(a) - g(b) || h(a) - h(b) || (a.order || 0) - (b.order || 0),
    name: (a, b) => String(a.name).localeCompare(String(b.name), 'ar') }[sortMode] || ((a, b) => 0);
  return list.slice().sort(by);
}
// لوحة المتميزين: تظهر في آخر يوم من الأسبوع (الجمعة) للأسبوع الحالي، وفي باقي الأيام للأسبوع الماضي
function boardWeek() { const day = Math.floor((today() - START + DAY) / DAY) - (CUR - 1) * 7; return day >= 6 ? CUR : CUR - 1; }
function topThree(w) {
  return students.map(s => ({ s, g: stats(s.id, w).g ?? 0, h: hifzScore(s.id, w) ?? -1 }))
    .filter(x => x.g > 0 || x.h > 0)
    .sort((a, b) => b.g - a.g || b.h - a.h || (a.s.order || 0) - (b.s.order || 0)).slice(0, 3);
}
function board() {
  const w = boardWeek(); if (w < 1) return '';
  const top = topThree(w); if (!top.length) return '';
  return `<section class="board"><h3>متميزو ${wName(w)}</h3><ol>${top.map((x, i) => `<li><span class="rank r${i+1}">${i+1}</span><a href="#${esc(x.s.id)}">${esc(x.s.name)}</a><b>${x.g}%</b></li>`).join('')}</ol></section>`;
}
const crsField = w => isOne(w) ? `<label for="crsT">مقررات ${wName(w)} <small>(كل مقرر بسطر)</small></label><textarea id="crsT" rows="5" maxlength="1300" placeholder="مثلًا:\nتعظيم قدر الصلاة ومركزيتها | أحمد السيد\nكلام ثمين وعظيم عن الصلاة | أحمد السيد">${esc(coursesOf(w).join('\n'))}</textarea>` : '<p class="hint">الأسبوع الأول بنظام المقررات المنفصلة.</p>';
function toolsPanel() {
  if (panel === 'add') return `<form class="panel" id="addForm"><label for="newName">اسم الطالب الجديد <small>(تقدر تحط أكثر من اسم، كل اسم بسطر)</small></label><div class="prow"><textarea id="newName" rows="3" maxlength="4000" autocomplete="off" required></textarea><button class="btn pri" type="submit">إضافة</button><button class="btn" type="button" data-act="close">إلغاء</button></div></form>`;
  if (panel === 'labels') { const mx = Math.max(2, ...Object.values(settings.weekCfg || {}).map(v => +v.ach || 2), cfgOf(CUR).ach); return `<form class="panel" id="labelsForm"><label>أسماء المقررات</label>${Array.from({ length: mx }, (_, i) => achName(i)).map((l, i) => `<input class="lbl" data-i="${i}" maxlength="60" value="${esc(l)}" required>`).join('')}<div class="prow"><button class="btn pri" type="submit">حفظ</button><button class="btn" type="button" data-act="close">إلغاء</button></div></form>`; }
  if (panel === 'wcfg') { const opts = Array.from({ length: CUR + 1 }, (_, i) => i + 1); const c = cfgOf(cfgW); return `<form class="panel" id="wcfgForm"><label for="cfgW">إعدادات الأسبوع</label><select id="cfgW">${opts.map(w => `<option value="${w}"${w === cfgW ? ' selected' : ''}>${wName(w)} (${wDates(w)})</option>`).join('')}</select>
    <div id="crsWrap">${crsField(cfgW)}</div>
    <div class="steps"><div class="step"><span>عدد المقررات <small>(لو ما كتبت أسماءها)</small></span><span class="stp"><button type="button" class="btn" data-st="ach" data-d="-1">−</button><b id="stA">${cfgDraft.ach}</b><button type="button" class="btn" data-st="ach" data-d="1">+</button></span></div>
    <div class="step"><span>عدد أيام الدوام</span><span class="stp"><button type="button" class="btn" data-st="att" data-d="-1">−</button><b id="stT">${c.att}</b><button type="button" class="btn" data-st="att" data-d="1">+</button></span></div></div>
    <p class="hint">لو كتبت أسماء المقررات تطلع بأسمائها، وإلا تطلع «المقرر الأول، الثاني…» حسب العدد. العدد وأيام الدوام يسريان على الأسابيع اللي بعده لين تغيّرهما.</p>
    <div class="prow"><button class="btn pri" type="submit">حفظ</button><button class="btn" type="button" data-act="close">إلغاء</button></div></form>`; }
  return '';
}
const LV = p => p === null || p === undefined ? '' : p >= 80 ? 'lv1' : p >= 60 ? 'lv2' : 'lv3';
const cnt = a => a.filter(v => v === 1 || v === 4 || v === 5).length;
// عدد المقررات المنجزة من مجموعها (في نظام البند الواحد يُحسب كل مقرر)
const achTotal = w => isOne(w) ? crsList(w).length : cfgOf(w).ach;
const achDone = (k, w) => !isOne(w) ? cnt(k.ach) : k.ach[0] === 1 ? achTotal(w) : k.ach[0] === 4 ? (k.achp || []).filter(i => i < achTotal(w)).length : 0;
const MARK = { 1: '✓', 2: '✗', 3: 'عذر', 4: 'تأخر', 5: 'تأخر بعذر' };
const achxInput = (sid, w, k) => { const L = crsList(w), on = new Set(k.achp || []); return `<div class="achp" role="group" aria-label="المقررات التي أنجزها"><small>اضغط على ما أنجزه:</small>${L.map((t, i) => `<button type="button" class="pc${on.has(i) ? ' on' : ''}" data-sid="${esc(sid)}" data-w="${w}" data-pi="${i}" aria-pressed="${on.has(i)}">${on.has(i) ? '✓ ' : ''}${esc(t)}</button>`).join('')}<b class="pcn">${L.filter((_, i) => on.has(i)).length} من ${L.length} · ${Math.round(L.filter((_, i) => on.has(i)).length / (L.length || 1) * 100)}%</b><input class="achx" data-sid="${esc(sid)}" data-w="${w}" maxlength="200" placeholder="ملاحظة (اختياري)" value="${esc(k.achx || '')}" autocomplete="off" aria-label="ملاحظة على الإنجاز"></div>`; };
function mrow(l, chip, p, k, sub) {
  return `<span class="mr ${k}"><span class="ml">${l}</span><span class="mc">${chip}</span><span class="mb"><i data-p="${p ?? 0}"></i></span><span class="mp">${pf(p)}</span></span>${sub ? `<span class="ms">${sub}</span>` : ''}`;
}
function pagesText() { return ''; }
function sCard(s, weeks) {
  const one = weeks.length === 1, w0 = weeks[0];
  const ag = aggregate(s.id, weeks);
  const sum = key => weeks.reduce((n, w) => n + cnt(key === 'att' ? weekOf(s.id, w).att.map(v => v === 3 ? 1 : v) : weekOf(s.id, w)[key]), 0);
  const hdn = weeks.reduce((n, w) => n + (weekOf(s.id, w).hifz.done === 1 ? 1 : 0), 0);
  const n = weeks.length, ca = weeks.reduce((x, w) => x + achDone(weekOf(s.id, w), w), 0), ct = sum('att'), TA = weeks.reduce((x, w) => x + achTotal(w), 0), TT = weeks.reduce((x, w) => x + cfgOf(w).att, 0);
  const hchip = one ? (MARK[weekOf(s.id, w0).hifz.done] || '—') : hdn + '/' + n;
  return `<a class="sc" href="#${esc(s.id)}"><span class="scn">${esc(s.name)}</span>
    ${mrow('إنجاز', ca + '/' + TA, ag.a, 'k-a')}
    ${mrow('حضور', ct + '/' + TT, ag.t, 'k-t')}
    ${mrow('تحفيظ', hchip, ag.h, 'k-h')}
    ${mrow('الإجمالي', (ca + ct + hdn) + '/' + (TA + TT + n), ag.g, 'k-g ' + LV(ag.g))}</a>`;
}
function hero(weeks) {
  const all = students.map(s => aggregate(s.id, weeks)), avg = k => mean(all.map(x => x[k]));
  const g = avg('g');
  let delta = '';
  if (period === 'week' && CUR > 1) { const pg = mean(students.map(s => stats(s.id, CUR - 1).g)); if (g !== null && pg !== null) { const d = g - pg; delta = d > 0 ? `+${d} عن الأسبوع الماضي` : d < 0 ? `${d} عن الأسبوع الماضي` : 'نفس الأسبوع الماضي'; } }
  const span = weeks.length === 1 ? wName(weeks[0]) : `${wName(weeks[weeks.length - 1])} – ${wName(weeks[0])} · ${weeks.length} أسابيع`;
  return `<div class="bento">
    <div class="hero"><small>مستوى المجموعة · ${PERIODS[period]}</small><b>${pf(g)}</b><small>${delta || span}</small></div>
    <div class="tiles"><div class="tile t1"><b>${pf(avg('t'))}</b><small>الحضور</small></div><div class="tile t2"><b>${pf(avg('a'))}</b><small>الإنجاز</small></div><div class="tile t3"><b>${pf(avg('h'))}</b><small>التحفيظ</small></div></div>
  </div>`;
}
function stars() {
  const w = boardWeek(); if (w < 1) return '';
  const top = topThree(w); if (!top.length) return '';
  return `<section class="starsec"><h3 class="h">متميزو ${wName(w)}</h3><div class="stc">${top.map((x, i) => { const st = stats(x.s.id, w); return `<a class="stcard r${i+1}" href="#${esc(x.s.id)}">
      <span class="stt"><b>${pf(x.g)}</b><small>#${i+1}</small></span>
      <svg class="star" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 1 L12.5 7.5 L19 10 L12.5 12.5 L10 19 L7.5 12.5 L1 10 L7.5 7.5 Z"/></svg>
      <span class="stn"><b>${esc(x.s.name)}</b><small>إنجاز ${pf(st.a)} · حضور ${pf(st.t)}</small></span></a>`; }).join('')}</div></section>`;
}
const CHIPS = { week: 'هذا الأسبوع', last: 'الأسبوع الماضي', month: 'آخر شهر', all: 'كل الأسابيع', custom: 'من تاريخ لتاريخ' };
function periodChips() {
  const t = ymd(today());
  return `<div class="chips" role="group" aria-label="الفترة">${Object.entries(CHIPS).map(([k, v]) => `<button type="button" class="chip${k === period ? ' on' : ''}" data-per="${k}" aria-pressed="${k === period}">${v}</button>`).join('')}</div>
    ${period === 'custom' ? `<div class="prange"><label>من <input type="date" id="pFrom" value="${esc(pFrom)}" min="${ymd(START)}" max="${t}"></label><label>إلى <input type="date" id="pTo" value="${esc(pTo)}" min="${ymd(START)}" max="${t}"></label></div>` : ''}`;
}
function home() {
  const q = ($('q')?.value || '').trim();
  const weeks = periodWeeks(), ok = weeks && weeks.length;
  const list = sorted(students.filter(s => !q || String(s.name).includes(q)), ok ? weeks : [CUR]);
  const msg = `<p class="empty">${weeks === null ? 'اختر التاريخين.' : 'لا توجد أسابيع في هذه الفترة.'}</p>`;
  return `<div class="weekbar"><h2>${wName(CUR)}</h2><span class="dt">${wDates(CUR)} · ${hDates(CUR)}</span></div>
    <div class="topgrid">${students.length ? (ok ? hero(weeks) : msg) : ''}${stars()}</div>
    <div class="lhead"><h3 class="h">كل الطلاب <small>(${students.length})</small></h3></div>
    ${periodChips()}
    <div class="tools">
      ${students.length ? `<input class="search" id="q" type="search" placeholder="ابحث عن طالب" value="${esc(q)}" autocomplete="off">` : ''}
      <select id="sort" aria-label="الترتيب">${Object.entries(SORTS).map(([k, v]) => `<option value="${k}"${k === sortMode ? ' selected' : ''}>${v}</option>`).join('')}</select>
      <button class="btn pri" type="button" data-act="add">+ طالب</button>
      <button class="btn" type="button" data-act="wcfg">إعدادات الأسبوع</button>
    </div>
    ${toolsPanel()}
    ${!students.length ? '<p class="empty">لا يوجد طلاب بعد.</p>'
      : !ok ? msg : `<div class="sgrid">${list.map(s => sCard(s, weeks)).join('') || '<p class="empty">لا نتائج.</p>'}</div>`}`;
}
function weekCard(sid, w) {
  const st = stats(sid, w);
  const items = (labels, key) => labels.map((l, i) => {
    const v = st.k[key][i];
    return `<div class="item"><span>${l}</span>${seg(sid, w, key, i, v, l)}</div>`;
  }).join('');
  return `<div class="card">
    <div class="wk">
      <div class="col"><h3>الإنجاز</h3>${isOne(w) ? `<div class="item one"><div><span>مقررات الأسبوع</span>${coursesHTML(w)}</div>${seg(sid, w, 'ach', 0, st.k.ach[0], 'مقررات الأسبوع')}</div>${st.k.ach[0] === 4 ? achxInput(sid, w, st.k) : ''}` : items(achL(w).map(esc),'ach')}<div class="sub"><span>نسبة الانضباط</span><b>${pf(st.a)}</b></div><div class="bar"><i data-p="${st.a ?? 0}"></i></div></div>
      <div class="col"><h3>الحضور</h3>${items(attL(w),'att')}<div class="sub"><span>نسبة الحضور</span><b>${pf(st.t)}</b></div><div class="bar"><i data-p="${st.t ?? 0}"></i></div></div>
    </div>
    ${hifzBlock(sid, w)}
    <div class="total"><span>نسبة الالتزام العامة<small>الإنجاز والحضور والتحفيظ</small></span><b>${pf(st.g)}</b></div>
    <label class="nt" for="n-${w}">ملاحظات ${w === CUR ? 'هذا الأسبوع' : 'الأسبوع'}</label>
    <textarea id="n-${w}" data-sid="${esc(sid)}" data-w="${w}" maxlength="3000" placeholder="اكتب ملاحظاتك هنا">${esc(st.k.note)}</textarea>
    <div class="saved" id="sv-${w}"></div>
    <button class="btn report" type="button" data-act="report" data-sid="${esc(sid)}" data-w="${w}">صورة التقرير للطباعة</button>
  </div>`;
}
function hifzBlock(sid, w) {
  const v = weekOf(sid, w).hifz.done, p = hifzScore(sid, w);
  return `<div class="hifz">
    <div class="item"><h3>التحفيظ</h3>${seg(sid, w, 'hifz', 0, v, 'التحفيظ')}</div>
    <div class="sub"><span>نسبة التحفيظ</span><b>${pf(p)}</b></div><div class="bar"><i data-p="${p || 0}"></i></div>
    <div class="saved" id="hs-${w}"></div>
  </div>`;
}
// ——— فترة العرض في صفحة الطالب ———
const PERIODS = { week: 'هذا الأسبوع', last: 'الأسبوع الماضي', month: 'آخر شهر (4 أسابيع)', all: 'كل الأسابيع', custom: 'من تاريخ إلى تاريخ' };
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const weekAt = str => { const p = String(str).split('-').map(Number); if (p.length !== 3 || p.some(isNaN)) return null; const d = new Date(p[0], p[1] - 1, p[2], 12); return Math.floor((d - START) / (7 * DAY)) + 1; };
function periodWeeks() {
  const clamp = w => Math.max(1, Math.min(CUR, w)), range = (a, b) => { const r = []; for (let w = b; w >= a; w--) r.push(w); return r; };
  if (period === 'last') return CUR > 1 ? [CUR - 1] : [];
  if (period === 'month') return range(Math.max(1, CUR - 3), CUR);
  if (period === 'all') return range(1, CUR);
  if (period === 'custom') {
    const a = weekAt(pFrom), b = weekAt(pTo);
    if (a === null || b === null) return null;
    const lo = Math.min(a, b), hi = Math.max(a, b);
    if (hi < 1 || lo > CUR) return [];
    return range(clamp(lo), clamp(hi));
  }
  return [CUR];
}
// تجميع فترة: الإنجاز والحضور من مجموع الخانات، وكل عذر ينقص 12% موزعة على أسابيع الفترة، والتحفيظ متوسط الأسابيع
function aggregate(sid, weeks) {
  const ratio = key => { let y = 0, n = 0, e = 0; weeks.forEach(w => { const wk = weekOf(sid, w); (key === 'att' ? wk[key].map(v => v === 3 ? 1 : v) : wk[key]).forEach(v => { if (v === 1 || v === 2 || v === 4 || v === 5) n++; if (v === 1 || v === 5) y++; if (v === 4) y += key === 'ach' && isOne(w) ? partFrac(wk, w) : LATE; if (v === 3) e++; }); }); if (!n && !e) return null; return Math.max(0, Math.round((n ? y / n * 100 : 100) - EXC * e / weeks.length)); };
  const a = ratio('ach'), t = ratio('att'), h = mean(weeks.map(w => hifzScore(sid, w)));
  return { a, t, h, g: mean([a, t, h]) };
}
const weekStart = w => new Date(START.getTime() + (w - 1) * 7 * DAY);
function periodBar() {
  const today_ = ymd(today());
  return `<div class="pbar"><label for="period">عرض</label><select id="period">${Object.entries(PERIODS).map(([k, v]) => `<option value="${k}"${k === period ? ' selected' : ''}>${v}</option>`).join('')}</select>
    ${period === 'custom' ? `<span class="prange"><label>من <input type="date" id="pFrom" value="${esc(pFrom)}" min="${ymd(START)}" max="${today_}"></label><label>إلى <input type="date" id="pTo" value="${esc(pTo)}" min="${ymd(START)}" max="${today_}"></label></span>` : ''}</div>`;
}
function summary(sid, weeks) {
  if (!weeks || !weeks.length) return `<div class="sum"><p class="empty">${weeks === null ? 'اختر التاريخين.' : 'لا توجد أسابيع في هذه الفترة.'}</p></div>`;
  const ag = aggregate(sid, weeks), first = weeks[weeks.length - 1], last = weeks[0];
  const span = weeks.length === 1 ? `${wName(first)} · ${wDates(first)}` : `${wName(first)} – ${wName(last)} · ${weeks.length} أسابيع`;
  return `<div class="sum">
    <div class="sumtop"><span>نسبة الالتزام العامة<small>${PERIODS[period]} · ${span}</small></span><b>${pf(ag.g)}</b></div>
    <div class="sumgrid"><div><small>الإنجاز</small><b>${pf(ag.a)}</b></div><div><small>الحضور</small><b>${pf(ag.t)}</b></div><div><small>التحفيظ</small><b>${pf(ag.h)}</b></div></div>
  </div>`;
}
function student(s) {
  const weeks = periodWeeks();
  let body = '';
  if (period === 'week') {
    const past = [];
    for (let w = CUR - 1; w >= 1; w--) {
      const st = stats(s.id, w);
      past.push(`<details data-w="${w}"><summary><b>${wName(w)}</b><span>${wDates(w)} · ${hDates(w)} · الالتزام ${pf(st.g)}</span></summary>${weekCard(s.id, w)}</details>`);
    }
    body = `<h4 class="wkh">${wName(CUR)}<small>${wDates(CUR)} · ${hDates(CUR)}</small></h4>${weekCard(s.id, CUR)}
      <h4 class="sec">باقي الأسابيع</h4>${past.join('') || '<p class="empty">لا توجد أسابيع سابقة بعد.</p>'}`;
  } else if (weeks && weeks.length) {
    body = weeks.map(w => `<h4 class="wkh">${wName(w)}<small>${wDates(w)} · ${hDates(w)}</small></h4>${weekCard(s.id, w)}`).join('');
  }
  return `<a class="back" href="#">→ كل الطلاب</a>
    <div class="title"><h2>${esc(s.name)}</h2></div>
    ${periodBar()}
    ${summary(s.id, weeks)}
    ${body}
    <h4 class="sec">إدارة الطالب</h4>
    ${plink && plink.sid === s.id ? `<div class="panel plink"><label>رابط ولي الأمر</label><p class="hint">أرسله لولي أمر ${esc(s.name)} بس. يفتحه ويشوف ولده فقط، بدون كلمة سر وبدون الملاحظات.</p>
      <input readonly id="plinkUrl" value="${esc(location.origin + '/p/' + plink.token)}" aria-label="الرابط">
      <div class="prow"><button class="btn pri" type="button" data-act="pcopy">نسخ الرابط</button><button class="btn" type="button" data-act="prot" data-sid="${esc(s.id)}">${confirmRot ? 'اضغط مرة ثانية: الرابط القديم بيوقف' : 'تغيير الرابط'}</button><button class="btn" type="button" data-act="pclose">إغلاق</button></div></div>` : ''}
    <div class="manage">
      ${panel === 'rename' ? `<form class="panel" id="renameForm" data-sid="${esc(s.id)}"><label for="rnName">الاسم</label><div class="prow"><input id="rnName" maxlength="60" value="${esc(s.name)}" required><button class="btn pri" type="submit">حفظ</button><button class="btn" type="button" data-act="close">إلغاء</button></div></form>`
        : `<button class="btn" type="button" data-act="rename">تعديل الاسم</button>`}
      <button class="btn" type="button" data-act="plink" data-sid="${esc(s.id)}">رابط ولي الأمر</button>
      <button class="btn danger" type="button" data-act="delete" data-sid="${esc(s.id)}">${confirmDel === s.id ? 'اضغط مرة ثانية لتأكيد الحذف' : 'حذف الطالب'}</button>
    </div>`;
}
let pendingRender = false;

// ——— صفحات إضافية: شريط التنقل، والحضور والغياب السريع، والملخص ———
let cfgW = 1, cfgDraft = { ach: 2, att: 2 };
let attWk = store.get('rwd-attwk') === 'last' ? 'last' : 'cur', attDay = Math.max(0, parseInt(store.get('rwd-attday'), 10) || 0), sumWk = ['last', 'month', 'all'].includes(store.get('rwd-sumwk')) ? store.get('rwd-sumwk') : 'cur';
const wkOf = k => k === 'last' && CUR > 1 ? CUR - 1 : CUR;
const nav = cur => `<nav class="tabsnav" aria-label="الأقسام">${[['', 'الطلاب'], ['att', 'الحضور والغياب'], ['ach', 'الإنجاز'], ['sum', 'الملخص'], ['fol', 'المتابعة']].map(([h, t]) => `<a href="#${h}" class="tn${cur === h ? ' on' : ''}"${cur === h ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</nav>`;
const wkChips = (attr, val) => `<div class="chips" role="group" aria-label="الأسبوع"><button type="button" class="chip${val === 'cur' ? ' on' : ''}" ${attr}="cur">هذا الأسبوع</button>${CUR > 1 ? `<button type="button" class="chip${val === 'last' ? ' on' : ''}" ${attr}="last">الأسبوع الماضي</button>` : ''}</div>`;
const ATT_OPTS = [[1, 'حضر'], [4, 'متأخر'], [5, 'تأخر بعذر'], [2, 'لم يحضر'], [3, 'معذور']];
const ACH_OPTS = [[1, 'أنجز'], [2, 'لم ينجز'], [3, 'معذور']], ACH_OPTS1 = [[1, 'أنجز'], [2, 'لم ينجز'], [3, 'معذور'], [4, 'غير ذلك']];
let achWk = store.get('rwd-achwk') === 'last' ? 'last' : 'cur', achI = Math.max(0, parseInt(store.get('rwd-achi'), 10) || 0);
function achPage() {
  const w = wkOf(achWk), one = isOne(w), d = one ? 0 : Math.min(achI, cfgOf(wkOf(achWk)).ach - 1), q = ($('aq')?.value || '').trim(), OPTS = one ? ACH_OPTS1 : ACH_OPTS;
  const vals = students.map(s => weekOf(s.id, w).ach[d]), c = v => vals.filter(x => x === v).length;
  const list = students.filter(s => !q || String(s.name).includes(q));
  return `${nav('ach')}<div class="weekbar"><h2>الإنجاز</h2><span class="dt">${wName(w)} · ${wDates(w)}</span></div>
    ${wkChips('data-hw', achWk)}
    ${one ? `<div class="crsbox"><h3>مقررات ${wName(w)}</h3>${coursesHTML(w)}</div>` : `<div class="chips" role="group" aria-label="المقرر">${achL(w).map((t, i) => `<button type="button" class="chip${i === d ? ' on' : ''}" data-hi="${i}">${esc(t)}</button>`).join('')}</div>`}
    <div class="attsum"><span class="as y"><b>${c(1)}</b>أنجز</span>${one ? `<span class="as l"><b>${c(4)}</b>غير ذلك</span>` : ''}<span class="as n"><b>${c(2)}</b>لم ينجز</span><span class="as e"><b>${c(3)}</b>معذور</span><span class="as u"><b>${c(0)}</b>بدون تسجيل</span></div>
    <div class="tools">${students.length ? `<input class="search" id="aq" type="search" placeholder="ابحث عن طالب" value="${esc(q)}" autocomplete="off">` : ''}</div>
    ${!students.length ? '<p class="empty">لا يوجد طلاب بعد.</p>' : `<div class="attlist">${list.map((s, n) => { const v = weekOf(s.id, w).ach[d];
      return `<div class="arow${v ? ' m' + v : ''}"><span class="an"><i>${n + 1}</i>${esc(s.name)}</span><span class="seg aseg ${one ? 'a4' : 'a3'}" role="group" aria-label="إنجاز ${esc(s.name)}">${OPTS.map(([val, t]) => `<button type="button" class="opt o${val}${v === val ? ' on' : ''}" data-sid="${esc(s.id)}" data-w="${w}" data-k="ach" data-i="${d}" data-v="${val}" aria-pressed="${v === val}">${t}</button>`).join('')}</span>${one && v === 4 ? achxInput(s.id, w, weekOf(s.id, w)) : ''}</div>`; }).join('')}</div>`}
    <p class="hint">كل ضغطة تنحفظ تلقائيًا وتظهر في صفحة الطالب. اضغط الخيار نفسه مرة ثانية لمسحه.</p>`;
}
function attPage() {
  const w = wkOf(attWk), d = Math.min(attDay, cfgOf(wkOf(attWk)).att - 1), q = ($('aq')?.value || '').trim();
  const vals = students.map(s => weekOf(s.id, w).att[d]), c = v => vals.filter(x => x === v).length;
  const list = students.filter(s => !q || String(s.name).includes(q));
  return `${nav('att')}<div class="weekbar"><h2>الحضور والغياب</h2><span class="dt">${wName(w)} · ${wDates(w)}</span></div>
    ${wkChips('data-aw', attWk)}
    <div class="chips" role="group" aria-label="اليوم">${attL(w).map((t, i) => `<button type="button" class="chip${i === d ? ' on' : ''}" data-ad="${i}">${t}</button>`).join('')}</div>
    <div class="attsum"><span class="as y"><b>${c(1)}</b>حضر</span><span class="as l"><b>${c(4)}</b>متأخر</span><span class="as x"><b>${c(5)}</b>تأخر بعذر</span><span class="as n"><b>${c(2)}</b>لم يحضر</span><span class="as e"><b>${c(3)}</b>معذور</span><span class="as u"><b>${c(0)}</b>بدون تسجيل</span></div>
    <div class="tools">${students.length ? `<input class="search" id="aq" type="search" placeholder="ابحث عن طالب" value="${esc(q)}" autocomplete="off">` : ''}${c(0) ? `<button class="btn pri" type="button" data-act="allpresent">اجعل الباقين «حضر» (${c(0)})</button>` : ''}</div>
    ${!students.length ? '<p class="empty">لا يوجد طلاب بعد.</p>' : `<div class="attlist">${list.map((s, n) => { const v = weekOf(s.id, w).att[d];
      return `<div class="arow${v ? ' m' + v : ''}"><span class="an"><i>${n + 1}</i>${esc(s.name)}</span><span class="seg aseg a5" role="group" aria-label="حضور ${esc(s.name)}">${ATT_OPTS.map(([val, t]) => `<button type="button" class="opt o${val}${v === val ? ' on' : ''}" data-sid="${esc(s.id)}" data-w="${w}" data-k="att" data-i="${d}" data-v="${val}" aria-pressed="${v === val}">${t}</button>`).join('')}</span></div>`; }).join('')}</div>`}
    <p class="hint">كل ضغطة تنحفظ تلقائيًا وتظهر في صفحة الطالب. اضغط الخيار نفسه مرة ثانية لمسحه.</p>`;
}
const SUMP = { cur: 'هذا الأسبوع', last: 'الأسبوع الماضي', month: 'آخر شهر', all: 'كل الأسابيع' };
const sumWeeks = k => { const r = (a, b) => { const o = []; for (let w = b; w >= a; w--) o.push(w); return o; }; return k === 'last' ? (CUR > 1 ? [CUR - 1] : []) : k === 'month' ? r(Math.max(1, CUR - 3), CUR) : k === 'all' ? r(1, CUR) : [CUR]; };
const sumSpan = ws => ws.length === 1 ? `${wName(ws[0])} · ${wDates(ws[0])}` : `${wName(ws[ws.length - 1])} – ${wName(ws[0])} · ${ws.length} أسابيع`;
// تصنيف إنجاز الطالب في أسبوع: أنجز كاملًا / غير ذلك (جزئي) / لم ينجز / معذور / بدون تسجيل
const achCat = a => a.every(v => v === 0) ? 'u' : a.every(v => v === 1) ? 'y' : (a.includes(4) || a.includes(1)) ? 'l' : a.includes(3) ? 'e' : 'n';
function sumData(ws) {
  const N = students.length, units = [];
  ws.forEach(w => students.forEach(s => units.push({ s, w, k: weekOf(s.id, w) })));
  const ach = { y: 0, l: 0, n: 0, e: 0, u: 0 }, hif = { 1: 0, 2: 0, 3: 0, 0: 0 }, att = { 1: 0, 4: 0, 5: 0, 2: 0, 3: 0, 0: 0 };
  units.forEach(x => { ach[achCat(x.k.ach)]++; hif[x.k.hifz.done]++; x.k.att.forEach(v => att[v]++); });
  const days = ws.length === 1 ? attL(ws[0]).map((t, i) => { const c = { 1: 0, 4: 0, 5: 0, 2: 0, 3: 0, 0: 0 }; students.forEach(s => c[weekOf(s.id, ws[0]).att[i]]++); return { t, c }; }) : null;
  const rows = students.map(s => ({ s, ex: ws.reduce((n, w) => n + weekOf(s.id, w).att.filter(v => v === 3).length, 0), ...aggregate(s.id, ws) })).sort((a, b) => (b.g ?? -1) - (a.g ?? -1) || (a.s.order || 0) - (b.s.order || 0));
  const avg = k => mean(rows.map(r => r[k]));
  const pv = units.filter(x => isOne(x.w) && x.k.ach[0] === 4).map(x => Math.round(partFrac(x.k, x.w) * 100)), partAvg = pv.length ? mean(pv) : null;
  return { N, U: units.length, ach, hif, att, days, rows, partAvg, avg: { t: avg('t'), a: avg('a'), h: avg('h'), g: avg('g') } };
}
function sumPage() {
  const ws = sumWeeks(sumWk), D = sumData(ws), N = D.N, U = D.U, one = ws.length === 1;
  const row = (label, n, cls, of) => `<div class="srow ${cls || ''}"><span>${label}</span><b>${n}<small> من ${of}</small></b></div>`;
  const big = (n, label, of) => `<div class="sbig"><b>${n}<small>/${of}</small></b><span>${label}</span></div>`;
  const attCards = one ? D.days.map(({ t, c }) => `<div class="scard"><h3>الحضور · ${t}</h3>${big(c[1] + c[4] + c[5], 'حضروا', N)}${row('حضر في الوقت', c[1], 'y', N)}${row('متأخر', c[4], 'l', N)}${row('تأخر بعذر', c[5], 'x', N)}${row('لم يحضر', c[2], 'n', N)}${row('معذور', c[3], 'e', N)}${c[0] ? row('بدون تسجيل', c[0], 'u', N) : ''}</div>`).join('')
    : (() => { const c = D.att, T = c[1] + c[4] + c[5] + c[2] + c[3] + c[0]; return `<div class="scard"><h3>الحضور · كل الأيام</h3><div class="sbig"><b>${pf(D.avg.t)}</b><span>متوسط نسبة الحضور</span></div>${row('حضر في الوقت', c[1], 'y', T)}${row('متأخر', c[4], 'l', T)}${row('تأخر بعذر', c[5], 'x', T)}${row('لم يحضر', c[2], 'n', T)}${row('معذور', c[3], 'e', T)}${c[0] ? row('بدون تسجيل', c[0], 'u', T) : ''}</div>`; })();
  const a = D.ach, h = D.hif, unit = one ? '' : ' <small class="unit">(طالب × أسبوع)</small>';
  const crs = one && isOne(ws[0]) ? `<div class="scard wide"><h3>مقررات ${wName(ws[0])}</h3>${coursesHTML(ws[0])}</div>` : '';
  return `${nav('sum')}<div class="weekbar"><h2>ملخص ${SUMP[sumWk]}</h2><span class="dt">${ws.length ? sumSpan(ws) : ''}</span></div>
    <div class="chips" role="group" aria-label="الفترة">${Object.entries(SUMP).filter(([k]) => k !== 'last' || CUR > 1).map(([k, t]) => `<button type="button" class="chip${k === sumWk ? ' on' : ''}" data-sw="${k}">${t}</button>`).join('')}</div>
    ${N && ws.length ? `<div class="tools"><button class="btn pri" type="button" data-act="sumprint">🖨️ تصميم الملخص للطباعة والإرسال</button></div>` : ''}
    ${!N ? '<p class="empty">لا يوجد طلاب بعد.</p>' : !ws.length ? '<p class="empty">لا توجد أسابيع في هذه الفترة.</p>' : `<div class="sgrid">
      ${crs}${attCards}
      <div class="scard"><h3>الإنجاز${unit}</h3><div class="sbig"><b>${pf(D.avg.a)}</b><span>نسبة إنجاز المجموعة</span></div>${row(one ? 'أنجزوا كاملًا' : 'إنجاز كامل', a.y, 'y', U)}${row('غير ذلك (إنجاز جزئي)' + (D.partAvg !== null ? ` · متوسطه ${pf(D.partAvg)}` : ''), a.l, 'l', U)}${row('لم ينجز', a.n, 'n', U)}${row('معذور', a.e, 'e', U)}${a.u ? row('بدون تسجيل', a.u, 'u', U) : ''}</div>
      <div class="scard"><h3>التحفيظ${unit}</h3>${big(h[1], 'التزموا بالتحفيظ', U)}${row('لم يلتزم', h[2], 'n', U)}${row('معذور', h[3], 'e', U)}${h[0] ? row('بدون تسجيل', h[0], 'u', U) : ''}</div>
    </div>`}`;
}
// ——— تصميم الملخص (صورة للطباعة أو الإرسال) ———
async function makeSummary() {
  const ws = sumWeeks(sumWk); if (!ws.length || !students.length) return;
  const D = sumData(ws), one = ws.length === 1, W = 1240, M = 80, F = '"IBM Plex Sans Arabic", system-ui, sans-serif';
  try { await Promise.all([document.fonts.load('700 40px "IBM Plex Sans Arabic"'), document.fonts.load('400 30px "IBM Plex Sans Arabic"')]); } catch (e) {}
  let logo = null; try { logo = await loadImg('logo-cream.png'); } catch (e) {}
  const c = document.createElement('canvas'); c.width = W; c.height = 9000; const x = c.getContext('2d');
  const C = { navy: '#1F2A66', blue: '#4A5AA8', gold: '#FFCF63', ink: '#1F2A66', mute: '#6B7499', line: '#E3E6F5', soft: '#EEF0FA', y: '#4A5AA8', l: '#F2994A', x: '#8E7CC3', n: '#E07A5F', e: '#E0A93A', u: '#B9BFDA' };
  const txt = (t, px, y, size, weight, color, align = 'right', dir = 'rtl') => { x.direction = dir; x.textAlign = align; x.font = `${weight} ${size}px ${F}`; x.fillStyle = color; x.fillText(String(t), px, y); };
  const num = (t, px, y, size, weight, color, align = 'center') => txt(t, px, y, size, weight, color, align, 'ltr');
  const fit = (t, maxW, size, weight = 400) => { x.font = `${weight} ${size}px ${F}`; let u = String(t); while (u.length > 1 && x.measureText(u).width > maxW) u = u.slice(0, -1); return u === String(t) ? u : u + '…'; };
  const rr = (X, Y, w, h, r, fill) => { x.beginPath(); x.roundRect(X, Y, w, h, r); x.fillStyle = fill; x.fill(); };
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, c.height);
  // الرأس
  x.fillStyle = C.navy; x.fillRect(0, 0, W, 250); x.fillStyle = C.gold; x.fillRect(0, 250, W, 10);
  let tx = W - M; if (logo) { const lh = 160, lw = logo.width * lh / logo.height; x.drawImage(logo, W - M - lw, 45, lw, lh); tx = W - M - lw - 40; }
  txt('ملخص رواد المسار المكثف', tx, 112, 48, 700, '#fff');
  txt(`${SUMP[sumWk]} · ${sumSpan(ws)}`, tx, 172, 28, 400, C.gold);
  if (one && hDates(ws[0])) txt(hDates(ws[0]), tx, 214, 24, 400, '#C9CFEA');
  let y = 300;
  // البطاقات الأربع
  const tiles = [['نسبة الالتزام العامة', D.avg.g, true], ['الحضور', D.avg.t], ['الإنجاز', D.avg.a], ['التحفيظ', D.avg.h]];
  const tw = (W - 2 * M - 3 * 20) / 4;
  tiles.forEach(([l, v, main], i) => { const X = W - M - (i + 1) * tw - i * 20; rr(X, y, tw, 150, 22, main ? C.navy : C.soft); num(pf(v), X + tw / 2, y + 82, 54, 700, main ? C.gold : C.navy); txt(l, X + tw / 2, y + 124, 24, 600, main ? '#fff' : C.mute, 'center'); });
  y += 150 + 30;
  txt(`عدد الطلاب: ${D.N}`, W - M, y + 10, 26, 600, C.mute); y += 40;
  // شريط توزيع
  const section = t => { y += 30; x.fillStyle = C.soft; x.fillRect(M, y, W - 2 * M, 60); x.fillStyle = C.gold; x.fillRect(W - M - 10, y, 10, 60); txt(t, W - M - 30, y + 41, 30, 700, C.navy); y += 60; };
  const dist = (label, parts) => { // parts: [[name,count,color]]
    const tot = parts.reduce((a, p) => a + p[1], 0) || 1; y += 24;
    if (label) { txt(label, W - M, y + 26, 26, 700, C.ink); y += 40; }
    let X = W - M; const BW = W - 2 * M;
    parts.forEach(([, n, col]) => { const w = BW * n / tot; if (w > 0) { x.fillStyle = col; x.fillRect(X - w, y, w, 26); X -= w; } });
    y += 26 + 34; let lx = W - M;
    parts.forEach(([name, n, col]) => { if (!n && name === 'بدون تسجيل') return; rr(lx - 22, y - 20, 22, 22, 6, col); const t = `${name}: ${n}`; txt(t, lx - 32, y, 24, 400, C.ink); x.font = `400 24px ${F}`; lx -= x.measureText(t).width + 70; });
    y += 20;
  };
  section('الحضور');
  if (one) D.days.forEach(({ t, c: k }) => dist(`${t} — حضر ${k[1] + k[4] + k[5]} من ${D.N}`, [['حضر', k[1], C.y], ['متأخر', k[4], C.l], ['تأخر بعذر', k[5], C.x], ['لم يحضر', k[2], C.n], ['معذور', k[3], C.e], ['بدون تسجيل', k[0], C.u]]));
  else { const k = D.att; dist(`كل أيام الفترة — متوسط الحضور ${pf(D.avg.t)}`, [['حضر', k[1], C.y], ['متأخر', k[4], C.l], ['تأخر بعذر', k[5], C.x], ['لم يحضر', k[2], C.n], ['معذور', k[3], C.e], ['بدون تسجيل', k[0], C.u]]); }
  section('الإنجاز');
  if (one && isOne(ws[0])) { const cs = coursesOf(ws[0]); if (cs.length) { y += 20; cs.forEach((t, i) => { y += 42; txt(`${i + 1}. ` + fit(t, W - 2 * M - 20, 26), W - M - 10, y, 26, 400, C.ink); }); y += 6; } }
  { const a = D.ach; dist((one ? `أنجز كاملًا ${a.y} من ${D.N}` : `إنجاز كامل في ${a.y} من ${D.U} (طالب × أسبوع)`) + ` — نسبة الإنجاز ${pf(D.avg.a)}` + (D.partAvg !== null ? ` (الجزئي متوسطه ${pf(D.partAvg)})` : ''), [['أنجز', a.y, C.y], ['غير ذلك', a.l, C.l], ['لم ينجز', a.n, C.n], ['معذور', a.e, C.e], ['بدون تسجيل', a.u, C.u]]); }
  section('التحفيظ');
  { const h = D.hif; dist(one ? `التزم ${h[1]} من ${D.N}` : `التزام في ${h[1]} من ${D.U} (طالب × أسبوع)`, [['التزم', h[1], C.y], ['لم يلتزم', h[2], C.n], ['معذور', h[3], C.e], ['بدون تسجيل', h[0], C.u]]); }
  // جدول الطلاب
  section('نِسب الطلاب');
  const cols = [['الإجمالي', 150], ['التحفيظ', 140], ['الإنجاز', 140], ['الحضور', 140]];
  const nameR = W - M - 70, colX = []; { let X = M; cols.forEach(([, w]) => { colX.push(X + w / 2); X += w; }); }
  y += 50; txt('#', W - M - 20, y, 22, 700, C.mute, 'center'); txt('الطالب', nameR, y, 22, 700, C.mute); cols.forEach(([t], i) => txt(t, colX[i], y, 22, 700, C.mute, 'center'));
  y += 16; x.fillStyle = C.line; x.fillRect(M, y, W - 2 * M, 2);
  D.rows.forEach((r, i) => {
    const RH = 52; if (i % 2) { x.fillStyle = '#F7F8FD'; x.fillRect(M, y + 2, W - 2 * M, RH); }
    y += RH; num(String(i + 1), W - M - 20, y - 16, 22, 600, C.mute);
    const nm = fit(r.s.name, nameR - M - 600 - (r.ex ? 150 : 0), 26, 600); txt(nm, nameR, y - 16, 26, 600, C.ink);
    if (r.ex) { x.font = `600 26px ${F}`; const nw = x.measureText(nm).width; txt(r.ex === 1 ? '(لم يحضر لعذر)' : r.ex === 2 ? '(لم يحضر مرتين لعذر)' : `(لم يحضر ${r.ex} ${r.ex <= 10 ? 'مرات' : 'مرة'} لعذر)`, nameR - nw - 10, y - 17, 17, 400, '#B7862A'); }
    [r.g, r.h, r.a, r.t].forEach((v, k) => { const col = v === null || v === undefined ? C.mute : v >= 80 ? C.y : v >= 60 ? C.l : C.n; num(pf(v), colX[k], y - 16, k === 0 ? 28 : 24, 700, k === 0 ? col : C.ink); });
  });
  y += 30;
  // التذييل
  const H = y + 90; x.fillStyle = C.gold; x.fillRect(0, H - 70, W, 70);
  const d = new Date(); txt('مسار الرواد · المسار المكثف', W - M, H - 26, 24, 600, C.navy); num(`${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`, M, H - 26, 24, 400, C.navy, 'left');
  const out = document.createElement('canvas'); out.width = W; out.height = H; out.getContext('2d').drawImage(c, 0, 0);
  out.toBlob(b => { if (b) showReport(b, `ملخص-الرواد-${SUMP[sumWk].replace(/\s+/g, '-')}.png`); else toast('تعذّر إنشاء الصورة'); }, 'image/png');
}
// ——— المتابعة: من غاب بدون عذر أو لم ينجز، ومن كان إنجازه «غير ذلك» ———
let folWk = store.get('rwd-folwk') === 'last' ? 'last' : 'cur';
function folData(w) {
  const need = [], part = [], L = attL(w);
  students.forEach(s => {
    const k = weekOf(s.id, w), abs = k.att.map((v, i) => v === 2 ? L[i] : null).filter(Boolean);
    const notDone = isOne(w) ? k.ach[0] === 2 : k.ach.some(v => v === 2);
    if (abs.length || notDone) need.push({ s, done: k.foln, abs, notDone, crs: isOne(w) ? [] : achL(w).filter((_, i) => k.ach[i] === 2) });
    if (isOne(w) && k.ach[0] === 4) { const C = crsList(w), on = new Set(k.achp || []); part.push({ s, fd: k.folp, done: C.filter((_, i) => on.has(i)), left: C.filter((_, i) => !on.has(i)), p: Math.round(partFrac(k, w) * 100), note: k.achx || '' }); }
  });
  need.sort((a, b) => (a.done - b.done) || ((b.abs.length + (b.notDone ? 1 : 0)) - (a.abs.length + (a.notDone ? 1 : 0))));
  part.sort((a, b) => (a.fd - b.fd) || (a.p - b.p));
  return { need, part };
}
const folTog = (sid, w, k, on) => `<button type="button" class="ftog${on ? ' on' : ''}" data-fol="${k}" data-sid="${esc(sid)}" data-w="${w}" aria-pressed="${on}">${on ? '✓ تمت المتابعة' : 'تمت المتابعة؟'}</button>`;
function folPage() {
  const w = wkOf(folWk), { need, part } = folData(w);
  const tag = (t, c) => `<span class="ftag ${c}">${esc(t)}</span>`;
  return `${nav('fol')}<div class="weekbar"><h2>المتابعة</h2><span class="dt">${wName(w)} · ${wDates(w)}</span></div>
    ${wkChips('data-fw', folWk)}
    <section class="fsec"><h3>يحتاجون متابعة <b class="fcount">${need.filter(x => !x.done).length}</b></h3><p class="hint">من غاب بدون عذر أو لم ينجز هذا الأسبوع — اطمئن على أحوالهم.</p>
      ${need.length ? `<div class="flist">${need.map(x => `<div class="frow${x.done ? ' fdone' : ''}"><a class="fn" href="#${encodeURIComponent(x.s.id)}">${esc(x.s.name)}</a><span class="ftags">${x.abs.map(d => tag('غاب بدون عذر · ' + d, 'n')).join('')}${x.notDone ? tag(isOne(w) ? 'لم ينجز مقررات الأسبوع' : 'لم ينجز: ' + x.crs.join('، '), 'n2') : ''}</span>${folTog(x.s.id, w, 'n', x.done)}</div>`).join('')}</div>` : '<p class="empty">الحمد لله، لا أحد يحتاج متابعة هذا الأسبوع.</p>'}
    </section>
    ${isOne(w) ? `<section class="fsec"><h3>الإنجاز الجزئي <b class="fcount l">${part.filter(x => !x.fd).length}</b></h3><p class="hint">من كان إنجازه «غير ذلك»: ما أنجزه، وما بقي عليه، وملاحظتك.</p>
      ${part.length ? `<div class="flist">${part.map(x => `<div class="frow part${x.fd ? ' fdone' : ''}"><a class="fn" href="#${encodeURIComponent(x.s.id)}">${esc(x.s.name)} <b class="fp" dir="ltr">${x.p}%</b></a><span class="fdet"><span><i>أنجز:</i> ${x.done.length ? esc(x.done.join('، ')) : '—'}</span><span><i>بقي:</i> ${x.left.length ? esc(x.left.join('، ')) : '—'}</span>${x.note ? `<span class="fnote"><i>ملاحظة:</i> ${esc(x.note)}</span>` : ''}</span>${folTog(x.s.id, w, 'p', x.fd)}</div>`).join('')}</div>` : '<p class="empty">لا يوجد إنجاز جزئي هذا الأسبوع.</p>'}
    </section>` : ''}`;
}
function folBtn() {
  let b = document.getElementById('folBtn');
  if (!b) { b = document.createElement('a'); b.id = 'folBtn'; b.href = '#fol'; document.body.appendChild(b); }
  const id = decodeURIComponent(location.hash.slice(1));
  if (!ready || !['', 'sum'].includes(id) || !students.length) { b.hidden = true; return; }
  const n = folData(CUR).need.filter(x => !x.done).length; b.hidden = false;
  b.innerHTML = `<span>يحتاج متابعة</span>${n ? `<b>${n}</b>` : '<b class="z">✓</b>'}`; b.setAttribute('aria-label', `يحتاج متابعة: ${n}`);
}
function render() {
  if (!ready) return;
  const id = decodeURIComponent(location.hash.slice(1));
  const s = students.find(x => x.id === id);
  const focus = document.activeElement;
  if (focus && (focus.tagName === 'TEXTAREA' || focus.classList.contains('hz') || focus.classList.contains('achx') || focus.closest?.('.panel')) ) { pendingRender = true; return; }
  const open = [...app.querySelectorAll('details[open]')].map(d => d.dataset.w);
  const qFocus = focus?.id === 'q' || focus?.id === 'aq', qid = focus?.id, pos = qFocus ? focus.selectionStart : 0;
  app.innerHTML = s ? student(s) : id === 'att' ? attPage() : id === 'ach' ? achPage() : id === 'sum' ? sumPage() : id === 'fol' ? folPage() : nav('') + home(); app.classList.toggle('wide', !s); folBtn();
  app.querySelectorAll('.bar i[data-p], .mb i[data-p]').forEach(i => { i.style.width = Math.max(0, Math.min(100, +i.dataset.p)) + '%'; });
  open.forEach(w => app.querySelector(`details[data-w="${CSS.escape(w)}"]`)?.setAttribute('open', ''));
  if (qFocus) { const q = $(qid); if (q) { q.focus(); q.setSelectionRange(pos, pos); } }
}

// ——— التعديل ———
app.addEventListener('click', async e => {
  const per = e.target.closest('[data-per]');
  if (per) { period = per.dataset.per; store.set('rwd-period', period); render(); return; }
  const stb = e.target.closest('[data-st]');
  if (stb) { const k = stb.dataset.st, mx = k === 'ach' ? MAXA : MAXT; cfgDraft[k] = Math.min(mx, Math.max(1, cfgDraft[k] + +stb.dataset.d)); const el = $(k === 'ach' ? 'stA' : 'stT'); if (el) el.textContent = cfgDraft[k]; return; }
  const aw = e.target.closest('[data-aw]'); if (aw) { attWk = aw.dataset.aw; store.set('rwd-attwk', attWk); render(); return; }
  const ad = e.target.closest('[data-ad]'); if (ad) { attDay = +ad.dataset.ad; store.set('rwd-attday', String(attDay)); render(); return; }
  const hw = e.target.closest('[data-hw]'); if (hw) { achWk = hw.dataset.hw; store.set('rwd-achwk', achWk); render(); return; }
  const hi = e.target.closest('[data-hi]'); if (hi) { achI = +hi.dataset.hi; store.set('rwd-achi', String(achI)); render(); return; }
  const ft = e.target.closest('[data-fol]');
  if (ft) { const sid = ft.dataset.sid, w = +ft.dataset.w, k = ft.dataset.fol, key = 'fol' + k; let v = false;
    setLocal(sid, w, wk => { wk[key] = !wk[key]; v = wk[key]; }); render(); enqueue({ t: 'fol', sid, w, k, done: v }); return; }
  const fw = e.target.closest('[data-fw]'); if (fw) { folWk = fw.dataset.fw; store.set('rwd-folwk', folWk); render(); return; }
  const sw = e.target.closest('[data-sw]'); if (sw) { sumWk = sw.dataset.sw; store.set('rwd-sumwk', sumWk); render(); return; }
  const act = e.target.closest('[data-act]');
  if (act) { await doAct(act.dataset.act, act); return; }
  const hb = e.target.closest('button.half');
  if (hb) {
    const inp = hb.parentElement.querySelector('input.hz'); if (!inp) return;
    const cur = Number(toNum(inp.value)) || 0, nv = Math.max(0, Math.round((cur + Number(hb.dataset.d)) * 2) / 2);
    inp.value = String(nv); inp.dispatchEvent(new Event('input', { bubbles: true })); return;
  }
  const pc = e.target.closest('button.pc');
  if (pc) { const sid = pc.dataset.sid, w = +pc.dataset.w, i = +pc.dataset.pi; let list = [];
    setLocal(sid, w, wk => { const st = new Set(wk.achp || []); st.has(i) ? st.delete(i) : st.add(i); wk.achp = [...st].sort((a, b) => a - b); list = wk.achp; });
    render(); enqueue({ t: 'achp', sid, w, list }); return; }
  const b = e.target.closest('button.opt'); if (!b) return;
  // الضغط على نفس الخيار مرة ثانية يمسحه
  const pick = (before) => { const val = +b.dataset.v; return before === val ? 0 : val; };
  if (b.dataset.k === 'hifz') { const sid = b.dataset.sid, w = +b.dataset.w; const before = weekOf(sid, w).hifz.done; setLocal(sid, w, wk => { wk.hifz.done = pick(before); }); render(); saveHifz(sid, w); return; }
  const sid = b.dataset.sid, w = +b.dataset.w, k = b.dataset.k, i = +b.dataset.i;
  const before = weekOf(sid, w)[k][i], v = pick(before);
  setLocal(sid, w, wk => { wk[k][i] = v; }); render();
  enqueue({ t: 'mark', sid, w, k, i, v });
});
const timers = {};
function saveHifz(sid, w) {
  const h = weekOf(sid, w).hifz, el = $('hs-' + w);
  if (el) el.textContent = 'جارٍ الحفظ…';
  enqueue({ t: 'hifz', sid, w, done: h.done }, () => { const e2 = $('hs-' + w); if (e2) e2.textContent = 'تم الحفظ'; });
}
app.addEventListener('input', e => {
  if (e.target.id === 'q' || e.target.id === 'aq') { render(); return; }
  if (e.target.classList.contains('hz')) {
    const t = e.target, sid = t.dataset.sid, w = +t.dataset.w, f = t.dataset.f, tr = t.dataset.tr || 'q';
    const raw = toNum(t.value), n = raw === '' ? null : Number(raw);
    if (n !== null && !(isFinite(n) && n >= 0 && n <= 10000)) return;
    const carryType = typeOf(sid, w);
    setLocal(sid, w, wk => { if (!wk.hifz.type) wk.hifz.type = carryType; wk.hifz[tr][f] = n; if (f === 'amount' && wk.hifz[tr].target === null) wk.hifz[tr].target = targetOf(sid, w, tr); });
    // تحديث النسب فوراً وأنت تكتب
    const card = t.closest('.card');
    if (card) {
      const st = stats(sid, w), hp = hifzPct(sid, w);
      const hb = card.querySelector('.hifz .sub b'), hi = card.querySelector('.hifz .bar i'), tb = card.querySelector('.total b');
      if (hb) hb.textContent = pf(hp);
      if (hi) hi.style.width = (hp || 0) + '%';
      if (tb) tb.textContent = pf(st.g);
    }
    // تحديث ملخص الفترة فوق
    const sm = app.querySelector('.sum'), wks = periodWeeks();
    if (sm && wks && wks.includes(w)) {
      const ag = aggregate(sid, wks), bs = sm.querySelectorAll('.sumgrid b'), top = sm.querySelector('.sumtop b');
      if (top) top.textContent = pf(ag.g);
      if (bs.length === 3) { bs[0].textContent = pf(ag.a); bs[1].textContent = pf(ag.t); bs[2].textContent = pf(ag.h); }
    }
    busyNotes[sid] = true;
    clearTimeout(timers['h' + sid + w]);
    timers['h' + sid + w] = setTimeout(() => { saveHifz(sid, w); }, 700);
    return;
  }
  if (e.target.classList.contains('achx')) {
    const t = e.target, sid = t.dataset.sid, w = +t.dataset.w;
    setLocal(sid, w, wk => { wk.achx = t.value; }); busyNotes[sid] = true;
    clearTimeout(timers['x' + sid + w]);
    timers['x' + sid + w] = setTimeout(() => enqueue({ t: 'achx', sid, w, text: t.value.slice(0, 200) }, () => { busyNotes[sid] = false; }), 700);
    return;
  }
  const t = e.target; if (t.tagName !== 'TEXTAREA' || !t.dataset.sid) return;
  const sid = t.dataset.sid, w = +t.dataset.w, key = sid + '-' + w;
  setLocal(sid, w, wk => { wk.note = t.value; });
  busyNotes[sid] = true;
  const sv = $('sv-' + w); if (sv) sv.textContent = '';
  clearTimeout(timers[key]);
  timers[key] = setTimeout(async () => {
    const el = $('sv-' + w); if (el) el.textContent = 'جارٍ الحفظ…';
    enqueue({ t: 'note', sid, w, note: t.value.slice(0, 3000) }, () => { const e2 = $('sv-' + w); if (e2) e2.textContent = 'تم الحفظ'; busyNotes[sid] = false; });
  }, 700);
});
app.addEventListener('focusout', e => { if ((e.target.tagName === 'TEXTAREA' || e.target.classList.contains('hz') || e.target.classList.contains('achx') || e.target.closest('.panel')) && pendingRender) { pendingRender = false; setTimeout(render, 0); } });
addEventListener('hashchange', () => { const ae = document.activeElement; if (ae && ae !== document.body) ae.blur?.(); pendingRender = false; panel = null; confirmDel = null; plink = null; confirmRot = false; render(); scrollTo(0, 0); });
app.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'cfgW') { cfgW = +t.value; const c = cfgOf(cfgW); cfgDraft = { ach: c.n, att: c.att }; $('stT').textContent = c.att; $('stA').textContent = c.n; const cw = $('crsWrap'); if (cw) cw.innerHTML = crsField(cfgW); return; }
  if (t.id === 'sort') { sortMode = t.value; store.set('rwd-sort', sortMode); render(); return; }
  if (t.classList.contains('hzType')) {
    const sid = t.dataset.sid, w = +t.dataset.w, before = weekOf(sid, w).hifz.type;
    setLocal(sid, w, wk => { wk.hifz.type = t.value; }); t.blur(); render();
    saveHifz(sid, w, () => { setLocal(sid, w, wk => { wk.hifz.type = before; }); render(); });
    return;
  }
  if (t.id === 'period') { period = t.value; store.set('rwd-period', period); t.blur(); render(); return; }
  if (t.id === 'pFrom' || t.id === 'pTo') { if (t.id === 'pFrom') pFrom = t.value; else pTo = t.value; store.set('rwd-pfrom', pFrom); store.set('rwd-pto', pTo); t.blur(); render(); return; }
});

async function doAct(a, el) {
  if (a === 'allpresent') {
    const w = wkOf(attWk), d = Math.min(attDay, cfgOf(w).att - 1); let n = 0;
    students.forEach(s => { if (!weekOf(s.id, w).att[d]) { setLocal(s.id, w, wk => { wk.att[d] = 1; }); enqueue({ t: 'mark', sid: s.id, w, k: 'att', i: d, v: 1 }); n++; } });
    render(); toast('تم تسجيل ' + n + ' «حضر»'); return;
  }
  if (a === 'wcfg') { cfgW = CUR; const c = cfgOf(CUR); cfgDraft = { ach: c.n, att: c.att }; }
  if (a === 'add' || a === 'labels' || a === 'rename' || a === 'wcfg') { panel = panel === a ? null : a; render(); setTimeout(() => app.querySelector('.panel input')?.focus(), 30); return; }
  if (a === 'close') { panel = null; document.activeElement?.blur?.(); render(); return; }
  if (a === 'delete') {
    const sid = el.dataset.sid;
    if (confirmDel !== sid) { confirmDel = sid; render(); setTimeout(() => { if (confirmDel === sid) { confirmDel = null; render(); } }, 5000); return; }
    confirmDel = null; el.disabled = true;
    try { const d = await api('student-delete', { sid }); students = d.students; delete records[sid]; toast('تم حذف الطالب'); location.hash = ''; render(); }
    catch (err) { if (err.message !== 'auth') toast('تعذّر الحذف، حاول مرة أخرى.'); el.disabled = false; }
    return;
  }
  if (a === 'plink' || a === 'prot') {
    const sid = el.dataset.sid, rotate = a === 'prot';
    if (rotate && !confirmRot) { confirmRot = true; render(); setTimeout(() => { if (confirmRot) { confirmRot = false; render(); } }, 5000); return; }
    confirmRot = false; el.disabled = true;
    try { const d = await api('parent-link', { sid, rotate }); plink = { sid, token: d.token }; render(); if (rotate) toast('تم تغيير الرابط، القديم ما عاد يشتغل'); }
    catch (err) { if (err.message !== 'auth') toast('تعذّر جلب الرابط، حاول مرة أخرى.'); el.disabled = false; }
    return;
  }
  if (a === 'pclose') { plink = null; confirmRot = false; render(); return; }
  if (a === 'pcopy') {
    const inp = $('plinkUrl'); if (!inp) return;
    try { await navigator.clipboard.writeText(inp.value); toast('تم نسخ الرابط'); }
    catch (e) { inp.select(); try { document.execCommand('copy'); toast('تم نسخ الرابط'); } catch (e2) { toast('انسخ الرابط يدوياً'); } }
    return;
  }
  if (a === 'report') { await makeReport(el.dataset.sid, +el.dataset.w); return; }
  if (a === 'sumprint') { el.disabled = true; try { await makeSummary(); } finally { el.disabled = false; } return; }
}
app.addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, btn = f.querySelector('button[type=submit]'); if (btn) btn.disabled = true;
  try {
    if (f.id === 'addForm') {
      const names = $('newName').value.split(/[\n،,]+/).map(x => x.trim()).filter(Boolean); if (!names.length) return;
      const d = await api('student-add', { names }); students = d.students; toast(names.length > 1 ? 'تمت إضافة ' + names.length + ' طلاب' : 'تمت إضافة ' + names[0]);
    } else if (f.id === 'labelsForm') {
      const achLabels = [...f.querySelectorAll('.lbl')].map(i => i.value.trim());
      if (achLabels.some(x => !x)) return;
      const d = await api('settings', { achLabels }); applySettings(d.settings); toast('تم حفظ أسماء المقررات');
    } else if (f.id === 'wcfgForm') {
      const courses = ($('crsT')?.value || '').split('\n').map(x => x.trim()).filter(Boolean); const d = await api('week-cfg', { w: cfgW, ach: Math.max(1, cfgDraft.ach), att: cfgDraft.att, courses }); applySettings(d.settings); toast('تم حفظ إعدادات ' + wName(cfgW));
    } else if (f.id === 'renameForm') {
      const name = $('rnName').value.trim(); if (!name) return;
      const d = await api('student-rename', { sid: f.dataset.sid, name }); students = d.students; toast('تم تعديل الاسم');
    }
    panel = null; document.activeElement?.blur?.(); pendingRender = false; render();
  } catch (err) { if (err.message !== 'auth') toast('تعذّر الحفظ، تأكد من الاسم وحاول مرة أخرى.'); }
  finally { if (btn) btn.disabled = false; }
});

// تحديث تلقائي لرؤية تعديلات المشرفين الآخرين
async function refresh() {
  if (!ready || document.hidden || Q.length || qBusy || Object.values(busyNotes).some(Boolean)) return;
  const ae = document.activeElement; if (panel || (ae && (ae.tagName === 'TEXTAREA' || ae.classList.contains('hz') || ae.classList.contains('achx')))) return;
  try { const d = await api('data'); students = d.students || students; records = d.records || records; applySettings(d.settings); CUR = Math.max(1, Math.floor((today() - START + DAY) / (7*DAY)) + 1); render(); } catch (e) {}
}
setInterval(refresh, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });

// ——— صورة التقرير للطباعة ———
const loadImg = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
async function makeReport(sid, w) {
  const s = students.find(x => x.id === sid); if (!s) return;
  const st = stats(sid, w), k = st.k, hp = hifzScore(sid, w);
  const W = 1240, H = 1754, M = 90, F = '"IBM Plex Sans Arabic", system-ui, sans-serif';
  try { await Promise.all([document.fonts.load('700 40px "IBM Plex Sans Arabic"'), document.fonts.load('400 30px "IBM Plex Sans Arabic"')]); } catch (e) {}
  let logo = null; try { logo = await loadImg('logo-cream.png'); } catch (e) {}
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  const C = { teal: '#1F2A66', gold: '#FFCF63', cream: '#FFFFFF', ink: '#1F2A66', mute: '#6B7499', line: '#E3E6F5', yes: '#4A5AA8', no: '#E07A5F', soft: '#EEF0FA' };
  const txt = (t, px, y, size, weight, color, align = 'right', dir = 'rtl') => { x.direction = dir; x.textAlign = align; x.font = `${weight} ${size}px ${F}`; x.fillStyle = color; x.fillText(t, px, y); };
  const num = (t, px, y, size, weight, color, align = 'left') => txt(t, px, y, size, weight, color, align, 'ltr');
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, W, H);
  // الرأس
  x.fillStyle = C.teal; x.fillRect(0, 0, W, 250); x.fillStyle = C.gold; x.fillRect(0, 250, W, 10);
  let tx = W - M;
  if (logo) { const lh = 170, lw = logo.width * lh / logo.height; x.drawImage(logo, W - M - lw, 40, lw, lh); tx = W - M - lw - 40; }
  txt('تقرير الطالب الأسبوعي', tx, 115, 46, 700, C.cream, 'right');
  txt('رواد المسار المكثف', tx, 175, 30, 500, C.gold, 'right');
  // الاسم والأسبوع
  let y = 360;
  txt(String(s.name), W - M, y, 64, 700, C.ink); y += 62;
  txt(wName(w) + '  ·  ' + wDates(w), W - M, y, 30, 400, C.mute); y += 44;
  if (hDates(w)) { txt(hDates(w), W - M, y, 28, 400, C.mute); y += 30; }
  y += 30;
  const fit = (t, maxW, size) => { x.font = `400 ${size}px ${F}`; let u = String(t); while (u.length > 1 && x.measureText(u).width > maxW) u = u.slice(0, -1); return u === String(t) ? u : u + '…'; };
  const mark = (v, cx, cy, ach) => {
    x.beginPath(); x.arc(cx, cy, 24, 0, Math.PI * 2);
    if (v === 1) { x.fillStyle = C.yes; x.fill(); } else if (v === 2) { x.fillStyle = C.no; x.fill(); } else if (v === 3) { x.fillStyle = C.gold; x.fill(); } else if (v === 4) { x.fillStyle = '#F2994A'; x.fill(); } else if (v === 5) { x.fillStyle = '#8E7CC3'; x.fill(); } else { x.strokeStyle = '#C9CFEA'; x.lineWidth = 3; x.stroke(); }
    if (v === 1 || v === 2) { x.font = `700 30px ${F}`; x.fillStyle = '#fff'; x.textAlign = 'center'; x.direction = 'ltr'; x.fillText(v === 1 ? '✓' : '✗', cx, cy + 11); }
    if (v === 3 || v === 4 || v === 5) { x.font = `700 ${v === 4 || v === 5 ? 15 : 18}px ${F}`; x.fillStyle = v === 4 || v === 5 ? '#FFFFFF' : '#1F2A66'; x.textAlign = 'center'; x.direction = 'rtl'; x.fillText(v === 5 ? 'بعذر' : v === 4 ? (ach ? 'جزئي' : 'تأخر') : 'عذر', cx, cy + 6); }
  };
  // عمود: الإنجاز يمين والحضور يسار
  const CW = (W - 2 * M - 40) / 2;
  const column = (title, labels, vals, pctLabel, pctVal, right, top) => {
    let yy = top; const L = right - CW, RH = labels.length > 5 ? 50 : 64;
    x.fillStyle = C.soft; x.fillRect(L, yy, CW, 62);
    txt(title, right - 22, yy + 43, 32, 700, C.teal); yy += 62;
    labels.forEach((l, i) => {
      yy += RH; txt(fit(l, CW - 110, 30), right - 22, yy, 30, 400, C.ink); mark(vals[i], L + 44, yy - 10, title === 'الإنجاز');
      x.fillStyle = C.line; x.fillRect(L, yy + 24, CW, 2);
    });
    yy += 72; txt(pctLabel, right - 22, yy, 28, 400, C.mute); num(pf(pctVal), L + 22, yy, 34, 700, C.ink);
    return yy + 40;
  };
  const yA = column('الإنجاز', isOne(w) && k.ach[0] === 4 ? ['أنجز: ' + (crsList(w).filter((_, i) => (k.achp || []).includes(i)).join('، ') || '—')].concat(k.achx ? ['ملاحظة: ' + k.achx] : []) : achL(w), k.ach, 'نسبة الانضباط', st.a, W - M, y);
  const yB = column('الحضور', attL(w), k.att, 'نسبة الحضور', st.t, M + CW, y);
  y = Math.max(yA, yB) + 10;
  // التحفيظ: صف واحد بعرض الصفحة
  x.fillStyle = C.soft; x.fillRect(M, y, W - 2 * M, 62); txt('التحفيظ', W - M - 22, y + 43, 32, 700, C.teal); y += 62;
  y += 70;
  mark(k.hifz.done, W - M - 44, y - 10);
  txt(k.hifz.done === 1 ? 'أنجز' : k.hifz.done === 2 ? 'لم ينجز' : k.hifz.done === 3 ? 'معذور' : '—', W - M - 90, y, 30, 700, C.ink);
  num(hp === null ? '—' : hp + '%', M + 22, y, 34, 700, C.ink);
  x.fillStyle = C.line; x.fillRect(M, y + 26, W - 2 * M, 2);
  y += 70;
  // النسبة العامة
  x.fillStyle = C.teal; x.fillRect(M, y, W - 2 * M, 120); x.fillStyle = C.gold; x.fillRect(W - M - 12, y, 12, 120);
  txt('نسبة الالتزام العامة', W - M - 40, y + 76, 38, 700, C.cream); num(pf(st.g), M + 40, y + 82, 64, 700, C.gold); y += 170;
  // الملاحظات
  const note = k.note.trim();
  if (note) {
    txt('ملاحظات', W - M, y, 32, 700, C.teal); y += 50;
    x.font = `400 28px ${F}`; x.direction = 'rtl'; x.textAlign = 'right'; x.fillStyle = C.ink;
    const maxW = W - 2 * M, lines = [];
    note.split(/\n+/).forEach(par => { let line = ''; par.split(/\s+/).forEach(word => { const t = line ? line + ' ' + word : word; if (x.measureText(t).width > maxW && line) { lines.push(line); line = word; } else line = t; }); if (line) lines.push(line); });
    const room = Math.max(1, Math.floor((H - 120 - y) / 44));
    lines.slice(0, room).forEach((l, i) => { x.fillText(i === room - 1 && lines.length > room ? l + ' …' : l, W - M, y); y += 44; });
  }
  // التذييل
  x.fillStyle = C.gold; x.fillRect(0, H - 70, W, 70);
  const d = new Date();
  txt('مسار الرواد · المسار المكثف · متابعة الإنجاز والحضور', W - M, H - 26, 24, 400, '#1F2A66');
  num(`${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`, M, H - 26, 24, 400, '#1F2A66');
  c.toBlob(blob => { if (blob) showReport(blob, `تقرير-${String(s.name).replace(/\s+/g, '-')}-الأسبوع-${w}.png`); else toast('تعذّر إنشاء الصورة'); }, 'image/png');
}
function showReport(blob, name) {
  const url = URL.createObjectURL(blob);
  let m = $('modal'); if (m) m.remove();
  m = document.createElement('div'); m.id = 'modal';
  m.innerHTML = `<div class="mbar"><a class="btn pri" id="dl">تحميل الصورة</a><button class="btn" type="button" id="pr">طباعة</button><button class="btn" type="button" id="mc">إغلاق</button></div><img alt="تقرير الطالب">`;
  m.querySelector('img').src = url;
  const dl = m.querySelector('#dl'); dl.href = url; dl.download = name;
  m.querySelector('#pr').addEventListener('click', () => window.print());
  m.querySelector('#mc').addEventListener('click', () => { m.remove(); URL.revokeObjectURL(url); document.body.classList.remove('printing'); });
  document.body.appendChild(m); document.body.classList.add('printing');
}

// ——— حركة الدخول ———
let introDone = false;
function intro() {
  if (introDone) return; introDone = true;
  try { if (matchMedia('(prefers-reduced-motion: reduce)').matches) return; } catch (e) {}
  const el = $('intro'), lg = [...document.querySelectorAll('header .logo')].find(i => i.offsetParent !== null);
  if (!el || !lg) return;
  scrollTo(0, 0);
  const pop = el.querySelector('.ipop'), r = lg.getBoundingClientRect();
  const h = Math.round(Math.min(320, innerWidth * 0.5, innerHeight * 0.4));
  pop.style.setProperty('--h', h + 'px');
  pop.style.setProperty('--dx', Math.round(r.left + r.width / 2 - innerWidth / 2) + 'px');
  pop.style.setProperty('--dy', Math.round(r.top + r.height / 2 - innerHeight / 2) + 'px');
  pop.style.setProperty('--sc', (r.height / h).toFixed(3));
  el.classList.remove('hidden');
  setTimeout(() => lg.classList.add('land'), 3950);
  setTimeout(() => { el.classList.add('hidden'); }, 4200);
  setTimeout(() => lg.classList.remove('land'), 4700);
}

load();
}
