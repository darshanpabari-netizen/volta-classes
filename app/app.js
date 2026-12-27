/* Volta Classes app.
   Runs in two modes:
   - live: Firebase sign-in and Firestore (when config.js has Firebase settings)
   - demo: made-up sample data kept in this browser (no settings, or ?demo in the address)
*/
const CFG = window.VOLTA_CONFIG || {};
const FIRE = !!(CFG.firebase && CFG.firebase.apiKey) && !/[?&]demo\b/.test(location.search);
const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
// The tutor is recognised by the security rules (a tutor-only record opens), so no email is kept in this public code.

/* ================= utilities ================= */
const DAY = 864e5;
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const pd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const at = (ds, hm) => { const d = pd(ds); const [h, m] = hm.split(':').map(Number); d.setHours(h, m, 0, 0); return d; };
const t0 = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const addD = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const fT = hm => { let [h, m] = hm.split(':').map(Number); const ap = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12; return `${h}:${pad(m)} ${ap}`; };
const fD = (s, o) => pd(s).toLocaleDateString('en-IN', o || { weekday: 'short', day: 'numeric', month: 'short' });
const rs = n => '₹' + Math.round(n || 0).toLocaleString('en-IN');
const SYM = { INR: '₹', USD: '$' };
const money = (n, cur) => cur === 'USD' ? '$' + (Math.round((n || 0) * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: (n || 0) % 1 ? 2 : 0, maximumFractionDigits: 2 }) : rs(n);
// fee types: session (fixed per class attended), hourly (per hour, pro-rated by length), term (yearly in instalments)
const perUse = b => b && b.fee && (b.fee.type === 'session' || b.fee.type === 'hourly');
const sessAmount = (b, s) => !b || !b.fee ? 0 : b.fee.type === 'hourly' ? Math.round(b.fee.rate * s.mins / 60 * 100) / 100 : b.fee.type === 'session' ? b.fee.rate : 0;
const feeText = (b, plan) => { const f = (b && b.fee) || {}, c = f.cur;
  return f.type === 'hourly' ? `${money(f.rate, c)} per hour, by class length` : f.type === 'session' ? `${money(f.rate, c)} per class attended` : `${money(f.annual, c)} a year${plan ? ' in ' + plan + ' instalments' : ', instalments'}`; };
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const initials = n => String(n || '?').replace(/^(Mrs?\.|Ms\.|Dr\.)\s*/, '').split(/\s+/).filter(Boolean).map(w => w[0]).slice(0, 2).join('').toUpperCase();
const first = n => String(n || '').split(' ')[0];
const shortName = n => { const p = String(n || '').split(' ').filter(Boolean); return p.length > 1 ? `${p[0]} ${p[p.length - 1][0]}.` : (p[0] || ''); };
const DOWS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const COLORS = ['#6c4cf5', '#0d9488', '#e2774b', '#d6457a', '#2f7fd6', '#a16207'];
const hhmm = t => t.replace(':', '');
// weekly slots in force on a date (a schedule change can start from a later date)
const slotsFor = (b, ds) => (b.slotsFrom && ds < b.slotsFrom ? (b.prevSlots || []) : (b.slots || []));
const DURS = [30, 40, 45, 60, 75, 90, 120];
const durList = '<datalist id="durs">' + DURS.map(m => `<option value="${m}">`).join('') + '</datalist>';
const durInput = (id, v, label) => `<input type="number" id="${id}" value="${v}" min="10" max="300" step="5" list="durs" inputmode="numeric" aria-label="${label || 'Length in minutes'}">`;
const okMins = m => m >= 10 && m <= 300;
const fMins = m => m % 60 === 0 ? (m / 60) + ' hr' : m > 60 ? `${Math.floor(m / 60)} hr ${m % 60} min` : m + ' min';
function mul(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function quarter(d) {
  const m = d.getMonth(), y = d.getFullYear();
  const sm = m >= 9 ? 9 : m >= 6 ? 6 : m >= 3 ? 3 : 0;
  const s = new Date(y, sm, 1), e = new Date(y, sm + 3, 0);
  const nm = { 3: 'Apr–Jun', 6: 'Jul–Sep', 9: 'Oct–Dec', 0: 'Jan–Mar' }[sm];
  return { s, e, label: `${nm} ${y}` };
}
const ayStart = d => d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
const greet = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };
const lget = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
const lset = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const randCode = () => { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; const a = new Uint32Array(8); crypto.getRandomValues(a); return [...a].map(x => A[x % A.length]).join(''); };

const IC = {
  pin: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  cal: '<rect x="3" y="4" width="18" height="18" rx="3"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  chart: '<path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 5-6"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
  card: '<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M2 10h20"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  task: '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  chev: '<path d="m9 18 6-6-6-6"/>',
  back: '<path d="m15 18-6-6 6-6"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  file: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/>',
  send: '<path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/>',
  alert: '<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>',
  sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  star: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
  receipt: '<path d="M5 2h14v20l-3-2-2 2-2-2-2 2-2-2-3 2z"/><path d="M9 7h6M9 11h6M9 15h4"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  repeat: '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.7 12.3 9.8-9.8M17 6l3 3M14 9l2 2"/>',
  phone: '<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>'
};
const ic = (n, st) => `<svg class="i" viewBox="0 0 24 24"${st ? ` style="${st}"` : ''} aria-hidden="true">${IC[n]}</svg>`;
let LG = 0;
const logo = w => { const k = 'lg' + (LG++); return `<svg width="${w}" height="${w}" viewBox="0 0 120 120" aria-label="Volta Classes logo" style="flex-shrink:0"><defs><linearGradient id="${k}a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7C6CFF"/><stop offset="1" stop-color="#3B2FB5"/></linearGradient><radialGradient id="${k}b" cx="0.25" cy="0.15" r="0.8"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><rect width="120" height="120" rx="34" fill="url(#${k}a)"/><rect width="120" height="120" rx="34" fill="url(#${k}b)"/><path d="M19 27 H40 L64 88 L60 104 Z" fill="#fff" fill-opacity=".72"/><path d="M77 18 H100 L83 51 H96 L60 104 L71 63 H58 Z" fill="#fff"/></svg>`; };

/* ================= state ================= */
const DEFAULT_SETTINGS = () => ({ classMins: 60, testHour: 19, absentAlerts: true, receiptName: 'Volta Classes', receiptPhone: '', feeStart: ymd(quarter(t0()).s), feesOn: false, tutorMins: 30, digestHour: 7 });
// class locations: a batch has a usual place; a single class can override it
const safeUrl = u => /^https:\/\//i.test(u || '') ? u : '';
const locOf = s => (s && s.loc && s.loc.name) ? s.loc : ((s && B(s.b) && B(s.b).loc && B(s.b).loc.name) ? B(s.b).loc : null);
const locHtml = (l, big) => !l ? '' : safeUrl(l.url) ? `<a href="${esc(safeUrl(l.url))}" target="_blank" rel="noopener" data-stop="1" style="color:inherit;text-decoration:underline;text-underline-offset:3px">${ic('pin', 'width:14px;height:14px;vertical-align:-2px')} ${esc(l.name)}</a>` : `<span>${ic('pin', 'width:14px;height:14px;vertical-align:-2px')} ${esc(l.name)}</span>`;
const knownPlaces = () => { const m = new Map(); for (const b of D.batches) if (b.loc && b.loc.name) m.set(b.loc.name, b.loc); for (const x of D.sessions) if (x.loc && x.loc.name) m.set(x.loc.name, x.loc); return [...m.values()]; };
// per-student test feedback: { lost, focus, silly, good } (all optional)
const FBF = [['good', 'What went well'], ['lost', 'Where marks were lost'], ['silly', 'Silly errors'], ['focus', 'Areas to focus on']];
const fbOf = (tid, sid) => { const f = ((D.fb || {})[tid] || {})[sid]; return f && FBF.some(([k]) => f[k]) ? f : null; };
const FEES = () => !!(D && D.settings && D.settings.feesOn);
function emptyD() {
  return { v: 2, n: 1000, rc: 0, batches: [], students: [], sessions: [], att: {}, attx: {}, tests: [], scores: {}, smeta: {}, fb: {}, bills: [], pays: [], notes: [], hw: [], board: {}, notifs: [], settings: DEFAULT_SETTINGS(), sent: {}, _: {} };
}
let D = emptyD();
let U = null;            // signed-in person: {role, uid, email, name, child, kids, sid}
let READY = false;       // live mode: first data has arrived
const ui = { view: 'home', week: 0, day: null, batch: null, ttab: 'upcoming' };

/* ================= demo data ================= */
const DKEY = 'volta-demo-v2';
function seed() {
  const R = mul(11), T = t0(), now = new Date(), q = quarter(T);
  const X = emptyD();
  X.settings.feeStart = ymd(new Date(ayStart(T), 3, 1)); X.settings.feesOn = true;
  X.batches = [
    { id: 'b1', name: 'ICSE 10 Maths', color: '#6c4cf5', slots: [{ dow: 2, start: '17:00', mins: 60 }, { dow: 4, start: '17:00', mins: 60 }, { dow: 6, start: '17:00', mins: 60 }], fee: { type: 'session', rate: 200 } },
    { id: 'b2', name: 'ISC 11 Applied Maths', color: '#0d9488', slots: [{ dow: 1, start: '18:30', mins: 60 }, { dow: 3, start: '18:30', mins: 60 }], fee: { type: 'term', annual: 18000 } },
    { id: 'b3', name: 'JEE Physics', color: '#e2774b', slots: [{ dow: 0, start: '10:00', mins: 120 }, { dow: 5, start: '19:00', mins: 90 }], fee: { type: 'session', rate: 350 } }
  ];
  const S = [
    ['s1', 'Aarav Shah', 'b1', 'Mrs. Shah', .93, .62, true], ['s2', 'Riya Mehta', 'b1', 'Mr. Mehta', .96, .86, true], ['s3', 'Kabir Patel', 'b1', 'Mrs. Patel', .9, .74, true],
    ['s4', 'Ishita Desai', 'b1', 'Mr. Desai', .68, .7, true], ['s5', 'Neel Joshi', 'b1', 'Mrs. Joshi', .88, .66, false], ['s6', 'Tara Iyer', 'b1', 'Mr. Iyer', .92, .78, true],
    ['s7', 'Dev Rao', 'b2', 'Mrs. Rao', .9, .72, true], ['s8', 'Ananya Bhatt', 'b2', 'Mr. Bhatt', .95, .84, true], ['s9', 'Meher Kapoor', 'b2', 'Mrs. Kapoor', .87, .69, true],
    ['s10', 'Vihaan Nair', 'b3', 'Mr. Nair', .91, .71, true], ['s11', 'Sara Khan', 'b3', 'Mrs. Khan', .94, .8, false]
  ];
  const plans = { s7: 3, s8: 2, s9: 4 }, ab = {}, ar = {};
  X.students = S.map(([id, name, b, pn, att, abil, opt]) => { ab[id] = abil; ar[id] = att;
    return { id, name, b, parentName: pn, parentEmails: [pn.replace(/\W/g, '').toLowerCase() + '@gmail.com'], studentUids: [id === 's1' || id === 's5' ? 'u-' + id : ''].filter(Boolean), optIn: opt, plan: plans[id] || null, consent: id === 's1' ? null : { by: 'demo', at: Date.now() - 120 * DAY }, stats: null }; });
  for (const b of X.batches) { b.memberEmails = X.students.filter(s => s.b === b.id).flatMap(s => s.parentEmails); b.memberUids = X.students.filter(s => s.b === b.id).flatMap(s => s.studentUids); }
  const from = new Date(Math.min(q.s.getTime(), addD(T, -70).getTime()));
  for (let d = new Date(from); d <= addD(T, 42); d = addD(d, 1)) for (const b of X.batches) for (const sl of b.slots) if (sl.dow === d.getDay())
    X.sessions.push({ id: `${b.id}_${ymd(d)}_${hhmm(sl.start)}`, b: b.id, date: ymd(d), start: sl.start, mins: sl.mins, status: 'scheduled', rate: b.fee.rate || 0 });
  const cancelled = X.sessions.filter(s => s.b === 'b1' && pd(s.date) < addD(T, -6)).slice(-2)[0];
  for (const s of X.sessions) {
    if (s === cancelled) { s.status = 'cancelled'; continue; }
    if (at(s.date, s.start).getTime() + s.mins * 6e4 < now.getTime()) {
      s.status = 'held'; X.att[s.id] = {};
      for (const st of X.students.filter(x => x.b === s.b)) X.att[s.id][st.id] = R() < ar[st.id];
    }
  }
  const TT = { b1: ['Commercial Mathematics', 'Linear Inequations', 'Matrices', 'Quadratic Equations', 'Ratio and Proportion'], b2: ['Sets', 'Relations and Functions', 'Logarithms', 'Sequences and Series'], b3: ['Kinematics', 'Laws of Motion', 'Work and Energy', 'Rotational Motion'] };
  const UP = { b1: ['Trigonometry', 6], b2: ['Limits', 9], b3: ['Gravitation', 4] }, MAX = { b1: 30, b2: 40, b3: 50 }, aarav = [19, 21, 20, 23, 26];
  const onClass = (d, b, dir) => { for (let i = 0; i < 7; i++) { const x = addD(d, dir * i); const sl = b.slots.find(z => z.dow === x.getDay()); if (sl) return [x, sl.start]; } return [d, b.slots[0].start]; };
  let n = 0;
  for (const b of X.batches) {
    TT[b.id].forEach((title, i, arr) => {
      const [dd, stt] = onClass(addD(T, -7 - (arr.length - 1 - i) * 14), b, -1);
      const id = 't' + (++n);
      X.tests.push({ id, b: b.id, title, date: ymd(dd), start: stt, mins: 60, max: MAX[b.id], published: true });
      X.scores[id] = {};
      for (const st of X.students.filter(x => x.b === b.id)) {
        let p = ab[st.id] + (R() - .5) * .16 + i * .015;
        if (st.id === 's3') p = [.78, .82, .8, .72, .64][i];
        X.scores[id][st.id] = st.id === 's1' ? aarav[i] : Math.round(Math.max(.3, Math.min(.98, p)) * MAX[b.id]);
      }
    });
    const [ux, us] = onClass(addD(T, UP[b.id][1]), b, 1);
    X.tests.push({ id: 't' + (++n), b: b.id, title: UP[b.id][0], date: ymd(ux), start: us, mins: 60, max: MAX[b.id], published: false });
  }
  const pq1 = quarter(addD(q.s, -1)), pq2 = quarter(addD(pq1.s, -1));
  let rc = 40;
  for (const st of X.students) {
    const b = X.batches.find(x => x.id === st.b);
    if (perUse(b)) {
      for (const pq of [pq2, pq1]) {
        if (pq.s < pd(X.settings.feeStart)) continue;
        const cnt = 20 + Math.floor(R() * 5);
        X.bills.push({ id: 'bl' + (++n), sid: st.id, label: pq.label, due: ymd(pq.e), amount: cnt * b.fee.rate, sessions: cnt });
        if (!(st.id === 's5' && pq === pq1)) X.pays.push({ id: 'py' + (++n), sid: st.id, amount: cnt * b.fee.rate, date: ymd(addD(pq.e, 3 + Math.floor(R() * 8))), mode: R() < .7 ? 'UPI' : 'Cash', no: 'VC-' + (++rc) });
      }
    } else {
      for (const inst of instalments(st, b, X.settings)) if (pd(inst.due) < T && !(st.id === 's9' && pd(inst.due) > addD(T, -75)))
        X.pays.push({ id: 'py' + (++n), sid: st.id, amount: inst.amount, date: ymd(addD(pd(inst.due), 2)), mode: 'UPI', no: 'VC-' + (++rc) });
    }
  }
  X.rc = rc;
  const NB = { b1: ['Quadratic Equations notes', 'Ratio and Proportion notes', 'Matrices worked examples'], b2: ['Relations and Functions notes', 'Logarithms practice set'], b3: ['Rotational Motion notes', 'Work and Energy problem set'] };
  for (const b of X.batches) {
    NB[b.id].forEach((t, i) => X.notes.push({ id: 'n' + (++n), b: b.id, title: t, kind: 'notes', date: ymd(addD(T, -3 - i * 9)), url: 'https://drive.google.com/' }));
    const past = X.tests.filter(x => x.b === b.id && x.published).slice(-1)[0], up = X.tests.find(x => x.b === b.id && !x.published);
    X.notes.push({ id: 'n' + (++n), b: b.id, title: `${past.title} test paper`, kind: 'paper', test: past.id, date: past.date, url: 'https://drive.google.com/' });
    X.notes.push({ id: 'n' + (++n), b: b.id, title: `${past.title} answer key`, kind: 'key', test: past.id, date: past.date, url: 'https://drive.google.com/', unlockAt: at(past.date, past.start).getTime() + 36e5 });
    X.notes.push({ id: 'n' + (++n), b: b.id, title: `${up.title} answer key`, kind: 'key', test: up.id, date: up.date, url: 'https://drive.google.com/', unlockAt: at(up.date, up.start).getTime() + 36e5 });
  }
  const HW = { b1: [['Exercise 5(B), Q1 to Q12', 2], ['Revise identities for the trigonometry test', 5], ['Exercise 4(C), all questions', -2]], b2: [['Domain and range worksheet', 3], ['Log tables practice', -3]], b3: [['HC Verma ch. 9, Q1 to Q15', 4]] };
  for (const b of X.batches) HW[b.id].forEach(([t, dd]) => X.hw.push({ id: 'h' + (++n), b: b.id, title: t, due: ymd(addD(T, dd)), done: X.students.filter(s => s.b === b.id && (dd < 0 || R() < .35)).map(s => s.id) }));
  X.n = n + 100;
  const push = (to, title, body, mins) => X.notifs.push({ id: 'nf' + (++X.n), to, title, body, time: now.getTime() - mins * 6e4, kind: 'info' });
  push(['b:b1'], 'Marks published', `${X.tests.filter(x => x.b === 'b1' && x.published).slice(-1)[0].title}: your marks are in.`, 60 * 24 * 6);
  push(['b:b1', 'tutor'], 'Class cancelled', `${fD(cancelled.date)} class is cancelled. A make-up class will follow.`, 60 * 24 * 9);
  push(['p:s5', 'tutor'], 'Fee reminder', `${pq1.label} fees for Neel are pending.`, 60 * 24 * 3);
  return X;
}
function loadDemo() { const o = lget(DKEY, null); return o && o.v === 2 ? o : seed(); }
function saveDemo() { if (!FIRE) lset(DKEY, D); }

/* ================= queries ================= */
const B = id => D.batches.find(b => b.id === id);
const STU = id => D.students.find(s => s.id === id);
const stuOf = b => D.students.filter(s => s.b === b);
const kid = () => STU(U.child);
const meStu = () => STU(U.sid);
const famStu = () => U.role === 'parent' ? kid() : meStu();
const sessStart = s => at(s.date, s.start);
const sessEnd = s => new Date(sessStart(s).getTime() + s.mins * 6e4);
const endHM = s => { const e = sessEnd(s); return `${pad(e.getHours())}:${pad(e.getMinutes())}`; };
const bname = id => (B(id) || { name: 'Batch' }).name;
const bcolor = id => (B(id) || { color: '#6c4cf5' }).color;
const curOf = sid => { const st = STU(sid), b = st && B(st.b); return (b && b.fee && b.fee.cur) || 'INR'; };
const mny = (sid, n) => money(n, curOf(sid));
function sumByCur(pairs) { const t = {}; for (const [sid, n] of pairs) { const c = curOf(sid); t[c] = (t[c] || 0) + n; } return t; }
const showSums = t => Object.keys(t).length ? Object.entries(t).sort((x, y) => x[0] === 'INR' ? -1 : 1).map(([c, n]) => money(n, c)).join(' + ') : rs(0);
function nextSession(b) { const now = Date.now(); return D.sessions.filter(s => s.b === b && s.status !== 'cancelled' && sessEnd(s).getTime() > now).sort((a, c) => sessStart(a) - sessStart(c))[0]; }
function attRecords(sid) {
  const st = STU(sid), b = st && B(st.b); let out;
  if (FIRE) out = (D.attx[sid] || []).slice();
  else { out = []; for (const s of D.sessions) if (st && s.b === st.b && D.att[s.id] && sid in D.att[s.id]) out.push({ id: s.id, date: s.date, p: D.att[s.id][sid], rate: sessAmount(b, s) }); }
  // auto-counted batches: a booked class that has ended counts as taken, until the scheduler records it
  if (b && b.fee && b.fee.auto) { const have = new Set(out.map(r => r.id)), now = new Date();
    for (const s of D.sessions) if (s.b === st.b && s.status !== 'cancelled' && !have.has(s.id) && sessEnd(s) <= now) out.push({ id: s.id, date: s.date, p: true, rate: sessAmount(b, s), auto: true }); }
  return out;
}
function attStats(sid, since) {
  let held = 0, pres = 0;
  for (const r of attRecords(sid)) if (!since || pd(r.date) >= since) { held++; if (r.p) pres++; }
  return { held, pres, pct: held ? Math.round(pres / held * 100) : 0 };
}
const pubTests = b => D.tests.filter(t => t.b === b && t.published).sort((a, c) => pd(a.date) - pd(c.date));
const mark = (t, sid) => (D.scores[t.id] || {})[sid];
const pct = (t, sid) => { const m = mark(t, sid); return m == null ? null : Math.round(m / t.max * 100); };
function rankIn(t, sid) {
  const meta = (D.smeta[t.id] || {})[sid]; if (meta) return meta;
  const arr = Object.entries(D.scores[t.id] || {}).sort((a, c) => c[1] - a[1]);
  return { rank: arr.findIndex(e => e[0] === sid) + 1, of: arr.length };
}
function batchAvg(t) {
  if (t.avg != null && (FIRE && U && U.role !== 'tutor')) return t.avg;
  const v = Object.values(D.scores[t.id] || {}); return v.length ? Math.round(v.reduce((a, c) => a + c, 0) / v.length / t.max * 100) : (t.avg || 0);
}
function calcAvg(sid) { const st = STU(sid); if (!st) return 0; const ps = pubTests(st.b).map(t => pct(t, sid)).filter(x => x != null); return ps.length ? Math.round(ps.reduce((a, c) => a + c, 0) / ps.length) : 0; }
const avgPct = sid => { const st = STU(sid); return FIRE && U.role !== 'tutor' && st && st.stats ? st.stats.avg : calcAvg(sid); };
function overallRank(sid) {
  const st = STU(sid);
  if (FIRE && U.role !== 'tutor') return st && st.stats ? { rank: st.stats.rank, of: st.stats.of } : { rank: 0, of: 0 };
  const arr = stuOf(st.b).map(s => [s.id, calcAvg(s.id)]).sort((a, c) => c[1] - a[1]);
  return { rank: arr.findIndex(e => e[0] === sid) + 1, of: arr.length };
}
function leaderboard(b) {
  if (FIRE && U.role !== 'tutor') return (D.board[b] || []).slice().sort((a, c) => c.avg - a.avg);
  return stuOf(b).filter(s => s.optIn).map(s => ({ sid: s.id, name: shortName(s.name), avg: calcAvg(s.id) })).sort((a, c) => c.avg - a.avg);
}
function instalments(st, b, settings) {
  const set = settings || D.settings, ay = ayStart(t0()), k = st.plan || 3, amt = (b.fee.annual || 0) / k;
  const M = { 2: [[0, 15], [6, 15]], 3: [[0, 15], [4, 15], [8, 15]], 4: [[0, 15], [3, 15], [6, 15], [9, 15]] }[k] || [[0, 15], [4, 15], [8, 15]];
  return M.map(([mo, d], i) => ({ n: i + 1, of: k, label: `Instalment ${i + 1} of ${k}`, due: ymd(new Date(ay, 3 + mo, d)), amount: amt }))
    .filter(x => !set.feeStart || pd(x.due) >= addD(pd(set.feeStart), -45));
}
function bills(sid) {
  const st = STU(sid); if (!st) return [];
  const b = B(st.b) || { fee: { type: 'session', rate: 0 } }, T = t0(), fs = pd(D.settings.feeStart || '2000-01-01'), money2 = x => Math.round(x * 100) / 100;
  let list = D.bills.filter(x => x.sid === sid).map(x => ({ ...x, key: x.id, opening: true }));
  if (perUse(b)) {
    const byQ = {};
    for (const r of attRecords(sid)) { if (!r.p || pd(r.date) < fs) continue; const q = quarter(pd(r.date)); const k = q.label; (byQ[k] = byQ[k] || { q, n: 0, amt: 0 }); byQ[k].n++; byQ[k].amt = money2(byQ[k].amt + (r.rate || 0)); }
    const cq = quarter(T); if (!byQ[cq.label]) byQ[cq.label] = { q: cq, n: 0, amt: 0 };
    for (const k in byQ) { const x = byQ[k]; const running = x.q.label === cq.label; if (!running && !x.n) continue;
      if (!running && list.some(o => o.label === x.q.label)) continue;
      list.push({ key: 'q' + k, label: x.q.label, due: ymd(x.q.e), amount: x.amt, sessions: x.n, running }); }
  } else list = list.concat(instalments(st, b).map(x => ({ ...x, key: 'i' + x.n })));
  list.sort((a, c) => pd(a.due) - pd(c.due));
  let pool = D.pays.filter(p => p.sid === sid).reduce((a, c) => a + c.amount, 0);
  for (const x of list) { const take = Math.min(pool, x.amount); x.paid = take; pool -= take; x.left = x.amount - take;
    const dd = (pd(x.due) - T) / DAY; x.state = x.left <= 0.009 ? 'paid' : dd < 0 ? 'overdue' : dd <= 31 ? 'due' : 'later'; }
  return list;
}
function feeSummary(sid) {
  const L = bills(sid);
  return { L, overdue: L.filter(x => x.state === 'overdue').reduce((a, c) => a + c.left, 0), due: L.filter(x => x.state === 'due').reduce((a, c) => a + c.left, 0), next: L.find(x => x.left > 0.009) };
}
const fpill = st => ({ paid: '<span class="pill p-up">Paid</span>', overdue: '<span class="pill p-co">Overdue</span>', due: '<span class="pill p-am">Due</span>', later: '<span class="pill p-mu">Upcoming</span>' }[st]);
const makeupsOwed = b => (B(b) && !(B(b).slots || []).length) ? 0 : Math.max(0, D.sessions.filter(s => s.b === b && s.status === 'cancelled').length - D.sessions.filter(s => s.b === b && s.extra).length);
function watchList() {
  const out = [], q = quarter(t0());
  for (const st of D.students) {
    const p = pubTests(st.b).map(t => pct(t, st.id)).filter(x => x != null);
    if (p.length >= 3 && p[p.length - 1] < p[p.length - 2] && p[p.length - 2] < p[p.length - 3]) out.push([st, 'Marks down two tests running']);
    const a = attStats(st.id, q.s); if (a.held >= 5 && a.pct < 75) out.push([st, `Attendance ${a.pct}% this quarter`]);
  }
  return out;
}
const hwDone = h => Array.isArray(h.done) ? h.done : Object.keys(h.done || {}).filter(k => h.done[k]);
const noteLocked = n => n.kind === 'key' && n.unlockAt && Date.now() < n.unlockAt;

/* ================= notifications ================= */
// recipients: 'tutor', 'b:<batch>' (students and parents of a batch), 's:<student>' (that student), 'p:<student>' (that student's parents)
function forMe(nf) {
  if (FIRE) return true;
  if (!U || !nf.to) return false;
  if (U.role === 'tutor') return nf.to.includes('tutor');
  const st = famStu(); if (!st) return false;
  return nf.to.includes('b:' + st.b) || nf.to.includes((U.role === 'parent' ? 'p:' : 's:') + st.id);
}
const myNotifs = () => D.notifs.filter(forMe).sort((a, c) => c.time - a.time);
async function notify(to, title, body, kind) {
  kind = kind || 'info';
  if (FIRE) {
    const now = Date.now(), wb = F.writeBatch(db), data = { title, body, kind, time: now };
    for (const t of to) {
      if (t === 'tutor') wb.set(F.doc(F.collection(db, 'tutorFeed')), data);
      else if (t.startsWith('b:')) wb.set(F.doc(F.collection(db, 'batches', t.slice(2), 'feed')), data);
      else if (t.startsWith('s:')) wb.set(F.doc(F.collection(db, 'students', t.slice(2), 'sfeed')), data);
      else if (t.startsWith('p:')) wb.set(F.doc(F.collection(db, 'students', t.slice(2), 'pfeed')), data);
    }
    const push = to.filter(t => t !== 'tutor');
    if (push.length) wb.set(F.doc(F.collection(db, 'outbox')), { targets: push, title, body, kind, time: now, sent: false });
    await wb.commit();
    if (to.includes('tutor')) toast(title + ': ' + body);
  } else {
    const nf = { id: 'nf' + (++D.n), to, title, body, time: Date.now(), kind };
    D.notifs.push(nf); saveDemo();
    if (forMe(nf)) toast(title + ': ' + body);
  }
}
function demoScheduler() {
  if (FIRE || !U) return;
  const now = Date.now(); let changed = false;
  for (const s of D.sessions) {
    if (s.status === 'cancelled') continue;
    const dt = (sessStart(s).getTime() - now) / 6e4, k = 'c:' + s.id;
    if (dt > 0 && dt <= D.settings.classMins && !D.sent[k]) { D.sent[k] = 1; changed = true;
      notify(['b:' + s.b, 'tutor'], 'Class reminder', `${bname(s.b)} at ${fT(s.start)} today (in ${Math.round(dt)} min).${locOf(s) ? ' Location: ' + locOf(s).name + '.' : ''}`, 'class'); }
  }
  for (const t of D.tests) {
    if (t.published) continue;
    const st = at(t.date, t.start).getTime(), rem = at(ymd(addD(pd(t.date), -1)), pad(D.settings.testHour) + ':00').getTime(), k = 't:' + t.id;
    if (now >= rem && now < st && !D.sent[k]) { D.sent[k] = 1; changed = true;
      notify(['b:' + t.b, 'tutor'], 'Test tomorrow', `${t.title} test, ${fD(t.date)} at ${fT(t.start)}. ${t.max} marks.`, 'test'); }
  }
  if (changed) { saveDemo(); render(); }
}

/* ================= Firebase (live mode) ================= */
let F = null, fbApp = null, auth = null, db = null, LOADED_AT = Date.now();
const subs = {};
function listen(key, ref, fn) { if (subs[key]) return; subs[key] = F.onSnapshot(ref, fn, e => { console.warn('listen', key, e.code || e.message); if (e.code === 'permission-denied') delete subs[key]; }); }
function unlistenAll() { for (const k in subs) { try { subs[k](); } catch (e) {} delete subs[k]; } }
function unlistenPrefix(p) { for (const k in subs) if (k.startsWith(p)) { try { subs[k](); } catch (e) {} delete subs[k]; } }
let rT = 0;
function schedRender() { if (rT) return; rT = requestAnimationFrame(() => { rT = 0; render(); }); }
function slice(name, key, arr) { (D._[name] = D._[name] || {})[key] = arr; D[name] = Object.values(D._[name]).flat(); }
const docsOf = snap => snap.docs.map(d => ({ id: d.id, ...d.data() }));

async function fireInit() {
  const [A, Au, Fs] = await Promise.all([import(SDK + 'firebase-app.js'), import(SDK + 'firebase-auth.js'), import(SDK + 'firebase-firestore.js')]);
  F = { ...A, ...Au, ...Fs };
  fbApp = F.initializeApp(CFG.firebase);
  auth = F.getAuth(fbApp);
  try { db = F.initializeFirestore(fbApp, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) }); }
  catch (e) { db = F.getFirestore(fbApp); }
  try { await F.getRedirectResult(auth); } catch (e) { authError = e.code === 'auth/unauthorized-domain' ? 'This web address is not allowed to sign in yet.' : (e.message || String(e)); }
  F.onAuthStateChanged(auth, onUser);
}
let authError = '';
async function signInGoogle() {
  const p = new F.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' });
  const sameSite = CFG.firebase.authDomain && location.hostname === CFG.firebase.authDomain;
  try { if (sameSite) await F.signInWithRedirect(auth, p); else await F.signInWithPopup(auth, p); }
  catch (e) { authError = e.message || String(e); render(); }
}
async function onUser(user) {
  unlistenAll(); D = emptyD(); READY = false; LOADED_AT = Date.now(); ui.view = 'home'; ui.batch = null;
  if (!user) { U = null; render(); return; }
  const em = (user.email || '').toLowerCase();
  U = { uid: user.uid, email: em, name: user.displayName || em, role: null };
  render();
  setTimeout(() => { if (!READY) { READY = true; schedRender(); } }, 7000);
  try {
    let tutor = false;
    if (user.emailVerified) {
      try { await F.getDoc(F.doc(db, 'counters', 'tutor')); tutor = true; lset('volta-tutor', user.uid); }
      catch (e) { tutor = e.code !== 'permission-denied' && lget('volta-tutor', '') === user.uid; }
    }
    if (tutor) { U.role = 'tutor'; subTutor(); }
    else {
      const ps = await F.getDocs(F.query(F.collection(db, 'students'), F.where('parentEmails', 'array-contains', em)));
      if (!ps.empty) { U.role = 'parent'; U.kids = ps.docs.map(d => d.id); U.child = U.kids.includes(lget('volta-child', '')) ? lget('volta-child', '') : U.kids[0]; subFamily(); }
      else {
        const ss = await F.getDocs(F.query(F.collection(db, 'students'), F.where('studentUids', 'array-contains', user.uid)));
        if (!ss.empty) { U.role = 'student'; U.sid = ss.docs[0].id; subFamily(); }
        else { U.role = 'none'; READY = true; }
      }
    }
  } catch (e) { console.warn(e); U.role = 'none'; U.err = e.code || e.message; READY = true; }
  render();
  refreshPushToken();
}
function settingsListener() { listen('settings', F.doc(db, 'settings', 'app'), d => { D.settings = { ...DEFAULT_SETTINGS(), ...(d.exists() ? d.data() : {}) }; schedRender(); }); }
function feedListener(key, ref, kind) {
  listen(key, F.query(ref, F.orderBy('time', 'desc'), F.limit(60)), snap => {
    slice('notifs', key, docsOf(snap).map(x => ({ ...x, id: key + x.id })));
    for (const ch of snap.docChanges()) if (ch.type === 'added' && !ch.doc.metadata.hasPendingWrites) { const x = ch.doc.data(); if (x.time > LOADED_AT) toast(x.title + ': ' + x.body); }
    schedRender();
  });
}
function batchListeners(bid, tutor) {
  const since = ymd(addD(t0(), -120));
  listen('b:' + bid, F.doc(db, 'batches', bid), d => { if (d.exists()) slice('batches', bid, [{ id: d.id, ...d.data() }]); schedRender(); });
  listen('b:' + bid + ':sessions', F.query(F.collection(db, 'batches', bid, 'sessions'), F.where('date', '>=', since)), snap => {
    slice('sessions', bid, docsOf(snap).map(x => ({ ...x, b: bid })));
    if (tutor && !ensured[bid]) { ensured[bid] = 1; const b = B(bid); if (b) ensureSessions(b); }
    READY = true; schedRender(); });
  listen('b:' + bid + ':tests', F.collection(db, 'batches', bid, 'tests'), snap => { slice('tests', bid, docsOf(snap).map(x => ({ ...x, b: bid }))); schedRender(); });
  listen('b:' + bid + ':notes', F.collection(db, 'batches', bid, 'notes'), snap => { slice('notes', bid, docsOf(snap).map(x => ({ ...x, b: bid }))); schedRender(); });
  listen('b:' + bid + ':hw', F.collection(db, 'batches', bid, 'homework'), snap => { slice('hw', bid, docsOf(snap).map(x => ({ ...x, b: bid }))); schedRender(); });
  listen('b:' + bid + ':board', F.collection(db, 'batches', bid, 'board'), snap => { D.board[bid] = docsOf(snap).map(x => ({ sid: x.id, name: x.name, avg: x.avg })); schedRender(); });
  if (tutor) {
    listen('b:' + bid + ':marks', F.collection(db, 'batches', bid, 'marks'), snap => { D.fb = D.fb || {}; for (const x of docsOf(snap)) { D.scores[x.id] = x.scores || {}; D.fb[x.id] = x.fb || {}; } schedRender(); });
    listen('b:' + bid + ':keys', F.collection(db, 'batches', bid, 'keys'), snap => { (D._keys = D._keys || {}); for (const x of docsOf(snap)) D._keys[x.id] = x.url; schedRender(); });
  } else feedListener('bf:' + bid, F.collection(db, 'batches', bid, 'feed'));
}
const ensured = {};
function studentListeners(sid, role) {
  listen('s:' + sid + ':att', F.collection(db, 'students', sid, 'attendance'), snap => {
    D.attx[sid] = docsOf(snap).map(x => ({ id: x.id, date: x.date, p: !!x.p, rate: x.rate || 0 }));
    for (const r of D.attx[sid]) (D.att[r.id] = D.att[r.id] || {})[sid] = r.p;
    schedRender(); });
  if (role === 'tutor' || role === 'parent') {
    listen('s:' + sid + ':pay', F.collection(db, 'students', sid, 'payments'), snap => { slice('pays', sid, docsOf(snap).map(x => ({ ...x, sid }))); schedRender(); });
    listen('s:' + sid + ':bills', F.collection(db, 'students', sid, 'bills'), snap => { slice('bills', sid, docsOf(snap).map(x => ({ ...x, sid }))); schedRender(); });
  }
  if (role !== 'tutor') {
    listen('s:' + sid + ':scores', F.collection(db, 'students', sid, 'scores'), snap => {
      for (const x of docsOf(snap)) { (D.scores[x.id] = D.scores[x.id] || {})[sid] = x.marks; (D.smeta[x.id] = D.smeta[x.id] || {})[sid] = { rank: x.rank, of: x.of }; D.fb = D.fb || {}; (D.fb[x.id] = D.fb[x.id] || {})[sid] = x.fb || null; }
      schedRender(); });
    if (role === 'parent') feedListener('pf:' + sid, F.collection(db, 'students', sid, 'pfeed'));
    else feedListener('sf:' + sid, F.collection(db, 'students', sid, 'sfeed'));
  }
}
function subTutor() {
  settingsListener();
  listen('batches', F.collection(db, 'batches'), snap => {
    const L = docsOf(snap); D._.batches = {}; for (const b of L) D._.batches[b.id] = [b]; D.batches = L;
    for (const b of L) batchListeners(b.id, true);
    for (const k of Object.keys(D._.sessions || {})) if (!L.some(b => b.id === k)) unlistenPrefix('b:' + k);
    if (!L.length) READY = true;
    schedRender(); });
  listen('students', F.collection(db, 'students'), snap => {
    D.students = docsOf(snap); for (const s of D.students) studentListeners(s.id, 'tutor');
    syncBoards(); schedRender(); });
  feedListener('tf', F.collection(db, 'tutorFeed'));
}
function subFamily() {
  settingsListener();
  const q = U.role === 'parent' ? F.query(F.collection(db, 'students'), F.where('parentEmails', 'array-contains', U.email)) : F.query(F.collection(db, 'students'), F.where('studentUids', 'array-contains', U.uid));
  listen('mykids', q, snap => {
    D.students = docsOf(snap);
    if (U.role === 'parent') { U.kids = D.students.map(s => s.id); if (!U.kids.includes(U.child)) U.child = U.kids[0]; }
    if (!D.students.length) { U.role = 'none'; READY = true; render(); return; }
    for (const s of D.students) { studentListeners(s.id, U.role); batchListeners(s.b, false); }
    schedRender(); });
}
async function ensureSessions(b) {
  if (!FIRE) return;
  const T = t0(), have = new Set(D.sessions.filter(s => s.b === b.id).map(s => s.id)), wb = F.writeBatch(db); let k = 0;
  for (let d = new Date(T); d <= addD(T, 42); d = addD(d, 1)) for (const sl of slotsFor(b, ymd(d))) if (sl.dow === d.getDay()) {
    const id = `${b.id}_${ymd(d)}_${hhmm(sl.start)}`; if (have.has(id)) continue;
    wb.set(F.doc(db, 'batches', b.id, 'sessions', id), { date: ymd(d), start: sl.start, mins: sl.mins, status: 'scheduled', rate: b.fee.rate || 0 }); k++;
  }
  if (k) await wb.commit();
}
let boardBusy = false;
async function syncBoards() {
  if (!FIRE || U.role !== 'tutor' || boardBusy) return;
  boardBusy = true;
  try {
    const wb = F.writeBatch(db); let k = 0;
    for (const s of D.students) {
      const on = (D.board[s.b] || []).some(x => x.sid === s.id);
      if (s.optIn && s.stats && !on) { wb.set(F.doc(db, 'batches', s.b, 'board', s.id), { name: shortName(s.name), avg: s.stats.avg }); k++; }
      if (!s.optIn && on) { wb.delete(F.doc(db, 'batches', s.b, 'board', s.id)); k++; }
    }
    if (k) await wb.commit();
  } catch (e) { console.warn(e); }
  boardBusy = false;
}

/* push notifications */
let msgMod = null;
async function pushSupported() { if (!FIRE || !('serviceWorker' in navigator) || !('Notification' in window)) return false; try { msgMod = msgMod || await import(SDK + 'firebase-messaging.js'); return await msgMod.isSupported(); } catch (e) { return false; } }
async function enablePush() {
  if (!(await pushSupported())) { if (isIOS() && !standalone()) sheetInstall(); else toast('This browser cannot show notifications.'); return; }
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') { toast('Notifications are off. You can turn them on in your phone settings.'); render(); return; }
  await refreshPushToken(true); render();
}
async function refreshPushToken(loud) {
  try {
    if (!U || !U.role || U.role === 'none' || !(await pushSupported()) || Notification.permission !== 'granted' || !CFG.vapidKey) return;
    const reg = await navigator.serviceWorker.ready;
    const m = msgMod.getMessaging(fbApp);
    const token = await msgMod.getToken(m, { vapidKey: CFG.vapidKey, serviceWorkerRegistration: reg });
    if (!token) return;
    await F.setDoc(F.doc(db, 'tokens', U.uid), { tokens: F.arrayUnion(token), email: U.email, role: U.role, at: Date.now() }, { merge: true });
    msgMod.onMessage(m, p => { const n = p.notification || {}; toast((n.title || 'Volta') + ': ' + (n.body || '')); });
    if (loud) toast('Notifications are on');
  } catch (e) { console.warn('push', e); if (loud) toast('Could not turn on notifications: ' + (e.code || e.message)); }
}
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
let installEvt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });

/* ================= shell ================= */
const $ = s => document.querySelector(s);
const app = $('#app');
let toastT;
function toast(msg) { const el = $('#toast'); el.innerHTML = ic('bell') + '<span>' + esc(msg) + '</span>'; el.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 3600); }
function openSheet(html) { const sh = $('#sheet'); sh.innerHTML = '<div class="grab"></div>' + html; $('#sheetbg').classList.add('open'); const f = sh.querySelector('input,select,textarea,button'); if (f) f.focus({ preventScroll: true }); }
function closeSheet() { $('#sheetbg').classList.remove('open'); }
const sheetOpen = () => $('#sheetbg').classList.contains('open');
$('#sheetbg').addEventListener('click', e => { if (e.target.id === 'sheetbg') closeSheet(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });
const NAVS = {
  tutor: [['home', 'Today', 'home'], ['cal', 'Calendar', 'cal'], ['tests', 'Tests', 'chart'], ['fees', 'Fees', 'card'], ['batches', 'Batches', 'users']],
  parent: [['home', 'Home', 'home'], ['sched', 'Schedule', 'cal'], ['marks', 'Marks', 'chart'], ['notes', 'Notes', 'book'], ['fees', 'Fees', 'card']],
  student: [['home', 'Home', 'home'], ['sched', 'Schedule', 'cal'], ['marks', 'Marks', 'chart'], ['notes', 'Notes', 'book'], ['hw', 'Tasks', 'task']]
};
const seenKey = () => 'volta-seen-' + (U.uid || U.role + (U.child || U.sid || ''));
const unread = () => { const seen = lget(seenKey(), 0); return myNotifs().some(n => n.time > seen); };
function topbar(title) {
  return `<div class="top">${logo(36)}<div class="nm">${esc(title || 'Volta Classes')}</div>
  <button class="hbtn" data-act="notifs" aria-label="Notifications">${ic('bell')}${unread() ? '<i class="dot"></i>' : ''}</button>
  <button class="hbtn" data-act="menu" aria-label="Account and settings">${ic('sliders')}</button></div>`;
}
function nav() { return `<nav class="nav">${NAVS[U.role].filter(([v]) => v !== 'fees' || FEES()).map(([v, l, i]) => `<button data-act="go" data-v="${v}" class="${ui.view === v ? 'on' : ''}" ${ui.view === v ? 'aria-current="page"' : ''}>${ic(i)}${l}</button>`).join('')}</nav>`; }
const loadingView = () => `<div class="loading"><div><div class="spin"></div>Loading…</div></div>`;
function render() {
  if (U && ui.view === 'fees' && !FEES()) ui.view = 'home';
  if (!U) { app.innerHTML = FIRE ? signinLive() : signinDemo(); return; }
  if (!U.role) { app.innerHTML = loadingView(); return; }
  if (U.role === 'none') { app.innerHTML = notLinked(); return; }
  if (FIRE && !READY) { app.innerHTML = loadingView(); return; }
  if (U.role === 'parent' && kid() && !kid().consent) { app.innerHTML = consentScreen(); return; }
  if (U.role !== 'tutor' && !famStu()) { app.innerHTML = loadingView(); return; }
  const V = U.role === 'tutor' ? TV : U.role === 'parent' ? PV : SV;
  const y = window.scrollY;
  app.innerHTML = (V[ui.view] || V.home)() + nav();
  drawCharts();
  if (y) window.scrollTo(0, y);
}

/* ================= sign-in screens ================= */
function signinLive() {
  return `<div class="signin">${logo(64)}<h1>Volta<br>Classes</h1><p>Classes, tests, attendance and marks in one place.</p>
  <div style="margin-top:auto;padding-top:30px">
  <button class="gbtn" data-act="google"><svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>Sign in with Google</button>
  ${authError ? `<p style="color:#ffb3bf;font-size:13px;margin-top:12px">${esc(authError)}</p>` : ''}
  <p style="font-size:12.5px;margin-top:16px;text-align:center">Parents: use the Google account your tutor has on file. Students: sign in, then enter the code from your parent.</p></div></div>`;
}
function signinDemo() {
  const A = [['tutor', '', 'Darshan', 'Tutor · all batches'], ['parent', 's1', 'Mrs. Shah', 'Parent of Aarav (first sign-in)'], ['student', 's1', 'Aarav Shah', 'Student · ICSE 10 Maths'], ['parent', 's5', 'Mrs. Joshi', 'Parent of Neel · fee overdue'], ['student', 's5', 'Neel Joshi', 'Student · not on leaderboard'], ['none', '', 'New student', 'Signed in but not linked yet']];
  return `<div class="signin">${logo(64)}<h1>Volta<br>Classes</h1><p>Demo with made-up data.</p>
  <div style="margin-top:auto;padding-top:30px"><p style="font-size:13px;margin-bottom:4px">Pick a demo account. The live app uses Sign in with Google.</p>
  ${A.map(([r, id, n, d]) => `<button class="acct" data-act="demologin" data-r="${r}" data-id="${id}" data-n="${esc(n)}"><span class="av">${initials(n)}</span><span><b>${n}</b><small>${d}</small></span><span style="margin-left:auto">${ic('chev')}</span></button>`).join('')}
  <p style="font-size:12px;margin-top:16px;text-align:center">All names, marks and amounts are made up.</p></div></div>`;
}
function notLinked() {
  return `<div class="hero short">${topbar()}<div class="hi">Signed in as ${esc(U.email || U.name)}</div><div class="who"><b>Almost there</b></div></div>
  <div class="card"><b style="font-size:16px">Student? Enter your join code</b>
  <p class="small" style="margin:6px 0 0">Ask your parent to open Volta Classes and tap <b>Add my child's login</b>. They will see an 8-letter code.</p>
  <label class="field"><span>Join code</span><input id="jc" autocomplete="off" autocapitalize="characters" placeholder="ABCD-EFGH" style="text-transform:uppercase;letter-spacing:.1em"></label>
  <p class="small" id="jcerr" style="color:var(--coral);margin-top:8px"></p>
  <div class="btns"><button class="btn full" data-act="redeem">Link my account</button></div></div>
  <div class="card"><b style="font-size:16px">Parent?</b><p class="small" style="margin:6px 0 0">This Google account${U.email ? ' (' + esc(U.email) + ')' : ''} isn't on your child's record yet. Ask your tutor to add it, then sign in again.</p>
  <div class="btns"><button class="btn sec2" data-act="logout">${ic('logout')}Use another account</button></div></div>
  ${U.err ? `<p class="note">Details: ${esc(U.err)}</p>` : ''}`;
}
function consentScreen() {
  const st = kid(), f = esc(first(st.name));
  return `<div class="hero short">${topbar()}<div class="hi">Welcome${U.name ? ', ' + esc(first(U.name)) : ''}</div><div class="who"><b>Before we start</b></div></div>
  <div class="card"><b style="font-size:16px">${f}'s account needs your consent</b>
  <p class="small" style="margin:6px 0 4px">${f} is under 18, so Volta Classes asks a parent before storing any of their data.</p>
  <label class="chk"><input type="checkbox" id="c1"><span><b>I agree</b> to Volta Classes storing ${f}'s name, batch, attendance${FEES() ? ', marks and fees' : ' and marks'} to run the classes. Required.</span></label>
  <label class="chk"><input type="checkbox" id="c2" ${st.optIn ? 'checked' : ''}><span><b>Show ${f}'s name on the batch leaderboard.</b> Optional. If you leave this off, ${f} is left off the board.</span></label>
  <p class="small" style="margin-top:8px">Only you, ${f} (once you link their login) and the tutor can see this data. You can change the leaderboard choice or ask for deletion any time from settings.</p>
  <div class="btns"><button class="btn full" data-act="consent">Continue</button></div><p class="small" id="cerr" style="color:var(--coral);margin-top:8px"></p></div>`;
}

/* ================= family pieces ================= */
function ringSvg(frac) { return `<svg width="60" height="60" viewBox="0 0 60 60"><circle cx="30" cy="30" r="25" stroke="rgba(255,255,255,.18)" stroke-width="6" fill="none"/><circle cx="30" cy="30" r="25" stroke="#a99bff" stroke-width="6" fill="none" stroke-linecap="round" stroke-dasharray="157" stroke-dashoffset="${(157 * (1 - frac)).toFixed(0)}" transform="rotate(-90 30 30)"/></svg>`; }
function nextCard(st) {
  const s = nextSession(st.b);
  if (!s) return `<div class="glassc"><div><div class="l">Next class</div><div class="v">None scheduled</div></div></div>`;
  const mins = Math.round((sessStart(s) - Date.now()) / 6e4), live = mins <= 0, T = t0();
  const when = s.date === ymd(T) ? 'Today' : s.date === ymd(addD(T, 1)) ? 'Tomorrow' : fD(s.date);
  const ring = live ? `<span>Live<br>now</span>` : mins < 1440 ? `<span class="num">${mins >= 60 ? Math.floor(mins / 60) + 'h<br>' + pad(mins % 60) + 'm' : mins + '<br>min'}</span>` : `<span class="num">${Math.round(mins / 1440)}<br>days</span>`;
  return `<div class="glassc"><div class="ring">${ringSvg(live ? 1 : Math.max(.05, 1 - Math.min(mins, 1440) / 1440))}${ring}</div>
  <div><div class="l">${live ? 'Class in progress' : 'Next class'}</div><div class="v">${when}, ${fT(s.start)}</div><div class="s">${esc(bname(st.b))} · ${fMins(s.mins)}${s.moved ? ' · moved' : ''}${s.extra ? ' · extra' : ''}</div>${locOf(s) ? `<div class="s" style="margin-top:4px">${locHtml(locOf(s))}${s.loc && s.loc.name ? ' · changed' : ''}</div>` : ''}</div></div>`;
}
function statRow(st, third) {
  const q = quarter(t0()), a = attStats(st.id, q.s), ts = pubTests(st.b).filter(t => mark(t, st.id) != null), lt = ts[ts.length - 1], pv = ts[ts.length - 2];
  const lp = lt ? pct(lt, st.id) : null, pp = pv ? pct(pv, st.id) : null, dl = lp != null && pp != null ? lp - pp : null;
  return `<div class="stats">
  <button class="st" data-act="go" data-v="sched"><div class="k">Attendance</div><div class="v num">${a.held ? a.pct + '%' : '-'}</div><span class="pill p-up">${a.pres} of ${a.held}</span></button>
  <button class="st" data-act="go" data-v="marks"><div class="k">Last test</div><div class="v num">${lt ? mark(lt, st.id) : '-'}<small>${lt ? '/' + lt.max : ''}</small></div>${dl == null ? '<span class="pill p-mu">no change</span>' : `<span class="pill ${dl >= 0 ? 'p-up' : 'p-co'}">${dl >= 0 ? '+' : ''}${dl}%</span>`}</button>
  ${third}</div>`;
}
function trendCard(st, title) {
  const ts = pubTests(st.b).filter(t => mark(t, st.id) != null);
  if (!ts.length) return `<div class="card"><div class="ch"><b>${title || 'Marks trend'}</b></div><p class="empty">Marks show here after the first test.</p></div>`;
  const series = [ts.map(t => pct(t, st.id)), ts.map(batchAvg)];
  return `<div class="card"><div class="ch"><b>${title || 'Marks trend'}</b><span class="pill p-v">Last ${ts.length} test${ts.length > 1 ? 's' : ''}</span></div>
  <svg class="chart" data-s='${JSON.stringify(series)}' data-l='${esc(JSON.stringify(ts.map((t, i) => 'T' + (i + 1))))}' role="img" aria-label="Marks trend: ${series[0].join(', ')} percent, against batch average ${series[1].join(', ')} percent"></svg>
  <div class="legend"><span><i style="background:var(--violet)"></i>${esc(first(st.name))}</span><span><i style="background:#b9b4d6"></i>Batch average</span></div></div>`;
}
function drawCharts() {
  document.querySelectorAll('svg.chart').forEach(svg => {
    const W = svg.clientWidth || 320, H = svg.clientHeight || 130, [a, b] = JSON.parse(svg.dataset.s), L = JSON.parse(svg.dataset.l);
    const lo = Math.min(40, Math.floor(Math.min(...a, ...b) / 10) * 10), hi = 100, px = 12, top = 18, bot = 24;
    const x = i => px + (W - 2 * px) * (a.length === 1 ? .5 : i / (a.length - 1));
    const y = v => top + (H - top - bot) * (1 - (v - lo) / (hi - lo));
    const path = arr => arr.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
    const grid = [50, 75, 100].map(v => `<line x1="0" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="2" y="${y(v) - 4}" font-size="10" fill="var(--sub)">${v}%</text>`).join('');
    const lbl = L.map((t, i) => `<text x="${x(i)}" y="${H - 6}" text-anchor="middle" font-size="11" fill="var(--sub)">${esc(t)}</text>`).join('');
    const last = a.length - 1;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = `<defs><linearGradient id="fa" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6c4cf5" stop-opacity=".28"/><stop offset="1" stop-color="#6c4cf5" stop-opacity="0"/></linearGradient></defs>${grid}
    <path d="${path(a)} L${x(last)} ${H - bot} L${x(0)} ${H - bot} Z" fill="url(#fa)"/><path d="${path(b)}" fill="none" stroke="#b9b4d6" stroke-width="2" stroke-dasharray="5 5"/>
    <path d="${path(a)}" fill="none" stroke="var(--violet)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
    ${a.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="${i === last ? 5.5 : 3.5}" fill="var(--card)" stroke="var(--violet)" stroke-width="${i === last ? 3 : 2}"/>`).join('')}${lbl}`;
  });
}
let rsT; window.addEventListener('resize', () => { clearTimeout(rsT); rsT = setTimeout(drawCharts, 120); });
function schedList(st) {
  const T = t0(), list = D.sessions.filter(s => s.b === st.b && pd(s.date) >= addD(T, -7) && pd(s.date) <= addD(T, 21)).sort((a, c) => sessStart(a) - sessStart(c));
  let html = '', lastW = '';
  for (const s of list) {
    const past = sessEnd(s) < new Date(), wk = pd(s.date) < T ? 'Last 7 days' : pd(s.date) < addD(T, 7) ? 'This week' : 'Later';
    if (wk !== lastW) { html += (lastW ? '</div>' : '') + `<div class="dayh">${wk}</div><div class="card flush">`; lastW = wk; }
    const a = D.att[s.id] ? D.att[s.id][st.id] : undefined;
    const tag = s.status === 'cancelled' ? '<span class="pill p-co">Cancelled</span>' : a === true ? '<span class="pill p-up">Present</span>' : a === false ? '<span class="pill p-co">Absent</span>' : s.extra ? '<span class="pill p-v">Extra class</span>' : s.moved ? '<span class="pill p-am">Moved</span>' : past ? '' : '<span class="pill p-mu">Upcoming</span>';
    html += `<div class="sess"><span class="bar" style="background:${bcolor(s.b)}"></span><div class="t">${fT(s.start)}<small>${s.mins} min</small></div><div class="grow"><div style="font-weight:700;font-size:14px">${fD(s.date)}</div><div class="small">${esc(bname(s.b))}${locOf(s) ? ' · ' + locHtml(locOf(s)) : ''}</div></div><div style="margin-left:auto;align-self:center">${tag}</div></div>`;
  }
  return html + (lastW ? '</div>' : '<div class="card"><p class="empty">No classes in this window.</p></div>');
}
function noteRow(n, tutor) {
  const t = n.test ? D.tests.find(x => x.id === n.test) : null, locked = noteLocked(n);
  const icn = n.kind === 'key' ? (locked ? 'lock' : 'key') : n.kind === 'paper' ? 'file' : 'book';
  const col = n.kind === 'notes' ? 'var(--violet);background:var(--vsoft)' : n.kind === 'paper' ? 'var(--amber);background:var(--asoft)' : 'var(--mint);background:var(--msoft)';
  const sub = locked ? `Unlocks ${new Date(n.unlockAt).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}` : `${n.kind === 'notes' ? 'Notes' : n.kind === 'paper' ? 'Test paper' : 'Answer key'}${t ? ' · ' + esc(t.title) : ''} · ${fD(n.date)}`;
  const btn = locked && !tutor ? '<span class="pill p-mu">Locked</span>' : `<button class="btn sm sec2" data-act="opennote" data-id="${n.id}">${ic('link', 'width:16px;height:16px')}Open</button>`;
  return `<div class="row"><span class="ic" style="color:${col}">${ic(icn)}</span><div class="grow"><div class="a">${esc(n.title)}</div><div class="b">${sub}${tutor && locked ? ' · students see it then' : ''}</div></div>${btn}</div>`;
}
function notesList(b) {
  const L = D.notes.filter(n => n.b === b).sort((a, c) => pd(c.date) - pd(a.date));
  return `<div class="card flush">${L.length ? L.map(n => noteRow(n)).join('') : '<p class="empty">No notes shared yet.</p>'}</div>`;
}
function testsTable(st) {
  const ts = pubTests(st.b).filter(t => mark(t, st.id) != null).reverse();
  if (!ts.length) return '<div class="card"><p class="empty">No marks yet.</p></div>';
  return `<div class="card flush">${ts.map(t => { const r = rankIn(t, st.id);
    const fbk = fbOf(t.id, st.id);
    return `<${fbk ? `button class="row" data-act="fbview" data-t="${t.id}" data-s="${st.id}"` : 'div class="row"'}><div class="grow"><div class="a">${esc(t.title)}${fbk ? ' <span class="pill p-v" style="margin-left:6px">Feedback</span>' : ''}</div><div class="b">${fD(t.date)} · batch average ${batchAvg(t)}%</div></div><div class="r"><div class="num" style="font-weight:800;font-size:16px">${mark(t, st.id)}<span class="small">/${t.max}</span></div>${r.rank ? `<div class="small">Rank ${r.rank} of ${r.of}</div>` : ''}</div>${fbk ? ic('chev') : ''}</${fbk ? 'button' : 'div'}>`; }).join('')}</div>`;
}
function upcomingTestRow(st) {
  const t = D.tests.filter(x => x.b === st.b && !x.published && at(x.date, x.start) > new Date()).sort((a, c) => pd(a.date) - pd(c.date))[0];
  if (!t) return '';
  const days = Math.round((pd(t.date) - t0()) / DAY);
  return `<div class="row"><span class="ic" style="color:var(--violet);background:var(--vsoft)">${ic('task')}</span><div class="grow"><div class="a">Test · ${esc(t.title)}</div><div class="b">${fD(t.date)}, ${fT(t.start)} · ${t.max} marks</div></div><span class="pill p-v">${days <= 0 ? 'Today' : days === 1 ? 'Tomorrow' : 'In ' + days + ' days'}</span></div>`;
}
function pushCard() {
  if (!FIRE) return '';
  if (isIOS() && !standalone()) return `<button class="card" style="display:block;width:calc(100% - 32px);text-align:left" data-act="install"><div class="row" style="padding:2px 0"><span class="ic" style="color:var(--violet);background:var(--vsoft)">${ic('phone')}</span><div class="grow"><div class="a">Add Volta to your Home Screen</div><div class="b">Needed on iPhone for class reminders</div></div>${ic('chev')}</div></button>`;
  if (!('Notification' in window) || Notification.permission !== 'default') return '';
  return `<button class="card" style="display:block;width:calc(100% - 32px);text-align:left" data-act="push"><div class="row" style="padding:2px 0"><span class="ic" style="color:var(--violet);background:var(--vsoft)">${ic('bell')}</span><div class="grow"><div class="a">Turn on reminders</div><div class="b">${U && U.role === 'student' ? 'Classes, tests, marks and homework' : FEES() ? 'Classes, tests, marks and fees' : 'Classes, tests and marks'}</div></div><span class="pill p-v">Turn on</span></div></button>`;
}
function kidSwitch() {
  if (U.role !== 'parent' || (U.kids || []).length < 2) return '';
  return `<div class="tabs">${U.kids.map(id => STU(id)).filter(Boolean).map(s => `<button class="${s.id === U.child ? 'sel' : ''}" data-act="kid" data-id="${s.id}">${esc(first(s.name))}</button>`).join('')}</div>`;
}

/* ================= parent views ================= */
const PV = {
  home() {
    const st = kid(), r = overallRank(st.id), f = feeSummary(st.id), fx = f.next;
    const third = `<button class="st" data-act="go" data-v="marks"><div class="k">Batch rank</div><div class="v num">${r.rank ? '#' + r.rank : '-'}</div><span class="pill p-v">${r.of ? 'of ' + r.of : 'after tests'}</span></button>`;
    return `<div class="hero">${topbar()}<div class="hi">${greet()}${U.name ? ', ' + esc(FIRE ? first(U.name) : U.name) : ''}</div><div class="who"><b>${esc(first(st.name))}</b><span class="hchip">${esc(bname(st.b))}</span></div>${nextCard(st)}</div>
    ${statRow(st, third)}${kidSwitch()}${pushCard()}${trendCard(st)}
    ${FEES() ? `<button class="card" style="display:block;width:calc(100% - 32px);text-align:left" data-act="go" data-v="fees"><div class="row" style="padding:2px 0"><span class="ic" style="color:var(--amber);background:var(--asoft)">${ic('card')}</span><div class="grow"><div class="b">Fees · ${fx ? esc(fx.label) + (fx.running ? ' so far' : '') : 'all clear'}</div><div class="num" style="font-weight:800;font-size:20px">${mny(st.id, fx ? fx.left : 0)}</div></div>${fx ? (fx.state === 'due' ? `<span class="pill p-am">Due ${fD(fx.due, { day: 'numeric', month: 'short' })}</span>` : fpill(fx.state)) : fpill('paid')}</div></button>` : ''}
    <div class="card flush">${upcomingTestRow(st) || '<p class="empty">No tests scheduled.</p>'}</div>`;
  },
  sched() { const st = kid(), a = attStats(st.id, quarter(t0()).s);
    return `<div class="hero short">${topbar('Schedule')}<div class="hi">${esc(bname(st.b))}</div><div class="who"><b>${a.held ? a.pct + '% attendance' : 'Schedule'}</b><span class="hchip">${a.pres} of ${a.held} this quarter</span></div></div>${kidSwitch()}${schedList(st)}`; },
  marks() { const st = kid(), r = overallRank(st.id);
    return `<div class="hero short">${topbar('Marks')}<div class="hi">${esc(st.name)}</div><div class="who"><b>Average ${avgPct(st.id)}%</b>${r.rank ? `<span class="hchip">Rank ${r.rank} of ${r.of} in batch</span>` : ''}</div></div>${kidSwitch()}${trendCard(st)}<div class="sec"><h2>Tests</h2></div>${testsTable(st)}`; },
  notes() { const st = kid(); return `<div class="hero short">${topbar('Notes')}<div class="hi">${esc(bname(st.b))}</div><div class="who"><b>Notes and papers</b></div></div>${kidSwitch()}${notesList(st.b)}`; },
  fees() {
    const st = kid(), b = B(st.b) || { fee: {} }, f = feeSummary(st.id), pays = D.pays.filter(p => p.sid === st.id).sort((a, c) => pd(c.date) - pd(a.date));
    const plan = feeText(b, st.plan || 3) + (perUse(b) ? ', billed each quarter' : '');
    return `<div class="hero short">${topbar('Fees')}<div class="hi">${esc(st.name)} · ${esc(plan)}</div><div class="who"><b class="num">${mny(st.id, f.overdue + f.due)}</b><span class="hchip">${f.overdue ? mny(st.id, f.overdue) + ' overdue' : f.next && f.due ? 'due by ' + fD(f.next.due, { day: 'numeric', month: 'short' }) : 'nothing due now'}</span></div></div>${kidSwitch()}
    <div class="sec"><h2>Bills</h2></div><div class="card flush">${f.L.length ? f.L.slice().reverse().map(x => `<div class="row"><div class="grow"><div class="a">${esc(x.label)}${x.running ? ' · so far' : ''}</div><div class="b">${x.sessions != null ? x.sessions + ' classes · ' : ''}due ${fD(x.due)}</div></div><div class="r"><div class="num" style="font-weight:800">${mny(st.id, x.amount)}</div>${fpill(x.state)}</div></div>`).join('') : '<p class="empty">No bills yet.</p>'}</div>
    <div class="sec"><h2>Receipts</h2></div><div class="card flush">${pays.length ? pays.map(p => `<button class="row" data-act="receipt" data-id="${p.id}"><span class="ic" style="color:var(--mint);background:var(--msoft)">${ic('receipt')}</span><div class="grow"><div class="a">${mny(st.id, p.amount)} · ${esc(p.mode)}</div><div class="b">${fD(p.date)} · ${esc(p.no)}</div></div>${ic('chev')}</button>`).join('') : '<p class="empty">No payments yet.</p>'}</div>
    <p class="note">Pay by UPI or cash as usual. Your tutor records it and the receipt appears here.</p>`;
  }
};

/* ================= student views ================= */
const SV = {
  home() {
    const st = meStu(), r = overallRank(st.id), pend = D.hw.filter(h => h.b === st.b && !hwDone(h).includes(st.id));
    const third = `<button class="st" data-act="go" data-v="marks"><div class="k">${st.optIn ? 'Batch rank' : 'Average'}</div><div class="v num">${st.optIn ? (r.rank ? '#' + r.rank : '-') : avgPct(st.id) + '%'}</div><span class="pill p-v">${st.optIn ? (r.of ? 'of ' + r.of : 'after tests') : 'all tests'}</span></button>`;
    return `<div class="hero">${topbar()}<div class="hi">${greet()},</div><div class="who"><b>${esc(first(st.name))}</b><span class="hchip">${esc(bname(st.b))}</span></div>${nextCard(st)}</div>
    ${statRow(st, third)}${pushCard()}
    <div class="card flush">${upcomingTestRow(st)}<button class="row" data-act="go" data-v="hw"><span class="ic" style="color:var(--mint);background:var(--msoft)">${ic('check')}</span><div class="grow"><div class="a">Homework</div><div class="b">${pend.length ? pend.length + ' pending' : 'All done'}</div></div>${ic('chev')}</button></div>
    ${trendCard(st, 'My marks')}`;
  },
  sched() { const st = meStu(), a = attStats(st.id, quarter(t0()).s);
    return `<div class="hero short">${topbar('Schedule')}<div class="hi">${esc(bname(st.b))}</div><div class="who"><b>${a.held ? a.pct + '% attendance' : 'Schedule'}</b><span class="hchip">${a.pres} of ${a.held} this quarter</span></div></div>${schedList(st)}`; },
  marks() {
    const st = meStu(), board = leaderboard(st.b);
    return `<div class="hero short">${topbar('Marks')}<div class="hi">${esc(st.name)}</div><div class="who"><b>Average ${avgPct(st.id)}%</b></div></div>${trendCard(st, 'My marks')}
    <div class="sec"><h2>Batch leaderboard</h2><span class="small">Average of all tests</span></div>
    <div class="card" style="padding:10px">${board.length ? board.map((x, i) => `<div class="lb${x.sid === st.id ? ' me' : ''}"><span class="rk">${i + 1}</span><span class="nm">${esc(x.name)}</span><span class="num" style="font-weight:800">${x.avg}%</span></div>`).join('') : '<p class="empty">The board appears after marks are published.</p>'}
    ${st.optIn ? '' : '<p class="small" style="padding:8px 12px 2px">You are not on the board because your parent chose to keep your name private. Your own marks are above.</p>'}
    <p class="small" style="padding:8px 12px 2px">Only students whose parents opted in appear here.</p></div>
    <div class="sec"><h2>Tests</h2></div>${testsTable(st)}`;
  },
  notes() { const st = meStu(); return `<div class="hero short">${topbar('Notes')}<div class="hi">${esc(bname(st.b))}</div><div class="who"><b>Notes and papers</b></div></div>${notesList(st.b)}`; },
  hw() {
    const st = meStu(), L = D.hw.filter(h => h.b === st.b).sort((a, c) => pd(c.due) - pd(a.due));
    return `<div class="hero short">${topbar('Tasks')}<div class="hi">${esc(bname(st.b))}</div><div class="who"><b>Homework</b></div></div>
    <div class="card flush">${L.length ? L.map(h => { const d = hwDone(h).includes(st.id), od = !d && pd(h.due) < t0();
      return `<label class="row" style="cursor:pointer"><input type="checkbox" data-act="hwtoggle" data-id="${h.id}" ${d ? 'checked' : ''} style="width:24px;height:24px;accent-color:#6c4cf5;flex-shrink:0"><div class="grow"><div class="a" style="${d ? 'text-decoration:line-through;color:var(--sub)' : ''}">${esc(h.title)}</div><div class="b">Due ${fD(h.due)}</div></div>${d ? '<span class="pill p-up">Done</span>' : od ? '<span class="pill p-co">Late</span>' : ''}</label>`; }).join('') : '<p class="empty">No homework right now.</p>'}</div>
    <p class="note">Tick a task when it is done. Your tutor sees who has finished.</p>`;
  }
};

/* ================= tutor views ================= */
const TV = {
  home() {
    const T = t0(), today = D.sessions.filter(s => s.date === ymd(T)).sort((a, c) => sessStart(a) - sessStart(c));
    const tests = D.tests.filter(t => !t.published && pd(t.date) >= T && pd(t.date) <= addD(T, 7)).sort((a, c) => pd(a.date) - pd(c.date));
    let dueN = 0; const overP = []; for (const s of D.students) { const f = feeSummary(s.id); if (f.overdue) overP.push([s.id, f.overdue]); if (f.overdue || f.due) dueN++; }
    const over = overP.length, overT = sumByCur(overP);
    const W = watchList(), mk = D.batches.filter(b => makeupsOwed(b.id)), held = today.filter(s => s.status === 'held').length;
    const toMark = D.tests.filter(t => !t.published && sessEnd(t) < new Date());
    const pending = D.students.filter(s => !s.consent);
    if (!D.batches.length) return `<div class="hero">${topbar()}<div class="hi">${greet()},</div><div class="who"><b>${esc(FIRE ? first(U.name) : 'Darshan')}</b></div></div>
      <div class="card" style="margin-top:16px"><b style="font-size:16px">Welcome to Volta Classes</b><p class="small" style="margin:6px 0 0">Start by creating your first batch with its weekly class times. Then add students and their parents' Google emails.</p>
      <div class="btns"><button class="btn full" data-act="addbatch">${ic('plus')}Create first batch</button></div></div>${pushCard()}`;
    return `<div class="hero">${topbar()}<div class="hi">${greet()},</div><div class="who"><b>${esc(FIRE ? first(U.name) : 'Darshan')}</b><span class="hchip">${fD(ymd(T), { weekday: 'long', day: 'numeric', month: 'short' })}</span></div>
    <div class="glassc"><div class="ring">${ringSvg(today.length ? held / today.length : 0)}<span class="num">${held}/${today.length}</span></div>
    <div><div class="l">Today</div><div class="v">${today.length ? today.length + ' class' + (today.length > 1 ? 'es' : '') : 'No classes'}</div><div class="s">${tests.length} test${tests.length === 1 ? '' : 's'} this week${FEES() ? ` · ${dueN} with fees due` : ''}</div></div></div></div>
    <div class="stats">
      <button class="st" data-act="go" data-v="batches"><div class="k">Students</div><div class="v num">${D.students.length}</div><span class="pill p-v">${D.batches.length} batches</span></button>
      ${FEES() ? `<button class="st" data-act="go" data-v="fees"><div class="k">Overdue</div><div class="v num" style="font-size:${Object.keys(overT).length > 1 ? 14 : 18}px">${showSums(overT)}</div><span class="pill ${over ? 'p-co' : 'p-up'}">${over ? 'chase' : 'clear'}</span></button>` : `<button class="st" data-act="go" data-v="cal"><div class="k">Today</div><div class="v num">${today.length}</div><span class="pill p-v">classes</span></button>`}
      <button class="st" data-act="go" data-v="tests"><div class="k">Watch list</div><div class="v num">${W.length}</div><span class="pill ${W.length ? 'p-am' : 'p-up'}">students</span></button>
    </div>${pushCard()}
    <div class="sec"><h2>Today's classes</h2><button class="a" data-act="go" data-v="cal">Calendar</button></div>
    <div class="card flush">${today.length ? today.map(sessRow).join('') : '<p class="empty">No classes today.</p>'}</div>
    ${toMark.length ? `<div class="sec"><h2>Marks to enter</h2></div><div class="card flush">${toMark.map(t => `<button class="row" data-act="marks" data-id="${t.id}"><span class="ic" style="color:var(--amber);background:var(--asoft)">${ic('file')}</span><div class="grow"><div class="a">${esc(t.title)}</div><div class="b">${esc(bname(t.b))} · ${fD(t.date)}</div></div><span class="pill p-am">Enter</span></button>`).join('')}</div>` : ''}
    <div class="sec"><h2>Tests this week</h2><button class="a" data-act="go" data-v="tests">All tests</button></div>
    <div class="card flush">${tests.length ? tests.map(t => `<button class="row" data-act="marks" data-id="${t.id}"><span class="ic" style="color:var(--violet);background:var(--vsoft)">${ic('task')}</span><div class="grow"><div class="a">${esc(t.title)}</div><div class="b">${esc(bname(t.b))} · ${fD(t.date)}, ${fT(t.start)}</div></div><span class="pill p-v">${t.max} marks</span></button>`).join('') : '<p class="empty">No tests in the next 7 days.</p>'}</div>
    <div class="sec"><h2>Watch list</h2></div>
    <div class="card flush">${W.length ? W.map(([s, why]) => `<button class="row" data-act="student" data-id="${s.id}"><span class="ic" style="color:var(--amber);background:var(--asoft)">${ic('alert')}</span><div class="grow"><div class="a">${esc(s.name)}</div><div class="b">${esc(why)}</div></div>${ic('chev')}</button>`).join('') : '<p class="empty">Nobody needs attention right now.</p>'}</div>
    ${mk.length ? `<div class="sec"><h2>Make-up classes owed</h2></div><div class="card flush">${mk.map(b => `<button class="row" data-act="extra" data-b="${b.id}"><span class="ic" style="color:var(--coral);background:var(--csoft)">${ic('repeat')}</span><div class="grow"><div class="a">${esc(b.name)}</div><div class="b">${makeupsOwed(b.id)} owed after a cancellation</div></div><span class="pill p-v">Schedule</span></button>`).join('')}</div>` : ''}
    ${pending.length ? `<div class="sec"><h2>Waiting for parents</h2></div><div class="card flush">${pending.map(s => `<button class="row" data-act="invite" data-id="${s.id}"><span class="ic" style="color:var(--violet);background:var(--vsoft)">${ic('send')}</span><div class="grow"><div class="a">${esc(s.name)}</div><div class="b">Consent not given yet</div></div><span class="pill p-v">Invite</span></button>`).join('')}</div>` : ''}`;
  },
  cal() {
    const T = t0(), ws = addD(T, -((T.getDay() + 6) % 7) + ui.week * 7), days = [...Array(7)].map((_, i) => addD(ws, i));
    const sel = ui.day && days.some(d => ymd(d) === ui.day) ? ui.day : (ui.week === 0 ? ymd(T) : ymd(ws));
    const list = D.sessions.filter(s => s.date === sel).sort((a, c) => sessStart(a) - sessStart(c)), tests = D.tests.filter(t => t.date === sel);
    return `<div class="hero short">${topbar('Calendar')}<div class="who" style="margin-top:14px;justify-content:space-between"><b style="font-size:20px">${ws.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} to ${addD(ws, 6).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</b>
    <span style="display:flex;gap:8px"><button class="hbtn" data-act="week" data-d="-1" aria-label="Previous week">${ic('back')}</button><button class="hbtn" data-act="week" data-d="1" aria-label="Next week">${ic('chev')}</button></span></div></div>
    <div class="daystrip">${days.map(d => { const k = ymd(d), c = D.sessions.filter(s => s.date === k && s.status !== 'cancelled').length;
      return `<button class="day${k === sel ? ' on' : ''}${k === ymd(T) ? ' today' : ''}" data-act="day" data-d="${k}">${DOWS[d.getDay()]}<b>${d.getDate()}</b>${c ? '●'.repeat(Math.min(c, 3)) : '&nbsp;'}</button>`; }).join('')}</div>
    <div class="sec"><h2>${fD(sel, { weekday: 'long', day: 'numeric', month: 'long' })}</h2><button class="a" data-act="extra">+ Add class</button></div>
    <div class="card flush">${list.length ? list.map(sessRow).join('') : '<p class="empty">No classes on this day.</p>'}</div>
    ${tests.length ? `<div class="card flush">${tests.map(t => `<button class="row" data-act="marks" data-id="${t.id}"><span class="ic" style="color:var(--violet);background:var(--vsoft)">${ic('task')}</span><div class="grow"><div class="a">Test · ${esc(t.title)}</div><div class="b">${esc(bname(t.b))} · ${fT(t.start)}</div></div></button>`).join('')}</div>` : ''}
    <div class="sec"><h2>Weekly slots</h2></div><div class="card flush">${D.batches.map(b => `<div class="row"><span class="ic" style="background:${b.color}22;color:${b.color}">${ic('clock')}</span><div class="grow"><div class="a">${esc(b.name)}</div><div class="b">${(b.slots || []).length ? b.slots.map(s => DOWS[s.dow] + ' ' + fT(s.start)).join(' · ') : 'No fixed timetable'}</div></div></div>`).join('') || '<p class="empty">No batches yet.</p>'}</div>`;
  },
  tests() {
    const T = new Date(), up = D.tests.filter(t => !t.published).sort((a, c) => pd(a.date) - pd(c.date)), past = D.tests.filter(t => t.published).sort((a, c) => pd(c.date) - pd(a.date));
    const L = ui.ttab === 'upcoming' ? up : past;
    return `<div class="hero short">${topbar('Tests')}<div class="who" style="margin-top:14px;justify-content:space-between"><b>${up.length} upcoming</b><button class="btn sm" data-act="newtest">${ic('plus', 'width:16px;height:16px')}New test</button></div></div>
    <div class="tabs"><button class="${ui.ttab === 'upcoming' ? 'sel' : ''}" data-act="ttab" data-t="upcoming">Upcoming and to mark</button><button class="${ui.ttab === 'past' ? 'sel' : ''}" data-act="ttab" data-t="past">Published</button></div>
    <div class="card flush">${L.length ? L.map(t => { const done = sessEnd(t) < T, ent = Object.keys(D.scores[t.id] || {}).length;
      const tag = t.published ? `<span class="pill p-up">Avg ${batchAvg(t)}%</span>` : done ? `<span class="pill p-am">${ent ? 'Draft marks' : 'Enter marks'}</span>` : `<span class="pill p-v">${Math.max(0, Math.round((pd(t.date) - t0()) / DAY))} days</span>`;
      return `<button class="row" data-act="marks" data-id="${t.id}"><span class="ic" style="background:${bcolor(t.b)}22;color:${bcolor(t.b)}">${ic('task')}</span><div class="grow"><div class="a">${esc(t.title)}</div><div class="b">${esc(bname(t.b))} · ${fD(t.date)} · ${t.max} marks</div></div>${tag}</button>`; }).join('') : '<p class="empty">Nothing here.</p>'}</div>
    <p class="note">Students and parents get a reminder at ${D.settings.testHour - 12} pm the evening before each test.</p>`;
  },
  fees() {
    const q = quarter(t0()), rows = D.students.map(s => [s, feeSummary(s.id)]);
    const coll = showSums(sumByCur(D.pays.filter(p => pd(p.date) >= q.s).map(p => [p.sid, p.amount])));
    const over = showSums(sumByCur(rows.filter(([, f]) => f.overdue).map(([s, f]) => [s.id, f.overdue]))), due = showSums(sumByCur(rows.filter(([, f]) => f.due).map(([s, f]) => [s.id, f.due])));
    rows.sort((a, c) => (c[1].overdue - a[1].overdue) || (c[1].due - a[1].due));
    const withDue = rows.filter(([, f]) => f.overdue || f.due);
    return `<div class="hero short">${topbar('Fees')}<div class="hi">${esc(q.label)} quarter</div><div class="who"><b class="num">${coll}</b><span class="hchip">collected this quarter</span></div></div>
    <div class="stats" style="margin-top:14px;grid-template-columns:repeat(2,minmax(0,1fr))"><div class="st"><div class="k">Overdue</div><div class="v num" style="color:var(--coral)">${over}</div></div><div class="st"><div class="k">Due within a month</div><div class="v num">${due}</div></div></div>
    <div class="sec"><h2>Families</h2>${withDue.length ? `<button class="a" data-act="remindall">Remind all ${withDue.length}</button>` : ''}</div>
    <div class="card flush">${rows.length ? rows.map(([s, f]) => { const st = f.overdue ? 'overdue' : f.due ? 'due' : 'paid';
      return `<button class="row" data-act="feestu" data-id="${s.id}"><span class="av" style="background:${bcolor(s.b)}22;color:${bcolor(s.b)}">${initials(s.name)}</span><div class="grow"><div class="a">${esc(s.name)}</div><div class="b">${esc(bname(s.b))}${f.next ? ' · next: ' + esc(f.next.label) : ''}</div></div><div class="r"><div class="num" style="font-weight:800">${mny(s.id, f.overdue + f.due)}</div>${fpill(st)}</div></button>`; }).join('') : '<p class="empty">No students yet.</p>'}</div>
    <p class="note">Fees are tracked from ${fD(D.settings.feeStart, { day: 'numeric', month: 'short', year: 'numeric' })}. Per-class and per-hour batches bill classes taken each quarter; yearly batches follow each student's instalment plan.</p>`;
  },
  batches() {
    if (ui.batch && B(ui.batch)) return batchDetail(ui.batch);
    return `<div class="hero short">${topbar('Batches')}<div class="who" style="margin-top:14px;justify-content:space-between"><b>${D.batches.length} batches · ${D.students.length} students</b><button class="btn sm" data-act="addbatch">${ic('plus', 'width:16px;height:16px')}New batch</button></div></div>
    ${D.batches.map(b => { const ss = stuOf(b.id), ns = nextSession(b.id);
      return `<button class="card" style="display:block;width:calc(100% - 32px);text-align:left" data-act="batch" data-id="${b.id}"><div class="ch"><span style="display:flex;gap:12px;align-items:center"><span class="ic" style="background:${b.color};color:#fff">${ic('users')}</span><span><b style="display:block">${esc(b.name)}</b><span class="small">${ss.length} student${ss.length === 1 ? '' : 's'}${FEES() ? ' · ' + esc(feeText(b)) : ''}</span></span></span>${ic('chev')}</div>
      <div class="small" style="margin-top:10px">Next: ${ns ? fD(ns.date) + ', ' + fT(ns.start) : 'none'}${makeupsOwed(b.id) ? ' · ' + makeupsOwed(b.id) + ' make-up owed' : ''}</div></button>`; }).join('') || '<div class="card"><p class="empty">No batches yet.</p></div>'}
    <div style="margin:14px 16px;display:flex;gap:10px"><button class="btn sec2" style="flex:1" data-act="addbatch">${ic('plus')}Add batch</button>${D.batches.length ? `<button class="btn sec2" style="flex:1" data-act="addstu">${ic('plus')}Add student</button>` : ''}</div>`;
  }
};
function sessRow(s) {
  const now = new Date(), done = s.status === 'held', canc = s.status === 'cancelled', started = sessStart(s) <= now, n = stuOf(s.b).length;
  const pres = Object.values(D.att[s.id] || {}).filter(Boolean).length;
  const auto = B(s.b) && B(s.b).fee.auto, ended = sessEnd(s) <= now;
  const tag = canc ? '<span class="pill p-co">Cancelled</span>' : auto && (done || ended) ? '<span class="pill p-up">Counted</span>' : auto && started ? '<span class="pill p-am">In progress</span>' : done ? `<span class="pill p-up">${pres}/${n} present</span>` : started ? '<span class="pill p-am">Take attendance</span>' : s.extra ? '<span class="pill p-v">Extra</span>' : s.moved ? '<span class="pill p-am">Moved</span>' : `<span class="pill p-mu">${fT(s.start)}</span>`;
  return `<button class="sess" data-act="sess" data-id="${s.id}"><span class="bar" style="background:${bcolor(s.b)}"></span><div class="t">${fT(s.start)}<small>${s.mins} min</small></div><div class="grow"><div style="font-weight:700;font-size:14px">${esc(bname(s.b))}</div><div class="small">${n} student${n === 1 ? '' : 's'}${locOf(s) ? ' · ' + esc(locOf(s).name) : ''}${s.loc && s.loc.name ? ' (changed)' : ''}</div></div><div style="margin-left:auto;align-self:center">${tag}</div></button>`;
}
function batchDetail(id) {
  const b = B(id), ss = stuOf(id), q = quarter(t0()), notes = D.notes.filter(n => n.b === id).sort((a, c) => pd(c.date) - pd(a.date));
  return `<div class="hero short">${topbar(b.name)}<button class="hchip" data-act="batch" data-id="" style="margin-top:14px;display:inline-flex;align-items:center;gap:4px;min-height:32px">${ic('back', 'width:16px;height:16px')}All batches</button>
  <div class="who" style="margin-top:8px"><b>${esc(b.name)}</b></div><div class="hi" style="margin-top:2px">${(b.slots || []).length ? b.slots.map(s => `${DOWS[s.dow]} ${fT(s.start)} (${fMins(s.mins)})`).join(' · ') : 'No fixed timetable'}${b.slotsFrom && b.slotsFrom > ymd(t0()) ? ' from ' + fD(b.slotsFrom) : ''}${FEES() ? ' · ' + esc(feeText(b)) : ''}${b.fee.auto ? ' · classes count automatically' : ''}</div></div>
  <div class="sec"><h2>Students</h2><span class="small">Attendance · average</span></div>
  <div class="card flush">${ss.length ? '' : '<p class="empty">No students yet. Add the first one below.</p>'}${ss.map(s => { const a = attStats(s.id, q.s);
    return `<button class="row" data-act="student" data-id="${s.id}"><span class="av" style="background:${b.color}22;color:${b.color}">${initials(s.name)}</span><div class="grow"><div class="a">${esc(s.name)}</div><div class="b">${esc(s.parentName || '')}${s.consent ? '' : ' · consent pending'}${s.optIn ? '' : ' · off leaderboard'}</div></div><div class="r"><div class="num" style="font-weight:800">${a.held ? a.pct + '%' : '-'}</div><div class="small">avg ${calcAvg(s.id)}%</div></div></button>`; }).join('')}</div>
  <div style="margin:14px 16px;display:flex;gap:10px"><button class="btn sec2" style="flex:1" data-act="addstu" data-b="${id}">${ic('plus')}Add student</button><button class="btn sec2" style="flex:1" data-act="hwnew" data-b="${id}">${ic('task')}Set homework</button></div>
  <div style="margin:0 16px 14px"><button class="btn sec2 full" data-act="newtest" data-b="${id}">${ic('chart')}New test</button></div>
  <div class="sec"><h2>Tests</h2></div><div class="card flush">${(() => { const T = new Date(), ts = D.tests.filter(t => t.b === id).sort((a, c) => pd(c.date) - pd(a.date)).slice(0, 8);
    return ts.length ? ts.map(t => { const done = sessEnd(t) < T, ent = Object.keys(D.scores[t.id] || {}).length;
      const tag = t.published ? `<span class="pill p-up">Avg ${batchAvg(t)}%</span>` : done ? `<span class="pill p-am">${ent ? 'Draft marks' : 'Enter marks'}</span>` : `<span class="pill p-v">${fD(t.date)}</span>`;
      return `<button class="row" data-act="marks" data-id="${t.id}"><div class="grow"><div class="a">${esc(t.title)}</div><div class="b">${fD(t.date)}, ${fT(t.start)} · out of ${t.max}</div></div>${tag}${ic('chev')}</button>`; }).join('') : '<p class="empty">No tests yet.</p>'; })()}</div>
  <div class="sec"><h2>Homework</h2></div><div class="card flush">${D.hw.filter(h => h.b === id).sort((a, c) => pd(c.due) - pd(a.due)).map(h => { const dn = hwDone(h).filter(x => ss.some(s => s.id === x)).length;
    return `<button class="row" data-act="hwview" data-id="${h.id}"><div class="grow"><div class="a">${esc(h.title)}</div><div class="b">Due ${fD(h.due)}</div></div><span class="pill ${ss.length && dn === ss.length ? 'p-up' : 'p-v'}">${dn}/${ss.length} done</span>${ic('chev')}</button>`; }).join('') || '<p class="empty">No homework set.</p>'}</div>
  <div class="sec"><h2>Notes and papers</h2><button class="a" data-act="addnote" data-b="${id}">+ Upload or link</button></div>
  <div class="card flush">${notes.length ? notes.map(n => noteRow(n, true)).join('') : '<p class="empty">Share Google Drive links to notes, test papers and answer keys.</p>'}</div>
  <div style="margin:14px 16px;display:flex;gap:10px;flex-wrap:wrap"><button class="btn sec2" style="flex:1" data-act="editbatch" data-id="${id}">${ic('clock')}Change timetable</button><button class="btn sec2" style="flex:1" data-act="extra" data-b="${id}">${ic('plus')}Add a class</button></div>
  <div style="margin:0 16px 24px"><button class="btn ghost full" style="color:var(--coral)" data-act="delbatch" data-id="${id}">${ic('x')}Delete batch</button></div>`;
}

/* ================= sheets ================= */
function sheetSession(id) {
  const s = D.sessions.find(x => x.id === id); if (!s) return;
  const ss = stuOf(s.b), started = sessStart(s) <= new Date(), att = D.att[s.id] || {};
  let body;
  const auto = B(s.b) && B(s.b).fee.auto;
  if (auto && s.status !== 'cancelled' && started) body = `<p class="small">${sessEnd(s) <= new Date() ? 'Counted as taken' : 'In progress, counts as taken when it ends'}: ${fMins(s.mins)}, ${ss[0] ? mny(ss[0].id, sessAmount(B(s.b), s)) : money(sessAmount(B(s.b), s), B(s.b).fee.cur)}.</p>
    <div class="btns"><button class="btn warn full" data-act="notheld" data-id="${s.id}">${ic('x')}It didn't happen, don't bill it</button></div>`;
  else if (s.status === 'cancelled') body = `<p class="small">This class was cancelled. ${makeupsOwed(s.b)} make-up class owed to this batch.</p><div class="btns"><button class="btn full" data-act="extra" data-b="${s.b}">Schedule make-up class</button></div>`;
  else if (started || s.status === 'held') body = ss.length ? `<p class="small" style="margin-bottom:6px">Tap to mark each student. ${D.settings.absentAlerts ? 'Parents of absent students get an alert when you save.' : ''}</p>
    ${ss.map(st => { const v = att[st.id]; return `<div class="mk"><span class="av" style="background:${bcolor(s.b)}22;color:${bcolor(s.b)}">${initials(st.name)}</span><span class="grow" style="font-weight:700">${esc(st.name)}</span>
    <div class="tog" data-sid="${st.id}"><button data-act="mark" data-v="1" class="${v === true ? 'selP' : ''}">Present</button><button data-act="mark" data-v="0" class="${v === false ? 'selA' : ''}">Absent</button></div></div>`; }).join('')}
    <div class="btns"><button class="btn sec2" data-act="allpresent">All present</button><button class="btn" style="flex:1" data-act="saveatt" data-id="${s.id}">Save attendance</button></div>` : '<p class="small">No students in this batch yet.</p>';
  else body = `<p class="small">${ss.length} students. Reminder goes out ${D.settings.classMins >= 60 ? '1 hour' : D.settings.classMins + ' min'} before.</p>
    <div class="btns"><button class="btn sec2" style="flex:1" data-act="resched" data-id="${s.id}">${ic('clock')}Reschedule</button><button class="btn warn" style="flex:1" data-act="cancel" data-id="${s.id}">${ic('x')}Cancel class</button></div>
    <div class="btns"><button class="btn sec2 full" data-act="locsheet" data-id="${s.id}">${ic('pin')}Change location</button></div>`;
  openSheet(`<h3>${esc(bname(s.b))}</h3><p class="small">${fD(s.date, { weekday: 'long', day: 'numeric', month: 'long' })} · ${fT(s.start)} to ${fT(endHM(s))}${s.extra ? ' · extra class' : ''}${s.moved ? ' · moved' : ''}</p>${locOf(s) ? `<p class="small" style="margin-top:4px">${locHtml(locOf(s))}${s.loc && s.loc.name ? ' (this class only)' : ''}</p>` : ''}<div style="margin-top:10px">${body}</div>`);
}
function sheetLoc(id, err, v) {
  const s = D.sessions.find(x => x.id === id); if (!s) return;
  const usual = (B(s.b) || {}).loc, cur = s.loc && s.loc.name ? s.loc : null;
  v = v || { name: cur ? cur.name : '', url: cur ? cur.url || '' : '' };
  openSheet(`<h3>Change location</h3><p class="small">${esc(bname(s.b))} · ${fD(s.date, { weekday: 'short', day: 'numeric', month: 'short' })}, ${fT(s.start)}. Only this class changes${usual && usual.name ? `; the usual place stays ${esc(usual.name)}` : ''}.</p>
  <datalist id="places">${knownPlaces().map(l => `<option value="${esc(l.name)}">`).join('')}</datalist>
  <label class="field"><span>Place</span><input id="ln" list="places" value="${esc(v.name)}" placeholder="e.g. Riya's home, Alkapuri"></label>
  <label class="field"><span>Google Maps link (optional)</span><input id="lu" inputmode="url" value="${esc(v.url)}" placeholder="https://maps.app.goo.gl/..."></label>
  ${err ? `<div class="warnbox">${esc(err)}</div>` : ''}<p class="small" style="margin-top:10px">Students and parents in this batch are told straight away.</p>
  <div class="btns"><button class="btn full" data-act="saveloc" data-id="${id}">Save and notify</button></div>
  ${cur ? `<div class="btns"><button class="btn sec2 full" data-act="resetloc" data-id="${id}">Back to the usual place${usual && usual.name ? ' (' + esc(usual.name) + ')' : ''}</button></div>` : ''}`);
}
function clashes(date, start, mins, ignore) {
  const a = at(date, start).getTime(), e = a + mins * 6e4;
  return D.sessions.filter(s => s.id !== ignore && s.status !== 'cancelled' && s.date === date && sessStart(s).getTime() < e && sessEnd(s).getTime() > a);
}
function sheetResched(id, warn, v) {
  const s = D.sessions.find(x => x.id === id); v = v || { d: s.date, t: s.start, m: s.mins };
  openSheet(`<h3>Reschedule class</h3><p class="small">${esc(bname(s.b))} · now ${fD(s.date)}, ${fT(s.start)}</p>
  <div class="grid2"><label class="field"><span>New date</span><input type="date" id="rd" value="${v.d}"></label><label class="field"><span>Start time</span><input type="time" id="rt" value="${v.t}"></label></div>
  <label class="field"><span>Length (minutes)</span>${durList}${durInput('rm', v.m)}</label>
  ${warn ? `<div class="warnbox">${esc(warn)}</div>` : ''}<p class="small" style="margin-top:10px">Students and parents in this batch are told straight away.</p>
  <div class="btns"><button class="btn full" data-act="saveresched" data-id="${id}" data-force="${warn ? 1 : 0}">${warn ? 'Save anyway' : 'Save and notify'}</button></div>`);
}
function sheetExtra(bid, warn, vals) {
  if (!D.batches.length) return toast('Create a batch first');
  const v = vals || { b: bid || D.batches[0].id, d: ymd(addD(t0(), 1)), t: '16:00', m: 60 };
  const flex = B(v.b) && !(B(v.b).slots || []).length;
  openSheet(`<h3>${bid && makeupsOwed(bid) ? 'Make-up class' : flex ? 'Add a class' : 'Extra class'}</h3><p class="small">${flex ? 'For a student without a fixed timetable: add each class once it is confirmed.' : 'Adds a one-off class and tells the batch.'}</p>
  <label class="field"><span>Batch</span><select id="eb">${D.batches.map(b => `<option value="${b.id}" ${b.id === v.b ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></label>
  <div class="grid2"><label class="field"><span>Date</span><input type="date" id="ed" value="${v.d}"></label><label class="field"><span>Start time</span><input type="time" id="et" value="${v.t}"></label></div>
  <label class="field"><span>Length (minutes)</span>${durList}${durInput('em', v.m)}</label>
  ${warn ? `<div class="warnbox">${esc(warn)}</div>` : ''}
  <div class="btns"><button class="btn full" data-act="saveextra" data-force="${warn ? 1 : 0}">${warn ? 'Add anyway' : 'Add and notify'}</button></div>`);
}
function sheetMarks(id) {
  const t = D.tests.find(x => x.id === id); if (!t) return;
  const ss = stuOf(t.b), done = sessEnd(t) < new Date(), sc = { ...(D.scores[t.id] || {}), ...((ui.mkDraft || {})[t.id] || {}) };
  openSheet(`<h3>${esc(t.title)}</h3><p class="small">${esc(bname(t.b))} · ${fD(t.date)}, ${fT(t.start)} · out of ${t.max}${t.published ? ' · published' : ''}</p>
  ${!done && !t.published ? `<p class="small" style="margin-top:10px">This test hasn't happened yet. You can still enter marks early.</p>` : ''}
  <div style="margin-top:10px">${ss.map(st => `<div class="mk"><span class="av" style="background:${bcolor(t.b)}22;color:${bcolor(t.b)}">${initials(st.name)}</span><span class="grow" style="font-weight:700">${esc(st.name)}</span><input type="number" inputmode="numeric" min="0" max="${t.max}" step="0.5" data-sid="${st.id}" class="mkin" value="${sc[st.id] != null ? sc[st.id] : ''}" aria-label="Marks for ${esc(st.name)}"><button type="button" class="btn ${fbOf(t.id, st.id) ? '' : 'sec2'}" style="padding:0 12px;min-height:44px;margin-left:6px" data-act="fbedit" data-t="${t.id}" data-s="${st.id}" aria-label="Feedback for ${esc(st.name)}">${ic('edit')}</button></div>`).join('') || '<p class="empty">No students in this batch.</p>'}</div>
  <p class="small">Leave a box empty for a student who missed the test. Tap ${ic('edit', 'width:14px;height:14px;vertical-align:-2px')} to add feedback: what went well, where marks were lost, silly errors and areas to focus on.</p>
  <p class="small" id="mkerr" style="color:var(--coral);margin-top:8px"></p>
  <div class="btns"><button class="btn sec2" data-act="savemarks" data-id="${id}" data-pub="0">Save draft</button><button class="btn" style="flex:1" data-act="savemarks" data-id="${id}" data-pub="1">${t.published ? 'Update marks' : 'Publish marks'}</button></div>
  <div class="btns"><button class="btn ghost" data-act="edittest" data-id="${id}">${ic('edit')}Edit test details</button>${!t.published ? `<button class="btn ghost" data-act="deltest" data-id="${id}">Delete test</button>` : ''}</div>`);
}
function sheetFb(tid, sid) {
  const t = D.tests.find(x => x.id === tid), st = STU(sid), f = ((D.fb || {})[tid] || {})[sid] || {};
  openSheet(`<h3>Feedback · ${esc(st.name)}</h3><p class="small">${esc(t.title)} · ${fD(t.date)}${(D.scores[tid] || {})[sid] != null ? ` · ${D.scores[tid][sid]}/${t.max}` : ''}. ${t.published ? 'The student and parents see it straight away and get a notification.' : 'Shown to the student and parents when you publish marks.'} Leave any box empty.</p>
  ${FBF.map(([k, l]) => `<label class="field"><span>${l}</span><textarea id="fb_${k}" rows="3" style="width:100%;resize:vertical" placeholder="${k === 'lost' ? 'e.g. Q4 identities, Q7 graph' : k === 'silly' ? 'e.g. sign error in Q2, copied 36 as 63' : k === 'focus' ? 'e.g. practise heights and distances' : 'e.g. neat steps in Q1 to Q3'}">${esc(f[k] || '')}</textarea></label>`).join('')}
  <div class="btns"><button class="btn sec2" data-act="fbback" data-t="${tid}">Back</button><button class="btn" style="flex:1" data-act="fbsave" data-t="${tid}" data-s="${sid}">Save feedback</button></div>`);
}
function sheetFbView(tid, sid) {
  const t = D.tests.find(x => x.id === tid), f = fbOf(tid, sid) || {};
  openSheet(`<h3>${esc(t.title)}</h3><p class="small">${fD(t.date)} · ${mark(t, sid)}/${t.max} · feedback from your tutor</p>
  ${FBF.filter(([k]) => f[k]).map(([k, l]) => `<div class="card" style="margin:12px 0 0;padding:14px 16px"><div style="font-weight:800;font-size:14px">${l}</div><div class="small" style="margin-top:6px;white-space:pre-wrap;font-size:14px;color:var(--ink)">${esc(f[k])}</div></div>`).join('')}
  <div class="btns"><button class="btn sec2 full" data-act="close">Close</button></div>`);
}
function sheetEditTest(id, err, v) {
  const t = D.tests.find(x => x.id === id); if (!t) return;
  v = v || { title: t.title, date: t.date, start: t.start, mins: t.mins, max: t.max };
  const top = Math.max(0, ...Object.values(D.scores[t.id] || {}));
  openSheet(`<h3>Edit test</h3><p class="small">${esc(bname(t.b))}${t.published ? ' · marks already published' : ''}</p>${durList}
  <label class="field"><span>Chapter or title</span><input id="xt" value="${esc(v.title)}"></label>
  <div class="grid2"><label class="field"><span>Date</span><input type="date" id="xd" value="${v.date}"></label><label class="field"><span>Start time</span><input type="time" id="xs" value="${v.start}"></label></div>
  <div class="grid2"><label class="field"><span>Out of (total marks)</span><input type="number" id="xm" value="${v.max}" min="1" max="500" step="0.5" inputmode="decimal"></label><label class="field"><span>Length (minutes)</span>${durInput('xl', v.mins)}</label></div>
  <p class="small" style="margin-top:8px">${t.published ? 'Changing the total recalculates every percentage, rank, the batch average and the leaderboard, and tells the batch.' : 'Use this if a question is dropped, for example when it was out of syllabus.'}${top ? ` The highest mark entered is ${top}.` : ''}</p>
  ${err ? `<div class="warnbox">${esc(err)}</div>` : ''}
  <div class="btns"><button class="btn full" data-act="saveedittest" data-id="${id}">Save changes</button></div>`);
}
function sheetNewTest(bid) {
  if (!D.batches.length) return toast('Create a batch first');
  const nx = bid ? D.sessions.filter(x => x.b === bid && x.status !== 'cancelled' && pd(x.date) > t0()).sort((a, c) => sessStart(a) - sessStart(c))[0] : null;
  const dd = nx ? nx.date : ymd(addD(t0(), 7)), dt = nx ? nx.start : '17:00', dm = nx ? nx.mins : 60;
  openSheet(`<h3>New test</h3>${bid ? `<p class="small">${esc(bname(bid))}${nx ? ' · date and time set to the next class, change them if needed' : ''}</p>` : ''}<label class="field"${bid ? ' style="display:none"' : ''}><span>Batch</span><select id="nb">${D.batches.map(b => `<option value="${b.id}" ${b.id === bid ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></label>
  <label class="field"><span>Chapter or title</span><input id="nt" placeholder="e.g. Circles"></label>
  <div class="grid2"><label class="field"><span>Date</span><input type="date" id="nd" value="${dd}"></label><label class="field"><span>Start time</span><input type="time" id="ns" value="${dt}"></label></div>
  <div class="grid2"><label class="field"><span>Out of</span><input type="number" id="nm" value="30" min="5" max="200"></label><label class="field"><span>Length (minutes)</span>${durList}${durInput('nl', dm)}</label></div>
  <p class="small" id="nterr" style="color:var(--coral);margin-top:8px"></p>
  <div class="btns"><button class="btn full" data-act="savetest">Schedule and notify</button></div>`);
}
function sheetFeeStudent(sid) {
  const st = STU(sid); if (!st) return;
  const b = B(st.b) || { fee: {} }, f = feeSummary(sid);
  openSheet(`<h3>${esc(st.name)}</h3><p class="small">${esc(bname(st.b))} · ${esc(st.parentName || '')} · ${esc(feeText(b, st.plan || 3))}</p>
  <div class="card flush" style="margin:12px 0 0">${f.L.length ? f.L.slice().reverse().map(x => `<div class="row"><div class="grow"><div class="a">${esc(x.label)}${x.running ? ' · so far' : ''}${x.opening ? ' · opening' : ''}</div><div class="b">${x.sessions != null ? x.sessions + ' classes · ' : ''}due ${fD(x.due)}${x.paid && x.left > 0.5 ? ' · ' + mny(sid, x.paid) + ' paid' : ''}</div></div><div class="r"><div class="num" style="font-weight:800">${mny(sid, x.amount)}</div>${fpill(x.state)}</div></div>`).join('') : '<p class="empty">No bills yet.</p>'}</div>
  <label class="field"><span>Record a payment</span><div class="grid2"><input type="number" id="pa" inputmode="decimal" step="0.01" value="${f.next ? Math.round(f.next.left * 100) / 100 : ''}" aria-label="Amount received"><select id="pm" aria-label="Payment mode">${(curOf(sid) === 'USD' ? ['Wise', 'PayPal', 'Bank transfer', 'Other'] : ['UPI', 'Cash', 'Bank transfer', 'Other']).map(m => `<option>${m}</option>`).join('')}</select></div></label>
  <p class="small" id="paerr" style="color:var(--coral);margin-top:6px"></p>
  <div class="btns"><button class="btn" style="flex:1" data-act="savepay" data-id="${sid}">${ic('receipt')}Record and send receipt</button>${f.overdue || f.due ? `<button class="btn sec2" data-act="remind" data-id="${sid}">${ic('send')}Remind</button>` : ''}</div>
  ${b.fee.type === 'term' ? `<label class="field"><span>Instalment plan</span><select id="pl" data-act="plan" data-id="${sid}">${[2, 3, 4].map(k => `<option value="${k}" ${k === (st.plan || 3) ? 'selected' : ''}>${k} instalments of ${money(b.fee.annual / k, b.fee.cur)}</option>`).join('')}</select></label>` : ''}
  <div class="btns"><button class="btn ghost" data-act="opening" data-id="${sid}">${ic('plus')}Add an opening balance</button></div>`);
}
function sheetOpening(sid) {
  const st = STU(sid);
  openSheet(`<h3>Opening balance</h3><p class="small">For fees ${esc(first(st.name))} owed before ${fD(D.settings.feeStart, { day: 'numeric', month: 'short', year: 'numeric' })}, when the app started tracking.</p>
  <label class="field"><span>What it's for</span><input id="obl" value="Earlier fees"></label>
  <div class="grid2"><label class="field"><span>Amount (${SYM[curOf(sid)]})</span><input type="number" id="oba" inputmode="decimal" step="0.01"></label><label class="field"><span>Due</span><input type="date" id="obd" value="${ymd(t0())}"></label></div>
  <p class="small" id="oberr" style="color:var(--coral);margin-top:8px"></p>
  <div class="btns"><button class="btn full" data-act="saveopening" data-id="${sid}">Add to bills</button></div>`);
}
function sheetStudent(sid) {
  const st = STU(sid); if (!st) return;
  const q = quarter(t0()), a = attStats(sid, q.s), f = feeSummary(sid);
  openSheet(`<div style="display:flex;gap:12px;align-items:center"><span class="av" style="width:52px;height:52px;font-size:18px;background:${bcolor(st.b)}22;color:${bcolor(st.b)}">${initials(st.name)}</span><div><h3>${esc(st.name)}</h3><p class="small">${esc(bname(st.b))}</p></div></div>
  <div class="stats" style="margin:14px 0 0"><div class="st"><div class="k">Attendance</div><div class="v num">${a.held ? a.pct + '%' : '-'}</div></div><div class="st"><div class="k">Average</div><div class="v num">${calcAvg(sid)}%</div></div>${FEES() ? `<div class="st"><div class="k">Fees due</div><div class="v num" style="font-size:16px">${mny(sid, f.overdue + f.due)}</div></div>` : ''}</div>
  <div class="card flush" style="margin:12px 0 0">
   <div class="row"><span class="ic" style="color:var(--violet);background:var(--vsoft)">${ic('users')}</span><div class="grow"><div class="a">${esc(st.parentName || 'Parent')}</div><div class="b">${(st.parentEmails || []).map(esc).join(', ')}</div></div></div>
   <div class="row"><span class="ic" style="color:var(--mint);background:var(--msoft)">${ic('check')}</span><div class="grow"><div class="a">Parent consent</div><div class="b">${st.consent ? 'Given' + (st.consent.at ? ' ' + new Date(st.consent.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '') : 'Waiting for the parent to sign in'}</div></div></div>
   <div class="row"><span class="ic" style="color:var(--violet);background:var(--vsoft)">${ic('phone')}</span><div class="grow"><div class="a">Student login</div><div class="b">${(st.studentUids || []).length ? 'Linked' : 'Not linked yet (parent creates a join code)'}</div></div></div>
   <div class="row"><span class="ic" style="color:var(--amber);background:var(--asoft)">${ic('star')}</span><div class="grow"><div class="a">Leaderboard</div><div class="b">${st.optIn ? 'Name shown (parent opted in)' : 'Left off'}</div></div></div>
  </div>
  <div class="btns"><button class="btn sec2" style="flex:1" data-act="feestu" data-id="${sid}">${ic('card')}Fees</button><button class="btn sec2" style="flex:1" data-act="invite" data-id="${sid}">${ic('send')}Invite</button></div>
  <div class="btns"><button class="btn ghost" data-act="editstu" data-id="${sid}">${ic('edit')}Edit details</button><button class="btn warn" data-act="delstu" data-id="${sid}">Remove</button></div>`);
}
function sheetStudentForm(sid, bid, err, v) {
  const st = sid ? STU(sid) : null;
  v = v || (st ? { n: st.name, b: st.b, pn: st.parentName || '', e: (st.parentEmails || []).join(', ') } : { n: '', b: bid || (D.batches[0] || {}).id, pn: '', e: '' });
  openSheet(`<h3>${st ? 'Edit student' : 'Add a student'}</h3><p class="small">${st ? 'Changing an email moves access to the new address.' : 'Then send the parent the invite message from the next screen.'}</p>
  <label class="field"><span>Student name</span><input id="as" autocomplete="off" value="${esc(v.n)}"></label>
  ${st ? '' : `<label class="field"><span>Batch</span><select id="ab">${D.batches.map(b => `<option value="${b.id}" ${b.id === v.b ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></label>`}
  <label class="field"><span>Parent name</span><input id="ap" autocomplete="off" placeholder="e.g. Mrs. Rao" value="${esc(v.pn)}"></label>
  <label class="field"><span>Parent's Google email (add a second one after a comma)</span><input id="ae" type="email" multiple autocomplete="off" value="${esc(v.e)}" placeholder="name@gmail.com"></label>
  ${err ? `<div class="warnbox">${esc(err)}</div>` : ''}
  <div class="btns"><button class="btn full" data-act="savestu" data-id="${sid || ''}">${st ? 'Save changes' : 'Add student'}</button></div>`);
}
function sheetInvite(sid) {
  const st = STU(sid), url = CFG.appUrl || location.origin + location.pathname;
  const msg = `Hello ${st.parentName || ''}, ${first(st.name)}'s classes are now on the Volta Classes app: schedule, attendance, marks${FEES() ? ' and fees' : ''} in one place.\n\n1. Open ${url}\n2. Tap "Sign in with Google" using ${(st.parentEmails || [])[0] || 'your Gmail'}\n3. Give consent, then tap "Add my child's login" in settings if ${first(st.name)} has a phone.\n\nOn iPhone, use Share > Add to Home Screen. On Android, tap Install app.`;
  openSheet(`<h3>Invite ${esc(st.parentName || 'the parent')}</h3><p class="small">Send this on WhatsApp. Only the email on file can open ${esc(first(st.name))}'s data.</p>
  <label class="field"><span>Message</span><textarea id="invmsg" rows="8">${esc(msg)}</textarea></label>
  <div class="btns"><button class="btn sec2" style="flex:1" data-act="copyinv">${ic('copy')}Copy</button><a class="btn" style="flex:1" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(msg)}">${ic('send')}WhatsApp</a></div>`);
}
function sheetHW(bid) {
  openSheet(`<h3>Set homework</h3><p class="small">${esc(bname(bid))}</p><label class="field"><span>Task</span><input id="ht" placeholder="e.g. Exercise 6(A), Q1 to Q10"></label>
  <label class="field"><span>Due</span><input type="date" id="hd" value="${ymd(addD(t0(), 3))}"></label><p class="small" id="herr" style="color:var(--coral);margin-top:8px"></p>
  <div class="btns"><button class="btn full" data-act="savehw" data-b="${bid}">Post to batch</button></div>`);
}
function sheetHWView(id) {
  const h = D.hw.find(x => x.id === id); if (!h) return;
  const ss = stuOf(h.b), dn = hwDone(h), done = ss.filter(s => dn.includes(s.id)), pend = ss.filter(s => !dn.includes(s.id)), late = pd(h.due) < t0();
  const item = (s, d) => `<div class="row"><span class="av" style="background:${bcolor(h.b)}22;color:${bcolor(h.b)}">${initials(s.name)}</span><div class="grow"><div class="a">${esc(s.name)}</div></div>${d ? '<span class="pill p-up">Done</span>' : `<span class="pill ${late ? 'p-co' : 'p-am'}">${late ? 'Late' : 'Pending'}</span>`}</div>`;
  openSheet(`<h3>${esc(h.title)}</h3><p class="small">${esc(bname(h.b))} · due ${fD(h.due)} · ${done.length} of ${ss.length} done</p>
  <div class="bar2"><i style="width:${ss.length ? Math.round(done.length / ss.length * 100) : 0}%"></i></div>
  <div class="sec" style="margin:18px 2px 0"><h2>Not done yet (${pend.length})</h2></div>
  <div class="card flush" style="margin:8px 0 0">${pend.length ? pend.map(s => item(s, false)).join('') : '<p class="empty">Everyone has finished.</p>'}</div>
  <div class="sec" style="margin:18px 2px 0"><h2>Done (${done.length})</h2></div>
  <div class="card flush" style="margin:8px 0 0">${done.length ? done.map(s => item(s, true)).join('') : '<p class="empty">Nobody yet.</p>'}</div>
  ${pend.length ? `<div class="btns"><button class="btn full" data-act="hwremind" data-id="${h.id}">${ic('send')}Remind the ${pend.length} who haven't finished</button></div>` : ''}
  <div class="btns"><button class="btn ghost" data-act="hwdel" data-id="${h.id}">Delete this homework</button></div>`);
}
/* ---- Google Drive upload (tutor only): files go to a "Volta Classes" folder in the tutor's Drive,
   shared as "anyone with the link can view". Uses the drive.file scope, so Volta only sees files it created. */
let gTok = null, gTokExp = 0, gisP = null;
const loadGis = () => gisP || (gisP = new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = 'https://accounts.google.com/gsi/client'; sc.async = true; sc.onload = res; sc.onerror = () => { gisP = null; rej(new Error('Could not reach Google. Check the internet connection.')); }; document.head.appendChild(sc); }));
function driveToken() {
  if (gTok && Date.now() < gTokExp - 60000) return Promise.resolve(gTok);
  if (!window.google || !google.accounts) return Promise.reject(new Error('Google is still loading. Tap Upload again.'));
  return new Promise((res, rej) => {
    google.accounts.oauth2.initTokenClient({ client_id: CFG.googleClientId, scope: 'https://www.googleapis.com/auth/drive.file', hint: U && U.email,
      callback: r => { if (r.error) return rej(new Error('Drive access was not allowed.')); gTok = r.access_token; gTokExp = Date.now() + (r.expires_in || 3600) * 1000; res(gTok); },
      error_callback: e => rej(new Error(e && e.type === 'popup_failed_to_open' ? 'Allow pop-ups for this site, then try again.' : 'Drive sign-in was closed.')) }).requestAccessToken({ prompt: '' });
  });
}
async function gfetch(url, opt = {}) {
  const r = await fetch(url, { ...opt, headers: { Authorization: 'Bearer ' + gTok, ...(opt.headers || {}) } });
  if (r.status === 401) { gTok = null; throw new Error('Google sign-in expired. Tap Upload again.'); }
  if (!r.ok) { const j = await r.json().catch(() => ({})); const m = (j.error && j.error.message) || 'Drive error ' + r.status; throw new Error(/has not been used|disabled/i.test(m) ? 'Google Drive is not switched on for Volta yet.' : m); }
  return r;
}
async function voltaFolder() {
  let id = lget('volta-drive-folder', '');
  if (id) { const r = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?fields=id,trashed`, { headers: { Authorization: 'Bearer ' + gTok } }); if (r.ok && !(await r.json()).trashed) return id; }
  const q = encodeURIComponent("name='Volta Classes' and mimeType='application/vnd.google-apps.folder' and trashed=false");
  const f = await (await gfetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id)&spaces=drive`)).json();
  id = f.files && f.files[0] ? f.files[0].id : (await (await gfetch('https://www.googleapis.com/drive/v3/files?fields=id', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Volta Classes', mimeType: 'application/vnd.google-apps.folder' }) })).json()).id;
  lset('volta-drive-folder', id); return id;
}
async function driveUpload(file, name, onp) {
  const folder = await voltaFolder();
  const init = await gfetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,webViewLink', { method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': file.type || 'application/octet-stream' }, body: JSON.stringify({ name, parents: [folder] }) });
  const loc = init.headers.get('Location'); if (!loc) throw new Error('Drive did not accept the upload.');
  const meta = await new Promise((res, rej) => { const x = new XMLHttpRequest(); x.open('PUT', loc); x.upload.onprogress = e => e.lengthComputable && onp && onp(e.loaded / e.total);
    x.onload = () => x.status < 300 ? res(JSON.parse(x.responseText)) : rej(new Error('Upload failed (' + x.status + ').')); x.onerror = () => rej(new Error('Upload failed. Check the internet connection.')); x.send(file); });
  await gfetch(`https://www.googleapis.com/drive/v3/files/${meta.id}/permissions`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role: 'reader', type: 'anyone' }) });
  return meta.webViewLink || `https://drive.google.com/file/d/${meta.id}/view`;
}
function sheetNote(bid, err) {
  if (FIRE && CFG.googleClientId) loadGis().catch(() => {});
  const tests = D.tests.filter(t => t.b === bid).sort((a, c) => pd(c.date) - pd(a.date));
  openSheet(`<h3>Share notes</h3><p class="small">Upload a file straight from your phone or computer. Volta saves it to a <b>Volta Classes</b> folder in your Google Drive and shares it as "anyone with the link can view". Or paste a link you already have.</p>
  <div class="grid2" style="margin-top:10px"><label class="chk" style="margin:0"><input type="radio" name="nmode" value="file" checked data-act="nmode"><span><b>Upload a file</b></span></label><label class="chk" style="margin:0"><input type="radio" name="nmode" value="link" data-act="nmode"><span><b>Paste a link</b></span></label></div>
  <label class="field"><span>Type</span><select id="nk" data-act="nkind"><option value="notes">Notes</option><option value="paper">Test paper</option><option value="key">Answer key (unlocks after the test)</option></select></label>
  <label class="field"><span>Title</span><input id="ntl" placeholder="e.g. Chapter 6 notes"></label>
  <label class="field" id="nfw"><span>File (PDF, photo, Word and others, up to 50 MB)</span><input id="nfile" type="file" data-act="nfile" accept="application/pdf,image/*,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt"></label>
  <label class="field" id="nuw" style="display:none"><span>Link</span><input id="nu" type="url" placeholder="https://drive.google.com/..."></label>
  <div id="nprog" class="small" style="display:none;margin-top:8px"></div>
  <label class="field" id="ntw" style="display:none"><span>For test</span><select id="nte">${tests.map(t => `<option value="${t.id}">${esc(t.title)} · ${fD(t.date)}</option>`).join('') || '<option value="">No tests yet</option>'}</select></label>
  ${err ? `<div class="warnbox">${esc(err)}</div>` : ''}
  <div class="btns"><button class="btn full" data-act="savenote" data-b="${bid}">Share with batch</button></div>`);
}
function sheetBatch(v, err, id) {
  const b = id ? B(id) : null;
  v = v || (b ? { name: b.name, color: b.color, fee: b.fee.type, rate: b.fee.rate || 250, annual: b.fee.annual || 18000, cur: b.fee.cur || 'INR', auto: !!b.fee.auto, loc: (b.loc || {}).name || '', locu: (b.loc || {}).url || '', slots: (b.slots || []).map(x => ({ ...x })), from: ymd(t0()) }
    : { name: '', color: COLORS[D.batches.length % COLORS.length], fee: 'session', rate: 250, annual: 18000, cur: 'INR', auto: false, slots: [{ dow: 1, start: '17:00', mins: 60 }] });
  const sym = SYM[v.cur] || '₹';
  const slot = (sl, i) => `<div class="grid2 slotrow" style="grid-template-columns:.95fr 1.3fr .8fr 44px;gap:6px;margin-top:8px">
    <select id="sd${i}" aria-label="Day ${i + 1}">${DOWS.map((d, k) => `<option value="${k}" ${String(sl.dow) === String(k) ? 'selected' : ''}>${d}</option>`).join('')}</select>
    <input type="time" id="st${i}" value="${sl.start}" aria-label="Start time ${i + 1}">${durInput('sm' + i + 'x', sl.mins, 'Length of class ' + (i + 1) + ' in minutes')}
    <button type="button" class="btn sec2" style="padding:0;min-height:46px" data-act="delslot" data-i="${i}" data-id="${id || ''}" aria-label="Remove this class">${ic('x')}</button></div>`;
  openSheet(`<h3>${b ? 'Edit batch' : 'New batch'}</h3><p class="small">${b ? 'Change weekly days, times or lengths. Classes already moved or added by hand stay as they are.' : 'Add one line per weekly class. Leave none for a pay-as-you-go student: you add each class when it is confirmed.'}</p>${durList}
  <label class="field"><span>Batch name</span><input id="bn" value="${esc(v.name)}" placeholder="e.g. ICSE 9 Physics"></label>
  <label class="field"><span>Usual location</span><input id="bloc" value="${esc(v.loc || '')}" placeholder="e.g. Volta Classes, Alkapuri"></label>
  <label class="field"><span>Google Maps link (optional)</span><input id="blocu" inputmode="url" value="${esc(v.locu || '')}" placeholder="https://maps.app.goo.gl/..."></label>
  <div class="field"><span>Colour</span><div style="display:flex;gap:10px;flex-wrap:wrap">${COLORS.map(c => `<button type="button" data-act="bcolor" data-c="${c}" data-id="${id || ''}" aria-label="Colour ${c}" style="width:40px;height:40px;border-radius:12px;background:${c};${c === v.color ? 'outline:3px solid var(--ink);outline-offset:2px' : ''}"></button>`).join('')}</div></div>
  <div class="field"><span>Weekly classes: ${v.slots.length ? v.slots.length + ' a week · day, start time, minutes' : 'none (no fixed schedule)'}</span>${v.slots.map(slot).join('')}
  ${v.slots.length < 7 ? `<button type="button" class="btn sec2 full" style="margin-top:8px" data-act="addslot" data-id="${id || ''}">${ic('plus')}Add a weekly class</button>` : ''}</div>
  ${b ? `<label class="field"><span>Apply schedule changes from</span><input type="date" id="bfrom" value="${v.from || ymd(t0())}" min="${ymd(t0())}"></label>` : ''}
  <div style="${FEES() ? '' : 'display:none'}"><label class="field"><span>Fees</span><select id="bf" data-act="bfee" data-id="${id || ''}"><option value="session" ${v.fee === 'session' ? 'selected' : ''}>Fixed fee per class, billed each quarter</option><option value="hourly" ${v.fee === 'hourly' ? 'selected' : ''}>Per hour, by class length, billed each quarter</option><option value="term" ${v.fee === 'term' ? 'selected' : ''}>Yearly fee in instalments</option></select></label>
  <div class="grid2" style="grid-template-columns:1fr 1.6fr"><label class="field"><span>Currency</span><select id="bcur" data-act="bcur" data-id="${id || ''}"><option value="INR" ${v.cur === 'INR' ? 'selected' : ''}>₹ INR</option><option value="USD" ${v.cur === 'USD' ? 'selected' : ''}>$ USD</option></select></label>
  <label class="field"><span>${v.fee === 'session' ? `Fee per class (${sym})` : v.fee === 'hourly' ? `Fee per hour (${sym})` : `Yearly fee (${sym})`}</span><input type="number" inputmode="decimal" step="0.01" id="bamt" value="${v.fee === 'term' ? v.annual : v.rate}"></label></div></div>
  ${v.fee !== 'term' ? `<label class="chk" style="border:0"><input type="checkbox" id="bauto" ${v.auto ? 'checked' : ''}><span><b>Count booked classes as taken.</b> No attendance needed: a class is billed once it ends, unless you mark it as not held.</span></label>` : ''}
  ${err ? `<div class="warnbox">${esc(err)}</div>` : ''}
  <div class="btns"><button class="btn full" data-act="savebatch" data-id="${id || ''}">${b ? 'Save batch' : 'Create batch'}</button></div>`);
  $('#sheet').dataset.color = v.color;
}
function readBatchForm() {
  const fee = $('#bf').value, amt = +$('#bamt').value, n = document.querySelectorAll('#sheet .slotrow').length;
  return { name: $('#bn').value.trim(), color: $('#sheet').dataset.color, fee, rate: fee !== 'term' ? amt : 250, annual: fee === 'term' ? amt : 18000,
    cur: $('#bcur').value, auto: !!($('#bauto') && $('#bauto').checked),
    from: $('#bfrom') ? $('#bfrom').value : null, loc: $('#bloc').value.trim(), locu: $('#blocu').value.trim(),
    slots: [...Array(n)].map((_, i) => ({ dow: $('#sd' + i).value, start: $('#st' + i).value, mins: +$('#sm' + i + 'x').value })) };
}
function sheetNotifs() {
  const L = myNotifs().slice(0, 50);
  lset(seenKey(), Date.now());
  const ago = t => { const m = Math.round((Date.now() - t) / 6e4); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' hr ago' : Math.round(m / 1440) + ' days ago'; };
  const kic = { class: 'clock', test: 'task', fee: 'card', marks: 'chart', info: 'bell' };
  openSheet(`<h3>Notifications</h3><p class="small">${U.role === 'tutor' ? 'What the app has sent, and reminders for you.' : 'Messages from Volta Classes.'}</p>
  <div class="card flush" style="margin:12px 0 0">${L.length ? L.map(n => `<div class="row"><span class="ic" style="color:var(--violet);background:var(--vsoft)">${ic(kic[n.kind] || 'bell')}</span><div class="grow"><div class="a">${esc(n.title)}</div><div class="b">${esc(n.body)}</div></div><span class="small" style="flex-shrink:0">${ago(n.time)}</span></div>`).join('') : '<p class="empty">Nothing yet.</p>'}</div>`);
  render();
}
function sheetMenu() {
  const st = U.role === 'parent' ? kid() : U.role === 'student' ? meStu() : null;
  const name = FIRE ? U.name : U.role === 'tutor' ? 'Darshan' : U.role === 'parent' ? (st ? st.parentName : U.name) : (st ? st.name : U.name);
  let extra = '';
  if (U.role === 'tutor') extra = `<div class="grid2"><label class="field"><span>Families' class reminder</span><select id="sm1">${[15, 30, 60, 120].map(m => `<option value="${m}" ${m === D.settings.classMins ? 'selected' : ''}>${m >= 60 ? m / 60 + ' hr' : m + ' min'} before</option>`).join('')}</select></label>
   <label class="field"><span>Test reminder</span><select id="sm2">${[18, 19, 20, 21].map(h => `<option value="${h}" ${h === D.settings.testHour ? 'selected' : ''}>${h - 12} pm, day before</option>`).join('')}</select></label></div>
   <div class="grid2"><label class="field"><span>My class reminder</span><select id="sm8">${[15, 30, 60, 120].map(m => `<option value="${m}" ${m === (D.settings.tutorMins ?? 30) ? 'selected' : ''}>${m >= 60 ? m / 60 + ' hr' : m + ' min'} before</option>`).join('')}</select></label>
   <label class="field"><span>My morning summary</span><select id="sm9">${[[-1, 'Off'], [6, '6 am'], [7, '7 am'], [8, '8 am'], [9, '9 am']].map(([h, l]) => `<option value="${h}" ${h === (D.settings.digestHour ?? 7) ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
   <label class="chk" style="border:0;margin-top:6px"><input type="checkbox" id="sm3" ${D.settings.absentAlerts ? 'checked' : ''}><span><b>Absent alerts.</b> Tell parents when you mark their child absent.</span></label>
   <div class="grid2"><label class="field"><span>Name on receipts</span><input id="sm4" value="${esc(D.settings.receiptName)}"></label><label class="field"><span>Phone on receipts</span><input id="sm5" value="${esc(D.settings.receiptPhone)}" inputmode="tel"></label></div>
   <label class="chk" style="border:0;margin-top:6px"><input type="checkbox" id="sm7" ${FEES() ? 'checked' : ''}><span><b>Track fees.</b> Off: fees are hidden for you and parents, and no fee reminders go out.</span></label>
   <label class="field"><span>Track fees from</span><input type="date" id="sm6" value="${D.settings.feeStart}"></label>
   <div class="btns"><button class="btn full sec2" data-act="savesettings">Save settings</button></div>`;
  if (U.role === 'parent' && st) extra = `${(U.kids || []).length > 1 ? `<label class="field"><span>Child</span><select id="kidsel" data-act="kidsel">${U.kids.map(id => STU(id)).filter(Boolean).map(s => `<option value="${s.id}" ${s.id === U.child ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>` : ''}
   <label class="chk" style="margin-top:8px"><input type="checkbox" id="pm1" data-act="optin" ${st.optIn ? 'checked' : ''}><span><b>Show ${esc(first(st.name))} on the leaderboard.</b> Turn off to keep the name private.</span></label>
   <div class="btns"><button class="btn full sec2" data-act="joincode">${ic('phone')}Add my child's login</button></div>`;
  const pushRow = FIRE ? `<div class="btns"><button class="btn sec2" style="flex:1" data-act="push">${ic('bell')}${'Notification' in window && Notification.permission === 'granted' ? 'Notifications on' : 'Turn on notifications'}</button>${!standalone() ? `<button class="btn sec2" style="flex:1" data-act="install">${ic('phone')}Install app</button>` : ''}</div>` : '';
  openSheet(`<div style="display:flex;gap:12px;align-items:center"><span class="av" style="background:var(--vsoft);color:var(--violet);width:48px;height:48px">${initials(name)}</span><div><h3>${esc(name)}</h3><p class="small">${U.role === 'tutor' ? 'Tutor' : U.role === 'parent' ? 'Parent' : 'Student'}${FIRE ? ' · ' + esc(U.email) : ' · demo account'}</p></div></div>
  ${extra}${pushRow}
  <div class="btns"><button class="btn sec2" style="flex:1" data-act="logout">${ic('logout')}${FIRE ? 'Sign out' : 'Switch account'}</button>${FIRE ? '' : '<button class="btn ghost" data-act="reset">Reset demo data</button>'}</div>
  <p class="small" style="margin-top:10px">${FIRE ? 'Your data is stored in Google Firebase and only people linked to a student can see it.' : 'Demo: changes stay in this browser only.'}</p>`);
}
function sheetReceipt(id) {
  const p = D.pays.find(x => x.id === id), st = STU(p.sid);
  openSheet(`<div style="text-align:center">${logo(48)}<h3 style="margin-top:8px">Receipt ${esc(p.no)}</h3><p class="small">${esc(D.settings.receiptName || 'Volta Classes')}${D.settings.receiptPhone ? ' · ' + esc(D.settings.receiptPhone) : ''}</p>
  <div class="num" style="font-size:34px;font-weight:800;margin:14px 0 2px">${mny(p.sid, p.amount)}</div><span class="pill p-up">Paid by ${esc(p.mode)}</span></div>
  <div class="card flush" style="margin:16px 0 0"><div class="row"><div class="grow b">Student</div><b>${esc(st ? st.name : '')}</b></div><div class="row"><div class="grow b">Batch</div><b>${esc(st ? bname(st.b) : '')}</b></div><div class="row"><div class="grow b">Date</div><b>${fD(p.date, { day: 'numeric', month: 'long', year: 'numeric' })}</b></div></div>
  <p class="note">Take a screenshot to keep a copy.</p>`);
}
function sheetJoinCode(code, exp) {
  openSheet(`<h3>Your child's join code</h3><p class="small">On ${esc(first(kid().name))}'s phone: open Volta Classes, sign in with their own Google account, and enter this code.</p>
  <div class="code num">${code.slice(0, 4)}-${code.slice(4)}</div><p class="small" style="text-align:center">Works once, until ${new Date(exp).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}.</p>
  <p class="small" style="margin-top:10px">${esc(first(kid().name))} will see schedule, marks, notes and homework.${FEES() ? ' Fees stay visible only to you.' : ''}</p>`);
}
function sheetInstall() {
  const ios = isIOS();
  openSheet(`<h3>Install Volta Classes</h3>${ios ? `<p class="small">On iPhone or iPad, using Safari:</p><ol style="margin:10px 0 0;padding-left:20px;line-height:1.9;font-size:14.5px"><li>Tap the <b>Share</b> button at the bottom of Safari.</li><li>Choose <b>Add to Home Screen</b>, then <b>Add</b>.</li><li>Open Volta from your Home Screen and turn on notifications.</li></ol>`
    : installEvt ? `<p class="small">Adds Volta to your home screen like a normal app.</p><div class="btns"><button class="btn full" data-act="doinstall">Install app</button></div>`
    : `<p class="small">In Chrome, open the menu (three dots) and choose <b>Install app</b> or <b>Add to Home screen</b>.</p>`}`);
}

/* ================= operations (demo + live) ================= */
const SV_ = (...p) => F.doc(db, ...p);
const OPS = {
  async attendance(s, m) {
    const pres = Object.values(m).filter(Boolean).length;
    if (FIRE) {
      const wb = F.writeBatch(db), rate = sessAmount(B(s.b), s);
      for (const sid in m) wb.set(SV_('students', sid, 'attendance', s.id), { p: m[sid], date: s.date, b: s.b, rate });
      wb.update(SV_('batches', s.b, 'sessions', s.id), { status: 'held', present: pres });
      await wb.commit();
    } else { D.att[s.id] = m; s.status = 'held'; saveDemo(); }
  },
  async resched(s, d, t, m) {
    if (FIRE) await F.updateDoc(SV_('batches', s.b, 'sessions', s.id), { date: d, start: t, mins: m, moved: true, reminded: false });
    else { Object.assign(s, { date: d, start: t, mins: m, moved: true }); delete D.sent['c:' + s.id]; saveDemo(); }
  },
  async setLoc(s, loc) {
    if (FIRE) await F.updateDoc(SV_('batches', s.b, 'sessions', s.id), { loc: loc || null });
    else { if (loc) s.loc = loc; else delete s.loc; saveDemo(); }
  },
  async cancel(s) {
    if (FIRE) { const wb = F.writeBatch(db); wb.update(SV_('batches', s.b, 'sessions', s.id), { status: 'cancelled' });
      if (s.status === 'held') for (const st of stuOf(s.b)) wb.delete(SV_('students', st.id, 'attendance', s.id));
      await wb.commit(); }
    else { s.status = 'cancelled'; delete D.att[s.id]; saveDemo(); }
  },
  async extra(v) {
    const b = B(v.b), id = `${v.b}_${v.d}_${hhmm(v.t)}_x${Math.random().toString(36).slice(2, 6)}`, s = { date: v.d, start: v.t, mins: v.m, status: 'scheduled', extra: true, rate: b.fee.rate || 0 };
    if (FIRE) await F.setDoc(SV_('batches', v.b, 'sessions', id), s); else { D.sessions.push({ id, b: v.b, ...s }); saveDemo(); }
  },
  async addTest(t) { if (FIRE) await F.addDoc(F.collection(db, 'batches', t.b, 'tests'), { title: t.title, date: t.date, start: t.start, mins: t.mins, max: t.max, published: false }); else { D.tests.push({ id: 't' + (++D.n), ...t, published: false }); saveDemo(); } },
  async editTest(t, ch) {
    const nt = { ...t, ...ch };
    if (FIRE) {
      const upd = { title: ch.title, date: ch.date, start: ch.start, mins: ch.mins, max: ch.max };
      if (ch.date !== t.date || ch.start !== t.start) upd.reminded = false;
      await F.updateDoc(SV_('batches', t.b, 'tests', t.id), upd);
      if (t.published) { const i = D.tests.findIndex(x => x.id === t.id); D.tests[i] = nt; await OPS.marks(nt, D.scores[t.id] || {}, true); }
    } else { const mv = ch.date !== t.date || ch.start !== t.start; Object.assign(t, ch); if (mv) delete D.sent['t:' + t.id]; saveDemo(); }
  },
  async saveFb(t, sid, f) {
    D.fb = D.fb || {}; (D.fb[t.id] = D.fb[t.id] || {})[sid] = f;
    if (!FIRE) { saveDemo(); return; }
    const wb = F.writeBatch(db);
    wb.set(SV_('batches', t.b, 'marks', t.id), { scores: D.scores[t.id] || {}, fb: D.fb[t.id] });
    if (t.published && (D.scores[t.id] || {})[sid] != null) wb.set(SV_('students', sid, 'scores', t.id), { fb: fbOf(t.id, sid) }, { merge: true });
    await wb.commit();
  },
  async delTest(t) { if (FIRE) { const wb = F.writeBatch(db); wb.delete(SV_('batches', t.b, 'tests', t.id)); wb.delete(SV_('batches', t.b, 'marks', t.id)); await wb.commit(); } else { D.tests = D.tests.filter(x => x !== t); delete D.scores[t.id]; saveDemo(); } },
  async marks(t, sc, pub) {
    if (!FIRE) { D.scores[t.id] = sc; if (pub) t.published = true; saveDemo(); return; }
    const wb = F.writeBatch(db);
    wb.set(SV_('batches', t.b, 'marks', t.id), { scores: sc, fb: (D.fb || {})[t.id] || {} });
    if (pub) {
      D.scores[t.id] = sc;
      const vals = Object.values(sc), avg = vals.length ? Math.round(vals.reduce((a, c) => a + c, 0) / vals.length / t.max * 100) : 0;
      wb.update(SV_('batches', t.b, 'tests', t.id), { published: true, avg });
      const ranked = Object.entries(sc).sort((a, c) => c[1] - a[1]);
      for (const [sid, m] of ranked) wb.set(SV_('students', sid, 'scores', t.id), { marks: m, max: t.max, rank: ranked.findIndex(e => e[0] === sid) + 1, of: ranked.length, avg, title: t.title, date: t.date, fb: fbOf(t.id, sid) });
      const tp = { ...t, published: true }, others = D.tests.map(x => x.id === t.id ? tp : x);
      const avgOf = sid => { const ps = others.filter(x => x.b === t.b && x.published && (D.scores[x.id] || {})[sid] != null).map(x => Math.round(D.scores[x.id][sid] / x.max * 100)); return ps.length ? Math.round(ps.reduce((a, c) => a + c, 0) / ps.length) : 0; };
      const arr = stuOf(t.b).map(s => [s, avgOf(s.id)]).sort((a, c) => c[1] - a[1]);
      arr.forEach(([s, a], i) => {
        wb.update(SV_('students', s.id), { stats: { avg: a, rank: i + 1, of: arr.length } });
        if (s.optIn) wb.set(SV_('batches', t.b, 'board', s.id), { name: shortName(s.name), avg: a }); else wb.delete(SV_('batches', t.b, 'board', s.id));
      });
    }
    await wb.commit();
  },
  async payment(sid, amt, mode) {
    if (!FIRE) { const p = { id: 'py' + (++D.n), sid, amount: amt, date: ymd(t0()), mode, no: 'VC-' + (++D.rc) }; D.pays.push(p); saveDemo(); return p; }
    const no = await F.runTransaction(db, async tx => { const r = SV_('counters', 'receipts'), c = await tx.get(r), n = (c.exists() ? c.data().next : 1); tx.set(r, { next: n + 1 }); return 'VC-' + String(n).padStart(4, '0'); });
    const p = { amount: amt, date: ymd(t0()), mode, no, at: Date.now() };
    await F.addDoc(F.collection(db, 'students', sid, 'payments'), p); return p;
  },
  async opening(sid, label, amount, due) { if (FIRE) await F.addDoc(F.collection(db, 'students', sid, 'bills'), { label, amount, due }); else { D.bills.push({ id: 'bl' + (++D.n), sid, label, amount, due }); saveDemo(); } },
  async plan(sid, k) { if (FIRE) await F.updateDoc(SV_('students', sid), { plan: k }); else { STU(sid).plan = k; saveDemo(); } },
  async saveBatch(id, data, from) {
    // future regular classes that no longer match a weekly slot are removed; changed lengths are updated
    const fix = (b, apply) => {
      const now = new Date();
      for (const s of D.sessions) {
        if (s.b !== id || s.extra || s.moved || s.status !== 'scheduled' || s.date < from || sessStart(s) <= now) continue;
        const sl = (data.slots || []).find(x => x.dow === pd(s.date).getDay() && x.start === s.start);
        apply(s, sl ? (sl.mins !== s.mins ? { mins: sl.mins } : null) : 'delete');
      }
    };
    if (FIRE) {
      if (id) {
        const wb = F.writeBatch(db);
        wb.update(SV_('batches', id), data);
        fix(B(id), (s, ch) => { if (ch === 'delete') wb.delete(SV_('batches', id, 'sessions', s.id)); else if (ch) wb.update(SV_('batches', id, 'sessions', s.id), ch); });
        await wb.commit();
        const keep = D.sessions.filter(s => !(s.b === id && !s.extra && !s.moved && s.status === 'scheduled' && s.date >= from && sessStart(s) > new Date() && !(data.slots || []).some(x => x.dow === pd(s.date).getDay() && x.start === s.start)));
        D.sessions = keep; ensured[id] = 1; await ensureSessions({ ...B(id), ...data, id }); return id;
      }
      const r = await F.addDoc(F.collection(db, 'batches'), { ...data, memberEmails: [], memberUids: [], created: Date.now() }); return r.id;
    }
    if (id) {
      const del = new Set();
      fix(B(id), (s, ch) => { if (ch === 'delete') del.add(s.id); else if (ch) Object.assign(s, ch); });
      D.sessions = D.sessions.filter(s => !del.has(s.id));
      Object.assign(B(id), data); demoEnsure(B(id)); saveDemo(); return id;
    }
    const nid = 'b' + (++D.n); const b = { id: nid, ...data, memberEmails: [], memberUids: [] }; D.batches.push(b); demoEnsure(b); saveDemo(); return nid;
  },
  async saveStudent(sid, data) {
    if (FIRE) {
      let id = sid;
      if (sid) await F.updateDoc(SV_('students', sid), data);
      else { const r = await F.addDoc(F.collection(db, 'students'), { ...data, studentUids: [], optIn: false, consent: null, stats: null, created: Date.now() }); id = r.id; }
      const b = data.b || STU(sid).b, all = D.students.filter(s => s.b === b && s.id !== id).flatMap(s => s.parentEmails || []);
      await F.updateDoc(SV_('batches', b), { memberEmails: [...new Set([...all, ...data.parentEmails])] });
      return id;
    }
    if (sid) Object.assign(STU(sid), data); else { sid = 's' + (++D.n); D.students.push({ id: sid, ...data, studentUids: [], optIn: false, consent: null, stats: null }); }
    const b = B(STU(sid).b); b.memberEmails = [...new Set(stuOf(b.id).flatMap(s => s.parentEmails))]; saveDemo(); return sid;
  },
  async removeStudent(sid) {
    const st = STU(sid);
    if (FIRE) {
      for (const sub of ['attendance', 'scores', 'payments', 'bills', 'pfeed', 'sfeed']) {
        const snap = await F.getDocs(F.collection(db, 'students', sid, sub));
        for (let i = 0; i < snap.docs.length; i += 400) { const wb = F.writeBatch(db); snap.docs.slice(i, i + 400).forEach(d => wb.delete(d.ref)); await wb.commit(); }
      }
      const rest = D.students.filter(s => s.b === st.b && s.id !== sid), wb = F.writeBatch(db);
      wb.delete(SV_('batches', st.b, 'board', sid)); wb.delete(SV_('students', sid));
      wb.update(SV_('batches', st.b), { memberEmails: [...new Set(rest.flatMap(s => s.parentEmails || []))], memberUids: [...new Set(rest.flatMap(s => s.studentUids || []))] });
      await wb.commit(); return;
    }
    D.students = D.students.filter(s => s.id !== sid); D.pays = D.pays.filter(p => p.sid !== sid); D.bills = D.bills.filter(b => b.sid !== sid);
    for (const k in D.att) delete D.att[k][sid]; for (const k in D.scores) delete D.scores[k][sid]; D.hw.forEach(h => h.done = hwDone(h).filter(x => x !== sid));
    const b = B(st.b); if (b) { b.memberEmails = [...new Set(stuOf(b.id).flatMap(s => s.parentEmails))]; } saveDemo();
  },
  async deleteBatch(id) {
    if (FIRE) {
      unlistenPrefix('b:' + id);
      for (const sub of ['sessions', 'tests', 'notes', 'feed', 'board', 'keys', 'marks', 'homework']) {
        const snap = await F.getDocs(F.collection(db, 'batches', id, sub));
        for (let i = 0; i < snap.docs.length; i += 400) { const wb = F.writeBatch(db); snap.docs.slice(i, i + 400).forEach(d => wb.delete(d.ref)); await wb.commit(); }
      }
      await F.deleteDoc(SV_('batches', id));
      for (const n in D._ || {}) if (D._[n] && D._[n][id]) { delete D._[n][id]; D[n] = Object.values(D._[n]).flat(); }
      delete D.board[id]; delete ensured[id]; return;
    }
    D.batches = D.batches.filter(b => b.id !== id); D.sessions = D.sessions.filter(x => x.b !== id); D.tests = D.tests.filter(x => x.b !== id);
    D.notes = D.notes.filter(x => x.b !== id); D.hw = D.hw.filter(x => x.b !== id); delete D.board[id]; saveDemo();
  },
  async addHW(b, title, due) { if (FIRE) await F.addDoc(F.collection(db, 'batches', b, 'homework'), { title, due, done: {}, by: '' }); else { D.hw.push({ id: 'h' + (++D.n), b, title, due, done: [] }); saveDemo(); } },
  async delHW(h) { if (FIRE) await F.deleteDoc(SV_('batches', h.b, 'homework', h.id)); else { D.hw = D.hw.filter(x => x !== h); saveDemo(); } },
  async toggleHW(h, sid, on) {
    if (FIRE) await F.updateDoc(SV_('batches', h.b, 'homework', h.id), { ['done.' + sid]: on, by: sid });
    else { const d = hwDone(h); h.done = on ? [...new Set([...d, sid])] : d.filter(x => x !== sid); saveDemo(); }
  },
  async addNote(b, n, url) {
    if (FIRE) {
      const ref = F.doc(F.collection(db, 'batches', b, 'notes'));
      const wb = F.writeBatch(db);
      if (n.kind === 'key') { wb.set(ref, n); wb.set(SV_('batches', b, 'keys', ref.id), { url, unlockAt: F.Timestamp.fromMillis(n.unlockAt) }); }
      else wb.set(ref, { ...n, url });
      await wb.commit();
    } else { D.notes.push({ id: 'n' + (++D.n), b, ...n, url }); saveDemo(); }
  },
  async noteUrl(n) {
    if (!FIRE || n.kind !== 'key') return n.url;
    if (D._keys && D._keys[n.id]) return D._keys[n.id];
    const d = await F.getDoc(SV_('batches', n.b, 'keys', n.id)); return d.exists() ? d.data().url : '';
  },
  async consent(sid, optIn) {
    const c = { by: FIRE ? U.email : 'demo', at: Date.now() };
    if (FIRE) { await F.updateDoc(SV_('students', sid), { consent: c, optIn }); await boardSelf(sid, optIn); }
    else { Object.assign(STU(sid), { consent: c, optIn }); saveDemo(); }
  },
  async optIn(sid, on) {
    if (FIRE) { await F.updateDoc(SV_('students', sid), { optIn: on }); await boardSelf(sid, on); }
    else { STU(sid).optIn = on; saveDemo(); }
  },
  async joinCode(sid) {
    const code = randCode(), exp = Date.now() + 15 * 6e4;
    if (FIRE) await F.setDoc(SV_('joinCodes', code), { sid, b: STU(sid).b, by: U.email, exp: F.Timestamp.fromMillis(exp) });
    else { D.codes = D.codes || {}; D.codes[code] = { sid, exp }; saveDemo(); }
    return { code, exp };
  },
  async redeem(code) {
    if (!FIRE) { const c = (D.codes || {})[code]; if (!c || c.exp < Date.now()) throw new Error('That code is wrong or has expired. Ask your parent for a new one.');
      const st = STU(c.sid); st.studentUids = [...new Set([...(st.studentUids || []), 'u-demo'])]; delete D.codes[code]; saveDemo(); return c.sid; }
    const d = await F.getDoc(SV_('joinCodes', code));
    if (!d.exists() || d.data().exp.toMillis() < Date.now()) throw new Error('That code is wrong or has expired. Ask your parent for a new one.');
    const { sid, b } = d.data(), wb = F.writeBatch(db);
    wb.update(SV_('students', sid), { studentUids: F.arrayUnion(U.uid), joinCode: code });
    wb.update(SV_('batches', b), { memberUids: F.arrayUnion(U.uid), lastJoin: sid });
    await wb.commit();
    await F.deleteDoc(SV_('joinCodes', code)).catch(() => {});
    return sid;
  },
  async settings(s) { if (FIRE) await F.setDoc(SV_('settings', 'app'), s, { merge: true }); else { Object.assign(D.settings, s); saveDemo(); } }
};
async function boardSelf(sid, on) {
  const st = STU(sid), ref = SV_('batches', st.b, 'board', sid);
  try {
    if (!on) await F.deleteDoc(ref);
    else if (st.stats && st.boardName) await F.setDoc(ref, { name: st.boardName, avg: st.stats.avg });
  } catch (e) { console.warn('board', e.code || e); }
}
function demoEnsure(b) {
  const T = t0(), have = new Set(D.sessions.map(s => s.id));
  for (let d = new Date(T); d <= addD(T, 42); d = addD(d, 1)) for (const sl of slotsFor(b, ymd(d))) if (sl.dow === d.getDay()) {
    const id = `${b.id}_${ymd(d)}_${hhmm(sl.start)}`; if (have.has(id)) continue;
    const s = { id, b: b.id, date: ymd(d), start: sl.start, mins: sl.mins, status: 'scheduled', rate: b.fee.rate || 0 };
    if (sessStart(s) > new Date()) D.sessions.push(s);
  }
}
const fail = e => { console.warn(e); toast('Could not save: ' + (e.code === 'permission-denied' ? 'not allowed' : (e.message || e))); };
const done = () => { if (!FIRE) render(); };

/* ================= actions ================= */
const A = {
  close: () => closeSheet(),
  google: () => signInGoogle(),
  demologin: el => {
    const r = el.dataset.r, id = el.dataset.id;
    U = { role: r, name: el.dataset.n, uid: 'demo-' + r + id };
    if (r === 'parent') { U.child = id; U.kids = [id]; U.email = STU(id).parentEmails[0]; }
    if (r === 'student') U.sid = id;
    ui.view = 'home'; ui.batch = null; render(); demoScheduler();
  },
  logout: async () => { closeSheet(); if (FIRE) await F.signOut(auth); else { U = null; render(); } },
  reset: () => { D = seed(); saveDemo(); closeSheet(); render(); toast('Demo data reset'); },
  consent: async () => { if (!$('#c1').checked) { $('#cerr').textContent = 'Please tick the first box to continue.'; return; }
    try { await OPS.consent(U.child, $('#c2').checked); done(); toast('Thank you. You are all set.'); } catch (e) { fail(e); } },
  go: el => { ui.view = el.dataset.v; ui.batch = null; closeSheet(); render(); window.scrollTo(0, 0); },
  kid: el => { U.child = el.dataset.id; lset('volta-child', U.child); render(); },
  kidsel: el => { U.child = el.value; lset('volta-child', U.child); closeSheet(); render(); },
  notifs: () => sheetNotifs(),
  menu: () => sheetMenu(),
  push: () => enablePush(),
  install: () => sheetInstall(),
  doinstall: async () => { if (installEvt) { installEvt.prompt(); await installEvt.userChoice.catch(() => {}); installEvt = null; closeSheet(); } },
  receipt: el => sheetReceipt(el.dataset.id),
  hwtoggle: async el => { const h = D.hw.find(x => x.id === el.dataset.id); try { await OPS.toggleHW(h, U.sid, el.checked); done(); } catch (e) { fail(e); } },
  week: el => { ui.week += +el.dataset.d; ui.day = null; render(); },
  day: el => { ui.day = el.dataset.d; render(); },
  ttab: el => { ui.ttab = el.dataset.t; render(); },
  sess: el => sheetSession(el.dataset.id),
  mark: el => { const g = el.parentElement; g.querySelectorAll('button').forEach(b => b.className = ''); el.className = el.dataset.v === '1' ? 'selP' : 'selA'; },
  allpresent: () => document.querySelectorAll('#sheet .tog').forEach(g => { g.children[0].className = 'selP'; g.children[1].className = ''; }),
  saveatt: async el => {
    const s = D.sessions.find(x => x.id === el.dataset.id), m = {}; let miss = 0;
    document.querySelectorAll('#sheet .tog').forEach(g => { const p = g.children[0].className === 'selP', a = g.children[1].className === 'selA'; if (!p && !a) miss++; m[g.dataset.sid] = p; });
    if (miss) { toast(`Mark all students first (${miss} left)`); return; }
    try {
      await OPS.attendance(s, m);
      const abs = Object.entries(m).filter(([, v]) => !v).map(([k]) => k);
      if (D.settings.absentAlerts && abs.length) for (const sid of abs) await notify(['p:' + sid], 'Marked absent', `${first(STU(sid).name)} was absent from ${bname(s.b)} on ${fD(s.date)}.`, 'class');
      closeSheet(); done(); toast(`Attendance saved${abs.length && D.settings.absentAlerts ? `, ${abs.length} parent${abs.length > 1 ? 's' : ''} alerted` : ''}`);
    } catch (e) { fail(e); }
  },
  resched: el => sheetResched(el.dataset.id),
  locsheet: el => sheetLoc(el.dataset.id),
  saveloc: async el => {
    const s = D.sessions.find(x => x.id === el.dataset.id), name = $('#ln').value.trim(), url = $('#lu').value.trim();
    if (!name) return sheetLoc(s.id, 'Type the place.', { name, url });
    if (url && !safeUrl(url)) return sheetLoc(s.id, 'The map link should start with https://', { name, url });
    try { await OPS.setLoc(s, { name, url: url || '' });
      await notify(['b:' + s.b, 'tutor'], 'Location changed', `${bname(s.b)} on ${fD(s.date)} at ${fT(s.start)} will be at ${name}.`, 'class');
      closeSheet(); done(); } catch (e) { fail(e); } },
  resetloc: async el => {
    const s = D.sessions.find(x => x.id === el.dataset.id), usual = (B(s.b) || {}).loc;
    try { await OPS.setLoc(s, null);
      await notify(['b:' + s.b, 'tutor'], 'Location changed', `${bname(s.b)} on ${fD(s.date)} at ${fT(s.start)} is back at ${usual && usual.name ? usual.name : 'the usual place'}.`, 'class');
      closeSheet(); done(); } catch (e) { fail(e); } },
  saveresched: async el => {
    const s = D.sessions.find(x => x.id === el.dataset.id), v = { d: $('#rd').value, t: $('#rt').value, m: +$('#rm').value };
    if (!v.d || !v.t) return;
    if (!okMins(v.m)) return sheetResched(s.id, 'Class length must be between 10 and 300 minutes.', v);
    const c = clashes(v.d, v.t, v.m, s.id);
    if (c.length && el.dataset.force !== '1') return sheetResched(s.id, `Clashes with ${c.map(x => bname(x.b) + ' at ' + fT(x.start)).join(', ')}.`, v);
    const old = `${fD(s.date)} ${fT(s.start)}`;
    try { await OPS.resched(s, v.d, v.t, v.m); await notify(['b:' + s.b, 'tutor'], 'Class moved', `${bname(s.b)}: ${old} moved to ${fD(v.d)}, ${fT(v.t)}.`, 'class'); closeSheet(); ui.day = v.d; done(); } catch (e) { fail(e); }
  },
  cancel: el => { const s = D.sessions.find(x => x.id === el.dataset.id);
    openSheet(`<h3>Cancel this class?</h3><p class="small">${esc(bname(s.b))}, ${fD(s.date)} at ${fT(s.start)}. The batch is told now, and one make-up class is added to what you owe.</p><div class="btns"><button class="btn sec2" style="flex:1" data-act="sess" data-id="${s.id}">Keep it</button><button class="btn warn" style="flex:1" data-act="docancel" data-id="${s.id}">Cancel class</button></div>`); },
  docancel: async el => { const s = D.sessions.find(x => x.id === el.dataset.id);
    try { await OPS.cancel(s); await notify(['b:' + s.b, 'tutor'], 'Class cancelled', `${bname(s.b)} on ${fD(s.date)} at ${fT(s.start)} is cancelled. A make-up class will follow.`, 'class'); closeSheet(); done(); } catch (e) { fail(e); } },
  notheld: async el => { const s = D.sessions.find(x => x.id === el.dataset.id); try { await OPS.cancel(s); closeSheet(); done(); toast('Marked as not held. It will not be billed.'); } catch (e) { fail(e); } },
  extra: el => sheetExtra(el.dataset.b),
  saveextra: async el => {
    const v = { b: $('#eb').value, d: $('#ed').value, t: $('#et').value, m: +$('#em').value }; if (!v.d || !v.t) return;
    if (!okMins(v.m)) return sheetExtra(v.b, 'Class length must be between 10 and 300 minutes.', v);
    const c = clashes(v.d, v.t, v.m);
    if (c.length && el.dataset.force !== '1') return sheetExtra(v.b, `Clashes with ${c.map(x => bname(x.b) + ' at ' + fT(x.start)).join(', ')}.`, v);
    const flex = !(B(v.b).slots || []).length;
    try { await OPS.extra(v); await notify(['b:' + v.b, 'tutor'], flex ? 'Class booked' : 'Extra class', `${bname(v.b)}: ${flex ? 'class' : 'extra class'} on ${fD(v.d)} at ${fT(v.t)} (${fMins(v.m)}).`, 'class'); closeSheet(); if (ui.view === 'cal') ui.day = v.d; done(); } catch (e) { fail(e); }
  },
  newtest: el => sheetNewTest(el.dataset.b || null),
  savetest: async () => {
    const title = $('#nt').value.trim(); if (!title) { $('#nterr').textContent = 'Give the test a title.'; return; }
    const t = { b: $('#nb').value, title, date: $('#nd').value, start: $('#ns').value, mins: +$('#nl').value || 60, max: +$('#nm').value || 30 };
    try { await OPS.addTest(t); await notify(['b:' + t.b, 'tutor'], 'Test scheduled', `${t.title} test on ${fD(t.date)} at ${fT(t.start)}, ${t.max} marks.`, 'test'); closeSheet(); ui.ttab = 'upcoming'; done(); } catch (e) { fail(e); }
  },
  edittest: el => sheetEditTest(el.dataset.id),
  saveedittest: async el => {
    const t = D.tests.find(x => x.id === el.dataset.id);
    const v = { title: $('#xt').value.trim(), date: $('#xd').value, start: $('#xs').value, mins: +$('#xl').value, max: +$('#xm').value };
    if (!v.title || !v.date || !v.start) return sheetEditTest(t.id, 'Fill in the title, date and time.', v);
    if (!(v.max > 0)) return sheetEditTest(t.id, 'Total marks must be more than 0.', v);
    if (!okMins(v.mins)) return sheetEditTest(t.id, 'Length must be between 10 and 300 minutes.', v);
    const over = Object.entries(D.scores[t.id] || {}).filter(([, m]) => m > v.max);
    if (over.length) return sheetEditTest(t.id, `${over.map(([sid, m]) => first((STU(sid) || {}).name) + ' (' + m + ')').join(', ')} scored more than ${v.max}. Lower those marks first.`, v);
    const moved = v.date !== t.date || v.start !== t.start, maxCh = v.max !== t.max, wasPub = t.published;
    try {
      await OPS.editTest(t, v);
      if (wasPub && maxCh) await notify(['b:' + t.b, 'tutor'], 'Marks updated', `${v.title} is now out of ${v.max}. Percentages and ranks are updated.`, 'marks');
      else if (!wasPub && moved) await notify(['b:' + t.b, 'tutor'], 'Test moved', `${v.title} test is now on ${fD(v.date)} at ${fT(v.start)}.`, 'test');
      else if (!wasPub && maxCh) await notify(['b:' + t.b, 'tutor'], 'Test updated', `${v.title} test will be out of ${v.max} marks.`, 'test');
      closeSheet(); done(); toast('Test updated');
    } catch (e) { fail(e); }
  },
  deltest: async el => { const t = D.tests.find(x => x.id === el.dataset.id); try { await OPS.delTest(t); closeSheet(); done(); toast('Test deleted'); } catch (e) { fail(e); } },
  marks: el => { if (ui.mkDraft) delete ui.mkDraft[el.dataset.id]; sheetMarks(el.dataset.id); },
  fbedit: el => { const tid = el.dataset.t; ui.mkDraft = ui.mkDraft || {}; const d = {};
    document.querySelectorAll('#sheet .mkin').forEach(i => { if (i.value !== '') d[i.dataset.sid] = +i.value; }); ui.mkDraft[tid] = d; sheetFb(tid, el.dataset.s); },
  fbback: el => sheetMarks(el.dataset.t),
  fbview: el => sheetFbView(el.dataset.t, el.dataset.s),
  fbsave: async el => {
    const t = D.tests.find(x => x.id === el.dataset.t), sid = el.dataset.s, f = {};
    for (const [k] of FBF) { const v = $('#fb_' + k).value.trim().slice(0, 1500); if (v) f[k] = v; }
    try { await OPS.saveFb(t, sid, f);
      if (t.published && Object.keys(f).length && (D.scores[t.id] || {})[sid] != null) await notify(['p:' + sid, 's:' + sid, 'tutor'], 'Test feedback', `${t.title}: feedback for ${STU(sid).name} is in the app.`, 'marks');
      toast('Feedback saved'); sheetMarks(t.id); } catch (e) { fail(e); } },
  savemarks: async el => {
    const t = D.tests.find(x => x.id === el.dataset.id), pub = el.dataset.pub === '1', sc = {}; let bad = 0;
    document.querySelectorAll('#sheet .mkin').forEach(i => { if (i.value === '') return; const v = +i.value; if (!(v >= 0 && v <= t.max)) bad++; else sc[i.dataset.sid] = v; });
    if (bad) { $('#mkerr').textContent = `Marks must be between 0 and ${t.max}.`; return; }
    if (pub && !Object.keys(sc).length) { $('#mkerr').textContent = 'Enter at least one mark before publishing.'; return; }
    const firstPub = !t.published;
    try {
      await OPS.marks(t, sc, pub);
      if (pub) await notify(['b:' + t.b, 'tutor'], firstPub ? 'Marks published' : 'Marks updated', `${t.title}: marks are in.`, 'marks');
      if (pub && firstPub) for (const sid of Object.keys(sc)) if (fbOf(t.id, sid)) await notify(['p:' + sid, 's:' + sid], 'Test feedback', `${t.title}: feedback for ${STU(sid).name} is in the app.`, 'marks');
      if (ui.mkDraft) delete ui.mkDraft[t.id]; closeSheet(); done(); if (!pub) toast('Draft saved');
    } catch (e) { fail(e); }
  },
  feestu: el => sheetFeeStudent(el.dataset.id),
  savepay: async el => {
    const sid = el.dataset.id, amt = +$('#pa').value; if (!(amt > 0)) { $('#paerr').textContent = 'Enter the amount received.'; return; }
    el.disabled = true;
    try { const p = await OPS.payment(sid, amt, $('#pm').value); await notify(['p:' + sid, 'tutor'], 'Payment received', `${mny(sid, amt)} for ${first(STU(sid).name)}, receipt ${p.no}. Thank you.`, 'fee'); closeSheet(); done(); } catch (e) { el.disabled = false; fail(e); }
  },
  opening: el => sheetOpening(el.dataset.id),
  saveopening: async el => { const a = +$('#oba').value, l = $('#obl').value.trim() || 'Earlier fees', d = $('#obd').value; if (!(a > 0) || !d) { $('#oberr').textContent = 'Enter an amount and a due date.'; return; }
    try { await OPS.opening(el.dataset.id, l, a, d); closeSheet(); done(); toast('Opening balance added'); } catch (e) { fail(e); } },
  remind: async el => { const st = STU(el.dataset.id), f = feeSummary(st.id), n = f.L.find(x => x.left > 0.5 && x.state !== 'later');
    try { await notify(['p:' + st.id, 'tutor'], 'Fee reminder', `${n ? n.label : 'Fees'} for ${first(st.name)}: ${mny(st.id, f.overdue + f.due)} ${f.overdue ? 'is overdue' : 'is due by ' + fD(n.due)}.`, 'fee'); closeSheet(); done(); } catch (e) { fail(e); } },
  remindall: async () => { let k = 0;
    try { for (const st of D.students) { const f = feeSummary(st.id); if (f.overdue || f.due) { k++; await notify(['p:' + st.id], 'Fee reminder', `Fees for ${first(st.name)}: ${mny(st.id, f.overdue + f.due)} ${f.overdue ? 'is overdue' : 'is due soon'}.`, 'fee'); } }
      await notify(['tutor'], 'Reminders sent', `Fee reminders went to ${k} parent${k === 1 ? '' : 's'}.`, 'fee'); done(); } catch (e) { fail(e); } },
  plan: async el => { try { await OPS.plan(el.dataset.id, +el.value); if (!FIRE) { sheetFeeStudent(el.dataset.id); render(); } else setTimeout(() => sheetFeeStudent(el.dataset.id), 300); } catch (e) { fail(e); } },
  batch: el => { ui.batch = el.dataset.id || null; render(); window.scrollTo(0, 0); },
  student: el => sheetStudent(el.dataset.id),
  editstu: el => sheetStudentForm(el.dataset.id),
  delstu: el => { const st = STU(el.dataset.id);
    openSheet(`<h3>Remove ${esc(st.name)}?</h3><p class="small">This deletes their attendance, marks and fee records from the app, and the parent and student lose access. Use it when a student leaves or a parent asks for deletion.</p><div class="btns"><button class="btn sec2" style="flex:1" data-act="student" data-id="${st.id}">Keep</button><button class="btn warn" style="flex:1" data-act="dodel" data-id="${st.id}">Remove</button></div>`); },
  delbatch: el => { const b = B(el.dataset.id), n = stuOf(b.id).length;
    if (n) return openSheet(`<h3>Delete ${esc(b.name)}?</h3><p class="small">This batch still has ${n} student${n === 1 ? '' : 's'}. Remove ${n === 1 ? 'them' : 'each of them'} first (open the student, then <b>Remove</b>), then delete the batch.</p><div class="btns"><button class="btn sec2 full" data-act="close">OK</button></div>`);
    openSheet(`<h3>Delete ${esc(b.name)}?</h3><p class="small">This permanently deletes the batch with its timetable, classes, tests, notes and homework. It can't be undone.</p><div class="btns"><button class="btn sec2" style="flex:1" data-act="close">Keep it</button><button class="btn warn" style="flex:1" data-act="dodelbatch" data-id="${b.id}">Delete batch</button></div>`); },
  dodelbatch: async el => { const b = B(el.dataset.id); try { await OPS.deleteBatch(b.id); closeSheet(); ui.batch = null; ui.view = 'batches'; done(); toast(`${b.name} deleted`); } catch (e) { fail(e); } },
  dodel: async el => { const st = STU(el.dataset.id); try { await OPS.removeStudent(st.id); closeSheet(); done(); toast(`${st.name} removed`); } catch (e) { fail(e); } },
  addstu: el => { if (!D.batches.length) return toast('Create a batch first'); sheetStudentForm(null, el.dataset.b || ui.batch); },
  savestu: async el => {
    const sid = el.dataset.id || null, n = $('#as').value.trim(), pn = $('#ap').value.trim(), b = sid ? STU(sid).b : $('#ab').value;
    const emails = [...new Set($('#ae').value.split(/[,;\s]+/).map(x => x.trim().toLowerCase()).filter(Boolean))];
    const v = { n, b, pn, e: $('#ae').value };
    if (!n || !pn) return sheetStudentForm(sid, b, 'Fill in the student and parent names.', v);
    if (!emails.length || emails.some(e => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e))) return sheetStudentForm(sid, b, 'Enter a valid Google email for the parent.', v);
    const data = { name: n, boardName: shortName(n), parentName: pn, parentEmails: emails }; if (!sid) { data.b = b; data.plan = B(b).fee.type === 'term' ? 3 : null; }
    try { const id = await OPS.saveStudent(sid, data); closeSheet(); done(); if (!sid) setTimeout(() => { if (STU(id)) sheetInvite(id); }, FIRE ? 600 : 0); else toast('Saved'); } catch (e) { fail(e); }
  },
  invite: el => sheetInvite(el.dataset.id),
  copyinv: async () => { try { await navigator.clipboard.writeText($('#invmsg').value); toast('Copied. Paste it in WhatsApp.'); } catch (e) { $('#invmsg').select(); toast('Select the text and copy it'); } },
  hwnew: el => sheetHW(el.dataset.b),
  savehw: async el => { const t = $('#ht').value.trim(), b = el.dataset.b, d = $('#hd').value; if (!t) { $('#herr').textContent = 'Write the task.'; return; }
    try { await OPS.addHW(b, t, d); await notify([...stuOf(b).map(s => 's:' + s.id), 'tutor'], 'New homework', `${t}, due ${fD(d)}.`, 'info'); closeSheet(); done(); } catch (e) { fail(e); } },
  hwview: el => sheetHWView(el.dataset.id),
  hwdel: async el => { const h = D.hw.find(x => x.id === el.dataset.id); try { await OPS.delHW(h); closeSheet(); done(); } catch (e) { fail(e); } },
  hwremind: async el => { const h = D.hw.find(x => x.id === el.dataset.id), dn = hwDone(h), pend = stuOf(h.b).filter(s => !dn.includes(s.id));
    try { await notify([...pend.map(s => 's:' + s.id), 'tutor'], 'Homework reminder', `${h.title} is due ${fD(h.due)}. Tick it off in Tasks once done.`, 'info'); closeSheet(); done(); } catch (e) { fail(e); } },
  addnote: el => sheetNote(el.dataset.b),
  nkind: el => { $('#ntw').style.display = el.value === 'key' ? '' : 'none'; },
  nmode: el => { const f = el.value === 'file'; $('#nfw').style.display = f ? '' : 'none'; $('#nuw').style.display = f ? 'none' : ''; },
  nfile: el => { const f = el.files && el.files[0]; if (f && !$('#ntl').value.trim()) $('#ntl').value = f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 80); },
  savenote: async el => {
    const b = el.dataset.b, kind = $('#nk').value, title = $('#ntl').value.trim(), mode = (document.querySelector('input[name=nmode]:checked') || {}).value || 'link';
    let url = $('#nu').value.trim();
    if (!title) return toast('Add a title');
    if (mode === 'file') {
      const f = $('#nfile').files && $('#nfile').files[0];
      if (!f) return toast('Choose a file to upload');
      if (f.size > 50 * 1024 * 1024) return toast('That file is over 50 MB. Upload it to Drive yourself and paste the link.');
      if (kind === 'key' && !D.tests.find(x => x.id === $('#nte').value)) return toast('Create the test first');
      if (!FIRE) { url = URL.createObjectURL(f); }
      else {
        const pr = $('#nprog'); pr.style.display = ''; el.disabled = true;
        try { pr.textContent = 'Connecting to your Google Drive…'; await driveToken();
          pr.textContent = 'Uploading… 0%'; url = await driveUpload(f, f.name, x => { pr.textContent = `Uploading… ${Math.round(x * 100)}%`; }); pr.textContent = 'Uploaded. Sharing with the batch…'; }
        catch (e) { el.disabled = false; pr.textContent = ''; pr.style.display = 'none'; return toast(e.message || 'Upload failed'); }
      }
    }
    if (!/^(https?:|blob:)/.test(url)) return toast('Add a link starting with https://');
    const n = { kind, title, date: ymd(t0()) };
    if (kind === 'key') { const t = D.tests.find(x => x.id === $('#nte').value); if (!t) return toast('Create the test first'); n.test = t.id; n.date = t.date; n.unlockAt = sessEnd(t).getTime(); }
    try { await OPS.addNote(b, n, url); if (kind !== 'key') await notify(['b:' + b, 'tutor'], 'New notes', `${title} shared for ${bname(b)}.`, 'info'); closeSheet(); done(); toast(kind === 'key' ? 'Answer key saved. It unlocks after the test.' : 'Shared with the batch'); } catch (e) { fail(e); }
  },
  opennote: async el => {
    const n = D.notes.find(x => x.id === el.dataset.id);
    try { const url = await OPS.noteUrl(n); if (!url) return toast('Link not available yet'); window.open(url, '_blank', 'noopener'); }
    catch (e) { toast(e.code === 'permission-denied' ? 'This answer key is still locked.' : 'Could not open the link'); }
  },
  addbatch: () => { $('#sheet').dataset.force = ''; sheetBatch(); },
  editbatch: el => { $('#sheet').dataset.force = ''; sheetBatch(null, null, el.dataset.id); },
  bcolor: el => { const v = readBatchForm(); v.color = el.dataset.c; sheetBatch(v, null, el.dataset.id || null); },
  bfee: el => { const v = readBatchForm(); const usd = v.cur === 'USD';
    if (v.fee === 'term') v.annual = usd ? 1000 : 18000; else if (v.fee === 'hourly') { v.rate = usd ? 30 : 400; v.auto = true; } else v.rate = usd ? 25 : 250;
    sheetBatch(v, null, el.dataset.id || null); },
  bcur: el => { const v = readBatchForm(); sheetBatch(v, null, el.dataset.id || null); },
  addslot: el => { const v = readBatchForm(), last = v.slots[v.slots.length - 1]; v.slots.push({ dow: last ? (+last.dow + 2) % 7 : 1, start: last ? last.start : '17:00', mins: last ? last.mins : 60 }); sheetBatch(v, null, el.dataset.id || null); },
  delslot: el => { const v = readBatchForm(); v.slots.splice(+el.dataset.i, 1); sheetBatch(v, null, el.dataset.id || null); },
  savebatch: async el => {
    const id = el.dataset.id || null, v = readBatchForm(), slots = v.slots.filter(x => x.dow !== '' && x.start).map(x => ({ dow: +x.dow, start: x.start, mins: x.mins }));
    if (!v.name) return sheetBatch(v, 'Give the batch a name.', id);
    if (slots.some(x => !okMins(x.mins))) return sheetBatch(v, 'Class length must be between 10 and 300 minutes.', id);
    if (new Set(slots.map(x => x.dow + x.start)).size < slots.length) return sheetBatch(v, 'Two classes have the same day and time.', id);
    if (!(v.fee !== 'term' ? v.rate > 0 : v.annual > 0)) return sheetBatch(v, 'Enter the fee.', id);
    if (v.locu && !safeUrl(v.locu)) return sheetBatch(v, 'The map link should start with https://', id);
    const clash = [];
    for (const sl of slots) for (const o of D.batches) if (o.id !== id) for (const os of o.slots || []) if (os.dow === sl.dow) {
      const a = at('2000-01-01', sl.start).getTime(), ae = a + sl.mins * 6e4, b = at('2000-01-01', os.start).getTime(), be = b + os.mins * 6e4;
      if (a < be && b < ae) clash.push(`${DOWS[sl.dow]} ${fT(sl.start)} overlaps ${o.name}`); }
    if (clash.length && !$('#sheet').dataset.force) { sheetBatch(v, `Clash: ${clash.join('; ')}. Tap the button again to keep it anyway.`, id); $('#sheet').dataset.force = '1'; return; }
    slots.sort((a, c) => ((a.dow + 6) % 7) - ((c.dow + 6) % 7) || a.start.localeCompare(c.start));
    const data = { name: v.name, color: v.color, slots, loc: v.loc ? { name: v.loc, url: v.locu || '' } : null, fee: v.fee === 'term' ? { type: 'term', annual: v.annual, cur: v.cur } : { type: v.fee, rate: v.rate, cur: v.cur, auto: v.auto } };
    const desc = slots.length ? slots.map(x => `${DOWS[x.dow]} ${fT(x.start)} (${fMins(x.mins)})`).join(', ') : 'no fixed weekly classes';
    let changed = false, from = ymd(t0());
    const locChanged = id && ((B(id).loc || {}).name || '') !== v.loc;
    if (id) {
      const old = B(id); from = v.from && v.from > ymd(t0()) ? v.from : ymd(t0());
      changed = JSON.stringify(old.slots || []) !== JSON.stringify(slots);
      if (changed) { data.prevSlots = slotsFor(old, from); data.slotsFrom = from; }
    }
    try {
      const nid = await OPS.saveBatch(id, data, from);
      if (!id) await notify(['tutor'], 'Batch created', `${v.name}: ${desc}. Add students next.`, 'info');
      else if (changed) await notify(['b:' + id, 'tutor'], 'Timetable changed', `${v.name} from ${fD(from)}: ${desc}.`, 'class');
      if (id && locChanged && v.loc) await notify(['b:' + id, 'tutor'], 'Location changed', `${v.name} classes will now be at ${v.loc}.`, 'class');
      closeSheet(); ui.view = 'batches'; ui.batch = nid; done(); window.scrollTo(0, 0);
    } catch (e) { fail(e); }
  },
  savesettings: async () => {
    const s = { classMins: +$('#sm1').value, testHour: +$('#sm2').value, tutorMins: +$('#sm8').value, digestHour: +$('#sm9').value, absentAlerts: $('#sm3').checked, receiptName: $('#sm4').value.trim() || 'Volta Classes', receiptPhone: $('#sm5').value.trim(), feesOn: $('#sm7').checked, feeStart: $('#sm6').value || D.settings.feeStart };
    try { await OPS.settings(s); closeSheet(); done(); toast('Settings saved'); } catch (e) { fail(e); }
  },
  optin: async el => { try { await OPS.optIn(U.child, el.checked); done(); toast(el.checked ? 'Name will show on the leaderboard' : 'Name kept off the leaderboard'); } catch (e) { fail(e); } },
  joincode: async () => { try { const { code, exp } = await OPS.joinCode(U.child); sheetJoinCode(code, exp); } catch (e) { fail(e); } },
  redeem: async () => {
    const code = $('#jc').value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 8) { $('#jcerr').textContent = 'The code has 8 letters and numbers.'; return; }
    try {
      const sid = await OPS.redeem(code);
      if (FIRE) { await onUser(auth.currentUser); toast('Linked. Welcome!'); }
      else { U = { role: 'student', sid, uid: 'u-demo', name: STU(sid).name }; render(); toast('Linked. Welcome!'); }
    } catch (e) { $('#jcerr').textContent = e.code === 'permission-denied' ? 'That code is wrong or has expired. Ask your parent for a new one.' : (e.message || String(e)); }
  }
};
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  if (el.tagName === 'SELECT' || (el.tagName === 'INPUT' && el.type !== 'button')) return;
  if (A[el.dataset.act]) { e.preventDefault(); A[el.dataset.act](el); }
});
document.addEventListener('change', e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  if ((el.tagName === 'SELECT' || el.tagName === 'INPUT') && A[el.dataset.act]) A[el.dataset.act](el);
});

/* ================= start ================= */
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(e => console.warn('sw', e));
if (FIRE) { fireInit().catch(e => { app.innerHTML = `<div class="signin"><h1>Volta Classes</h1><p>Could not start: ${esc(e.message || e)}. Check your internet connection and reload.</p></div>`; }); }
else { D = loadDemo(); render(); }
setInterval(() => { if (!U) return; demoScheduler(); if (!sheetOpen()) render(); }, 30000);
window.__volta = { get D() { return D; }, get U() { return U; } };
