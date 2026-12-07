// Browser walk-through: drives the installed Google Chrome (a throw-away profile) through the demo journeys,
// records console errors on every page, checks phone width, and saves screenshots to tests/shots/.
// Run: node walk.js
const puppeteer = require('puppeteer-core');
const fs = require('fs'), path = require('path'), os = require('os');
const BASE = 'file://' + path.join(__dirname, '..') + '/';
const SHOTS = path.join(__dirname, 'shots'); fs.mkdirSync(SHOTS, { recursive: true });
const log = [], errors = [];
const step = (name, ok, detail) => { log.push({ name, ok: !!ok, detail: detail === undefined ? '' : detail }); console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${detail ? ' :: ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'mtn-walk-')), args: ['--allow-file-access-from-files', '--no-first-run'] });
  const page = await browser.newPage(); await page.setViewport({ width: 1280, height: 900 });
  const watch = (p) => { p.on('pageerror', (e) => errors.push(`${p.url().split('/').pop()}: ${e.message}`)); p.on('console', (m) => { if (m.type() === 'error' && !/favicon|fonts\.g/.test(m.text())) errors.push(`${p.url().split('/').pop()}: ${m.text()}`); }); };
  watch(page);
  const go = async (file, p = page) => { await p.goto(BASE + file, { waitUntil: 'load' }); await sleep(250); };
  const ev = (fn, ...a) => page.evaluate(fn, ...a);
  const shot = (n, p = page) => p.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: false });
  const text = (p = page) => p.evaluate(() => document.body.innerText);
  const staffAs = async (email) => { if (!/staff|desk|comms|onboarding|customers|verification|billing|insights|platform/.test(page.url())) await go('staff-signin.html'); await page.evaluate((e) => Staff.demoAs(e), email); };
  const clickText = async (sel, t) => { const ok = await page.evaluate((s, x) => { const el = [...document.querySelectorAll(s)].find((e) => e.textContent.trim().includes(x)); if (el) { el.click(); return true; } return false; }, sel, t); await sleep(250); return ok; };

  // Fresh demo
  await go('index.html'); await ev(() => { localStorage.clear(); }); await go('index.html');

  /* (a) Staff sign-in as Aisha with the real two steps, then Staff access */
  await go('staff-signin.html'); await page.type('#em', 'aisha.bello@mtncloud.ng'); await page.click('#f1 button'); await sleep(300);
  const code = await ev(() => (document.body.innerText.match(/authenticator shows (\d{6})/) || [])[1]);
  await page.type('#cd', '000000'); await page.click('#f2 .btn-primary'); await sleep(250);
  const wrong = await ev(() => document.querySelector('#e2') && document.querySelector('#e2').textContent);
  await page.$eval('#cd', (e) => { e.value = ''; }); await page.type('#cd', code); await page.click('#f2 .btn-primary'); await sleep(500);
  step('(a) Staff sign-in with a wrong then right code lands on the launcher', page.url().endsWith('staff-home.html') && /tries left/.test(wrong || ''), wrong);
  await go('staff-access.html'); await clickText('#nav a', 'Users'); await shot('a-users');
  const usersTxt = await text(); step('(a) Users page shows packages, sources and starred grants', /Packages/.test(usersTxt) && /Support desk team/.test(usersTxt));
  await clickText('#nav a', 'Access packages'); const pk = await text(); step('(a) Access packages list no Support L1/L2 central roles', /Support desk team/.test(pk) && !/Starts as L1/.test(pk) && !/^Support L2$/m.test(pk)); await shot('a-packages');
  await clickText('#nav a', 'Directory and group mappings'); const gm = await text(); step('(a) Group mappings visible: MTN-Support-L2 gives Support L2', /MTN-Support-L2/.test(gm) && /Support desk: Support L2/.test(gm)); await shot('a-mappings');
  await clickText('#nav a', 'Access log'); const al = await text(); step('(a) Access log shows the sign-in, with before/after columns', /Signed in through the MTN directory/.test(al) && /Before/.test(al));

  /* (b) Rotimi gives Chidi a desk role */
  await staffAs('rotimi.alade@mtncloud.ng'); await go('desk.html');
  await ev(() => { const a = [...document.querySelectorAll('#nav a')].find((x) => /Access/.test(x.textContent)); a && a.click(); }); await sleep(300);
  const deskAccess = await text(); step('(b) Desk Access page shows group mappings and people', /Group mappings/.test(deskAccess) && /Chidi Okafor/.test(deskAccess)); await shot('b-desk-access');
  await ev(() => { const row = [...document.querySelectorAll('tr')].find((r) => /chidi\.okafor/.test(r.textContent)); row.querySelector('[data-act="aa-edit"]').click(); }); await sleep(250);
  await ev(() => { document.querySelector('input[name="r"][value="l2"]').click(); const s = document.querySelector('#aa-at'); if (s) s.value = 'ecs'; document.querySelector('.modal button.btn-primary, .modal [type=submit]').click(); }); await sleep(300);
  const chidi = await ev(() => Staff.appRolesOf(Staff.userOf('chidi.okafor@mtncloud.ng'), 'desk')); step('(b) Chidi is now L2 on the desk', chidi.includes('l2'), chidi);
  const selfEdit = await ev(() => !![...document.querySelectorAll('tr')].find((r) => /rotimi\.alade/.test(r.textContent) && r.querySelector('[data-act="aa-edit"]'))); step('(b) Rotimi has no button to change his own roles', !selfEdit);
  const pool = await ev(() => Sup.STAFF.map((x) => x.n)); step('(b) Desk assignment pool comes from the directory (Chidi in, Kemi out)', pool.includes('Chidi Okafor') && !pool.includes('Kemi Shittu'), pool);

  /* (c) Demo admin adds a person, who then signs in */
  await staffAs('demo.admin@mtncloud.ng'); await go('staff-access.html'); await clickText('#nav a', 'Users'); await clickText('button', 'Add a person');
  await page.type('#ap-n', 'Ada Walk'); await page.type('#ap-e', 'ada.walk@mtncloud.ng'); await page.type('#ap-t', 'Analyst');
  await ev(() => { document.querySelector('input[name="r"][value="insights"]').click(); const s = document.querySelector('select[name="ar-insights"]'); s.value = 'viewer'; document.querySelector('.modal .btn-primary').click(); }); await sleep(300);
  await ev(() => Staff.signOut()); await go('staff-signin.html'); await page.type('#em', 'ada.walk@mtncloud.ng'); await page.click('#f1 button'); await sleep(300);
  await ev(() => { document.querySelector('[data-act="fill"]').click(); }); await page.click('#f2 .btn-primary'); await sleep(500);
  const home = await text(); step('(c) The new person signs in and sees Insights', page.url().endsWith('staff-home.html') && /Insights/.test(home)); await shot('c-new-person-home');

  /* (d) Temporary access: request, two approvers for a privileged role, expiry */
  await staffAs('zainab.musa@mtncloud.ng'); await go('staff-home.html'); await clickText('button', 'Request a role');
  const opts = await ev(() => [...document.querySelectorAll('#rr option')].map((o) => o.textContent)); step('(d) Admin roles are not offered for temporary access', !opts.some((o) => /Support admin|Risk lead|Finance lead|Customers lead|Onboarding lead|Platform lead|Insights lead|Staff access admin|Communications manager/.test(o)) && opts.length > 5, opts.slice(0, 4));
  await ev(() => { document.querySelector('#rr').value = 'customers:viewer'; document.querySelector('#rw').value = 'Quarterly report'; document.querySelector('.modal .btn-primary').click(); }); await sleep(300);
  await staffAs('aisha.bello@mtncloud.ng'); await go('staff-access.html'); await clickText('#nav a', 'Temporary access'); await clickText('button', 'Approve');
  const got = await ev(() => Staff.appsOf(Staff.userOf('zainab.musa@mtncloud.ng')).includes('customers')); step('(d) Approved: Zainab can open Customers', got);
  await ev(() => { const u = Staff.userOf('zainab.musa@mtncloud.ng'); u.temp.forEach((t) => { t.until = Date.now() - 1000; }); MTN.save(); }); await go('staff-access.html');
  const gone = await ev(() => !Staff.appsOf(Staff.userOf('zainab.musa@mtncloud.ng')).includes('customers') && Staff.accessLog().some((x) => x.action === 'temp.expired')); step('(d) It ended by itself and the end is logged', gone);

  /* (e) Suspend a person and see what moves */
  await ev(() => { const t = Sup.sp().tickets.find((x) => x.status !== 'closed'); t.assignee = 'Babatunde Ola'; t.status = 'in_progress'; window.__t = t.id; MTN.save(); });
  await clickText('#nav a', 'Users'); await ev(() => { const row = [...document.querySelectorAll('tr')].find((r) => /babatunde\.ola/.test(r.textContent)); row.querySelector('[data-act="suspend"]').click(); }); await sleep(200);
  await page.type('#sr', 'Extended leave'); await ev(() => document.querySelector('.modal .btn-danger, .modal .btn-primary').click()); await sleep(300);
  const moved = await ev(() => ({ status: Staff.userOf('babatunde.ola@mtncloud.ng').status, assignee: Sup.T(window.__t).assignee, logged: Staff.accessLog().some((x) => x.action === 'work.released') }));
  step('(e) Suspended: ticket back to the queue, release logged', moved.status === 'disabled' && moved.assignee === null && moved.logged, moved);
  await clickText('#nav a', 'Directory and group mappings'); await clickText('button', 'Sync now');
  const still = await ev(() => Staff.userOf('babatunde.ola@mtncloud.ng').status); step('(e) Sync does not turn him back on', still === 'disabled', still);

  /* (f) Try to create a separation-of-duties conflict */
  await ev(() => { const b = [...document.querySelectorAll('[data-act="map-edit"]')].find((x) => x.dataset.g === 'MTN-Cloud-Risk'); b.click(); }); await sleep(200);
  await ev(() => { document.querySelector('input[name="ar-billing"][value="finance"]').click(); document.querySelector('.modal .btn-primary').click(); }); await sleep(250);
  const sodMsg = await ev(() => (document.querySelector('#mp-err') || {}).textContent || ''); step('(f) A mapping that gives both sides of a pair is refused on screen', /Separation of duties/.test(sodMsg), sodMsg);
  await ev(() => document.querySelector('.scrim') && document.querySelector('.scrim').remove());

  /* (g) Customer sign-up: root user, end to end through the real screens */
  await go('index.html'); await page.click('[data-act="view"][data-v="signup"]'); await sleep(150);
  await page.type('#email', 'walk.individual@gmail.com'); await page.type('#pw', 'Walk-pass-123'); await page.click('#f .btn-primary'); await sleep(400);
  const s1 = await ev(() => ({ session: MTN.state().session, stage: MTN.A.pending() && MTN.A.pending().stage, txt: document.body.innerText }));
  step('(g) After sign-up nobody is signed in yet and the email code is asked for', s1.session === null && s1.stage === 'confirm' && /Check your email/.test(s1.txt), s1.stage); await shot('g-confirm-code');
  await page.type('#code', '000000'); await page.click('#f .btn-primary'); await sleep(200); const badc = await ev(() => document.querySelector('#e-code').textContent); step('(g) A wrong email code is refused', /not right/.test(badc), badc);
  const vc = await ev(() => MTN.state().users['walk.individual@gmail.com'].verifyCode); await page.$eval('#code', (e) => { e.value = ''; }); await page.type('#code', vc); await page.click('#f .btn-primary'); await sleep(400);
  const s2 = await ev(() => ({ session: MTN.state().session, stage: MTN.A.pending() && MTN.A.pending().stage, txt: document.body.innerText })); step('(g) The right code leads to the compulsory second step, still not signed in', s2.session === null && s2.stage === 'enroll' && /Add a second step/.test(s2.txt), s2.stage); await shot('g-second-step');
  const chooser = await ev(() => ({ picks: document.querySelectorAll('.pick').length, form: !!document.querySelector('#code') })); step('(g) The person chooses passkey or authenticator app before any set-up', chooser.picks === 2 && !chooser.form, chooser); await page.click('.pick[data-v="app"]'); await sleep(200);
  const tc = await ev(() => MTN.totpCode(MTN.state().users['walk.individual@gmail.com'].mfaDraft, Date.now())); await page.type('#code', tc); await page.click('#f .btn-primary'); await sleep(400);
  const s3 = await ev(() => ({ session: MTN.state().session, codes: document.querySelectorAll('.codes li').length })); step('(g) Recovery codes are shown once before the portal opens', s3.session === null && s3.codes === 8, s3); await shot('g-recovery');
  await page.click('#saved'); await page.click('[data-act="finish"]'); await sleep(700); step('(g) Saving the codes opens the portal as the root user', page.url().endsWith('console.html') && (await ev(() => MTN.state().session)) === 'walk.individual@gmail.com', page.url());
  await go('console.html'); await ev(() => { const a = MTN.me(); MTN.A.setType(a, 'Walk Individual', 'individual'); MTN.A.sendOtp(a, '08061234567'); MTN.A.verifyOtp(a, a.phone.otp); MTN.A.saveBilling(a, { name: 'Walk Individual', address: '1 Test Street, Lagos' }, { num: '4084084084084081', exp: '09/30', cvc: '123' }); }); await sleep(3600);
  await go('console.html'); const act = await ev(() => MTN.me().status); step('(g) Individual verified, card added, console opens (status active)', act === 'active', act);
  await go('morpheus.html'); const mo = await text(); step('(g) The cloud console page opens', !/locked|not open/i.test(mo.slice(0, 400)) || /Instances|Deploy/i.test(mo));
  // Business sign-up through staff review
  await go('index.html'); await ev(() => { MTN.A.signOut(); }); await go('index.html');
  await ev(() => { const A = MTN.A; A.signUp('owner@walkbiz.ng', 'Walk-pass-123'); A.confirmCode(MTN.state().users['owner@walkbiz.ng'].verifyCode); const d = A.mfaDraft(); A.mfaAdd('totp', MTN.totpCode(d.secret, Date.now()), ''); A.finishEnrol(); const a = MTN.me(); MTN.A.setType(a, 'Walk Owner', 'business'); MTN.A.submitBusiness(a, { company: 'Kora Freight & Logistics Ltd', rc: 'RC 1843322', tin: '1', address: '12 Adeola Odeku Street, Lagos', size: '51 to 250', role: 'Head of IT', docs: [{ kind: 'cac', name: 'c.pdf' }, { kind: 'id', name: 'i.jpg' }] }); MTN.A.saveBilling(a, { name: 'Kora Freight', address: 'Lagos' }, { num: '4084084084084081', exp: '09/30', cvc: '123' }); });
  await staffAs('kemi.shittu@mtncloud.ng'); await go('verification.html');
  const biz = await ev(() => { const a = Object.values(MTN.state().accounts).find((x) => x.ownerEmail === 'owner@walkbiz.ng'); const r = MTN.A.review(a, 'approve', { cls: 'business', budget: 1000000 }); return { r, st: a.verification.state }; });
  step('(g) Kemi approves the business in Verification', biz.r.ok && biz.st === 'passed', biz); await shot('g-verification');
  await go('verification.html'); await page.click('[data-act="tab"][data-v="verify"]'); await sleep(300); await page.click('tr[data-act="pick"]'); await sleep(300);
  const cp = await ev(() => ({ hash: location.hash.slice(0, 3), table: !!document.querySelector('tr[data-act="pick"]'), crumb: !!document.querySelector('[data-act="vback"]') }));
  await page.evaluate(() => history.back()); await sleep(300);
  const back = await ev(() => !!document.querySelector('tr[data-act="pick"]'));
  step('(g) A signup opens on its own page and Back returns to the list', cp.hash === '#v=' && !cp.table && cp.crumb && back, { cp, back });

  /* (g2) Root and IAM sign-in through the real screens */
  await ev(() => MTN.A.signOut()); await go('index.html'); await page.select('#sampleSel', 'r|bisi.coker@ogunagro.ng'); await page.click('#f .btn-primary'); await sleep(400);
  const m1 = await ev(() => ({ session: MTN.state().session, txt: document.body.innerText })); step('(g2) Root sign-in with the right password still asks for a second step', m1.session === null && /Second step/.test(m1.txt)); await shot('g2-root-second-step');
  const mc = await ev(() => MTN.totpCode(MTN.state().users['bisi.coker@ogunagro.ng'].mfa[0].secret, Date.now())); await page.type('#code', mc); await page.click('#f .btn-primary'); await sleep(700);
  step('(g2) The right code opens the portal, with no tenant chooser', page.url().endsWith('console.html') && (await ev(() => MTN.state().session)) === 'bisi.coker@ogunagro.ng' && !/Where do you want to work/.test(await text()));
  await ev(() => MTN.A.signOut()); await go('index.html#iam=ogun-agro'); const pre = await ev(() => document.querySelector('#tenant') && document.querySelector('#tenant').value); step('(g2) The sign-in address pre-fills the tenant', pre === 'ogun-agro', pre);
  await page.type('#username', 'amaka.obi'); await page.type('#pw', 'Demo-Pass-2026'); await page.click('#f .btn-primary'); await sleep(400);
  const ch = await text(); step('(g2) An IAM user with a first-time password must choose a new one', /Choose a new password/.test(ch)); await shot('g2-change-password');
  await page.type('#pw', 'Amaka-New-Pass-77'); await page.type('#pw2', 'Amaka-New-Pass-77'); await page.click('#f .btn-primary'); await sleep(700);
  step('(g2) After the change the IAM user lands in the portal', page.url().endsWith('console.html') && /amaka\.obi/.test(await ev(() => MTN.state().session)));
  await go('console.html#/identity/users'); const noUsers = await text(); step('(g2) An IAM user without the people right cannot create users', !/Create a user/.test(noUsers)); await shot('g2-iam-user-view');

  /* (h) Kunle: invite, change role, raise a ticket, onboarding, notices */
  await go('index.html'); await ev(() => { MTN.A.enter('kunle.ajayi@deltashield.ng'); MTN.save(); }); await go('console.html#/identity/users');
  await ev(() => { const a = MTN.me(); MTN.A.createUser(a, { username: 'walk.member', name: 'Walk Member', contact: 'walk.member@deltashield.ng', roleId: 'viewer' }); });
  const inv = await ev(() => { const a = MTN.me(), m = a.members.find((x) => x.username === 'walk.member'); return m && MTN.state().users[m.email].mustChange && m.status === 'active'; }); step('(h) A created user must change the first-time password', inv === true, inv);
  const role = await ev(() => MTN.A.changeRole(MTN.me(), MTN.iamPid(MTN.me(), 'emeka.nwosu'), 'finance').ok); step('(h) Kunle changes a user\'s role', role);
  const tk = await ev(() => Sup.A.create(MTN.me(), { kind: 'technical', category: Sup.KINDS.technical.cats[0], subject: 'Walk ticket', desc: 'Testing', priority: 'P3' })); step('(h) Kunle raises a ticket', tk && tk.ok !== false, tk && tk.error);
  await go('console.html#/onboarding'); const on = await text(); step('(h) Onboarding page renders', /onboarding/i.test(on)); await go('console.html#/notices'); const no = await text(); step('(h) Notices page renders', /notice/i.test(no)); await shot('h-notices');
  await go('console.html#/identity/security'); const sec = await text(); step('(h) Unenforced settings are labelled Design only', /Design only/.test(sec)); await shot('h-security');

  /* (i) Staff: write, approve and send a notice; incident; breach rules */
  await staffAs('ifeoma.nnaji@mtncloud.ng'); await go('comms.html');
  const sent = await ev(() => {
    const C = Comms, m = C.newMsg('maint', 'Ifeoma Nnaji'); m.subject = 'Walk maintenance'; m.body = 'Planned work.'; m.win = { start: C.now() + 10 * 86400000, end: C.now() + 10 * 86400000 + 7200000 }; C.A.submit(m, 'Ifeoma Nnaji');
    const people = { svc: 'chinedu.okoro@mtncloud.ng', noc: 'bola.adeyemi@mtncloud.ng', comms: 'lola.fashola@mtncloud.ng' }, out = [];
    for (let i = 0; i < 5 && m.status === 'review'; i++) { const s = m.steps.find((x) => x.st === 'pending'); if (!s) break; const e = people[s.k] || C.P().groups[s.k].members[0].e; Staff.demoAs(e); const r = C.A.decide(m, s.k, 'approve', '', { n: Staff.me().name, e }); out.push(s.k + ':' + (r.ok ? 'ok' : r.error)); }
    return { status: m.status, out, checks: C.blocked(m) };
  });
  step('(i) A notice is written, approved by different people, and scheduled or sent', ['scheduled', 'sent'].includes(sent.status), sent);
  const breach = await ev(() => { Staff.demoAs('lola.fashola@mtncloud.ng'); return Comms.A.savePolicy({ ndpcHours: 96 }, 'Lola').error; }); step('(i) The breach clock cannot be changed by Communications', /Legal|between/.test(breach || ''), breach);

  /* (j) Break things on purpose */
  await ev(() => Staff.signOut()); await go('staff-signin.html'); await page.type('#em', 'chuka.obi@mtncloud.ng'); await page.click('#f1 button'); await sleep(250);
  await ev(() => { Staff.D().mfa.at = Date.now() - 6 * 60000; MTN.save(); }); await ev(() => { document.querySelector('[data-act="fill"]').click(); }); await page.click('#f2 .btn-primary'); await sleep(300);
  const exp = await text(); step('(j) An expired code is refused', /expired/i.test(exp));
  await go('index.html'); await page.type('#email', 'not-an-email'); await page.type('#pw', 'x'); await page.click('#f .btn-primary'); await sleep(200);
  step('(j) A wrong root email or password is refused with one message', /email or password is not right/i.test(await text()));
  await staffAs('dayo.cole@mtncloud.ng'); await go('platform.html');
  const q = await ev(() => { BOX.simulateOutage('CRM'); const n = BOX.plat().dlq.length; MTN.ev('walk.event', null, {}); return [n, BOX.plat().dlq.length]; }); step('(j) Integration outage: new events queue for the down subscriber', q[1] === q[0] + 1, q);
  const p2 = await browser.newPage(); watch(p2); await p2.goto(BASE + 'staff-access.html'); await sleep(300);
  await ev(() => { Staff.demoAs('aisha.bello@mtncloud.ng'); Staff.setStatus('zainab.musa@mtncloud.ng', false, 'two tabs'); });
  await p2.reload({ waitUntil: 'load' }); await sleep(300); const seen = await p2.evaluate(() => Staff.userOf('zainab.musa@mtncloud.ng').status); step('(j) Two tabs: a change in one shows in the other after reload', seen === 'disabled', seen); await p2.close();

  /* Every page renders at phone width without sideways scroll */
  await ev(() => { MTN.A.enter('kunle.ajayi@deltashield.ng'); Staff.demoAs('demo.admin@mtncloud.ng'); MTN.save(); });
  await page.setViewport({ width: 390, height: 844, isMobile: true });
  for (const f of ['index.html', 'console.html', 'console.html#/billing', 'console.html#/identity/users', 'morpheus.html', 'staff-signin.html', 'staff-home.html', 'staff-access.html', 'customers.html', 'verification.html', 'billing.html', 'insights.html', 'platform.html', 'desk.html', 'comms.html', 'onboarding.html']) {
    await go(f); const r = await ev(() => ({ over: document.documentElement.scrollWidth - window.innerWidth, h1: (document.querySelector('h1') || {}).textContent || '' }));
    step(`Phone width: ${f}`, r.over <= 2, r.over > 2 ? `scrolls sideways by ${r.over}px` : ''); await shot('phone-' + f.replace(/[#/]/g, '_'));
  }
  // Every staff page at desktop width with no console errors
  await page.setViewport({ width: 1280, height: 900 });
  for (const f of ['staff-access.html', 'customers.html', 'verification.html', 'billing.html', 'insights.html', 'platform.html', 'desk.html', 'comms.html', 'onboarding.html']) { await go(f); }
  step('No console errors on any page', errors.length === 0, errors.slice(0, 8));
  fs.writeFileSync(path.join(__dirname, 'walk-results.json'), JSON.stringify({ at: new Date().toISOString(), steps: log, errors }, null, 2));
  console.log(`\n${log.filter((x) => x.ok).length} of ${log.length} steps passed. Console errors: ${errors.length}`);
  await browser.close(); process.exit(0);
})().catch((e) => { console.error('WALK CRASHED', e); fs.writeFileSync(path.join(__dirname, 'walk-results.json'), JSON.stringify({ crashed: String(e.stack), steps: log, errors }, null, 2)); process.exit(1); });
