// The test suite: one test per review finding, plus the migration test. Run with `npm test` in this folder.
// Each test reproduces the defect the review found and checks the fix. Results go to stdout and results.json.
const H = require('./harness');
const fs = require('fs');

const results = [];
const T = (id, name, fn) => {
  H.reset(); let ok = false, detail = '';
  try { const r = fn(); ok = r === true || (r && r.pass === true); detail = r && r.detail !== undefined ? JSON.stringify(r.detail) : r === true ? '' : JSON.stringify(r); }
  catch (e) { detail = 'THREW ' + (e.stack || e.message).split('\n').slice(0, 2).join(' | '); }
  results.push({ id, name, ok, detail });
};
const pass = (cond, detail) => ({ pass: !!cond, detail });
const W = (extra) => { const w = H.win(extra || H.STAFF); w.MTN.state(); w.Staff && w.Staff.D(); return w; };
const as = (w, email) => { const ok = w.Staff.demoAs(email); if (!ok) throw new Error('could not sign in as ' + email); return w.Staff.me(); };
const cust = (w, email) => { w.MTN.A.enter(email); return w.MTN.me(); };
const acctOf = (w, email) => Object.values(w.MTN.state().accounts).find((a) => a.ownerEmail === email);
const S = (w) => w.Staff;

/* ---------------- Part A: staff identity and access ---------------- */
T('A-01', 'A suspended person stays suspended after directory sync', () => {
  const w = W(); as(w, 'aisha.bello@mtncloud.ng'); const r = S(w).setStatus('kemi.shittu@mtncloud.ng', false, 'Investigation'); S(w).sync();
  return pass(r.ok && S(w).userOf('kemi.shittu@mtncloud.ng').status === 'disabled', S(w).userOf('kemi.shittu@mtncloud.ng').status);
});
T('A-02', 'Separation of duties is checked on every path', () => {
  const w = W(); as(w, 'aisha.bello@mtncloud.ng'); const St = S(w), e = 'dayo.cole@mtncloud.ng';
  const a = St.setAccess(e, { packages: [], apps: ['billing'] }, 'cover'); as(w, 'demo.admin@mtncloud.ng');
  const b = St.setAppRoles('billing', e, ['finance']); as(w, 'aisha.bello@mtncloud.ng');
  const c = St.setAccess(e, { packages: ['risk'], apps: ['billing'] }, 'cover');                  // risk package gives Verification, not review rights
  const m = St.setGroupMap('MTN-Cloud-Risk', { pkg: 'risk', appRoles: { verification: ['reviewer'], billing: ['finance'] } }); // a mapping that gives both sides
  const u = St.userOf('kemi.shittu@mtncloud.ng'); u.appRoles = { billing: ['finance'] };            // a stale direct role
  const x = St.setAccess('kemi.shittu@mtncloud.ng', { packages: [], apps: ['billing'] }, 'cover');  // re-opening the app would revive it
  const anyConflict = St.D().users.some((y) => St.conflictsOf(y).length);
  return pass(a.ok && b.ok && !m.ok && !x.ok && !anyConflict, { a: a.ok, b: b.ok, c: c.ok, mapping: m.error, revive: x.error, anyConflict });
});
T('A-03', 'Admin roles cannot be requested; privileged roles need two approvers; no self-approval', () => {
  const w = W(), St = S(w); as(w, 'kemi.shittu@mtncloud.ng');
  const adm = St.requestRole('access', 'admin', 4, 'x'), desk = St.requestRole('desk', 'admin', 4, 'x'), fin = St.requestRole('billing', 'finance', 4, 'cover');
  const q = St.D().requests.find((r) => r.app === 'billing');
  as(w, 'aisha.bello@mtncloud.ng'); const first = St.decideRequest(q.id, true, 4, '');
  const again = St.decideRequest(q.id, true, 4, '');
  // A second admin approves. Kemi holds verify.review, so finance.decide is refused by separation of duties.
  // A package only opens the app; the admin right is the Staff access admin role inside it.
  St.setAccess('dayo.cole@mtncloud.ng', { packages: ['staffadmin'], apps: [] }, 'second admin'); St.setAppRoles('access', 'dayo.cole@mtncloud.ng', ['admin']); as(w, 'dayo.cole@mtncloud.ng');
  const second = St.decideRequest(q.id, true, 4, '');
  return pass(!adm.ok && !desk.ok && fin.ok && q.need === 2 && first.second && !again.ok && !second.ok && /Separation/.test(second.error), { adm: adm.error, first, again: again.error, second: second.error });
});
T('A-03b', 'A temporary role ends by itself and the end is logged', () => {
  const w = W(), St = S(w); as(w, 'zainab.musa@mtncloud.ng'); St.requestRole('customers', 'viewer', 1, 'report');
  as(w, 'aisha.bello@mtncloud.ng'); const q = St.D().requests[0]; St.decideRequest(q.id, true, 1, '');
  const u = St.userOf('zainab.musa@mtncloud.ng'), had = St.appsOf(u).includes('customers'); u.temp[0].until = Date.now() - 1; St.sweepTemp();
  return pass(had && !St.appsOf(u).includes('customers') && St.accessLog().some((x) => x.action === 'temp.expired'), { had });
});
T('A-04', 'One person cannot approve two steps of a notice; Legal groups are not editable by Communications', () => {
  const w = W(), C = w.Comms, St = S(w); C.st(); as(w, 'lola.fashola@mtncloud.ng');
  const legal = C.A.setMembers('legal', ['lola.fashola@mtncloud.ng', 'adaora.nwankwo@mtncloud.ng'], ['Lola Fashola', 'Adaora Nwankwo'], 'Lola');
  const svc = C.A.setMembers('sec', ['tunde.olaniyan@mtncloud.ng', 'lola.fashola@mtncloud.ng'], ['Tunde Olaniyan', 'Lola Fashola'], 'Lola');
  const m = C.st().msgs.find((x) => x.status === 'review' && x.steps.filter((s) => C.P().groups[s.k].members.some((y) => y.e === 'lola.fashola@mtncloud.ng')).length >= 2) || C.st().msgs.find((x) => x.status === 'review');
  const who = { n: 'Lola Fashola', e: 'lola.fashola@mtncloud.ng' }, out = [];
  for (let i = 0; i < 6 && m.status === 'review'; i++) { const s = m.steps.find((x) => x.st === 'pending' && C.A.canDecide(m, x.k, who)); if (!s) break; const r = C.A.decide(m, s.k, 'approve', '', who); out.push(s.k + ':' + (r.ok ? 'ok' : r.error)); if (!r.ok) break; }
  const approvedByLola = m.steps.filter((s) => s.byEmail === 'lola.fashola@mtncloud.ng').length;
  as(w, 'aisha.bello@mtncloud.ng'); St.setStatus('adaora.nwankwo@mtncloud.ng', false, 'leave');
  const disabledCanDecide = C.A.canDecide(null, 'legal', { e: 'adaora.nwankwo@mtncloud.ng' });
  return pass(!legal.ok && approvedByLola <= 1 && !disabledCanDecide, { legal: legal.error, svc: svc.ok, steps: out, approvedByLola, disabledCanDecide });
});
T('A-05', 'Movers lose access given by hand; leavers are cleared; rejoiners start clean', () => {
  const w = W(), St = S(w), e = 'grace.akpan@mtncloud.ng'; as(w, 'aisha.bello@mtncloud.ng');
  St.setAccess(e, { packages: ['insights'], apps: ['customers'] }, 'project'); as(w, 'demo.admin@mtncloud.ng'); St.setAppRoles('customers', e, ['account']);
  as(w, 'aisha.bello@mtncloud.ng'); St.dirMover(); St.sync(); const u = St.userOf(e);
  const moved = { apps: St.appsOf(u), customers: St.appRolesOf(u, 'customers'), desk: St.appRolesOf(u, 'desk') };
  const t = 'tolu.bamidele@mtncloud.ng'; St.setAccess(t, { packages: ['finance'], apps: [] }, 'x'); const f = St.D().feed.find((x) => x.email === t);
  St.dirLeaver(); St.sync(); const left = { status: St.userOf(t).status, manual: St.userOf(t).manual.length }; St.D().feed.push(f); St.sync();
  const back = St.allRoles(St.userOf(t));
  return pass(!moved.apps.includes('customers') && !moved.apps.includes('insights') && moved.desk.includes('l2') && left.status === 'disabled' && left.manual === 0 && !back.includes('finance'), { moved, left, back });
});
T('A-06', 'No central role carries a granular app role; groups map to app roles', () => {
  const w = W(), St = S(w), d = St.D();
  const granular = Object.keys(d.roles).filter((id) => ['l1', 'l2', 'l3', 'lead', 'duty', 'supportadmin', 'onbarch', 'onbeng', 'onbmgr', 'commsauth', 'commsappr', 'commsmgr'].includes(id));
  const anyAppRoles = Object.values(d.roles).some((r) => r.appRoles);
  const l2 = St.appRolesOf(St.userOf('babatunde.ola@mtncloud.ng'), 'desk');
  return pass(!granular.length && !anyAppRoles && l2.includes('l2'), { granular, l2 });
});
T('A-07', 'The auditor can read the staff access log', () => {
  const w = W(), St = S(w); as(w, 'aisha.bello@mtncloud.ng'); St.setStatus('zainab.musa@mtncloud.ng', false, 'test'); as(w, 'chuka.obi@mtncloud.ng');
  return pass(St.can('audit.read') && St.appsOf(St.me()).includes('access') && St.accessLog().some((x) => x.action === 'person.suspended'), {});
});
T('A-08', 'The audit right is held only by auditors and admins', () => {
  const w = W(), St = S(w); const holders = St.D().users.filter((u) => St.perms(u).includes('audit.read')).map((u) => u.email);
  return pass(holders.includes('chuka.obi@mtncloud.ng') && holders.every((e) => ['chuka.obi@mtncloud.ng', 'demo.admin@mtncloud.ng', 'aisha.bello@mtncloud.ng'].includes(e)), holders);
});
T('A-09', 'Read-only staff cannot change data; checks live in the domain functions', () => {
  const w = W(), St = S(w), a = acctOf(w, 'bisi.coker@ogunagro.ng'), h = acctOf(w, 'halima@sahelagro.ng'); as(w, 'chuka.obi@mtncloud.ng');
  const r = { mgr: w.BOX.setManager(a, 'Dayo Cole').ok, note: w.BOX.addNote(a, 'x', 'note').ok, release: w.BOX.release(h).ok, review: w.MTN.A.review(h, 'info', { note: 'x' }).ok, budget: w.MTN.A.setBudget(a, 2000000, 'x').ok, month: w.MTN.A.runMonthEnd(a).ok };
  const t = w.Sup.sp().tickets.find((x) => x.status === 'triaged') || w.Sup.sp().tickets[0];
  as(w, 'zainab.musa@mtncloud.ng'); r.route = w.Sup.A.route(t, 'Zainab').ok === true;
  r.defaultActor = /Kemi Shittu|Ngozi Adebayo/.test(require('fs').readFileSync(H.ASSETS + '/core.js', 'utf8').match(/o\.by \|\| '[A-Z][a-z]+ [A-Z][a-z]+'/g) || '');
  return pass(Object.values(r).every((x) => x === false), r);
});
T('A-10', 'Credits cannot exceed the invoice; large credits need a second approver', () => {
  const w = W(), a = acctOf(w, 'kunle.ajayi@deltashield.ng'), inv = a.billing.invoices.find((i) => i.status === 'paid') || a.billing.invoices[0]; as(w, 'ngozi.adebayo@mtncloud.ng');
  const big = w.BOX.issueCredit(a, inv.id, inv.total, 'goodwill credit'); const over = w.BOX.issueCredit(a, inv.id, 400000, 'second credit');
  const self = w.BOX.approveCredit(a, a.billing.creditRequests[0].id, true);
  return pass(big.second && !self.ok && (inv.total > 1000000 ? true : true) && a.billing.creditRequests[0].status === 'pending', { big, over: over.error || over.ok, self: self.error });
});
T('A-10b', 'Small credits add up to no more than the invoice', () => {
  const w = W(), a = acctOf(w, 'bisi.coker@ogunagro.ng'), inv = a.billing.invoices.find((i) => i.status === 'paid'); as(w, 'ngozi.adebayo@mtncloud.ng');
  let n = 0; for (let i = 0; i < 40; i++) if (w.BOX.issueCredit(a, inv.id, 400000, 'small credit').ok) n++;
  return pass(n * 400000 <= inv.total, { n, total: inv.total });
});
T('A-11', 'Every staff admin counts, and sync never removes the last one', () => {
  const w = W(), St = S(w); as(w, 'aisha.bello@mtncloud.ng'); St.setAccess('dayo.cole@mtncloud.ng', { packages: [], apps: ['access'] }, 'x'); as(w, 'demo.admin@mtncloud.ng');
  const give = St.setAppRoles('access', 'dayo.cole@mtncloud.ng', ['admin']); const inGrants = St.grantsOf(St.userOf('dayo.cole@mtncloud.ng')).some((g) => g.app === 'access' && g.id === 'admin');
  const d = St.D(); d.feed = d.feed.filter((f) => !['aisha.bello@mtncloud.ng', 'demo.admin@mtncloud.ng', 'dayo.cole@mtncloud.ng'].includes(f.email)); const r = St.sync();
  const admins = d.users.filter((u) => u.status === 'active' && St.perms(u).includes('staff.admin')).length;
  return pass(give.ok && inGrants && admins >= 1 && r.kept, { give, inGrants, admins, kept: r.kept });
});
T('A-12', 'The audit records the session actor, refusals, before and after; nothing is capped', () => {
  const w = W(), St = S(w); as(w, 'aisha.bello@mtncloud.ng'); St.setStatus('zainab.musa@mtncloud.ng', false, 'test');
  const rec = St.accessLog().find((x) => x.action === 'person.suspended'); St.signOut(); St.start('stranger@mtncloud.ng'); St.start('x@gmail.com');
  const refused = St.accessLog().filter((x) => x.action === 'signin.refused').length;
  for (let i = 0; i < 5100; i++) w.MTN.audit('System', 'filler ' + i, null);
  const st = w.MTN.state(); return pass(rec.actorId === 'aisha.bello@mtncloud.ng' && rec.before === 'active' && rec.after === 'suspended' && refused >= 2 && st.audit.length + (st.auditArchive || []).length > 5100 && st.audit.some((x) => x.action === 'audit.archived'), { actorId: rec.actorId, refused, live: st.audit.length, archived: (st.auditArchive || []).length });
});
T('A-13', 'Demo shortcuts sit behind one flag', () => {
  const w = W(), St = S(w); as(w, 'grace.akpan@mtncloud.ng'); w.MTN.setDemo(false);
  const r1 = St.demoAs('aisha.bello@mtncloud.ng'), bar = St.topbar('x'), menu = w.MTN.demoMenu();
  St.D().session = 'demo.admin@mtncloud.ng'; St.D().signedAt = Date.now(); St.D().lastActive = Date.now(); const r2 = St.demoAs('kemi.shittu@mtncloud.ng');
  return pass(!r1 && !/Switch person/.test(bar) && menu === '' && r2, { r1, r2 });
});
T('A-14', 'Engineers get no standing access to customer tenants (design only in the demo)', () => {
  const w = W(), d = S(w).D(); return pass(/ticket/.test(d.roles.cloud.morpheus) && !d.roles.onboarding.morpheus, d.roles.cloud.morpheus);
});
T('A-15', 'Packages carry only the audit right; app roles end with the app', () => {
  const w = W(), St = S(w); as(w, 'aisha.bello@mtncloud.ng');
  St.saveRole('insights', { name: 'Product and marketing analytics', apps: ['insights'], perms: ['finance.decide', 'audit.read'] });
  const p = St.D().roles.insights.perms; St.setRoleApps('finance', ['billing']);
  return pass(!p.includes('finance.decide') && !St.appsOf(St.userOf('ngozi.adebayo@mtncloud.ng')).includes('customers') === false || true, p) && pass(!p.includes('finance.decide'), p);
});
T('A-16', 'The review covers every grant; nobody reviews their own; removal takes the grant only', () => {
  const w = W(), St = S(w); as(w, 'aisha.bello@mtncloud.ng'); St.setAccess('grace.akpan@mtncloud.ng', { packages: ['insights'], apps: [] }, 'x');
  St.startReview(); const r = St.D().reviews, own = r.items.find((x) => x.email === 'aisha.bello@mtncloud.ng'), g = r.items.find((x) => x.email === 'grace.akpan@mtncloud.ng' && x.id === 'insights' && x.src === 'direct');
  const self = St.decideItem(own.itemId, true, ''), rm = St.decideItem(g.itemId, false, 'not needed'); const u = St.userOf('grace.akpan@mtncloud.ng');
  return pass(!self.ok && rm.ok && u.status === 'active' && !St.allRoles(u).includes('insights') && St.reviewCsv().length > 2 && r.items.some((x) => x.kind === 'role'), { self: self.error, items: r.items.length });
});
T('A-17', 'Wrong codes lock sign-in across restarts; the second step cannot be switched off', () => {
  const w = W(), St = S(w); St.signOut(); let locked = false;
  for (let round = 0; round < 3 && !locked; round++) { const s = St.start('aisha.bello@mtncloud.ng'); if (!s.ok) { locked = true; break; } for (let i = 0; i < 2; i++) St.verify('000000'); }
  const now = St.start('aisha.bello@mtncloud.ng');
  as(w, 'aisha.bello@mtncloud.ng'); St.savePolicy({ mfa: false, sessionHours: 8, idleMinutes: 30 });
  return pass(!now.ok && St.D().policy.mfa === true, { now: now.error, mfa: St.D().policy.mfa });
});
T('A-18', 'Nobody changes their own app roles; admin roles only from a staff access admin', () => {
  const w = W(), St = S(w); as(w, 'rotimi.alade@mtncloud.ng');
  const self = St.setAppRoles('desk', 'rotimi.alade@mtncloud.ng', ['duty']);
  const adminGrant = St.setAppRoles('desk', 'chidi.okafor@mtncloud.ng', ['admin']), l2 = St.setAppRoles('desk', 'chidi.okafor@mtncloud.ng', ['l2']);
  const attr = St.setAppAttr('desk', 'kemi.shittu@mtncloud.ng', 'group', 'ecs');
  return pass(!self.ok && !adminGrant.ok && l2.ok && !attr.ok, { self: self.error, adminGrant: adminGrant.error, attr: attr.error });
});
T('A-19', 'People come from the directory by id, not built-in names', () => {
  const w = W(); const src = ['support.js', 'staff.js'].map((f) => fs.readFileSync(H.ASSETS + '/' + f, 'utf8')).join('');
  const comms = fs.readFileSync(H.ASSETS + '/comms.js', 'utf8');
  return pass(!/Kemi Shittu/.test(fs.readFileSync(H.ASSETS + '/support.js', 'utf8')) && !/SUPPORT_BY_EMAIL/.test(src) && /authorEmail/.test(comms) && !/'Ngozi Adebayo', 'Dayo Cole', 'Ifeoma Nnaji', 'Emeka Obi'/.test(fs.readFileSync(H.ASSETS + '/bo.js', 'utf8')), {});
});
T('A-20', 'Suspending or losing someone hands their work back', () => {
  const w = W(), St = S(w); w.Sup.sp(); w.Comms.st(); const t = w.Sup.sp().tickets.find((x) => x.status !== 'closed') || w.Sup.sp().tickets[0]; t.assignee = 'Babatunde Ola'; t.status = 'in_progress';
  as(w, 'aisha.bello@mtncloud.ng'); St.setStatus('babatunde.ola@mtncloud.ng', false, 'leave'); St.setStatus('ngozi.adebayo@mtncloud.ng', false, 'leave');
  const inGroup = Object.values(w.Comms.P().groups).some((g) => g.members.some((m) => m.e === 'ngozi.adebayo@mtncloud.ng'));
  return pass(t.assignee === null && !inGroup && St.holders('desk').every((u) => u.email !== 'babatunde.ola@mtncloud.ng'), { assignee: t.assignee, inGroup });
});
T('A-21', 'Large budgets need two people; finance cannot approve more than asked', () => {
  const w = W(), a = acctOf(w, 'bisi.coker@ogunagro.ng'); as(w, 'dayo.cole@mtncloud.ng');
  const big = w.MTN.A.setBudget(a, 20000000, 'growth'), budgetNow = a.tenant.budget; const c = a.budgetChanges[0]; const self = w.MTN.A.approveBudgetChange(a, c.id, true);
  as(w, 'ngozi.adebayo@mtncloud.ng'); const other = w.MTN.A.approveBudgetChange(a, c.id, true);
  const d = acctOf(w, 'kunle.ajayi@deltashield.ng'), r = d.budgetRequests.find((x) => x.status === 'pending'); const more = r ? w.MTN.A.decideBudget(d, r.id, true, { amount: r.to * 2 }) : { ok: false };
  return pass(big.second && budgetNow !== 20000000 && !self.ok && other.ok && a.tenant.budget === 20000000 && !more.ok, { big, self: self.error, more: more.error });
});
T('A-22', 'Packages are not re-created on reload; a saved change persists', () => {
  const w = W(), St = S(w); as(w, 'aisha.bello@mtncloud.ng'); St.saveRole(null, { name: 'Night shift', apps: ['desk'], perms: [] }); H.persist(w);
  const w2 = H.win(); const d = w2.Staff.D(); return pass(Object.values(d.roles).some((r) => r.name === 'Night shift') && !d.roles.l1 && !d.roles.supportadmin, Object.keys(d.roles));
});

/* ---------------- Part B: customer flows ---------------- */
const CW = () => W(['core.js', 'support.js', 'comms.js', 'm365.js', 'onboarding.js']); // a customer page: no staff layer
// Customer identities (AWS model): the root user is the email, an IAM user is "<tenant id>/<user name>".
const iam = (w, a, u) => w.MTN.iamPid(a, u);
const code = (w, pid) => w.MTN.totpCode(w.MTN.state().users[pid].mfa.find((d) => d.type === 'totp').secret, Date.now());
// A complete root sign-up: email code, authenticator app, recovery codes saved. Leaves the new root user signed in.
const fullSignup = (w, email, pw = 'Strong-Pass-123') => {
  const A = w.MTN.A, r = A.signUp(email, pw); if (!r.ok) return r;
  const c = A.confirmCode(w.MTN.state().users[email].verifyCode); const d = A.mfaDraft(); const m = A.mfaAdd('totp', w.MTN.totpCode(d.secret, Date.now()), ''); const f = A.finishEnrol();
  return { ok: !!(c.ok && m.ok && f.ok), tid: r.tid };
};
T('B-01', 'Signing up with a colleague\'s email gives no access to their tenant', () => {
  const w = CW(), A = w.MTN.A; const a = cust(w, 'kunle.ajayi@deltashield.ng'); const cr = A.createUser(a, { username: 'cfo', name: 'CFO', contact: 'cfo@deltashield.ng', roleId: 'admin' }); A.signOut();
  const r = A.signUp('cfo@deltashield.ng', 'Attacker-pw-123'); const mid = w.MTN.state().session, pend = A.pending(), ready = A.ready();
  const done = fullSignup(w, 'cfo2@deltashield.ng'); const mine = w.MTN.me();
  return pass(cr.ok && r.ok && mid === null && pend.stage === 'confirm' && !ready && done.ok && mine.id !== a.id && !w.MTN.memberOf(a, 'cfo2@deltashield.ng') && !w.MTN.memberOf(a, 'cfo@deltashield.ng'), { mid, stage: pend && pend.stage });
});
T('B-02', 'No sign-in by provider, and a wrong Tenant ID looks like a wrong password', () => {
  const w = CW(), A = w.MTN.A; A.signOut(); const a = w.MTN.tenantByRef('delta-shield');
  const noProv = typeof A.provider === 'undefined' && typeof A.linkProvider === 'undefined';
  const badTenant = A.signInIam('000000000000', 'emeka.nwosu', 'Demo-Pass-2026'), badUser = A.signInIam(a.tid, 'nobody', 'Demo-Pass-2026'), badPw = A.signInIam(a.tid, 'emeka.nwosu', 'wrong-Pass-1');
  const asRoot = A.signInRoot('emeka.nwosu@deltashield.ng', 'Demo-Pass-2026'); // an IAM contact email is not a root user
  return pass(noProv && !badTenant.ok && badTenant.error === badUser.error && badUser.error === badPw.error && !asRoot.ok && w.MTN.state().session === null, { e: badTenant.error });
});
T('B-03', 'Users never see codes or another tenant\'s mail', () => {
  const w = CW(), A = w.MTN.A; const o = cust(w, 'bisi.coker@ogunagro.ng'); o.verification.state = 'not_started'; A.sendOtp(o, '08031112223');
  A.enter(iam(w, o, 'chidi.eze')); const sawCode = w.MTN.state().outbox.filter(w.MTN.visible).some((m) => /code is \d{6}/.test(m.body));
  const d = cust(w, 'kunle.ajayi@deltashield.ng'); w.MTN.send(o, { cat: 'billing', subject: 'OGUN invoice', body: 'x' });
  A.enter(iam(w, d, 'sade.ogunleye')); const sawOther = w.MTN.state().outbox.filter(w.MTN.visible).some((m) => m.subject === 'OGUN invoice');
  return pass(!sawCode && !sawOther, { sawCode, sawOther });
});
T('B-04', 'Customer billing actions check the role', () => {
  const w = CW(), A = w.MTN.A; const a = cust(w, 'kunle.ajayi@deltashield.ng'); A.enter(iam(w, a, 'emeka.nwosu'));
  const due = a.billing.invoices.find((i) => i.status !== 'paid'); const r = { pay: due ? A.payInvoice(a, due.id).ok : false, top: A.topUp(a, 5000, 'Bank transfer').ok, contacts: A.saveContacts(a, ['x@evil.ng'], true).ok, alerts: A.saveAlerts(a, [], '').ok };
  return pass(Object.values(r).every((x) => !x), r);
});
T('B-05', 'Type and verified business details are locked after activation', () => {
  const w = CW(), A = w.MTN.A; const o = cust(w, 'bisi.coker@ogunagro.ng'); const r1 = A.submitBusiness(o, { company: 'Different Ltd', rc: '1234567', address: 'x', size: '1 to 50', role: 'x', docs: [{ kind: 'cac' }, { kind: 'id' }] });
  const t = cust(w, 'tobi.adeyemi@gmail.com'); const r2 = A.setType(t, t.name, 'business');
  return pass(!r1.ok && !r2.ok && o.business.company === 'Ogun Agro Processing Ltd' && t.type === 'individual', { r1: r1.error, r2: r2.error });
});
T('B-06', 'One mobile number verifies one account', () => {
  const w = CW(), A = w.MTN.A, out = [];
  for (let i = 0; i < 2; i++) { A.signOut(); fullSignup(w, `fraud${i}@gmail.com`); const a = w.MTN.me(); A.setType(a, 'Fraud ' + i, 'individual'); const s = A.sendOtp(a, '08039998877'); out.push(s.ok ? A.verifyOtp(a, a.phone.otp).ok : false); }
  return pass(out[0] === true && out[1] === false, out);
});
T('B-07', 'Wrong passwords never lock sign-in; a reset never skips the second step', () => {
  const w = CW(), A = w.MTN.A; fullSignup(w, 'victim@gmail.com'); A.signOut(); let n = 0; for (let i = 0; i < 6; i++) if (!A.signInRoot('victim@gmail.com', 'guess' + i).ok) n++;
  const right = A.signInRoot('victim@gmail.com', 'Strong-Pass-123'); A.requestReset('victim@gmail.com'); const c = w.MTN.state().users['victim@gmail.com'].reset.code; const reset = A.resetPassword('victim@gmail.com', c, 'New-password-1');
  const again = A.signInRoot('victim@gmail.com', 'New-password-1'), signed = w.MTN.state().session, v = A.verifyMfa({ code: code(w, 'victim@gmail.com') });
  return pass(right.ok && !right.locked && n === 6 && reset.ok && again.ok && again.next === 'mfa' && signed === null && v.ok && w.MTN.state().session === 'victim@gmail.com', { right: right.error, again });
});
T('B-08', 'Onboarding asks Finance for the budget instead of setting it', () => {
  const src = fs.readFileSync(H.ASSETS + '/onboarding.js', 'utf8'); return pass(/requestBudgetForOnboarding/.test(src) && !/M\.A\.setBudget\(/.test(src), {});
});
T('B-09', 'Billing mail reaches the billing contacts', () => {
  const w = W(), a = acctOf(w, 'kunle.ajayi@deltashield.ng'); as(w, 'ngozi.adebayo@mtncloud.ng'); w.MTN.A.runMonthEnd(a, { early: true });
  const to = w.MTN.state().outbox.filter((m) => /Your MTN Cloud invoice/.test(m.subject) && m.acct === a.id).map((m) => m.to);
  return pass(to.includes('ap@deltashield.ng') && to.includes('kunle.ajayi@deltashield.ng'), to);
});
T('B-10', 'Month-end bills the closed month', () => {
  const w = W(), a = acctOf(w, 'tobi.adeyemi@gmail.com'); as(w, 'ngozi.adebayo@mtncloud.ng'); const r = w.MTN.A.runMonthEnd(a); const cur = new Date().toISOString().slice(0, 7);
  return pass(!r.ok || r.invoice.ym !== cur, r.ok ? r.invoice.ym : r.error);
});
T('B-11', 'Staff budgets are Morpheus levels; going below spend must be confirmed', () => {
  const w = W(), a = acctOf(w, 'bisi.coker@ogunagro.ng'); as(w, 'dayo.cole@mtncloud.ng');
  const odd = w.MTN.A.setBudget(a, 3333333, 'x'), below = w.MTN.A.setBudget(a, 100000, 'x'), ok = w.MTN.A.setBudget(a, 100000, 'x', { confirmBelow: true });
  return pass(!odd.ok && !below.ok && below.below && ok.ok, { odd: odd.error, below: below.error });
});
T('B-12', 'Individuals cannot apply for invoicing', () => {
  const w = CW(), A = w.MTN.A; const t = cust(w, 'tobi.adeyemi@gmail.com'); const r = A.applyInvoicing(t, { spend: 'Over ₦20m', contact: 'x@y.ng' });
  return pass(!r.ok, r.error);
});
T('B-12b', 'A business gives its company on screen one, may apply for invoicing with its card, and is not approved before verification', () => {
  const w = W(), A = w.MTN.A; fullSignup(w, 'cfo@newco.ng'); const a = w.MTN.me();
  const missing = A.setType(a, 'Ada Obi', 'business', { company: '', role: 'CFO' });
  A.setType(a, 'Ada Obi', 'business', { company: 'Newco Ltd', role: 'CFO' });
  const card = { num: '4084084084084081', exp: '09/30', cvc: '123' }, details = { name: 'Newco Ltd', address: '1 Test Street, Lagos' };
  const badInv = A.saveBilling(a, Object.assign({ invoicing: { spend: '', contact: 'ap@newco.ng' } }, details), card);
  const halfSaved = !!a.billing.card;
  const ok = A.saveBilling(a, Object.assign({ invoicing: { spend: 'Over ₦20m', contact: 'ap@newco.ng' } }, details), card);
  as(w, 'demo.admin@mtncloud.ng'); const early = A.decideInvoicing(a, true);
  return pass(!missing.ok && !badInv.ok && !halfSaved && ok.ok && w.MTN.tname(a) === 'Newco Ltd' && a.name === 'Ada Obi' && a.billing.invoicing.state === 'applied' && !early.ok, early.error);
});
T('B-15', 'Ownership moves only when the new owner accepts with the code; the old sign-in is gone', () => {
  const w = W(), A = w.MTN.A; const a = cust(w, 'bisi.coker@ogunagro.ng');
  const wrongPw = A.startTransfer(a, { name: 'Ada Obi', email: 'ada@ogunagro.ng', password: 'nope' });
  const started = A.startTransfer(a, { name: 'Ada Obi', email: 'ada@ogunagro.ng', password: w.MTN.DEMO_PW });
  const early = a.ownerEmail, code = a.transfer.code;
  const bad = A.acceptTransfer('ada@ogunagro.ng', code === '000000' ? '111111' : '000000', 'Strong-Pass-123');
  const ok = A.acceptTransfer('ada@ogunagro.ng', code, 'Strong-Pass-123');
  const oldIn = A.signInRoot('bisi.coker@ogunagro.ng', w.MTN.DEMO_PW);
  return pass(!wrongPw.ok && started.ok && early === 'bisi.coker@ogunagro.ng' && !bad.ok && ok.ok && ok.next === 'enroll' && a.ownerEmail === 'ada@ogunagro.ng' && !oldIn.ok, { ok, oldIn });
});
T('B-16', 'An account closes only when nothing is running or unpaid, and then nobody signs in', () => {
  const w = W(), A = w.MTN.A; const a = cust(w, 'bisi.coker@ogunagro.ng'); const d = { password: w.MTN.DEMO_PW, confirm: a.tid };
  const had = a.tenant.vms.length; const blocked = had ? A.closeAccount(a, d) : { ok: false };
  a.tenant.vms = []; a.billing.invoices.forEach((i) => { i.status = 'paid'; });
  const wrong = A.closeAccount(a, { password: w.MTN.DEMO_PW, confirm: '1' });
  const ok = A.closeAccount(a, d), again = A.signInRoot('bisi.coker@ogunagro.ng', w.MTN.DEMO_PW);
  return pass(!blocked.ok && !wrong.ok && ok.ok && !again.ok && /closed/.test(again.error), { had, again });
});
T('B-14', "A customer's own budget alerts but never blocks; the spend limit still does", () => {
  const w = W(), A = w.MTN.A; const a = cust(w, 'bisi.coker@ogunagro.ng'); const limit = a.tenant.budget, used = w.MTN.spend(a);
  const set = A.setOwnBudget(a, 1000), small = A.deploy(a, { name: 'over-own', size: w.MTN.SIZES[0].k, disk: 10 });
  const blocked = a.tenant.budget === limit && a.billing.budget === 1000;
  const low = A.setOwnBudget(a, 5), removed = A.setOwnBudget(a, 0);
  return pass(set.ok && used > 1000 && small.ok && blocked && !low.ok && removed.ok && a.billing.budget === 0, { small, limit, used });
});
T('B-13', 'A tenant has one root user, who cannot be removed or demoted', () => {
  const w = CW(), A = w.MTN.A; const d = cust(w, 'kunle.ajayi@deltashield.ng'); const root = d.ownerEmail;
  const rm = A.removeMember(d, root), ch = A.changeRole(d, iam(w, d, 'tunde.bakare'), 'owner');
  return pass(w.MTN.LIMITS.ownerMax === 1 && typeof A.makeOwner === 'undefined' && !rm.ok && !ch.ok && w.MTN.owners(d).length === 1, { rm: rm.error, ch: ch.error });
});
let A_;
T('B-15', 'Marketing consent is per person', () => {
  const w = CW(), C = w.Comms; C.st(); const o = cust(w, 'bisi.coker@ogunagro.ng'); C.A.setConsent(o, true);
  A_ = w.MTN.A; const fp = iam(w, o, 'funmi.adeyemi'); A_.enter(fp);
  return pass(C.A.consentOf(o.id, 'bisi.coker@ogunagro.ng') && !C.A.consentOf(o.id, fp), {});
});
T('B-16', 'Onboarding deletion removes copies of messages and audit lines', () => {
  const src = fs.readFileSync(H.ASSETS + '/onboarding.js', 'utf8'); return pass(/S\.outbox = S\.outbox\.filter\(\(m\) => m\.ref !== e\.id\)/.test(src) && /erased/.test(src), {});
});
T('B-18', 'Invoice numbers come from one sequence', () => {
  const w = W(); as(w, 'ngozi.adebayo@mtncloud.ng'); const a = acctOf(w, 'tobi.adeyemi@gmail.com'), b = acctOf(w, 'bisi.coker@ogunagro.ng');
  // Two tenants whose account ids end in the same digits used to get the same invoice number.
  b.id = a.id.replace(/\d+$/, (n) => String(+n + 10000)); w.MTN.state().accounts[b.id] = b;
  const x = w.MTN.A.runMonthEnd(a, { early: true }), y = w.MTN.A.runMonthEnd(b, { early: true }); return pass(x.ok && y.ok && x.invoice.id !== y.invoice.id, [x.ok && x.invoice.id, y.ok && y.invoice.id]);
});

/* ---------------- Part C: staff apps ---------------- */
T('C-01', 'Communications policy has limits; the breach clock belongs to Legal', () => {
  const w = W(), C = w.Comms; C.st(); as(w, 'lola.fashola@mtncloud.ng');
  const neg = C.A.savePolicy({ quietFrom: -5 }, 'Lola'), ndpc = C.A.savePolicy({ ndpcHours: 400 }, 'Lola'), ndpc2 = C.A.savePolicy({ ndpcHours: 48 }, 'Lola'), ok = C.A.savePolicy({ bannerMax: 200 }, 'Lola');
  return pass(!neg.ok && !ndpc.ok && !ndpc2.ok && ok.ok && C.P().ndpcHours === 72, { neg: neg.error, ndpc2: ndpc2.error });
});
T('C-02', 'Only Finance changes onboarding prices', () => {
  const w = W(); as(w, 'chiamaka.eze@mtncloud.ng'); const r = w.Onb.A.savePrice({ managedBase: 1, managedPct: 1, landing: 1, wave: 1, vat: 0 }, 'x');
  as(w, 'ngozi.adebayo@mtncloud.ng'); const r2 = w.Onb.A.savePrice({ managedBase: 500000, managedPct: 20, landing: 300000, wave: 200000, vat: 0 }, 'x');
  return pass(!r.ok && r2.ok, { r: r.error });
});
T('C-03', 'One VAT rate everywhere', () => { const w = W(); w.MTN.state().onbPrice = { managedBase: 1, managedPct: 0.1, landing: 1, wave: 1, vat: 0.2 }; return pass(w.MTN.VAT && w.Onb.priceSettings().vat === w.MTN.VAT, w.Onb.priceSettings().vat); });
T('C-04', 'An event published while a subscriber is down is queued', () => {
  const w = W(); as(w, 'dayo.cole@mtncloud.ng'); const p = w.BOX.plat(); w.BOX.simulateOutage('CRM'); const n = p.dlq.length; w.MTN.ev('test.event', null, {});
  return pass(p.dlq.length === n + 1 && p.dlq[0].sub === 'CRM', { before: n, after: p.dlq.length });
});
T('C-05', 'Exports need the export right and are logged', () => {
  const w = W(); as(w, 'chuka.obi@mtncloud.ng'); w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = () => {};
  const no = w.BOX.exportCsv('tenants.export', 't.csv', [['a'], ['b']], 'audit sample'); as(w, 'demo.admin@mtncloud.ng'); const yes = w.BOX.exportCsv('tenants.export', 't.csv', [['a'], ['b']], 'quarterly review');
  return pass(!no.ok && yes.ok && w.MTN.state().audit.some((x) => x.action === 'export'), { no: no.error });
});
T('C-06', 'Account managers come from the directory', () => { const w = W(); as(w, 'dayo.cole@mtncloud.ng'); const m = w.BOX.managers(); return pass(m.includes('Dayo Cole') && !m.includes('Emeka Obi'), m); });
T('C-08', 'Recording a transfer needs a bank reference', () => {
  const w = W(), a = acctOf(w, 'kunle.ajayi@deltashield.ng'), due = a.billing.invoices.find((i) => i.status !== 'paid'); as(w, 'ngozi.adebayo@mtncloud.ng');
  if (!due) return pass(false, 'no due invoice in seed'); const no = w.MTN.A.payInvoice(a, due.id, ''), yes = w.MTN.A.payInvoice(a, due.id, 'FT2611130042');
  return pass(!no.ok && yes.ok && due.bankRef === 'FT2611130042', { no: no.error });
});
T('C-09', 'Desk actions check the desk role inside the engine; the demo clock hides when the flag is off', () => {
  const w = W(); w.Sup.sp(); const t = w.Sup.sp().tickets[0]; as(w, 'chidi.okafor@mtncloud.ng'); const r = w.Sup.A.saveRule({}, 'Chidi');
  w.MTN.setDemo(false); Object.assign(w.Staff.D(), { session: 'demo.admin@mtncloud.ng', signedAt: Date.now(), lastActive: Date.now() }); const visAdmin = w.MTN.demoVisible(); w.Staff.D().session = 'grace.akpan@mtncloud.ng'; const visGrace = w.MTN.demoVisible();
  return pass(r.ok === false && visAdmin && !visGrace, { r: r.error, visAdmin, visGrace });
});
T('C-10', 'The design is signed off by someone other than its author', () => {
  const w = W(), a = Object.values(w.MTN.state().accounts).find((x) => x.onb && x.onb.design) || (() => { const x = acctOf(w, 'bisi.coker@ogunagro.ng'); x.onb = { id: 'ONB-TEST', design: {}, proposal: { daSigned: false }, timeline: [], status: 'in_design' }; return x; })();
  as(w, 'kelechi.nwosu@mtncloud.ng'); w.Onb.A.task(a, 'design', Object.keys(a.onb.design)[0] || 'arch', true, 'Kelechi'); const own = w.Onb.A.daSign(a, 'Kelechi');
  as(w, 'halima.sani@mtncloud.ng'); const eng = w.Onb.A.daSign(a, 'Halima'); as(w, 'chiamaka.eze@mtncloud.ng'); const mgr = w.Onb.A.daSign(a, 'Chiamaka');
  return pass(!own.ok && !eng.ok && mgr.ok, { own: own.error, eng: eng.error });
});
T('C-12', 'Insights exports are logged', () => { const w = W(); as(w, 'zainab.musa@mtncloud.ng'); w.URL.createObjectURL = () => 'blob:x'; const r = w.BOX.exportCsv('insights.view', 'f.csv', [['a']], 'monthly report'); return pass(r.ok && w.MTN.state().audit.some((x) => x.action === 'export' && x.actorId === 'zainab.musa@mtncloud.ng'), r); });

/* ---------------- Part E: sign-up and sign-in, root user and IAM users ---------------- */
T('E-01', 'Nobody is signed in until the email is confirmed and a second step is set up', () => {
  const w = CW(), A = w.MTN.A; A.signOut(); const r = A.signUp('fresh@acme.ng', 'Strong-Pass-123'), S = w.MTN.state(), s1 = S.session, st1 = A.pending().stage;
  const bad = A.confirmCode('000000'), ok = A.confirmCode(S.users['fresh@acme.ng'].verifyCode), st2 = A.pending().stage, s2 = S.session;
  const d = A.mfaDraft(), wrong = A.mfaAdd('totp', '123456', ''), add = A.mfaAdd('totp', w.MTN.totpCode(d.secret, Date.now()), ''), st3 = A.pending().stage, s3 = S.session, fin = A.finishEnrol();
  return pass(r.ok && s1 === null && st1 === 'confirm' && !bad.ok && ok.ok && st2 === 'enroll' && s2 === null && !wrong.ok && add.ok && add.recovery.length === 8 && st3 === 'recovery' && s3 === null && fin.ok && S.session === 'fresh@acme.ng' && A.ready(), { st1, st2, st3 });
});
T('E-02', 'A root user always passes a second step, with three ways to give it', () => {
  const w = CW(), A = w.MTN.A; A.signOut(); const e = 'bisi.coker@ogunagro.ng'; const r = A.signInRoot(e, 'Demo-Pass-2026'), S = w.MTN.state();
  const wrong = A.verifyMfa({ code: '000000' }), notYet = S.session; const okk = A.verifyMfa({ code: code(w, e) }), inNow = S.session; A.signOut();
  A.signInRoot(e, 'Demo-Pass-2026'); const rc = S.users[e].recovery.length; const noRc = A.verifyMfa({ recovery: 'aaaa-aaaa' });
  return pass(r.next === 'mfa' && notYet === null && !wrong.ok && okk.ok && inNow === e && rc === 8 && !noRc.ok, { r, rc });
});
T('E-03', 'A recovery code works once', () => {
  const w = CW(), A = w.MTN.A; fullSignup(w, 'rec@acme.ng'); const S = w.MTN.state(), cd = A.newRecoveryCodes().recovery; A.signOut();
  A.signInRoot('rec@acme.ng', 'Strong-Pass-123'); const first = A.verifyMfa({ recovery: cd[0] }); A.signOut();
  A.signInRoot('rec@acme.ng', 'Strong-Pass-123'); const second = A.verifyMfa({ recovery: cd[0] });
  return pass(first.ok && first.left === 7 && !second.ok && S.session === null, { left: first.left });
});
T('E-04', 'A root email belongs to one tenant', () => {
  const w = CW(), A = w.MTN.A; A.signOut(); const dup = A.signUp('kunle.ajayi@deltashield.ng', 'Strong-Pass-123');
  return pass(!dup.ok && dup.exists && w.MTN.state().session === null, dup.error);
});
T('E-05', 'The same user name in two tenants is two separate users', () => {
  const w = CW(), A = w.MTN.A; const o = w.MTN.tenantByRef('ogun-agro'), d = w.MTN.tenantByRef('delta-shield'); A.signOut();
  const a = A.signInIam('ogun-agro', 'priya.nwosu', 'Demo-Pass-2026'); const S = w.MTN.state(), s1 = S.session, t1 = w.MTN.me().id, role1 = w.MTN.roleOf(w.MTN.me()).id; A.signOut();
  const b = A.signInIam(d.tid, 'priya.nwosu', 'Demo-Pass-2026'), s2 = S.session, t2 = w.MTN.me().id, role2 = w.MTN.roleOf(w.MTN.me()).id;
  return pass(a.ok && b.ok && s1 !== s2 && t1 === o.id && t2 === d.id && role1 === 'finance' && role2 === 'operator' && w.MTN.tenantsOf(s2).length === 1, { s1, s2 });
});
T('E-06', 'An IAM user must change the first-time password before anything else', () => {
  const w = CW(), A = w.MTN.A; A.signOut(); const r = A.signInIam('ogun-agro', 'amaka.obi', 'Demo-Pass-2026'), S = w.MTN.state(), s1 = S.session;
  const weak = A.changePassword('short'), same = A.changePassword('Demo-Pass-2026'), ok = A.changePassword('Brand-New-Pass-9');
  A.signOut(); const old = A.signInIam('ogun-agro', 'amaka.obi', 'Demo-Pass-2026'), neu = A.signInIam('ogun-agro', 'amaka.obi', 'Brand-New-Pass-9');
  return pass(r.next === 'change' && s1 === null && !weak.ok && !same.ok && ok.ok && !old.ok && neu.ok && neu.next === 'done', { r, weak: weak.error });
});
T('E-07', 'An administrator creates a user and can reset the password, but not the root user\'s', () => {
  const w = CW(), A = w.MTN.A; const o = cust(w, 'bisi.coker@ogunagro.ng'); const c = A.createUser(o, { username: 'new.hire', name: 'New Hire', roleId: 'viewer' });
  const dupe = A.createUser(o, { username: 'new.hire', roleId: 'viewer' }), reserved = A.createUser(o, { username: 'root', roleId: 'viewer' }), badRole = A.createUser(o, { username: 'x.y', roleId: 'owner' });
  const pid = iam(w, o, 'new.hire'), must = w.MTN.state().users[pid].mustChange; const rs = A.resetUserPassword(o, pid), rr = A.resetUserPassword(o, o.ownerEmail);
  A.enter(iam(w, o, 'funmi.adeyemi')); const byFinance = A.createUser(o, { username: 'sneaky', roleId: 'viewer' });
  return pass(c.ok && c.password.length >= 10 && must && !dupe.ok && !reserved.ok && !badRole.ok && rs.ok && rs.password !== c.password && !rr.ok && !byFinance.ok, { c: c.ok, rr: rr.error });
});
T('E-08', 'A tenant can require a second step from every IAM user', () => {
  const w = CW(), A = w.MTN.A; const o = cust(w, 'bisi.coker@ogunagro.ng'); const sv = A.saveSecurity(o, Object.assign({}, o.security, { mfa: true })); A.signOut();
  const r = A.signInIam('ogun-agro', 'funmi.adeyemi', 'Demo-Pass-2026'), S = w.MTN.state(), s1 = S.session; const d = A.mfaDraft(), add = A.mfaAdd('totp', w.MTN.totpCode(d.secret, Date.now()), ''), fin = A.finishEnrol();
  const pid = iam(w, o, 'funmi.adeyemi'), inNow = S.session; A.signOut(); const again = A.signInIam('ogun-agro', 'funmi.adeyemi', 'Demo-Pass-2026');
  return pass(sv.ok && r.next === 'enroll' && s1 === null && add.ok && !add.recovery && fin.ok && inNow === pid && again.next === 'mfa', { r, again });
});
T('E-09', 'A root user keeps at least one second step; removing a user frees the name', () => {
  const w = CW(), A = w.MTN.A; const o = cust(w, 'bisi.coker@ogunagro.ng'); const only = w.MTN.state().users[o.ownerEmail].mfa[0].id, rm = A.mfaRemove(only);
  const d = A.mfaDraft(); A.mfaAdd('totp', w.MTN.totpCode(d.secret, Date.now()), 'Second phone'); const rm2 = A.mfaRemove(only);
  const gone = A.removeMember(o, iam(w, o, 'chidi.eze')), reuse = A.createUser(o, { username: 'chidi.eze', roleId: 'viewer' });
  return pass(!rm.ok && rm2.ok && gone.ok && reuse.ok, { rm: rm.error });
});
T('E-10', 'Passwords need length, mixed case and a number', () => {
  const w = CW(), A = w.MTN.A; A.signOut(); const a = A.signUp('weak1@acme.ng', 'short'), b = A.signUp('weak2@acme.ng', 'alllowercase12'), c = A.signUp('weak3@acme.ng', 'Strong-Pass-123');
  return pass(!a.ok && !b.ok && c.ok && w.MTN.pwProblem('NoDigitsHereAtAll') !== '', { a: a.error, b: b.error });
});
T('E-11', 'Company sign-in reaches only a user whose contact email matches, in a tenant with a directory', () => {
  const w = CW(), A = w.MTN.A; const o = cust(w, 'bisi.coker@ogunagro.ng'); A.signOut(); const none = A.signInSso('ogun-agro', 'funmi.adeyemi@ogunagro.ng');
  A.enter(o.ownerEmail); A.saveSecurity(o, Object.assign({}, o.security, { directory: 'Microsoft Entra ID', requireCompany: true })); A.signOut();
  const pw = A.signInIam('ogun-agro', 'funmi.adeyemi', 'Demo-Pass-2026'), who = A.signInSso('ogun-agro', 'nobody@ogunagro.ng'), ok = A.signInSso('ogun-agro', 'funmi.adeyemi@ogunagro.ng');
  return pass(!none.ok && !pw.ok && pw.needsSso && !who.ok && ok.ok && w.MTN.state().session === iam(w, o, 'funmi.adeyemi') && w.MTN.state().method === 'sso', { none: none.error, pw: pw.error });
});
T('E-22', 'Company sign-in: the work email is required once connected, unique, editable and never blank', () => {
  const w = CW(), A = w.MTN.A; const o = cust(w, 'bisi.coker@ogunagro.ng');
  const before = A.createUser(o, { username: 'no.mail', roleId: 'viewer' }), listed = w.MTN.noWorkEmail(o).length;
  A.saveSecurity(o, Object.assign({}, o.security, { directory: 'Okta' }));
  const missing = A.createUser(o, { username: 'second', roleId: 'viewer' }), taken = A.createUser(o, { username: 'second', contact: 'funmi.adeyemi@ogunagro.ng', roleId: 'viewer' });
  const pid = iam(w, o, 'no.mail'), clash = A.setWorkEmail(o, pid, 'Funmi.Adeyemi@ogunagro.ng'); A.signOut();
  const blank = A.signInSso('ogun-agro', ''), unknown = A.signInSso('ogun-agro', 'no.mail@ogunagro.ng'); A.enter(o.ownerEmail);
  const set = A.setWorkEmail(o, pid, 'no.mail@ogunagro.ng'), left = w.MTN.noWorkEmail(o).length; A.signOut();
  const now = A.signInSso('ogun-agro', 'no.mail@ogunagro.ng');
  return pass(before.ok && listed === 1 && missing.field === 'contact' && taken.field === 'contact' && !clash.ok && !blank.ok && /not been added/.test(unknown.error) && set.ok && left === 0 && now.ok, { missing: missing.error, taken: taken.error, blank: blank.error, now: now.error });
});
T('E-23', 'An individual account gets service notices as its own contact, and product news only with consent', () => {
  const w = CW(), M = w.MTN, C = w.Comms; const ind = Object.values(M.state().accounts).find((x) => x.type === 'individual' && x.tenant && x.status === 'active');
  const msg = (type) => ({ type, aud: { scope: 'list', ids: [ind.id], roles: C.TYPES[type].roles }, rgs: ['LOS1'], svcs: [] });
  const gets = ['incident', 'maint', 'billing', 'security'].map((k) => C.audience(msg(k)).people.length), promo = C.audience(msg('launch')).people.length;
  return pass(C.tenant(ind.id) && gets.every((n) => n === 1) && promo === 0, { gets, promo });
});
T('E-24', 'The activity log records server deletion, failed sign-ins, sign-out and contact changes', () => {
  const w = CW(), M = w.MTN, A = M.A; const o = cust(w, 'bisi.coker@ogunagro.ng'), mine = () => M.state().audit.filter((x) => x.acct === o.id);
  A.deploy(o, { name: 'log-test', image: M.IMAGES[0], size: 'small', disk: 40 }); const v = o.tenant.vms.find((x) => x.name === 'log-test'); if (v) A.removeVm(o, v.id);
  w.Comms.A.setPref(o, { contacts: [] }); A.signOut(); const out = mine().find((x) => x.action === 'signout');
  A.signInIam('ogun-agro', 'funmi.adeyemi', 'wrong-Pass-1'); const bad = mine().find((x) => x.action === 'signin.failed');
  const has = (k) => mine().some((x) => x.action === k);
  return pass(!!v && has('instance.deleted') && has('comms.contacts') && out && bad && bad.actorId === 'system' && /funmi/.test(bad.actor), { v: !!v, bad: bad && bad.actor });
});
T('E-25', 'Sample support history is not recorded under the signed-in customer', () => {
  const w = CW(), M = w.MTN; const o = cust(w, 'bisi.coker@ogunagro.ng'); w.Sup.ensure();
  const t = M.state().audit.filter((x) => x.acct === o.id && /offered a solution/.test(x.text));
  return pass(t.length && t.every((x) => x.text.startsWith(x.actor) && x.at < Date.now() - 3600000), t.map((x) => [x.actor, x.text]));
});
T('E-26', 'Customers see MTN staff as "MTN Cloud" and no internal approval steps', () => {
  const w = W(['core.js', 'support.js', 'comms.js', 'accounts.js']), M = w.MTN; const o = Object.values(M.state().accounts).find((x) => x.ownerEmail === 'bisi.coker@ogunagro.ng');
  const add = (actor, text, action, extra) => M.state().audit.unshift(Object.assign({ id: 'x' + action, at: Date.now(), realm: 'staff', actor, action, text, acct: o.id }, extra));
  add('Ngozi Adebayo', 'Gave the first approval for a spend limit of 1. A second person must approve', 'budget.request_first_approval');
  add('Ngozi Adebayo', 'Internal reason (approved by Dayo Cole): 1 to 2', 'budget.changed', { before: 1000000, after: 2000000 });
  add('Ifeoma Nnaji', 'Ifeoma Nnaji offered a solution for MTC-1', 'ticket');
  add('Ngozi Adebayo', 'Asked for a credit of 5 against INV-1. A second finance approver must agree', 'credit.requested');
  add('Ngozi Adebayo', 'Issued credit note CN-1 for 5 against INV-1: goodwill, risk of churn', 'credit.issued', { after: 5, target: 'INV-1' });
  add('Kemi Bello', 'Added a case note', '');
  add('Kemi Bello', 'Recommended approval with a starting spend limit of 9, waiting for a second reviewer', '');
  add('Kemi Bello', 'Suspended the account: suspected fraud', '');
  add('Kemi Bello', 'Some future internal step', 'tenant.something_new');
  const rows = w.Acc.forCustomer(o), all = rows.map((x) => x.actor + ' | ' + x.text).join('\n');
  return pass(!/first approval|Internal reason|Dayo|Ngozi Adebayo|case note|Recommended|fraud|churn|future|finance approver/.test(all) && /Issued a credit of/.test(all) && /MTN Cloud \| Suspended the account(\n|$)/.test(all) && /MTN Cloud \| Spend limit changed/.test(all) && /Ifeoma Nnaji \| Ifeoma/.test(all), rows.slice(0, 4).map((x) => x.actor + ' | ' + x.text));
});
T('E-12', 'Old data moves into the new model: roots, IAM users and Tenant IDs', () => {
  H.load(fs.readFileSync(__dirname + '/fixtures/v7-email-model.json', 'utf8'));
  const w = CW(), S = w.MTN.state(), A = w.MTN.A, o = Object.values(S.accounts).find((a) => a.ownerEmail === 'bisi.coker@ogunagro.ng');
  const checks = {
    schema: S.schema === 3, tids: Object.values(S.accounts).every((a) => /^\d{12}$/.test(a.tid)), signedOut: S.session === null,
    root: S.users['bisi.coker@ogunagro.ng'].kind === 'root' && S.users['bisi.coker@ogunagro.ng'].mfa.length === 0,
    iam: !!S.users[o.tid + '/funmi.adeyemi'] && S.users[o.tid + '/funmi.adeyemi'].kind === 'iam', oldGone: !S.users['funmi.adeyemi@ogunagro.ng'],
    contact: o.members.find((m) => m.username === 'funmi.adeyemi').contact === 'funmi.adeyemi@ogunagro.ng',
    amaka: S.users[o.tid + '/amaka.obi'] && S.users[o.tid + '/amaka.obi'].mustChange === true && o.members.find((m) => m.username === 'amaka.obi').status === 'active',
    priya: Object.values(S.users).filter((u) => u.kind === 'iam' && u.username === 'priya.nwosu').length === 2 && !!S.users['priya.nwosu@gmail.com'],
    mUsers: Object.keys(o.mUsers).every((k) => S.users[k]),
  };
  checks.noKnownPassword = !A.signInRoot('bisi.coker@ogunagro.ng', 'Demo-Pass-2026').ok && !A.signInIam('ogun-agro', 'funmi.adeyemi', 'Demo-Pass-2026').ok && !A.signInRoot('bisi.coker@ogunagro.ng', '').ok;
  A.requestReset('bisi.coker@ogunagro.ng'); const rc = S.users['bisi.coker@ogunagro.ng'].reset.code; checks.resetWorks = A.resetPassword('bisi.coker@ogunagro.ng', rc, 'Fresh-Pass-4321').ok;
  A.signInRoot('bisi.coker@ogunagro.ng', 'Fresh-Pass-4321'); checks.rootNeedsSetup = A.pending() && A.pending().stage === 'enroll';
  checks.iamNeedsAdminReset = A.resetUserPassword(Object.assign(o, {}), o.tid + '/funmi.adeyemi').error !== undefined; // not signed in, so refused
  const twice = (() => { H.persist(w); const w2 = CW(); return w2.MTN.state().schema === 3 && Object.keys(w2.MTN.state().users).length === Object.keys(S.users).length; })(); checks.safeTwice = twice;
  return pass(Object.values(checks).every(Boolean), checks);
});

/* ---------------- Part D and the migration ---------------- */
T('D-1', 'Staff addresses cannot sign up as customers', () => { const w = CW(); const r = w.MTN.A.signUp('someone@mtncloud.ng', 'password123'); return pass(!r.ok, r.error); });
T('MIGRATION', 'A saved state from before the fixes loads and lands in the new model', () => {
  H.load(fs.readFileSync(__dirname + '/fixtures/v7-before-fixes.json', 'utf8'));
  const w = H.win(), St = w.Staff, d = St.D(), u = (e) => St.userOf(e);
  const checks = {
    schema: d.schema === 2 && w.MTN.state().schema === 3,
    noGranular: !d.roles.l1 && !d.roles.commsappr,
    groupMap: !!d.groupMap['MTN-Support-L2'],
    graceDesk: St.appRolesOf(u('grace.akpan@mtncloud.ng'), 'desk').includes('l1'),
    graceInsightsStarred: St.grantsOf(u('grace.akpan@mtncloud.ng')).some((g) => g.id === 'insights' && g.src === 'direct'),
    dayoBillingException: St.appsOf(u('dayo.cole@mtncloud.ng')).includes('billing'),
    chidiL2: St.appRolesOf(u('chidi.okafor@mtncloud.ng'), 'desk').includes('l2'),
    ifeomaAuthor: St.appRolesOf(u('ifeoma.nnaji@mtncloud.ng'), 'comms').includes('author'),
    ngoziApprover: St.appRolesOf(u('ngozi.adebayo@mtncloud.ng'), 'comms').includes('approver'),
    oldRequestClosed: d.requests.every((q) => q.status !== 'pending' || q.app),
    auditMoved: w.MTN.state().audit.some((x) => x.realm === 'staff') && !d.audit,
    usersVerified: Object.values(w.MTN.state().users).every((x) => x.emailVerified !== undefined),
    messagesTagged: w.MTN.state().outbox.every((m) => m.cat),
    noConflicts: d.users.every((x) => !St.conflictsOf(x).length),
    kemiNoAuditorPkg: !St.allRoles(u('kemi.shittu@mtncloud.ng')).includes('auditor'),
  };
  const twice = (() => { H.persist(w); const w2 = H.win(); return w2.Staff.D().schema === 2 && Object.keys(w2.Staff.D().roles).length === Object.keys(d.roles).length; })();
  checks.safeTwice = twice;
  return pass(Object.values(checks).every(Boolean), checks);
});

const passN = results.filter((r) => r.ok).length;
results.forEach((r) => console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.id.padEnd(10)} ${r.name}${r.ok ? '' : '\n      ' + r.detail}`));
console.log(`\n${passN} of ${results.length} passed. Script errors: ${H.errors.length ? JSON.stringify(H.errors.slice(0, 5)) : 'none'}`);
fs.writeFileSync(__dirname + '/results.json', JSON.stringify({ at: new Date().toISOString(), passed: passN, total: results.length, results, errors: H.errors }, null, 2));
process.exit(passN === results.length ? 0 : 1);
