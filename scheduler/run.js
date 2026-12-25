// Volta Classes scheduler. Runs every few minutes on GitHub Actions.
// - keeps 6 weeks of class sessions created from each batch's weekly slots
// - sends class reminders and the evening-before test reminders
// - sends the push notifications the app queued in "outbox"
// - tidies expired join codes and old outbox items
// It never prints student data, because logs of a public repository are public.
process.env.TZ = 'Asia/Kolkata';
const admin = require('firebase-admin');

const sa = JSON.parse(process.env.FIREBASE_SA || '{}');
if (!sa.project_id) { console.error('FIREBASE_SA secret is missing.'); process.exit(1); }
admin.initializeApp({ credential: admin.credential.cert(sa) });
const db = admin.firestore();
const messaging = admin.messaging();
const APP_URL = process.env.APP_URL || '';
const TUTORS = (process.env.TUTOR_EMAILS || '').split(',').map(s => s.trim().toLowerCase());

const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const pd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const at = (ds, hm) => { const d = pd(ds); const [h, m] = hm.split(':').map(Number); d.setHours(h, m, 0, 0); return d; };
const addD = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const fT = hm => { let [h, m] = hm.split(':').map(Number); const ap = h >= 12 ? 'pm' : 'am'; h = h % 12 || 12; return `${h}:${pad(m)} ${ap}`; };
const fD = s => pd(s).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

async function main() {
  const now = new Date(), today = new Date(now); today.setHours(0, 0, 0, 0);
  const settings = { classMins: 60, testHour: 19, tutorMins: 30, digestHour: 7, ...((await db.doc('settings/app').get()).data() || {}) };
  const batches = (await db.collection('batches').get()).docs.map(d => ({ id: d.id, ...d.data() }));
  const students = new Map((await db.collection('students').get()).docs.map(d => [d.id, d.data()]));
  const tokenDocs = (await db.collection('tokens').get()).docs.map(d => ({ uid: d.id, ...d.data() }));
  const counts = { sessionsCreated: 0, classReminders: 0, tutorReminders: 0, digest: 0, testReminders: 0, outbox: 0, pushes: 0, failedTokens: 0 };
  // device counts only (no personal data): shows whether anyone has turned notifications on
  counts.tutorDevices = tokenDocs.filter(d => TUTORS.includes((d.email || '').toLowerCase())).reduce((a, d) => a + (d.tokens || []).length, 0);
  counts.familyDevices = tokenDocs.filter(d => !TUTORS.includes((d.email || '').toLowerCase())).reduce((a, d) => a + (d.tokens || []).length, 0);
  const todays = [];

  function tokensFor(targets) {
    const emails = new Set(), uids = new Set();
    for (const t of targets) {
      if (t === 'tutor') TUTORS.forEach(e => emails.add(e));
      else if (t.startsWith('b:')) { const b = batches.find(x => x.id === t.slice(2)); if (b) { (b.memberEmails || []).forEach(e => emails.add(e)); (b.memberUids || []).forEach(u => uids.add(u)); } }
      else if (t.startsWith('s:')) { const s = students.get(t.slice(2)); if (s) (s.studentUids || []).forEach(u => uids.add(u)); }
      else if (t.startsWith('p:')) { const s = students.get(t.slice(2)); if (s) (s.parentEmails || []).forEach(e => emails.add(e)); }
    }
    const out = [];
    for (const d of tokenDocs) if (uids.has(d.uid) || emails.has((d.email || '').toLowerCase())) for (const tk of d.tokens || []) out.push({ tk, uid: d.uid });
    return out;
  }
  async function send(targets, title, body) {
    const list = tokensFor(targets);
    for (let i = 0; i < list.length; i += 500) {
      const chunk = list.slice(i, i + 500);
      const res = await messaging.sendEachForMulticast({
        tokens: chunk.map(x => x.tk),
        notification: { title, body },
        webpush: { notification: { icon: APP_URL + '/icons/icon-192.png', badge: APP_URL + '/icons/icon-192.png' }, fcmOptions: APP_URL ? { link: APP_URL } : undefined }
      });
      counts.pushes += res.successCount;
      res.responses.forEach((r, k) => {
        if (!r.success) { const c = (r.error && (r.error.code || r.error.message)) || 'unknown'; counts.errors = counts.errors || {}; counts.errors[c] = (counts.errors[c] || 0) + 1; }
        if (!r.success && /registration-token-not-registered|invalid-argument|invalid-registration-token/.test(r.error && r.error.code || '')) {
          counts.failedTokens++;
          db.doc('tokens/' + chunk[k].uid).update({ tokens: admin.firestore.FieldValue.arrayRemove(chunk[k].tk) }).catch(() => {});
        }
      });
    }
  }
  async function feed(bid, title, body, kind) {
    const data = { title, body, kind, time: Date.now() };
    const wb = db.batch();
    wb.set(db.collection('batches').doc(bid).collection('feed').doc(), data);
    wb.set(db.collection('tutorFeed').doc(), data);
    await wb.commit();
  }

  for (const b of batches) {
    const ref = db.collection('batches').doc(b.id).collection('sessions');
    const snap = await ref.where('date', '>=', ymd(addD(today, -1))).get();
    const have = new Set(snap.docs.map(d => d.id));
    const list = snap.docs.map(d => ({ ref: d.ref, s: d.data() }));
    // 1. keep six weeks of sessions
    const wb = db.batch(); let k = 0;
    for (let d = new Date(today); d <= addD(today, 42); d = addD(d, 1)) for (const sl of (b.slotsFrom && ymd(d) < b.slotsFrom ? (b.prevSlots || []) : (b.slots || []))) if (sl.dow === d.getDay()) {
      const id = `${b.id}_${ymd(d)}_${sl.start.replace(':', '')}`;
      if (have.has(id)) continue;
      const s = { date: ymd(d), start: sl.start, mins: sl.mins, status: 'scheduled', rate: (b.fee && b.fee.rate) || 0 };
      wb.set(ref.doc(id), s); list.push({ ref: ref.doc(id), s }); k++;
    }
    if (k) { await wb.commit(); counts.sessionsCreated += k; }
    // 2. class reminders: families get theirs classMins before, the tutor tutorMins before
    for (const { ref: dref, s } of list) {
      if (s.status === 'cancelled' || s.date !== ymd(today)) continue;
      const place = (s.loc && s.loc.name) || (b.loc && b.loc.name) || '';
      todays.push({ b: b.name, start: s.start, place });
      const mins = (at(s.date, s.start) - now) / 6e4;
      const body = () => `${b.name} at ${fT(s.start)} today (in ${Math.round(mins)} min).${place ? ' Location: ' + place + '.' : ''}`;
      if (!s.reminded && mins > 0 && mins <= settings.classMins) {
        await send(['b:' + b.id], 'Class reminder', body());
        await feed(b.id, 'Class reminder', body(), 'class');
        await dref.update({ reminded: true });
        counts.classReminders++;
      }
      if (!s.remindedT && mins > 0 && mins <= settings.tutorMins) {
        await send(['tutor'], 'Class soon', body());
        await dref.update({ remindedT: true });
        counts.tutorReminders++;
      }
    }
    // 2b. pay-as-you-go batches: a booked class that has ended counts as taken
    if (b.fee && b.fee.auto) {
      const past = await ref.where('date', '>=', ymd(addD(today, -14))).get();
      const kids = [...students.entries()].filter(([, st]) => st.b === b.id).map(([id]) => id);
      for (const d of past.docs) {
        const s = d.data();
        if (s.status !== 'scheduled' || at(s.date, s.start).getTime() + s.mins * 6e4 > now.getTime()) continue;
        const amount = b.fee.type === 'hourly' ? Math.round(b.fee.rate * s.mins / 60 * 100) / 100 : (b.fee.rate || 0);
        const w = db.batch();
        for (const sid of kids) w.set(db.collection('students').doc(sid).collection('attendance').doc(d.id), { p: true, date: s.date, b: b.id, rate: amount, auto: true });
        w.update(d.ref, { status: 'held', present: kids.length, auto: true });
        await w.commit();
        counts.autoCounted = (counts.autoCounted || 0) + 1;
      }
    }
    // 3. test reminders, the evening before
    const tests = await db.collection('batches').doc(b.id).collection('tests').where('published', '==', false).get();
    for (const d of tests.docs) {
      const t = d.data();
      if (t.reminded) continue;
      const start = at(t.date, t.start), rem = at(ymd(addD(pd(t.date), -1)), pad(settings.testHour) + ':00');
      if (now >= rem && now < start) {
        const body = `${t.title} test, ${fD(t.date)} at ${fT(t.start)}. ${t.max} marks.`;
        await send(['b:' + b.id, 'tutor'], 'Test tomorrow', body);
        await feed(b.id, 'Test tomorrow', body, 'test');
        await d.ref.update({ reminded: true });
        counts.testReminders++;
      }
    }
  }
  // 3b. the tutor's morning summary, once a day
  if (settings.digestHour >= 0 && now.getHours() >= settings.digestHour && now.getHours() < 12) {
    const dref = db.doc('counters/digest'), last = ((await dref.get()).data() || {}).date;
    if (last !== ymd(today)) {
      const tom = ymd(addD(today, 1)), dueTests = [], todayTests = [], hwDue = [];
      for (const b of batches) {
        const ts = await db.collection('batches').doc(b.id).collection('tests').where('date', 'in', [ymd(today), tom]).get();
        for (const d of ts.docs) { const t = d.data(); (t.date === ymd(today) ? todayTests : dueTests).push(`${t.title} (${b.name}${t.date === ymd(today) ? ', ' + fT(t.start) : ''})`); }
        const hw = await db.collection('batches').doc(b.id).collection('homework').where('due', '==', ymd(today)).get();
        hw.docs.forEach(d => hwDue.push(`${d.data().title} (${b.name})`));
      }
      todays.sort((a, c) => a.start.localeCompare(c.start));
      const parts = [todays.length ? `${todays.length} class${todays.length === 1 ? '' : 'es'}: ` + todays.map(x => `${fT(x.start)} ${x.b}${x.place ? ' at ' + x.place : ''}`).join('; ') + '.' : 'No classes today.'];
      if (todayTests.length) parts.push('Tests today: ' + todayTests.join(', ') + '.');
      if (dueTests.length) parts.push('Tests tomorrow: ' + dueTests.join(', ') + '.');
      if (hwDue.length) parts.push('Homework due: ' + hwDue.join(', ') + '.');
      const body = parts.join(' ');
      await send(['tutor'], 'Good morning! Today at Volta', body);
      await db.collection('tutorFeed').add({ title: 'Today at Volta', body, kind: 'info', time: Date.now() });
      await dref.set({ date: ymd(today) });
      counts.digest = 1;
    }
  }
  if (process.env.TEST_PUSH === 'true') { await send(['tutor'], 'Volta test', 'If you can see this, notifications work.'); counts.test = 1; }
  // 4. queued notifications from the app
  const out = await db.collection('outbox').where('sent', '==', false).limit(200).get();
  for (const d of out.docs) {
    const o = d.data();
    try { await send(o.targets || [], o.title, o.body); } catch (e) { console.error('send failed', e.code || e.message); }
    await d.ref.update({ sent: true, sentAt: Date.now() });
    counts.outbox++;
  }
  // 5. tidy up
  const exp = await db.collection('joinCodes').where('exp', '<', admin.firestore.Timestamp.now()).get();
  for (const d of exp.docs) await d.ref.delete();
  const old = await db.collection('outbox').where('time', '<', Date.now() - 30 * 864e5).limit(300).get();
  for (const d of old.docs) await d.ref.delete();

  console.log('done', JSON.stringify(counts));
}
main().then(() => process.exit(0)).catch(e => { console.error('failed:', e.code || e.message); process.exit(1); });
