/* Support and ticketing: the shared rules for the customer area in Console 2 and the staff desk.
   One ticket service: a request is raised by a person in a tenant, triaged and routed by MTN staff,
   resolved by a group, and confirmed by the customer. Two clocks run on it (response and resolution),
   and the customer sees five simple states while staff see more. Design: architecture page, Part 5. */
(function () {
  'use strict';
  const M = window.MTN, { uid, first } = M;

  /* ---------------- reference data ---------------- */
  const KINDS = {
    business: { t: 'Account, billing or contract', d: 'Invoices, payments, budget, contracts and account access', cats: ['Billing and invoicing', 'Budget or limits', 'Account and access', 'Contract and commercial', 'Other request'] },
    technical: { t: 'Cloud technical', d: 'Compute, networking, storage, Kubernetes, databases and security', cats: ['Compute and VMs', 'Networking and VPN', 'Storage and backup', 'Kubernetes', 'Database', 'Security incident'] },
    onboarding: { t: 'Onboarding', d: 'Discovery, migration and handover', cats: ['Onboarding portal access', 'Discovery and documents', 'Migration support', 'Handover documentation'] },
  };
  // Placeholders for the business to set. P1 and P2 run all day; P3 and P4 would use business hours (the demo runs every clock all day).
  const PRI = {
    P1: { t: 'P1 Critical', d: 'Production is unusable and there is no workaround', cls: 'p-er' },
    P2: { t: 'P2 High', d: 'Major impact, service degraded', cls: 'p-wa' },
    P3: { t: 'P3 Medium', d: 'Limited impact, a workaround exists', cls: 'p-in' },
    P4: { t: 'P4 Low', d: 'A question, a request or a minor issue', cls: '' },
  };
  const GROUPS = {
    ecs: { t: 'Enterprise Customer Success', kind: 'business', L2: ['Ifeoma Nnaji'], L3: ['Uche Eze'] },
    core: { t: 'Cloud Core Engineering', kind: 'technical', L2: ['Babatunde Ola'], L3: ['Uche Eze'] },
    onb: { t: 'Cloud Onboarding Team', kind: 'onboarding', L2: ['Tolu Bamidele'], L3: [] },
  };
  const STAFF = [
    { n: 'Grace Akpan', r: 'L1', d: 'L1 agent' }, { n: 'Ifeoma Nnaji', r: 'L2', g: 'ecs', d: 'L2, Customer Success' }, { n: 'Babatunde Ola', r: 'L2', g: 'core', d: 'L2, Core Engineering' },
    { n: 'Tolu Bamidele', r: 'L2', g: 'onb', d: 'L2, Onboarding' }, { n: 'Uche Eze', r: 'L3', g: 'core', d: 'L3, Core Engineering' },
    { n: 'Funke Adebayo', r: 'lead', d: 'Team lead' }, { n: 'Emeka Obi', r: 'duty', d: 'Duty manager' }, { n: 'Rotimi Alade', r: 'admin', d: 'Support admin' },
  ];
  const FIELDS = { kind: 'Kind', category: 'Category', priority: 'Priority', tier: 'Tier', plan: 'Plan' };
  // The first version of the desk's rules, SLA policy and calendars. A support admin edits these in the desk, and every save is a version.
  function defaultConfig() {
    const a = { resp: 15, res: 240, cal: 'always' }, hi = { resp: 60, res: 480, cal: 'always' };
    const sla = {
      individual: { P3: { resp: 240, res: 1440, cal: 'biz' }, P4: { resp: 480, res: 4320, cal: 'biz' } },
      business: { P1: a, P2: hi, P3: { resp: 240, res: 1440, cal: 'biz' }, P4: { resp: 480, res: 4320, cal: 'biz' } },
      strategic: { P1: a, P2: { resp: 30, res: 360, cal: 'always' }, P3: { resp: 120, res: 1080, cal: 'biz' }, P4: { resp: 240, res: 2880, cal: 'biz' } },
    };
    const snap = {
      rules: [
        { id: 'R1', name: 'Critical technical', conds: [{ f: 'kind', v: 'technical' }, { f: 'priority', v: ['P1'] }], group: 'core', level: 'L3', page: true, on: true },
        { id: 'R2', name: 'Security incidents', conds: [{ f: 'kind', v: 'technical' }, { f: 'category', v: 'Security incident' }], group: 'core', level: 'L3', page: false, on: true },
        { id: 'R3', name: 'Cloud technical', conds: [{ f: 'kind', v: 'technical' }], group: 'core', level: 'L2', page: false, on: true },
        { id: 'R4', name: 'Account, billing and contract', conds: [{ f: 'kind', v: 'business' }], group: 'ecs', level: 'L2', page: false, on: true },
        { id: 'R5', name: 'Onboarding', conds: [{ f: 'kind', v: 'onboarding' }], group: 'onb', level: 'L2', page: false, on: true },
      ],
      mods: [{ id: 'M1', name: 'Strategic tenants', conds: [{ f: 'tier', v: 'Strategic' }], watcher: 'Customer success manager', on: true }],
      sla,
      calendars: [
        { id: 'always', name: 'Every day, all day', fixed: true },
        { id: 'biz', name: 'Business hours', tz: 'Africa/Lagos (WAT, UTC+1)', hours: { mon: ['08:00', '17:00'], tue: ['08:00', '17:00'], wed: ['08:00', '17:00'], thu: ['08:00', '17:00'], fri: ['08:00', '17:00'], sat: null, sun: null },
          holidays: [{ date: '2026-12-25', name: 'Christmas Day' }, { date: '2026-12-26', name: 'Boxing Day' }, { date: '2027-01-01', name: "New Year's Day" }, { date: '2027-03-26', name: 'Good Friday' }, { date: '2027-03-29', name: 'Easter Monday' }, { date: '2027-05-01', name: "Workers' Day" }, { date: '2027-06-12', name: 'Democracy Day' }, { date: '2027-10-01', name: 'Independence Day' }] },
      ],
    };
    return Object.assign({ version: 1, versions: [{ v: 1, at: Date.now(), by: 'MTN Cloud', summary: 'First version', snapshot: JSON.parse(JSON.stringify(snap)) }] }, snap);
  }
  const ST = { new: 'New', triaged: 'Triaged', routed: 'Routed', in_progress: 'In progress', pending_eng: 'Pending engineering', waiting: 'Waiting on customer', resolved: 'Resolved', closed: 'Closed' };
  const FAQ = [
    { k: /budget|spend limit|limit|quota|blocked|deploy.*(fail|block)/i, q: 'Why was my deployment blocked?', a: 'A new deployment is blocked when it would take your monthly estimate over your spend limit. Running services are not affected. Ask for a higher spend limit under Billing and cost, then Spend limit.', src: 'Billing › Spend limit' },
    { k: /invoice|bill|charge|payment|wallet|top.?up|card/i, q: 'A question about my invoice', a: 'Invoices are issued at the end of each month under Billing and cost, then Invoices. Cards are charged once a month and the wallet is used first. If a charge looks wrong, raise a request under Account, billing or contract.', src: 'Billing › Understanding your invoice' },
    { k: /password|reset|mfa|locked|sign.?in|login|passkey/i, q: 'I am locked out', a: 'Use Forgot password on the sign-in page. If you belong to a company tenant that requires company sign-in, use the company login. An Owner can help with access in the Identity Center.', src: 'Identity › Signing in' },
    { k: /invite|user|role|permission|colleague|finance team|access/i, q: 'Adding a colleague with limited access', a: 'Invite them under Identity Center, then Users, and give them a role. A Finance role sees billing and cost but never the cloud console.', src: 'Identity Center › Users and roles' },
    { k: /ssh|rdp|connect|unreachable|instance|vm\b/i, q: 'I cannot connect to my VM', a: 'Check that the VM is running, its security group allows your address on the port (22 for SSH, 3389 for RDP), and that you connect to its floating IP.', src: 'Compute › Connecting to instances' },
    { k: /vpn|tunnel|ipsec/i, q: 'My VPN tunnel is down', a: 'Check that both sides match on IKE version, encryption, DH group and lifetimes, and that your public IP has not changed. The console shows the last tunnel error.', src: 'Networking › VPN troubleshooting' },
    { k: /backup|restore|snapshot/i, q: 'Restoring from a backup', a: 'Open Storage, then Backups, pick the restore point and choose Restore to a new volume or in place. Restores over 1 TB are scheduled by the backup team.', src: 'Storage › Backup and restore' },
    { k: /kubernetes|k8s|cluster|node|pod/i, q: 'Kubernetes questions', a: 'Cluster versions, upgrades and node pools are managed under Containers. Check the version catalog for end-of-support dates before upgrading.', src: 'Containers › Managing clusters' },
    { k: /onboard|handover|discovery|migration/i, q: 'Help with onboarding', a: 'Your onboarding workspace has your milestones, documents and a thread with your architect. If something blocks you, raise an Onboarding request.', src: 'Getting started › Onboarding' },
    { k: /sla|response time|how long/i, q: 'How fast will you reply?', a: 'P1 critical: 15 minutes to a first reply and 4 hours to resolve. P2: 1 hour and 8 hours. P3: 4 hours and 24 hours. P4: 8 hours and 3 days.', src: 'Support › Response times' },
  ];

  /* ---------------- state ---------------- */
  let SEEDING = false;
  const S = () => M.state();
  const sp = () => { const s = S(); if (!s.support) seed(); if (s.support && !s.support.config) s.support.config = defaultConfig(); const x = s.support; if (x) { x.incidents = x.incidents || []; x.snowQueue = x.snowQueue || []; if (x.snowDown === undefined) x.snowDown = false; if (!x.seq.inc2) x.seq.inc2 = 100; } return x; };
  const CFG = () => sp().config;
  const now = () => Date.now() + ((S().support && S().support.skew) || 0);
  const hex = (n) => Array.from({ length: n }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('');
  const accts = () => Object.values(S().accounts);
  const acctOf = (t) => S().accounts[t.acct];
  const tierOf = (t) => { const a = acctOf(t); return a && a.type === 'business' && a.tenant && a.tenant.budget >= 20000000 ? 'Strategic' : 'Growth'; };
  const planOf = (a) => (a.type === 'individual' ? 'Individual' : 'Business');
  const T = (id) => sp().tickets.find((t) => t.id === id);
  const open = (t) => !['resolved', 'closed'].includes(t.status);
  const nameOf = (a, email) => (a ? M.nameOf(email, a.members.find((m) => m.email === email)) : email);
  const prefs = (email) => { const p = sp().prefs; return p[email] || (p[email] = { email: true, sms: true }); };

  function emit(name, t, payload = {}) { const s = sp(); s.seq.ev++; s.events.unshift({ id: 'evt_' + String(s.seq.ev).padStart(5, '0'), name, at: now(), tid: t ? t.id : null, payload }); if (s.events.length > 400) s.events.length = 400; }
  // Messages to ServiceNow go through an outbox. While ServiceNow is down they wait in a list, and retry when it is back.
  function sn(t, dir, text) {
    const s = sp(); if (dir === 'out' && s.snowDown) { s.snowQueue.unshift({ id: uid('q'), at: now(), tid: t.id, inc: t.snow, text, attempts: 1, last: 'Connection refused' }); return; }
    s.snow.unshift({ at: now(), dir, text, tid: t.id, inc: t.snow }); if (s.snow.length > 300) s.snow.length = 300;
  }
  function snowRetry(id) {
    const s = sp(); if (s.snowDown) { s.snowQueue.forEach((q) => { q.attempts++; q.last = 'Connection refused'; }); M.commit(); return { ok: false, error: 'ServiceNow is still down, so the messages stay in the list.' }; }
    const list = id ? s.snowQueue.filter((q) => q.id === id) : s.snowQueue.slice(); list.forEach((q) => { s.snow.unshift({ at: now(), dir: 'out', text: q.text + ' (retried)', tid: q.tid, inc: q.inc }); }); s.snowQueue = s.snowQueue.filter((q) => !list.includes(q)); M.commit(); return { ok: true, n: list.length };
  }
  function snowOutage(down) { const s = sp(); s.snowDown = !!down; if (!down && s.snowQueue.length) { const n = s.snowQueue.length; snowRetry(); emit('integration.servicenow_recovered', null, { retried: n }); } M.commit(); return { ok: true }; }
  function hist(t, text, who = 'System', kind = '', pub = false) { t.history.unshift({ at: now(), text, who, kind, pub }); }
  function staffTell(t, to, ch, tpl, subject, body) { const s = sp(); s.staffLog.unshift({ at: now(), tid: t ? t.id : null, to, ch, tpl, subject, body }); if (s.staffLog.length > 300) s.staffLog.length = 300; }
  // A message to the customer: a row in Messages, and an SMS for P1 and P2 if the person allows it.
  function tell(t, tpl, subject, body, sms) {
    if (SEEDING) return; const a = acctOf(t), to = [t.requester, ...t.watchers.filter((w) => /@/.test(w))];
    [...new Set(to)].forEach((email) => {
      if (email === t.requester && !prefs(email).email) return;
      S().outbox.unshift({ id: uid('m'), at: Date.now(), ch: 'email', to: email, subject, body, cta: { label: 'Open the request', href: 'console.html#/support/t/' + t.id }, read: false });
    });
    if (sms && ['P1', 'P2'].includes(t.priority) && prefs(t.requester).sms) { const ph = (a && (a.billing.alertPhone || a.phone.number)) || ''; if (ph) S().outbox.unshift({ id: uid('m'), at: Date.now(), ch: 'sms', to: ph, subject, body: `MTN Cloud: ${sms}`, cta: null, read: false }); }
    if (S().outbox.length > 300) S().outbox.length = 300;
  }
  function audit(t, text, actor) { M.audit(actor, text, M.acct(t.acct), now(), { app: 'desk', action: 'ticket', target: t.id, system: SEEDING }); }

  /* ---------------- clocks ---------------- */
  /* ---------------- policy, calendars and clocks ----------------
     A clock counts minutes either all day, or only inside a calendar's opening hours (Lagos time, UTC+1 all year). */
  const OFFSET = 3600000, DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  const hm = (v) => { const [h, m] = String(v).split(':').map(Number); return h * 60 + (m || 0); };
  const dayStart = (ts) => Math.floor((ts + OFFSET) / 86400000) * 86400000 - OFFSET;
  const dayKey = (ts) => new Date(ts + OFFSET).toISOString().slice(0, 10);
  const calById = (id) => (id && id !== 'always' ? CFG().calendars.find((c) => c.id === id) || null : null);
  function openWindow(cal, dayTs) {
    const h = cal.hours[DAYS[new Date(dayTs + OFFSET + 1000).getUTCDay()]]; if (!h) return null;
    if (cal.holidays.some((x) => x.date === dayKey(dayTs + 1000))) return null;
    return [dayTs + hm(h[0]) * 60000, dayTs + hm(h[1]) * 60000];
  }
  function bizElapsed(a, b, cal) { if (b <= a) return 0; let min = 0, d = dayStart(a); for (let i = 0; i < 900 && d < b; i++, d += 86400000) { const w = openWindow(cal, d); if (!w) continue; const x = Math.max(a, w[0]), y = Math.min(b, w[1]); if (y > x) min += (y - x) / 60000; } return min; }
  function bizAdd(a, minutes, cal) { let rem = minutes, cur = a, d = dayStart(a); for (let i = 0; i < 2500; i++, d += 86400000) { const w = openWindow(cal, d); if (!w || cur > w[1]) continue; const x = Math.max(cur, w[0]), room = (w[1] - x) / 60000; if (rem <= room) return x + rem * 60000; rem -= room; cur = w[1]; } return cur; }
  const clockMin = (a, b, cal) => (cal ? bizElapsed(a, b, cal) : Math.max(0, (b - a) / 60000));
  const clockAdd = (a, min, cal) => (cal ? bizAdd(a, min, cal) : a + min * 60000);
  const inHours = (cal, ts) => { if (!cal) return true; const w = openWindow(cal, dayStart(ts)); return !!w && ts >= w[0] && ts < w[1]; };
  // The plan a ticket is on decides its targets: individual, business, or strategic (a large business).
  const planKeyOf = (a) => (a.type === 'individual' ? 'individual' : a.tenant && a.tenant.budget >= 20000000 ? 'strategic' : 'business');
  const policyFor = (a, p) => Object.assign({}, CFG().sla[planKeyOf(a)][p] || CFG().sla.business[p]);
  function anchors(t) { t.pol = policyFor(acctOf(t), t.priority); t.respAnchor = { at: t.createdAt, min: t.pol.resp }; t.resAnchor = { at: t.createdAt, min: t.pol.res }; }
  const pausedUpTo = (t, an, cal, end) => (t.pauses || []).reduce((m, p) => { const to = Math.min(p.to || end, end), from = Math.max(p.from, an.at); return m + (to > from ? clockMin(from, to, cal) : 0); }, 0);
  const respDue = (t) => clockAdd(t.respAnchor.at, t.respAnchor.min, calById(t.pol.cal));
  const resDue = (t) => clockAdd(t.resAnchor.at, t.resAnchor.min + pausedUpTo(t, t.resAnchor, calById(t.pol.cal), now()), calById(t.pol.cal));
  function slaInfo(t, k) {
    const cal = calById(t.pol.cal), an = k === 'resp' ? t.respAnchor : t.resAnchor, stop = k === 'resp' ? t.respondedAt : t.resolvedAt, dueAt = k === 'resp' ? respDue(t) : resDue(t);
    const used = (end) => clockMin(an.at, end, cal) - (k === 'res' ? pausedUpTo(t, an, cal, end) : 0);
    if (stop) { const met = used(stop) <= an.min + 0.01; return { pct: 100, state: met ? 'met' : 'late', left: 0, label: met ? 'Met' : 'Missed', dueAt }; }
    if (t.status === 'closed') return { pct: 100, state: 'met', left: 0, label: 'Closed', dueAt };
    const end = now(), u = used(end), left = (an.min - u) * 60000, pct = Math.min(100, Math.max(0, (u / an.min) * 100)), tag = cal ? ' of business time' : '';
    if (k === 'res' && t.pauseAt) return { pct, state: 'paused', left, label: 'Paused, waiting on the customer', dueAt };
    return { pct, state: left <= 0 ? 'breach' : pct >= 90 ? 'lead' : pct >= 75 ? 'warn' : 'ok', left, label: left <= 0 ? 'Over by ' + dur(-left) + tag : dur(left) + ' left' + tag, dueAt };
  }
  function dur(ms) { ms = Math.abs(ms); const m = Math.floor(ms / 60000), h = Math.floor(m / 60), d = Math.floor(h / 24); return d ? `${d}d ${h % 24}h` : h ? `${h}h ${String(m % 60).padStart(2, '0')}m` : `${m}m`; }
  function custStatus(t) {
    return ({ new: ['received', 'Received'], triaged: ['progress', 'In progress'], routed: ['progress', 'In progress'], in_progress: ['progress', 'In progress'], pending_eng: ['progress', 'In progress'], waiting: ['waiting', 'Waiting on you'], resolved: ['solution', 'Solution offered'], closed: ['closed', 'Closed'] })[t.status];
  }
  function setStatus(t, st) {
    if (st === 'waiting' && !t.pauseAt) { t.pauseAt = now(); t.waitingSince = now(); t.rem3 = t.rem7 = false; (t.pauses = t.pauses || []).push({ from: now(), to: 0 }); }
    if (t.status === 'waiting' && st !== 'waiting' && t.pauseAt) { const p = (t.pauses || []).slice(-1)[0]; if (p && !p.to) p.to = now(); t.pauseAt = 0; }
    t.status = st; t.updatedAt = now(); t.snowState = { new: 'New', waiting: 'On Hold', resolved: 'Resolved', closed: 'Closed' }[st] || 'In Progress';
  }

  /* ---------------- routing rules and who edits what ---------------- */
  const ctxOf = (t) => ({ kind: t.kind, category: t.category, priority: t.priority, tier: tierOf(t), plan: t.plan || planOf(acctOf(t)) });
  const condMatch = (conds, ctx) => conds.every((c) => (Array.isArray(c.v) ? c.v.includes(ctx[c.f]) : ctx[c.f] === c.v));
  const condText = (conds) => (conds.length ? conds.map((c) => `${FIELDS[c.f]} is ${Array.isArray(c.v) ? c.v.join(' or ') : c.v}`).join(' and ') : 'Always');
  function evalRules(t) {
    const ctx = ctxOf(t), rs = CFG().rules.map((r) => ({ r, match: r.on && condMatch(r.conds, ctx) })), hit = rs.find((x) => x.match);
    return { rs, hit: hit ? hit.r : null, mods: CFG().mods.map((m) => ({ m, applies: m.on && condMatch(m.conds, ctx) })) };
  }
  // Every change to the rules, the SLA policy or the calendars is a numbered version that can be restored.
  const snapOf = () => JSON.parse(JSON.stringify({ rules: CFG().rules, mods: CFG().mods, sla: CFG().sla, calendars: CFG().calendars }));
  function bump(summary, by) { const c = CFG(); c.version++; c.versions.unshift({ v: c.version, at: now(), by, summary, snapshot: snapOf() }); if (c.versions.length > 30) c.versions.length = 30; emit('config.changed', null, { version: c.version, by, summary }); }
  const GUARD = { ok: () => true };
  const denied = () => ({ ok: false, error: 'Only a support admin can change rules, policy and calendars.' });
  function saveRule(rule, by) {
    if (!GUARD.ok()) return denied(); const c = CFG(), name = String(rule.name || '').trim();
    if (name.length < 2 || name.length > 60) return { ok: false, field: 'name', error: 'Give the rule a name of 2 to 60 characters.' };
    if (!GROUPS[rule.group] || !['L2', 'L3'].includes(rule.level)) return { ok: false, field: 'group', error: 'Choose the group and level it goes to.' };
    const conds = (rule.conds || []).filter((x) => FIELDS[x.f] && (Array.isArray(x.v) ? x.v.length : x.v));
    const cur = rule.id && c.rules.find((r) => r.id === rule.id), next = { id: cur ? cur.id : 'R' + (1 + Math.max(0, ...c.rules.map((r) => +String(r.id).slice(1) || 0))), name, conds, group: rule.group, level: rule.level, page: !!rule.page, on: rule.on !== false };
    if (cur) c.rules[c.rules.indexOf(cur)] = next; else c.rules.push(next);
    bump(`${cur ? 'Changed' : 'Added'} rule ${next.id}, ${next.name}`, by); M.commit(); return { ok: true, rule: next };
  }
  function moveRule(id, dir, by) { if (!GUARD.ok()) return denied(); const c = CFG(), i = c.rules.findIndex((r) => r.id === id), j = i + dir; if (i < 0 || j < 0 || j >= c.rules.length) return { ok: false }; [c.rules[i], c.rules[j]] = [c.rules[j], c.rules[i]]; bump(`Moved rule ${id} ${dir < 0 ? 'up' : 'down'}`, by); M.commit(); return { ok: true }; }
  function toggleRule(id, by) { if (!GUARD.ok()) return denied(); const r = CFG().rules.find((x) => x.id === id); if (!r) return { ok: false }; if (r.on && CFG().rules.filter((x) => x.on).length === 1) return { ok: false, error: 'At least one rule must stay on.' }; r.on = !r.on; bump(`${r.on ? 'Turned on' : 'Turned off'} rule ${id}`, by); M.commit(); return { ok: true }; }
  function deleteRule(id, by) { if (!GUARD.ok()) return denied(); const c = CFG(); if (c.rules.length === 1) return { ok: false, error: 'Keep at least one rule.' }; c.rules = c.rules.filter((r) => r.id !== id); bump(`Deleted rule ${id}`, by); M.commit(); return { ok: true }; }
  function saveMod(mod, by) {
    if (!GUARD.ok()) return denied(); const c = CFG(), name = String(mod.name || '').trim(); if (name.length < 2) return { ok: false, error: 'Give the modifier a name.' }; if (!String(mod.watcher || '').trim()) return { ok: false, error: 'Say who to add as a watcher.' };
    const conds = (mod.conds || []).filter((x) => FIELDS[x.f] && (Array.isArray(x.v) ? x.v.length : x.v)), cur = mod.id && c.mods.find((m) => m.id === mod.id), next = { id: cur ? cur.id : 'M' + (1 + Math.max(0, ...c.mods.map((m) => +String(m.id).slice(1) || 0))), name, conds, watcher: String(mod.watcher).trim(), on: mod.on !== false };
    if (cur) c.mods[c.mods.indexOf(cur)] = next; else c.mods.push(next); bump(`${cur ? 'Changed' : 'Added'} modifier ${next.id}, ${name}`, by); M.commit(); return { ok: true };
  }
  function deleteMod(id, by) { if (!GUARD.ok()) return denied(); CFG().mods = CFG().mods.filter((m) => m.id !== id); bump(`Deleted modifier ${id}`, by); M.commit(); return { ok: true }; }
  function saveSla(sla, by) {
    if (!GUARD.ok()) return denied(); const c = CFG();
    for (const [pk, row] of Object.entries(sla)) for (const [p, v] of Object.entries(row)) {
      const r = Math.round(+v.resp), x = Math.round(+v.res);
      if (!(r > 0 && x > 0) || r > 20160 || x > 60480) return { ok: false, error: `${pk}, ${p}: use whole minutes above zero.` };
      if (r >= x) return { ok: false, error: `${pk}, ${p}: the first reply must come before the solution target.` };
      if (v.cal !== 'always' && !c.calendars.some((k) => k.id === v.cal)) return { ok: false, error: `${pk}, ${p}: choose a calendar.` };
    }
    c.sla = JSON.parse(JSON.stringify(sla)); Object.values(c.sla).forEach((row) => Object.values(row).forEach((v) => { v.resp = Math.round(+v.resp); v.res = Math.round(+v.res); })); bump('Changed the SLA targets', by); M.commit(); return { ok: true };
  }
  function saveCalendar(cal, by) {
    if (!GUARD.ok()) return denied(); const c = CFG(), cur = c.calendars.find((k) => k.id === cal.id); if (!cur || cur.fixed) return { ok: false, error: 'This calendar cannot be changed.' };
    const hours = {}; let open = 0;
    for (const d of DAYS) { const h = cal.hours[d]; if (!h) { hours[d] = null; continue; } if (!/^\d\d:\d\d$/.test(h[0]) || !/^\d\d:\d\d$/.test(h[1]) || hm(h[0]) >= hm(h[1])) return { ok: false, error: `${d.toUpperCase()}: the opening time must be before the closing time.` }; hours[d] = [h[0], h[1]]; open++; }
    if (!open) return { ok: false, error: 'Keep at least one open day.' }; cur.hours = hours; cur.name = String(cal.name || cur.name).trim() || cur.name; bump(`Changed the hours of ${cur.name}`, by); M.commit(); return { ok: true };
  }
  function addHoliday(calId, date, name, by) {
    if (!GUARD.ok()) return denied(); const cal = CFG().calendars.find((k) => k.id === calId); if (!cal || cal.fixed) return { ok: false, error: 'Choose a calendar.' };
    if (!/^\d{4}-\d\d-\d\d$/.test(date) || isNaN(new Date(date))) return { ok: false, error: 'Choose a date.' }; if (!String(name).trim()) return { ok: false, error: 'Name the holiday.' }; if (cal.holidays.some((h) => h.date === date)) return { ok: false, error: 'That date is already a holiday.' };
    cal.holidays.push({ date, name: String(name).trim() }); cal.holidays.sort((x, y) => x.date.localeCompare(y.date)); bump(`Added holiday ${name} (${date}) to ${cal.name}`, by); M.commit(); return { ok: true };
  }
  function removeHoliday(calId, date, by) { if (!GUARD.ok()) return denied(); const cal = CFG().calendars.find((k) => k.id === calId); if (!cal) return { ok: false }; cal.holidays = cal.holidays.filter((h) => h.date !== date); bump(`Removed the holiday on ${date} from ${cal.name}`, by); M.commit(); return { ok: true }; }
  function restoreVersion(v, by) { if (!GUARD.ok()) return denied(); const c = CFG(), x = c.versions.find((q) => q.v === v); if (!x) return { ok: false, error: 'That version is gone.' }; const snap = JSON.parse(JSON.stringify(x.snapshot)); Object.assign(c, snap); bump(`Restored version ${v}`, by); M.commit(); return { ok: true }; }
  // Example for the calendar tester: when would a clock of N minutes that starts at this moment run out?
  const testClock = (startMs, minutes, calId) => clockAdd(startMs, minutes, calById(calId));

  /* ---------------- rules for who may do what ---------------- */  function mine(a) {
    const me = S().session, view = M.can('support.view', a);
    return sp().tickets.filter((t) => t.acct === a.id && (view || t.requester === me));
  }
  function allowedKinds(a) { const r = M.roleOf(a); return M.hasConsole(r) || M.isOwner(a) ? Object.keys(KINDS) : ['business']; }
  function allowedPriorities(a) { return a.type === 'individual' ? ['P3', 'P4'] : Object.keys(PRI); }
  const approvers = (a) => a.members.filter((m) => m.status === 'active' && M.can('support.access', a, m.email)).map((m) => m.email);

  /* ---------------- ticket actions ---------------- */
  function make(a, email, d) {
    const s = sp(); s.seq.t++; s.seq.inc++;
    const t = {
      id: 'MTC-26-' + String(s.seq.t).padStart(6, '0'), snow: 'INC00' + s.seq.inc, snowState: 'New', acct: a.id, tenant: a.tenant ? a.tenant.id : a.id, requester: email, requesterName: nameOf(a, email), plan: planOf(a),
      kind: d.kind, category: d.category, subject: d.subject, desc: d.desc, priority: d.priority, priority0: d.priority, channel: d.channel || 'portal', live: !!d.live, ctx: d.ctx || '',
      status: 'new', group: null, level: 'L1', assignee: null, watchers: d.watchers || [], escalated: false, custEsc: null, createdAt: now(), updatedAt: now(), respondedAt: null, resolvedAt: null, closedAt: null,
      pauses: [], pauseAt: 0, waitingSince: 0, rem3: false, rem7: false, sla: {}, comments: [], history: [], attachments: d.attachments || [], reopens: 0, resolution: null, csat: 0, csatNote: '', access: [], linked: [], mergedInto: null, rule: null,
    };
    anchors(t);
    s.tickets.unshift(t);
    hist(t, `Request raised${t.channel === 'chat' ? ' in chat' : ''}`, t.requesterName, 'in', true);
    emit('ticket.created', t, { kind: t.kind, category: t.category, priority: t.priority, channel: t.channel, tenant: t.tenant });
    sn(t, 'out', `Create incident ${t.snow}: short description, caller, priority ${t.priority.slice(1)}, tenant`); sn(t, 'in', `Ack ${t.snow}`);
    tell(t, 'Request received', `[${t.id}] We have your request`, `${t.subject}. We aim to reply by ${M.fmtDT(respDue(t))}.`, `${t.id} received (${t.priority}).`);
    if (t.priority === 'P1') staffTell(t, 'Duty manager (SMS)', 'sms', 'On-call page', `P1 ${t.id}`, `${a.business.company || a.name}: ${t.subject}`);
    if (!SEEDING) { audit(t, `Raised ${t.id}: ${t.subject}`, t.requesterName); M.save(); }
    return t;
  }
  function create(a, d) {
    const me = S().session; if (!M.can('support.manage', a)) return { ok: false, error: 'Your role cannot raise support requests.' };
    if (!KINDS[d.kind]) return { ok: false, field: 'kind', error: 'Choose what kind of request this is.' };
    if (!allowedKinds(a).includes(d.kind)) return { ok: false, field: 'kind', error: 'Your role can raise account, billing and contract requests.' };
    if (!String(d.subject || '').trim()) return { ok: false, field: 'subject', error: 'Add a one-line subject.' };
    if (!String(d.desc || '').trim()) return { ok: false, field: 'desc', error: 'Tell us what happened and what you have tried.' };
    if (!allowedPriorities(a).includes(d.priority)) return { ok: false, field: 'priority', error: 'Choose a priority your plan allows.' };
    const ws = (d.watchers || []).map((w) => String(w).trim().toLowerCase()).filter(Boolean);
    for (const w of ws) {
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(w)) return { ok: false, field: 'watchers', error: `${w} is not an email address.` };
      if (!a.members.some((m) => m.email === w || m.contact === w) && !a.security.externalWatchers) return { ok: false, field: 'watchers', error: `${w} is not in this tenant. An Owner can allow outside watchers under Sign-in and security.` };
    }
    const t = make(a, me, Object.assign({}, d, { watchers: ws, subject: String(d.subject).trim(), desc: String(d.desc).trim() }));
    M.commit(); return { ok: true, t };
  }
  function reply(t, who, role, text, internal = false, chat = false) {
    t.comments.push({ id: hex(6), by: who, role, text, at: now(), internal, chat }); t.updatedAt = now();
    if (role === 'agent' && !internal && !t.respondedAt) { t.respondedAt = now(); emit('ticket.first_response', t, { by: who }); }
    if (role === 'agent' && !internal) { hist(t, 'Reply sent to the customer', who, '', true); sn(t, 'out', `Add customer comment to ${t.snow}`); if (!chat) tell(t, 'Update', `[${t.id}] An update on your request`, text); }
    else if (internal) { hist(t, 'Internal note added', who); sn(t, 'out', `Add work note to ${t.snow}`); }
    else {
      hist(t, 'Customer replied', who, '', true); emit('ticket.customer_replied', t, {}); sn(t, 'out', `Add customer comment to ${t.snow}`);
      if (t.status === 'waiting') { setStatus(t, 'in_progress'); hist(t, 'Back in progress: the customer replied, the resolution clock runs again', 'System', 'ok', true); }
      if (t.status === 'resolved') { /* a reply to a resolved ticket is a reopen request: handled by reopen() */ }
    }
  }
  function triage(t, d, by) {
    const was = t.priority; t.kind = d.kind; t.category = d.category;
    if (d.priority !== was) { t.priority = d.priority; anchors(t); t.priorityLog = (t.priorityLog || []); t.priorityLog.push({ at: now(), from: was, to: d.priority, by, reason: d.reason || '' }); hist(t, `Priority changed from ${was} to ${d.priority}${d.reason ? ': ' + d.reason : ''}`, by, 'wa', true); emit('ticket.priority_changed', t, { from: was, to: d.priority, by }); t.sla = {}; }
    if (d.note) { t.comments.push({ id: hex(6), by, role: 'agent', text: d.note, at: now(), internal: true }); }
    if (!t.respondedAt) { /* triage is not a reply to the customer */ }
    t.level = 'L1'; setStatus(t, 'triaged'); hist(t, `Classified: ${KINDS[t.kind].t}, ${t.category}, ${t.priority}`, by, 'ok'); emit('ticket.triaged', t, { by }); sn(t, 'out', `Update ${t.snow}: category, priority ${t.priority.slice(1)}`);
    M.commit(); return { ok: true };
  }
  function route(t, by = 'Routing rules') {
    const ev = evalRules(t), r = ev.hit || { id: 'default', group: Object.keys(GROUPS).find((g) => GROUPS[g].kind === t.kind) || 'core', level: 'L2', page: false };
    t.rule = r.id; t.group = r.group; t.level = r.level;
    const mods = ev.mods.filter((m) => m.applies).map((m) => m.m); mods.forEach((m) => { if (m.watcher) t.watchers = [...new Set([...t.watchers, m.watcher])]; });
    setStatus(t, 'routed'); hist(t, `Routed by rule ${r.id} to ${GROUPS[r.group].t} (${r.level})${mods.length ? ', ' + mods.map((m) => m.id).join(' and ') + ' applied' : ''}`, by, 'in', true);
    emit('ticket.routed', t, { rule: r.id, group: GROUPS[r.group].t, level: r.level }); sn(t, 'out', `Update ${t.snow}: assignment group = ${GROUPS[r.group].t}`);
    tell(t, 'Routed', `[${t.id}] Your request is with ${GROUPS[r.group].t}`, `Your request is now with our ${GROUPS[r.group].t} team.`);
    if (r.page) staffTell(t, 'On-call (SMS)', 'sms', 'On-call page', `P1 ${t.id}`, `P1 ${t.id}: ${t.subject}`);
    M.commit(); return { ok: true, rule: r };
  }
  function assign(t, who) {
    t.assignee = who; setStatus(t, 'in_progress'); hist(t, `${who} took ownership (${t.level})`, who, 'ok', true); emit('ticket.assigned', t, { assignee: who, level: t.level });
    sn(t, 'out', `Update ${t.snow}: assigned to ${who}, In Progress`); tell(t, 'Assigned', `[${t.id}] ${who} is working on your request`, `${who} from ${GROUPS[t.group] ? GROUPS[t.group].t : 'our team'} has picked up your request.`);
    M.commit(); return { ok: true };
  }
  function ask(t, by, text) {
    reply(t, by, 'agent', text, false); setStatus(t, 'waiting'); hist(t, 'Waiting on the customer: the resolution clock is paused', by, 'wa', true); emit('ticket.waiting_on_customer', t, {});
    sn(t, 'out', `Update ${t.snow}: On Hold, awaiting caller`); M.commit(); return { ok: true };
  }
  function pendingEng(t, by, on) {
    if (on) { setStatus(t, 'pending_eng'); hist(t, 'Pending engineering or vendor: the clock keeps running', by, ''); } else { setStatus(t, 'in_progress'); hist(t, 'Back in progress', by, ''); }
    M.commit(); return { ok: true };
  }
  function escalate(t, why, by = 'SLA engine') {
    t.escalated = true;
    if (!t.group) { hist(t, `Escalated to the duty manager: ${why}`, by, 'ba'); emit('ticket.escalated', t, { to: 'Duty manager', reason: why }); staffTell(t, 'Duty manager (email)', 'email', 'Escalation', `[${t.id}] Escalated`, why); sn(t, 'out', `Update ${t.snow}: escalation = duty manager`); return; }
    const from = t.level; if (from !== 'L3') { t.level = 'L3'; if (['in_progress', 'pending_eng'].includes(t.status)) t.assignee = GROUPS[t.group].L3[0] || null; if (!t.assignee) t.status = 'routed'; }
    hist(t, `Escalated${from !== 'L3' ? ' ' + from + ' to L3' : ' to the duty manager'}: ${why}`, by, 'ba'); emit('ticket.escalated', t, { from, to: 'L3', reason: why });
    staffTell(t, 'L3 and duty manager', 'email', 'Escalation', `[${t.id}] Escalated`, why); if (['P1', 'P2'].includes(t.priority)) staffTell(t, 'On-call (SMS)', 'sms', 'Escalation', `ESC ${t.id}`, `${t.priority} ${t.id}: ${why}`);
    sn(t, 'out', `Update ${t.snow}: escalation = L3`);
  }
  function resolve(t, note, code, by) {
    t.resolution = { note, code, by, at: now() }; t.resolvedAt = now(); setStatus(t, 'resolved'); t.comments.push({ id: hex(6), by, role: 'agent', text: 'Solution offered: ' + note, at: now(), internal: false });
    hist(t, `Solution offered (${code})`, by, 'ok', true); emit('ticket.resolved', t, { code, by, within_sla: t.resolvedAt <= resDue(t) }); sn(t, 'out', `Update ${t.snow}: Resolved, close code ${code}`);
    t.access.forEach((x) => { if (x.state === 'approved') { x.state = 'ended'; x.endedAt = now(); hist(t, 'Engineer access ended with the ticket', 'System', ''); } });
    tell(t, 'Solution offered', `[${t.id}] A solution for your request`, `${note} Please confirm it worked, or reopen the request within 14 days.`, `${t.id}: a solution is offered. Confirm or reopen in the portal.`);
    audit(t, `${by} offered a solution for ${t.id}`, by); M.commit(); return { ok: true };
  }
  function confirm(t, rating, comment) {
    t.csat = rating; t.csatNote = comment || ''; t.closedAt = now(); setStatus(t, 'closed'); hist(t, `Confirmed by the customer${rating ? ', rated ' + rating + ' of 5' : ''}`, t.requesterName, 'ok', true); emit('ticket.closed', t, { by: 'customer', rating }); sn(t, 'out', `Update ${t.snow}: Closed`);
    if (rating && rating <= 2) staffTell(t, 'Team lead (email)', 'email', 'Low rating', `[${t.id}] Rated ${rating} of 5`, comment || 'No comment'); M.commit(); return { ok: true };
  }
  function reopen(t, why) {
    if (t.status !== 'resolved' && t.status !== 'closed') return { ok: false, error: 'Only a solved request can be reopened.' };
    const since = t.closedAt || t.resolvedAt;
    if (now() - since > 14 * 86400000) return { ok: false, error: 'It has been more than 14 days. Start a follow-up request instead.' };
    if (!String(why || '').trim()) return { ok: false, error: 'Tell us what is still wrong.' };
    t.reopens++; t.resolvedAt = null; t.closedAt = null; t.resolution = null; t.sla.resWarn = t.sla.resLead = t.sla.resBreach = false;
    t.resAnchor = { at: now(), min: t.pol.res / 2 }; t.status = 'in_progress'; t.snowState = 'In Progress'; t.updatedAt = now();
    t.comments.push({ id: hex(6), by: t.requesterName, role: 'customer', text: 'Reopened: ' + why, at: now() }); hist(t, 'Reopened by the customer: ' + why, t.requesterName, 'wa', true);
    emit('ticket.reopened', t, { reason: why, reopens: t.reopens }); sn(t, 'out', `Update ${t.snow}: In Progress (reopened)`); staffTell(t, t.assignee || 'Group queue', 'email', 'Reopened', `[${t.id}] Reopened`, why);
    M.commit(); return { ok: true };
  }
  function changePriority(t, p, reason, by, contacted) {
    if (!PRI[p] || p === t.priority) return { ok: false, error: 'Choose a different priority.' };
    if (!String(reason || '').trim()) return { ok: false, error: 'Give a reason, so the team can see why.' };
    if (by === 'customer') {
      const a = acctOf(t); if (!allowedPriorities(a).includes(p)) return { ok: false, error: 'Your plan does not include this priority.' };
      if (p === 'P1' && !contacted) return { ok: false, error: 'For a critical outage, call or chat with the duty desk first, then tick the box.' };
    }
    const was = t.priority; t.priority = p; anchors(t); t.sla = {}; (t.priorityLog = t.priorityLog || []).push({ at: now(), from: was, to: p, by: by === 'customer' ? t.requesterName : by, reason });
    hist(t, `Priority changed from ${was} to ${p}: ${reason}`, by === 'customer' ? t.requesterName : by, 'wa', true); emit('ticket.priority_changed', t, { from: was, to: p, by });
    sn(t, 'out', `Update ${t.snow}: priority ${p.slice(1)}`); if (p === 'P1') staffTell(t, 'Duty manager (SMS)', 'sms', 'On-call page', `P1 ${t.id}`, `Raised to P1: ${reason}`);
    if (by !== 'customer') tell(t, 'Priority changed', `[${t.id}] We changed the priority to ${p}`, `Reason: ${reason}`);
    M.commit(); return { ok: true };
  }
  function customerEscalate(t, reason) {
    if (now() - t.createdAt < 30 * 60000) return { ok: false, error: 'You can ask for an escalation 30 minutes after raising a request.' };
    if (t.custEsc) return { ok: false, error: 'You already asked for an escalation.' };
    if (!String(reason).trim()) return { ok: false, error: 'Tell us why.' };
    t.custEsc = { at: now(), reason }; hist(t, 'Customer asked for an escalation: ' + reason, t.requesterName, 'ba', true); emit('ticket.escalated', t, { by: 'customer', reason }); staffTell(t, 'Team lead and duty manager', 'email', 'Customer escalation', `[${t.id}] Customer escalation`, reason);
    M.commit(); return { ok: true };
  }
  function addWatcher(t, email) {
    const a = acctOf(t), w = String(email).trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(w)) return { ok: false, error: 'Enter an email address.' };
    if (!a.members.some((m) => m.email === w || m.contact === w) && !a.security.externalWatchers) return { ok: false, error: 'That address is not in this tenant. An Owner can allow outside watchers under Sign-in and security.' };
    if (t.watchers.includes(w)) return { ok: false, error: 'Already following.' };
    t.watchers.push(w); hist(t, 'Added a watcher: ' + w, S().session, '', true); M.commit(); return { ok: true };
  }
  function customerClose(t) { return confirm(t, 0, ''); }
  function merge(t, intoId, by) {
    const into = T(intoId); if (!into || into.id === t.id) return { ok: false, error: 'Choose another ticket of the same customer.' };
    t.mergedInto = into.id; t.status = 'closed'; t.closedAt = now(); into.linked.push(t.id); into.comments.push({ id: hex(6), by, role: 'agent', text: `Merged ${t.id} into this ticket.`, at: now(), internal: true });
    hist(t, `Merged into ${into.id}`, by, 'wa', true); hist(into, `${t.id} was merged into this ticket`, by, '', true); emit('ticket.merged', t, { into: into.id });
    tell(t, 'Merged', `[${t.id}] Merged with ${into.id}`, `This looks like the same problem as ${into.id}, so we are working on it there.`); sn(t, 'out', `Close ${t.snow}: duplicate of ${into.snow}`); M.commit(); return { ok: true };
  }
  /* engineer access to the tenant: needs the customer's approval, time-boxed, logged */
  function requestAccess(t, scope, reason, hours, by) {
    hours = Math.min(8, Math.max(1, Math.round(+hours || 4))); if (!String(scope).trim() || !String(reason).trim()) return { ok: false, error: 'Say what you need to look at and why.' };
    if (t.access.some((x) => x.state === 'pending' || x.state === 'approved')) return { ok: false, error: 'This ticket already has an open access request.' };
    const x = { id: uid('ac'), scope, reason, hours, by, at: now(), state: 'pending', decidedBy: '', decidedAt: 0, until: 0 }; t.access.unshift(x);
    hist(t, `${by} asked for access to the tenant: ${scope}`, by, 'wa', true); emit('ticket.access_requested', t, { by, hours });
    const a = acctOf(t); approvers(a).forEach((e) => { if (!SEEDING) S().outbox.unshift({ id: uid('m'), at: Date.now(), ch: 'email', to: e, subject: `[${t.id}] ${by} asks to look inside your tenant`, body: `${by} from MTN Cloud support asks for access for up to ${hours} hours.\n\nWhat: ${scope}\nWhy: ${reason}\n\nNothing is granted unless you approve.`, cta: { label: 'Review the request', href: 'console.html#/support/t/' + t.id }, read: false }); });
    audit(t, `${by} requested access to the tenant (${hours} h) for ${t.id}`, by); M.commit(); return { ok: true };
  }
  function decideAccess(t, id, approve) {
    const a = acctOf(t), x = t.access.find((q) => q.id === id); if (!x || x.state !== 'pending') return { ok: false, error: 'This request was already decided.' };
    if (!M.can('support.access', a)) return { ok: false, error: 'Your role cannot approve access.' };
    const who = M.nameOf(S().session); x.decidedBy = who; x.decidedAt = now(); x.state = approve ? 'approved' : 'denied'; if (approve) x.until = now() + x.hours * 3600000;
    hist(t, approve ? `${who} approved engineer access for ${x.hours} hours` : `${who} denied engineer access`, who, approve ? 'ok' : 'wa', true); emit(approve ? 'ticket.access_approved' : 'ticket.access_denied', t, { by: who });
    staffTell(t, x.by, 'email', approve ? 'Access approved' : 'Access denied', `[${t.id}] Access ${approve ? 'approved' : 'denied'}`, approve ? `Until ${M.fmtDT(x.until)}` : 'Ask the customer to run the steps.'); audit(t, `${who} ${approve ? 'approved' : 'denied'} engineer access on ${t.id}`, who);
    M.commit(); return { ok: true };
  }
  function endAccess(t, id) {
    const x = t.access.find((q) => q.id === id); if (!x || x.state !== 'approved') return { ok: false }; x.state = 'ended'; x.endedAt = now(); hist(t, 'Engineer access ended early by the customer', M.nameOf(S().session), '', true); audit(t, `Engineer access ended on ${t.id}`, M.nameOf(S().session)); M.commit(); return { ok: true };
  }

  /* ---------------- the SLA engine and the automatic steps ---------------- */
  function engine() {
    const s = sp(); let changed = false;
    s.tickets.forEach((t) => {
      if (t.status === 'closed') return;
      [['resp', 'Response'], ['res', 'Resolution']].forEach(([k, L]) => {
        const i = slaInfo(t, k); if (['met', 'late', 'paused'].includes(i.state)) return;
        const W = k + 'Warn', D = k + 'Lead', B = k + 'Breach';
        if (i.pct >= 75 && !t.sla[W]) { t.sla[W] = true; changed = true; hist(t, `${L} clock at 75%`, 'SLA engine', 'wa'); emit('sla.warning', t, { clock: k }); staffTell(t, t.assignee || 'L1 queue', 'email', 'SLA warning', `[${t.id}] ${L} at 75%`, `${t.priority}: ${t.subject}`); }
        if (i.pct >= 90 && !t.sla[D]) { t.sla[D] = true; changed = true; hist(t, `${L} clock at 90%: team lead warned`, 'SLA engine', 'wa'); emit('sla.lead_warning', t, { clock: k }); staffTell(t, 'Team lead', 'email', 'SLA at 90%', `[${t.id}] ${L} at 90%`, `${t.priority}: ${t.subject}`); }
        if (i.state === 'breach' && !t.sla[B]) {
          t.sla[B] = true; changed = true; hist(t, `${L} target missed`, 'SLA engine', 'ba', k === 'res'); emit('sla.breached', t, { clock: k, priority: t.priority });
          staffTell(t, 'Duty manager and L3', 'email', 'SLA breach', `[${t.id}] ${L} target missed`, `${t.priority}: ${t.subject}`); if (['P1', 'P2'].includes(t.priority)) staffTell(t, 'On-call (SMS)', 'sms', 'SLA breach', t.id, `${t.priority} ${t.id} ${L} target missed`);
          tell(t, 'We are late', `[${t.id}] We are running late on your request`, `We missed our ${L.toLowerCase()} target. A senior engineer has been brought in.`);
          escalate(t, `${L} target missed`);
        }
      });
      if (t.status === 'waiting' && t.pauseAt) {
        const w = now() - t.waitingSince;
        if (w >= 3 * 86400000 && !t.rem3) { t.rem3 = true; changed = true; tell(t, 'Reminder', `[${t.id}] We are still waiting for your reply`, 'We need your reply to carry on with your request.'); hist(t, 'Reminder sent (day 3)', 'System', '', true); }
        if (w >= 7 * 86400000 && !t.rem7) { t.rem7 = true; changed = true; tell(t, 'Reminder', `[${t.id}] Last reminder`, 'If we do not hear from you, we will mark this as solved in three days. You can reopen it any time in the next 14 days.'); hist(t, 'Reminder sent (day 7)', 'System', '', true); }
        if (w >= 10 * 86400000) { changed = true; resolve(t, 'We did not hear back, so we marked this as solved. Reply or reopen it if you still need help.', 'No response', 'System'); }
      }
      if (t.status === 'resolved' && t.resolvedAt && now() - t.resolvedAt >= 5 * 86400000) { changed = true; t.closedAt = now(); setStatus(t, 'closed'); hist(t, 'Closed automatically after 5 days without a reply', 'System', '', true); emit('ticket.closed', t, { by: 'auto' }); tell(t, 'Closed', `[${t.id}] Your request is closed`, 'How did we do? Open the request to rate it.'); }
      t.access.forEach((x) => { if (x.state === 'approved' && x.until && now() >= x.until) { x.state = 'expired'; changed = true; hist(t, 'Engineer access expired', 'System', '', true); emit('ticket.access_expired', t, {}); } if (x.state === 'pending' && now() - x.at >= 12 * 3600000) { x.state = 'expired'; changed = true; hist(t, 'Engineer access request expired unanswered', 'System', '', true); } });
    });
    if (incidentEngine()) changed = true;
    if (changed) M.commit();
    return changed;
  }

  // Canned replies an agent can drop into the reply box.
  const CANNED = [
    { k: 'Ask for logs', t: 'Could you send the relevant logs and the time the problem started? It helps us find the cause faster.' },
    { k: 'Working on it', t: 'We are still investigating and will update you again within the hour.' },
    { k: 'Workaround', t: 'While we work on the fix, a workaround is to restart the affected service and retry. Tell us if that does not help.' },
    { k: 'Confirm the fix', t: 'We made a change that should fix this. Please check on your side and tell us if you still see the problem.' },
  ];
  // Which boxes of the system flow light up for each event.
  const FLOW_NODES = { 'ticket.created': [1, 2, 3], 'ticket.triaged': [4], 'ticket.routed': [5, 8], 'ticket.assigned': [6, 8], 'ticket.waiting_on_customer': [6, 8], 'ticket.customer_replied': [1, 6], 'ticket.priority_changed': [4, 8], 'sla.warning': [7], 'sla.lead_warning': [7], 'sla.breached': [7, 8], 'ticket.escalated': [7, 6, 8], 'ticket.access_requested': [6, 9], 'ticket.access_approved': [9, 6], 'ticket.resolved': [6, 8, 1], 'ticket.reopened': [1, 6], 'ticket.closed': [1, 3] };
  function reassign(t, who, by) {
    const st = STAFF.find((x) => x.n === who && x.g); if (!st) return { ok: false, error: 'Choose an L2 or L3 engineer.' };
    t.group = st.g; t.level = st.r; t.assignee = who; if (['routed', 'triaged'].includes(t.status)) setStatus(t, 'in_progress');
    hist(t, `Reassigned to ${who} by ${by}`, by, 'wa', true); emit('ticket.assigned', t, { assignee: who, by }); sn(t, 'out', `Update ${t.snow}: reassigned to ${who}`);
    tell(t, 'Assigned', `[${t.id}] ${who} is now working on your request`, `${who} from ${GROUPS[t.group].t} has taken over your request.`); M.commit(); return { ok: true };
  }
  // Demo clock: at 60x or 600x each real second moves the simulated clock forward by that many seconds.
  function tick() { const s = sp(); if (!s.paused && s.speed > 1) { s.skew += (s.speed - 1) * 1000; M.save(); } return engine(); }

  /* ---------------- major incidents ----------------
     One incident, many tickets. Customers on a linked ticket get each update without replying. */
  const incOf = (id) => sp().incidents.find((x) => x.id === id);
  function declareIncident(title, by, roles, ticketIds) {
    const s = sp(); title = String(title || '').trim(); if (title.length < 4) return { ok: false, error: 'Give the incident a short title.' };
    s.seq.inc2++; const x = { id: 'INC-MAJ-' + s.seq.inc2, title, status: 'open', declaredBy: by, commander: roles.commander || by, comms: roles.comms || '', scribe: roles.scribe || '', startedAt: now(), cadence: 30, nextAt: now() + 30 * 60000, updates: [], linked: [], restoredAt: 0, review: null, overdue: false };
    s.incidents.unshift(x); x.updates.unshift({ at: now(), by, text: 'Major incident declared: ' + title, next: x.nextAt }); emit('incident.declared', null, { id: x.id, by }); staffTell(null, 'All support and duty managers', 'email', 'Major incident', `[${x.id}] ${title}`, `Declared by ${by}. Commander ${x.commander}.`);
    (ticketIds || []).forEach((id) => linkTicket(x.id, id, by, true)); M.commit(); return { ok: true, inc: x };
  }
  function linkTicket(id, tid, by, quiet) {
    const x = incOf(id), t = T(tid); if (!x || !t) return { ok: false, error: 'Choose a ticket.' }; if (t.incident) return { ok: false, error: `${t.id} is already linked to ${t.incident}.` };
    t.incident = x.id; x.linked.push(t.id); hist(t, `Linked to the major incident ${x.id}, ${x.title}`, by, 'wa', true); emit('incident.linked', t, { incident: x.id });
    const last = x.updates[0]; if (last && !quiet) tell(t, 'Incident', `[${t.id}] Your request is part of a larger problem`, `We found the same problem is affecting other customers: ${x.title}. We are working on it as one incident and you will get each update here.`);
    if (!quiet) M.commit(); return { ok: true };
  }
  function postUpdate(id, text, by, cadence) {
    const x = incOf(id); if (!x || x.status !== 'open') return { ok: false, error: 'This incident is not open.' }; if (!String(text).trim()) return { ok: false, error: 'Say what the current impact is and what we are doing.' };
    if (cadence) x.cadence = Math.max(5, Math.min(240, Math.round(+cadence))); x.nextAt = now() + x.cadence * 60000; x.overdue = false; x.updates.unshift({ at: now(), by, text: String(text).trim(), next: x.nextAt }); emit('incident.update_posted', null, { id: x.id, by });
    x.linked.forEach((tid) => { const t = T(tid); if (!t || t.status === 'closed') return; t.comments.push({ id: hex(6), by: 'MTN Cloud incident team', role: 'agent', text: `Incident update: ${String(text).trim()} Next update by ${M.fmtDT(x.nextAt)}.`, at: now(), internal: false }); t.updatedAt = now(); hist(t, 'Incident update posted', by, '', true); tell(t, 'Incident update', `[${t.id}] Update on the incident`, String(text).trim() + ` Next update by ${M.fmtDT(x.nextAt)}.`); });
    M.commit(); return { ok: true };
  }
  function restoreIncident(id, summary, by) {
    const x = incOf(id); if (!x || x.status !== 'open') return { ok: false, error: 'This incident is not open.' }; if (!String(summary).trim()) return { ok: false, error: 'Say how service was restored.' };
    x.status = 'restored'; x.restoredAt = now(); x.updates.unshift({ at: now(), by, text: 'Service restored: ' + String(summary).trim(), next: 0 }); emit('incident.resolved', null, { id: x.id, by });
    x.linked.forEach((tid) => { const t = T(tid); if (!t || ['resolved', 'closed'].includes(t.status)) return; resolve(t, `The incident ${x.title} is over. ${String(summary).trim()}`, 'Incident restored', by); }); M.commit(); return { ok: true };
  }
  function closeReview(id, notes, problem, by) {
    const x = incOf(id); if (!x || x.status !== 'restored') return { ok: false, error: 'Restore service first.' }; if (!String(notes).trim()) return { ok: false, error: 'Write what the timeline showed and what slowed us.' };
    x.review = { at: now(), by, notes: String(notes).trim(), problem: String(problem || '').trim() || 'PRB-' + (4100 + sp().seq.inc2), due: x.restoredAt + 5 * 86400000 }; x.status = 'reviewed'; emit('incident.reviewed', null, { id: x.id }); M.commit(); return { ok: true };
  }
  function incidentEngine() {
    let ch = false; sp().incidents.forEach((x) => { if (x.status === 'open' && now() > x.nextAt && !x.overdue) { x.overdue = true; ch = true; staffTell(null, x.comms || x.commander, 'email', 'Update overdue', `[${x.id}] The next update is overdue`, `The agreed cadence is every ${x.cadence} minutes.`); emit('incident.update_overdue', null, { id: x.id }); } }); return ch;
  }

  /* ---------------- virtual agent ---------------- */
  const chatOf = (email) => { const c = sp().chats; return c[email] || (c[email] = { open: false, mode: 'bot', msgs: [], tid: null, step: null, draft: {} }); };
  const bot = (c, text, quick = [], src = '') => c.msgs.push({ from: 'bot', text, quick, src, at: now() });
  function chatInit(a) { const c = chatOf(S().session); if (!c.msgs.length) bot(c, `Hi ${first(M.nameOf(S().session))}, I am the MTN Cloud virtual agent. I can answer from the docs, raise a request, or connect you to a person.`, ['Why was my deployment blocked?', 'A question about my invoice', 'Raise a request', 'Talk to a person']); return c; }
  function chatSay(a, text) {
    const email = S().session, c = chatOf(email); c.msgs.push({ from: 'me', text, at: now() });
    if (c.mode === 'agent') { const t = T(c.tid); if (t) reply(t, M.nameOf(email), 'customer', text, false, true); M.save(); M.commit(); return; }
    if (c.step === 'kind') { c.draft.kind = Object.entries(KINDS).find(([, K]) => K.t === text) ? Object.entries(KINDS).find(([, K]) => K.t === text)[0] : /bill|contract|account|budget/i.test(text) ? 'business' : /onboard/i.test(text) ? 'onboarding' : 'technical'; c.step = 'priority'; bot(c, 'How urgent is it?', allowedPriorities(a).map((p) => PRI[p].t)); }
    else if (c.step === 'priority') { c.draft.priority = (text.match(/P[1-4]/) || ['P3'])[0]; c.step = 'desc'; bot(c, 'Describe the problem in a sentence or two. What is affected, and since when?'); }
    else if (c.step === 'desc') {
      const d = c.draft, r = create(a, { kind: d.kind, category: KINDS[d.kind].cats[0], priority: d.priority, subject: text.slice(0, 80), desc: text, channel: 'chat' });
      c.step = null; c.draft = {};
      if (!r.ok) bot(c, r.error, ['Raise a request', 'Talk to a person']); else { c.lastT = r.t.id; bot(c, `Done. I raised ${r.t.id} (${PRI[r.t.priority].t}). An agent will triage it and every update comes by email and in Messages.`, ['Open my request', 'Talk to a person', 'Ask something else']); }
    } else if (/^talk to a person|agent|human|person/i.test(text)) {
      const sup = sp();
      const r = create(a, { kind: 'technical', category: KINDS.technical.cats[0], priority: 'P3', subject: ('Live chat: ' + (c.msgs.filter((m) => m.from === 'me').slice(-2, -1)[0] || { text: 'asked for a person' }).text).slice(0, 80), desc: c.msgs.filter((m) => m.from === 'me').map((m) => m.text).join(' / '), channel: 'chat', live: true });
      if (r.ok) { c.tid = r.t.id; if (sup.agentOnline) { c.mode = 'agent'; bot(c, `Connecting you to an agent. I created ${r.t.id} so nothing is lost. Grace from the helpdesk will join here.`); } else bot(c, `Our agents are offline right now. I created ${r.t.id} and we will reply by email. Chat is staffed on working days.`, ['Open my request']); c.lastT = r.t.id; }
      else bot(c, r.error, ['Raise a request']);
    } else if (/^raise a request/i.test(text)) { c.step = 'kind'; bot(c, 'Sure. What kind of request is it?', allowedKinds(a).map((k) => KINDS[k].t)); }
    else if (/^open my request/i.test(text) && c.lastT) { location.hash = '#/support/t/' + c.lastT; }
    else { const hit = FAQ.find((f) => f.k.test(text)); if (hit) bot(c, hit.a, ['That solved it', 'Raise a request', 'Talk to a person'], 'MTN Cloud docs: ' + hit.src); else if (/solved|thanks|thank you/i.test(text)) bot(c, 'Glad that helped. Anything else?', ['Raise a request', 'Ask something else']); else if (/something else/i.test(text)) bot(c, 'Go ahead.', FAQ.slice(0, 3).map((f) => f.q)); else bot(c, 'I could not find that in the docs. I can raise a request or connect you to a person.', ['Raise a request', 'Talk to a person']); }
    M.save(); M.commit();
  }
  const suggest = (text) => (String(text).trim().length < 4 ? [] : FAQ.filter((f) => f.k.test(text)).slice(0, 2));

  /* ---------------- seed ---------------- */
  function seed() {
    const s = S(); s.support = { v: 1, skew: 0, speed: 1, paused: false, seq: { t: 4200, inc: 48200, ev: 0 }, tickets: [], events: [], snow: [], staffLog: [], chats: {}, prefs: {}, agentOnline: true, me: 'Grace Akpan' };
    const by = (email) => accts().find((x) => x.ownerEmail === email);
    const o = by('bisi.coker@ogunagro.ng'), d = by('kunle.ajayi@deltashield.ng'), tb = by('tobi.adeyemi@gmail.com');
    const P = (a, e) => { const m = a.members.find((x) => x.contact === e || x.email === e); return m ? m.email : e; }; // a sample requester is the person's sign-in id in that tenant
    if (!o || !d || !tb) return;
    SEEDING = true; const base = Date.now(), at = (min) => { s.support.skew = -min * 60000 - (Date.now() - base); };
    const raise = (a, email, d2, ago) => { at(ago); const t = make(a, email, d2); return t; };
    // Ogun: an old closed billing question
    let t = raise(o, P(o, 'bisi.coker@ogunagro.ng'), { kind: 'business', category: 'Billing and invoicing', priority: 'P4', subject: 'Which card is charged at the end of the month?', desc: 'We added a second card. Which one is charged for the invoice?' }, 9 * 1440);
    at(9 * 1440 - 50); triage(t, { kind: 'business', category: 'Billing and invoicing', priority: 'P4' }, 'Grace Akpan'); at(9 * 1440 - 70); route(t); at(9 * 1440 - 200); assign(t, 'Ifeoma Nnaji'); at(9 * 1440 - 300); resolve(t, 'The card on file is charged. Saving a new card replaces the old one, and the wallet is used first.', 'Advice given', 'Ifeoma Nnaji'); at(8 * 1440); confirm(t, 5, 'Clear answer');
    // Ogun: solution offered, waiting to be confirmed
    t = raise(o, P(o, 'funmi.adeyemi@ogunagro.ng'), { kind: 'business', category: 'Billing and invoicing', priority: 'P3', subject: 'September invoice shows storage twice', desc: 'Two lines bill the same 2 TB of object storage.' }, 1500);
    at(1440); triage(t, { kind: 'business', category: 'Billing and invoicing', priority: 'P3' }, 'Grace Akpan'); at(1430); route(t); at(1300); assign(t, 'Segun Adeola'); at(300); resolve(t, 'The duplicate line was removed and a credit note was issued.', 'Billing correction', 'Segun Adeola');
    // Ogun: waiting on the customer
    t = raise(o, P(o, 'chidi.eze@ogunagro.ng'), { kind: 'technical', category: 'Compute and VMs', priority: 'P3', subject: 'Instance web-2 will not accept SSH connections', desc: 'SSH times out since this morning. The instance shows as running.' }, 200);
    at(185); triage(t, { kind: 'technical', category: 'Compute and VMs', priority: 'P3' }, 'Grace Akpan'); at(180); route(t); at(150); assign(t, 'Babatunde Ola'); at(110); ask(t, 'Babatunde Ola', 'Which source address are you connecting from, and has the security group changed today?');
    // Delta: P1 database, at L3, access request pending
    t = raise(d, P(d, 'kunle.ajayi@deltashield.ng'), { kind: 'technical', category: 'Database', priority: 'P1', subject: 'Primary database volume latency above 200 ms', desc: 'The policy administration system is timing out. Storage latency jumped at 09:10.', watchers: ['tunde.bakare@deltashield.ng'] }, 190);
    at(186); triage(t, { kind: 'technical', category: 'Database', priority: 'P1' }, 'Grace Akpan'); at(184); route(t); at(182); assign(t, 'Uche Eze'); at(178); reply(t, 'Uche Eze', 'agent', 'We see the volume on a degraded storage node. We are moving it. Updates every 30 minutes.', false); at(20); requestAccess(t, 'Read the hypervisor and storage logs for the database volume', 'To confirm the node fault before the move', 4, 'Uche Eze');
    // Delta: security incident, breached
    t = raise(d, P(d, 'tunde.bakare@deltashield.ng'), { kind: 'technical', category: 'Security incident', priority: 'P2', subject: 'Unusual outbound traffic from the web tier', desc: 'Flow logs show sustained outbound traffic to an unknown range from two web VMs.' }, 560);
    at(548); triage(t, { kind: 'technical', category: 'Security incident', priority: 'P2' }, 'Grace Akpan'); at(540); route(t); at(530); assign(t, 'Uche Eze');
    // Tobi: new, individual
    raise(tb, P(tb, 'tobi.adeyemi@gmail.com'), { kind: 'technical', category: 'Compute and VMs', priority: 'P3', subject: 'Cannot resize my test instance', desc: 'The resize button is greyed out for my small instance.' }, 35);
    // One open major incident, with the P1 ticket linked to it.
    const p1 = s.support.tickets.find((t) => t.priority === 'P1'); s.support.seq.inc2 = 101;
    if (p1) { const st = Date.now() - 150 * 60000; const x = { id: 'INC-MAJ-101', title: 'Degraded storage node in Lagos', status: 'open', declaredBy: 'Emeka Obi', commander: 'Emeka Obi', comms: 'Funke Adebayo', scribe: 'Uche Eze', startedAt: st, cadence: 30, nextAt: Date.now() + 12 * 60000, updates: [{ at: Date.now() - 18 * 60000, by: 'Funke Adebayo', text: 'Impact: slow storage for some customers in Lagos. We are moving volumes off the node.', next: Date.now() + 12 * 60000 }, { at: st, by: 'Emeka Obi', text: 'Major incident declared: Degraded storage node in Lagos', next: st + 30 * 60000 }], linked: [p1.id], restoredAt: 0, review: null, overdue: false }; s.support.incidents.push(x); p1.incident = x.id; p1.history.unshift({ at: st, text: 'Linked to the major incident INC-MAJ-101, Degraded storage node in Lagos', who: 'Emeka Obi', kind: 'wa', pub: true }); }
    // Messages the customers already received, so the Notifications tab is not empty.
    s.support.tickets.forEach((t) => {
      const msg = (subject, body, at) => s.outbox.push({ id: uid('m'), at, ch: 'email', to: t.requester, subject, body, cta: { label: 'Open the request', href: 'console.html#/support/t/' + t.id }, read: true });
      msg(`[${t.id}] We have your request`, `${t.subject}. We aim to reply by ${M.fmtDT(respDue(t))}.`, t.createdAt + 1000);
      if (t.assignee) msg(`[${t.id}] ${t.assignee} is working on your request`, `${t.assignee} has picked up your request.`, t.createdAt + 20 * 60000);
      if (t.status === 'waiting') msg(`[${t.id}] An update on your request`, t.comments.filter((c) => !c.internal).slice(-1)[0].text, t.waitingSince);
      if (t.resolution) msg(`[${t.id}] A solution for your request`, t.resolution.note, t.resolution.at);
    });
    s.support.skew = 0; SEEDING = false; engine();
  }

  /* On staff pages, every desk action checks the staff right inside the engine, not only in the screen. Customer pages
     have no staff layer: their actions are checked against the customer's role in the tenant (see create, reply, access). */
  const STAFF_NEED = { saveRule: 'support.admin', moveRule: 'support.admin', toggleRule: 'support.admin', deleteRule: 'support.admin', saveMod: 'support.admin', deleteMod: 'support.admin', saveSla: 'support.admin', saveCalendar: 'support.admin', addHoliday: 'support.admin', removeHoliday: 'support.admin', restoreVersion: 'support.admin', reassign: 'support.lead', triage: 'support.l1', route: 'support.l1', merge: 'support.l1', changePriority: ['support.l1', 'support.work'], reply: ['support.l1', 'support.work'], assign: 'support.work', ask: 'support.work', pendingEng: 'support.work', escalate: 'support.work', resolve: 'support.work', requestAccess: 'support.work', declareIncident: 'support.duty', linkTicket: ['support.duty', 'support.lead'], postUpdate: 'support.duty', restoreIncident: 'support.duty', closeReview: 'support.duty', snowRetry: ['support.admin', 'support.duty'], snowOutage: 'support.admin' };
  const staffGate = (name, fn) => function () { const St = window.Staff; if (St && St.me && St.me()) { const need = [].concat(STAFF_NEED[name]); if (!need.some((p) => St.can(p))) return { ok: false, error: 'Your role in the desk cannot do this.' }; } return fn.apply(this, arguments); };
  window.Sup = { incOf, declareIncident, linkTicket, postUpdate, restoreIncident, closeReview, snowRetry, snowOutage, KINDS, PRI, GROUPS, STAFF, FIELDS, ST, GUARD, cfg: CFG, evalRules, condText, condMatch, ctxOf, policyFor, planKeyOf, calById, inHours, testClock, dayStart, dayKey, FAQ, now, sp, ensure: sp, T, open, planOf, tierOf, acctOf, custStatus, slaInfo, dur, respDue, resDue, setStatus, mine, allowedKinds, allowedPriorities, approvers, suggest, engine, tick, CANNED, FLOW_NODES, chatOf, chatInit, chatSay, prefs,
    A: { saveRule, moveRule, toggleRule, deleteRule, saveMod, deleteMod, saveSla, saveCalendar, addHoliday, removeHoliday, restoreVersion, reassign, create, reply, triage, route, assign, ask, pendingEng, escalate, resolve, confirm, reopen, changePriority, customerEscalate, addWatcher, customerClose, merge, requestAccess, decideAccess, endAccess } };
  Object.keys(STAFF_NEED).forEach((k) => { if (window.Sup.A[k]) window.Sup.A[k] = staffGate(k, window.Sup.A[k]); else if (window.Sup[k]) window.Sup[k] = staffGate(k, window.Sup[k]); });
})();
