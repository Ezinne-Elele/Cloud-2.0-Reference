/* Guided onboarding for business customers: a managed engagement from "we would like help" to "we are live and supported".
   One engagement belongs to one verified business account. The customer works in Console 2 (#/onboarding) and MTN staff work in the Onboarding app.
   Both sides read and write the same record, a.onb, through the actions below. Phases follow what the large providers do:
   assess, mobilise, migrate and modernise (AWS MAP), strategy, plan, ready and adopt (Microsoft CAF), discover, assess, plan, migrate and optimise (Google RaMP),
   with a success plan, a kick-off recap, a landing zone, a quality gate before handover and a feedback loop (customer-success practice). */
(function () {
  'use strict';
  const M = window.MTN, { esc, ic, naira, fmtDT, fmtDate, fmtRel, uid } = M;
  const D = 86400000, HOUR = 3600000;
  const NOTICE_V = 'PN-2026.2', TERMS_V = 'GST-1.4';

  const ST = ['registered', 'consented', 'submitted', 'qualified', 'in_design', 'approved', 'delivering', 'handed_over', 'operating'];
  const ST_L = { registered: 'Started', consented: 'Consented', submitted: 'Submitted', qualified: 'Qualified', in_design: 'In design', approved: 'Approved', delivering: 'Delivering', handed_over: 'Handed over', operating: 'Operating', withdrawn: 'Withdrawn' };
  const ST_P = { registered: 'p-in', consented: 'p-in', submitted: 'p-wa', qualified: 'p-wa', in_design: 'p-wa', approved: 'p-y', delivering: 'p-y', handed_over: 'p-ok', operating: 'p-ok', withdrawn: 'p-er' };
  const si = (s) => ST.indexOf(s);
  const PHASES = [
    { n: 1, t: 'Start', c: 'Agree how we will work together', a: 'Check eligibility and assign a manager' },
    { n: 2, t: 'Discover', c: 'Tell us about your workloads and goals', a: 'Review and qualify' },
    { n: 3, t: 'Assess and design', c: 'Join guided sessions and agree the plan', a: 'Assess, validate and design' },
    { n: 4, t: 'Agree', c: 'Choose an option and sign the order form', a: 'Price, approve and issue the order form' },
    { n: 5, t: 'Deliver', c: 'Follow the build and approve milestones', a: 'Mobilise, build and migrate' },
    { n: 6, t: 'Hand over', c: 'Receive the documents and sign off', a: 'Quality gate and release' },
    { n: 7, t: 'Operate', c: 'Run it, get support, improve', a: 'Reviews and changes' },
  ];
  const TRACKS = [
    { k: 'architecture', t: 'Architecture', d: 'Target architecture and landing zone design', s: 'Architecture workshop' },
    { k: 'migration', t: 'Migration', d: 'Move existing workloads in planned waves', s: 'Migration assessment' },
    { k: 'optimisation', t: 'Optimisation', d: 'Right-size cost, performance and resilience', s: 'Optimisation review' },
    { k: 'integration', t: 'Integration', d: 'Connect identity, networks and on-premises systems', s: 'Integration discussion' },
    { k: 'managed', t: 'Managed service', d: 'MTN Cloud operates it for you after go-live', s: 'Managed-service discussion' },
  ];
  const MANAGERS = ['Chiamaka Eze'], ARCHITECTS = ['Kelechi Nwosu'], ENGINEERS = ['Halima Sani'];
  const VALIDATION = [['capacity', 'Capacity', 'Compute and storage headroom confirmed in the Lagos and Abuja data centres'], ['security', 'Security', 'Network segmentation, encryption and identity model reviewed'], ['compliance', 'Compliance', 'NDPA 2023 and sector requirements mapped to controls']];
  const DESIGN = [['fitgap', 'Fit-gap analysis'], ['sizing', 'Sizing and capacity model'], ['waves', 'Migration wave plan'], ['arch', 'Target architecture drafted']];
  const MOBILISE = [['network', 'Network', 'Private network, subnets, firewall policy and VPN'], ['identity', 'Identity', 'Company sign-in connected, roles and second step enforced'], ['quotas', 'Spend limit and quotas', 'The tenant spend limit is set from the sizing model'], ['guardrails', 'Guardrails', 'Tagging, budget alerts and security baselines']];
  const HANDOVER_DOCS = [['asbuilt', 'As-built architecture and diagrams', 'PDF', 2.4], ['network', 'Network, IP plan and security configuration', 'XLSX', 0.6], ['access', 'Access and role matrix, with credential handover', 'XLSX', 0.3], ['runbooks', 'Runbooks and operating procedures', 'PDF', 1.8], ['uat', 'Test and UAT evidence, cutover log', 'PDF', 3.1], ['migration', 'Migration report and open items', 'PDF', 1.1], ['cost', 'Cost baseline and optimisation advice', 'PDF', 0.7], ['backup', 'Backup, recovery and support contacts', 'PDF', 0.4]];
  const MANAGED_DOCS = [['transition', 'Service transition plan', 'PDF', 0.9], ['cmdb', 'ServiceNow CMDB registration record', 'PDF', 0.2], ['monitoring', 'Monitoring and alerting onboarding', 'PDF', 0.5], ['sla', 'SLAs, RACI and escalation matrix', 'PDF', 0.6], ['handbook', 'Service handbook and runbooks', 'PDF', 2.2], ['review', 'Monthly service and optimisation review schedule', 'PDF', 0.2]];
  const QA = [['asbuilt', 'Documents reviewed against the as-built environment'], ['creds', 'Credentials rotated and handed over through the vault'], ['access', 'Access matrix validated with the customer'], ['cost', 'Cost baseline reconciled with billing']];
  const STYPE = { kickoff: ['Kick-off call', 30, 'Introductions, scope and how we will work together'], validation: ['Technical validation walkthrough', 60, 'Test results, sizing and landing-zone checks'], proposal: ['Proposal walkthrough', 45, 'The options and pricing before you sign'], mobilise: ['Mobilisation kick-off', 60, 'Plan the build, access and change windows'], cutover: ['Migration cutover window', 240, 'Out-of-hours change window with two engineers on the bridge'], handover: ['Handover walkthrough', 60, 'The documentation pack and runbooks'], review: ['Service review', 45, 'Usage, cost, incidents and ideas'], adhoc: ['Quick question call', 30, 'Half an hour with your architect'] };
  TRACKS.forEach((t) => { STYPE['ws_' + t.k] = [t.s, 90, 'Guided session: requirements, constraints and design options']; });
  const BUDGETS = [1000000, 2000000, 5000000, 10000000, 20000000, 50000000, 100000000];

  /* ---------- state ---------- */
  const eng = (a) => a && a.onb;
  const SEED = { on: false };
  const who = () => { const u = M.who(); return u ? (u.name || u.email) : 'Customer'; };
  const staffName = () => { try { return window.Staff && window.Staff.me() ? window.Staff.me().name : 'MTN Cloud'; } catch (e) { return 'MTN Cloud'; } };
  const log = (e, text, by, kind) => { e.timeline.unshift({ at: Date.now(), text, who: by || 'MTN Cloud', kind: kind || '' }); };
  const say = (a, subject, body) => { if (!SEED.on) M.send(a, { subject, body, ref: a.onb ? a.onb.id : '' }); };
  const txt = (a, body) => { if (SEED.on) return; const e = eng(a), to = (e && e.contact.phone) || (a.phone && a.phone.number) || '+2348000000000'; M.state().outbox.unshift({ id: uid('m'), at: Date.now(), ch: 'sms', to, acct: a.id, cat: 'account', ref: e ? e.id : '', subject: 'MTN Cloud', body, cta: null, read: false }); };
  const note = (a, text, by) => M.audit(by, text, a, Date.now(), { app: 'onboarding', action: 'engagement', target: a.onb ? a.onb.id : '', system: SEED.on });
  // Staff on this page, from the staff session. The right is checked inside each staff function.
  const sCan = (p) => !!(window.Staff && window.Staff.can && window.Staff.can(p));
  const sMe = () => (window.Staff && window.Staff.me && window.Staff.me()) || null;
  const done = (a) => { if (!SEED.on) M.commit(); };
  const setStatus = (e, s) => { e.status = s; e.statusAt = Date.now(); };
  const fail = (error) => ({ ok: false, error });
  const num = (v) => Math.max(0, +v || 0);

  /* ---------- pricing: read from the pricing calculator's rate card ---------- */
  // The pricing calculator saves its rate card in the browser. If it has never been opened, the same default rates are used.
  const CAL_KEY = 'mtn-cloud-calculator/v2';
  const FALLBACK = { hours: 720, vcpuRate: 79.35, ramRate: 5.16, diskRate: 0.38, objectMonthly: 50, disc12: 0.15, flavour: 'High-Tier-1', plans: { G2S4: [2, 4], G2S8: [2, 8], G4S8: [4, 8] } };
  // The network and security bundle is made of calculator products, each on a plan, with a volume.
  const NETSEC = [['Site-to-Site VPN', 'G2S4', 50, 'VPN to the customer network'], ['FortiWeb (BYOL)', 'G2S8', 70, 'Web application firewall'], ['Wazuh SIEM', 'G4S8', 160, 'Security monitoring']];
  function rateCard() {
    let c = null; try { const raw = JSON.parse(localStorage.getItem(CAL_KEY) || 'null'); c = raw && raw.catalog; } catch (e) { c = null; }
    if (!c || !c.flavours || !c.flavours[0] || !c.inputs) return Object.assign({ source: 'default', at: 0 }, FALLBACK, { items: {} });
    const f = c.flavours[0], mo = (c.objectRates || []).find((r) => r.name === 'Monthly') || { rate: FALLBACK.objectMonthly }, one = (c.commitments || []).find((x) => x.months === 12), plans = {};
    (c.plans || []).forEach((x) => { plans[x.id] = [x.vcpu, x.ram]; }); const items = {};
    [...(c.network || []), ...(c.security || []), ...(c.fortinet || [])].forEach((x) => { items[x.name] = x; });
    return { source: 'calculator', at: Date.now(), hours: +c.inputs.hoursPerMonth || FALLBACK.hours, vcpuRate: +f.vcpuRate, ramRate: +f.ramRate, diskRate: +f.storageRate, objectMonthly: +mo.rate, disc12: one ? +one.discount : FALLBACK.disc12, flavour: f.name, plans: Object.assign({}, FALLBACK.plans, plans), items };
  }
  const PRICE_DEF = { managedBase: 450000, managedPct: 0.22, landing: 350000, wave: 250000, vat: 0.075 };
  const priceSettings = () => { const st = M.state(); return Object.assign({}, PRICE_DEF, st.onbPrice || {}, { vat: M.VAT }); };
  const rn = (v) => '₦' + (+v).toLocaleString('en-NG', { maximumFractionDigits: 2 });
  function priceOptions(e) {
    const a = Object.assign({}, e.sub.a, e.sizing || {}), rc = rateCard(), ps = priceSettings(), H = rc.hours;
    const vcpu = num(a.vcpu) || 32, ram = num(a.ram) || 128, tb = num(a.storage) || 4, vms = num(a.vms) || 12, gb = Math.round(tb * 1024);
    const compute = vcpu * rc.vcpuRate * H, memory = ram * rc.ramRate * H, disk = gb * rc.diskRate * H, backup = gb * rc.objectMonthly;
    const sec = NETSEC.map(([n, plan, vol, what]) => { const pl = rc.plans[plan] || [2, 4], sur = rc.items[n] ? +rc.items[n].surcharge || 0 : 0; return [n + ' (' + what.toLowerCase() + ')', `${plan}: ${pl[0]} vCPU, ${pl[1]} GB RAM, ${vol} GB disk`, (pl[0] * rc.vcpuRate + pl[1] * rc.ramRate + vol * rc.diskRate) * H + sur]; });
    const lines = [['Compute', `${vcpu} vCPU at ${rn(rc.vcpuRate)} an hour, ${H} hours`, compute], ['Memory', `${ram} GB at ${rn(rc.ramRate)} per GB an hour, ${H} hours`, memory], ['Block storage', `${gb.toLocaleString('en-NG')} GB at ${rn(rc.diskRate)} per GB an hour, ${H} hours`, disk], ['Backup', `${gb.toLocaleString('en-NG')} GB in object storage at ${rn(rc.objectMonthly)} per GB a month`, backup], ...sec];
    const infra = lines.reduce((n, l) => n + l[2], 0), waves = (a.tracks || []).includes('migration') ? Math.max(1, Math.ceil(vms / 15)) : 0, oneOff = waves * ps.wave + ps.landing, managed = ps.managedBase + infra * ps.managedPct, snap = { source: rc.source, flavour: rc.flavour, hours: H, vcpuRate: rc.vcpuRate, ramRate: rc.ramRate, diskRate: rc.diskRate, objectMonthly: rc.objectMonthly, disc12: rc.disc12, vat: ps.vat, managedBase: ps.managedBase, managedPct: ps.managedPct, at: Date.now() };
    const mline = ['Managed service', `${rn(ps.managedBase)} plus ${Math.round(ps.managedPct * 100)}% of the infrastructure, with 24 hours a day operations and monthly reviews`, managed], d = rc.disc12;
    return [
      { k: 'self', t: 'Self-managed', sub: 'Pay as you go. Your team runs the environment, and MTN Cloud support helps through tickets.', monthly: infra, managed: false, lines },
      { k: 'managed', t: 'Managed service', sub: 'MTN Cloud runs, monitors and patches it under a service level agreement, with monthly reviews.', monthly: infra + managed, managed: true, rec: true, lines: [...lines, mline] },
      { k: 'reserved', t: 'Managed with a 12-month commitment', sub: `Managed service with a ${Math.round(d * 100)}% discount on infrastructure for a 12-month term.`, monthly: infra * (1 - d) + managed, managed: true, lines: [...lines.map(([x, y, z]) => [x, y, z * (1 - d)]), mline] },
    ].map((o) => ({ ...o, oneOff, vat: o.monthly * ps.vat, total: o.monthly * (1 + ps.vat), waves, rc: snap }));
  }
  const budgetFor = (monthly) => BUDGETS.find((b) => b >= monthly * 1.25) || BUDGETS[BUDGETS.length - 1];

  /* ---------- gates: what must be true before the next step ---------- */
  const doneTasks = (e, grp, list) => list.every(([k]) => e[grp][k]);
  function gates(e) {
    const kick = e.sessions.some((s) => s.type === 'kickoff' && s.status === 'held');
    return {
      issue: [
        ['Kick-off call held', kick], ['Design tasks complete', doneTasks(e, 'design', DESIGN)], ['Solution summary written', !!(e.summary && e.summary.by)], ['Technical validation complete', doneTasks(e, 'validation', VALIDATION)],
        ['Success plan agreed with the customer', !!(e.plan && e.plan.agreed)], ['Pricing checked', e.proposal.pricingOk], ['Design authority sign-off', e.proposal.daSigned],
      ],
      delivery: MOBILISE.map(([k, t]) => [t + ' ready', !!e.mobilise[k]]),
      release: [['Handover pack assembled', e.handover.pack.length > 0], ...QA.map(([k, t]) => [t, !!e.handover.qa[k]]), ['All milestones complete', e.milestones.length > 0 && e.milestones.every((m) => m.status === 'done')]],
    };
  }
  const ready = (list) => list.every((x) => x[1]);
  const phaseDone = (e, n) => ({ 1: () => !!e.consent, 2: () => si(e.status) >= si('qualified'), 3: () => si(e.status) >= si('approved') || (e.proposal && e.proposal.issued), 4: () => si(e.status) >= si('approved'), 5: () => si(e.status) >= si('handed_over'), 6: () => si(e.status) >= si('operating'), 7: () => false }[n]());
  const curPhase = (e) => { for (let n = 1; n <= 6; n++) if (!phaseDone(e, n)) return n; return 7; };

  /* ---------- actions ---------- */
  const A = {
    eligible(a) { if (!a) return fail('No account.'); if (a.type !== 'business') return fail('Guided onboarding is for businesses.'); if (a.status !== 'active' || !a.tenant) return fail('Guided onboarding opens once your business is verified and your cloud console is open.'); if (a.suspension) return fail('This account is suspended.'); return { ok: true }; },
    start(a, c) {
      const ok = A.eligible(a); if (!ok.ok) return ok; if (a.onb) return fail('You already have a guided onboarding.');
      const s = M.state(); s.onbSeq = (s.onbSeq || 0) + 1;
      a.onb = { id: 'ONB-2026-' + String(s.onbSeq).padStart(4, '0'), status: 'registered', createdAt: Date.now(), statusAt: Date.now(), contact: { name: (c && c.name) || a.name, title: (c && c.title) || (a.business && a.business.role) || '', email: (c && c.email) || a.ownerEmail, phone: (c && c.phone) || '' }, consent: null, manager: null, sub: { a: { compliance: [], tracks: [] }, files: [], at: null }, qualify: { track: null, architect: null, requests: [] }, team: [], sessions: [], thread: [], plan: { outcome: '', measures: [], agreed: false }, design: {}, validation: {}, proposal: { pricingOk: false, daSigned: false, issued: false, options: null, chosen: null }, mobilise: {}, milestones: [], risks: [], handover: { pack: [], qa: {}, model: null, released: false, version: 0, link: null, downloads: [], accepted: false }, operate: { rating: null, comment: '', reviews: [], changes: [] }, timeline: [], round: 0 };
      log(a.onb, 'Guided onboarding started', a.onb.contact.name, 'ok'); M.ev('onboarding.registered', a, { engagement: a.onb.id }); note(a, 'Started guided onboarding ' + a.onb.id, a.onb.contact.name);
      say(a, 'Welcome to guided onboarding', `Hi ${M.first(a.onb.contact.name)}, your guided onboarding ${a.onb.id} has started. Next, read and acknowledge how we will handle your information.`); done(a); return { ok: true };
    },
    consent(a, name) {
      const e = eng(a); if (e.consent) return fail('Already acknowledged.'); const s = M.state(); s.onbCr = (s.onbCr || 1000) + 1;
      e.consent = { receipt: 'CR-' + s.onbCr + '-' + uid().slice(-4).toUpperCase(), notice: NOTICE_V, terms: TERMS_V, at: Date.now(), by: name };
      e.manager = e.manager || ''; setStatus(e, 'consented');
      log(e, `Privacy notice ${NOTICE_V} and terms ${TERMS_V} acknowledged. Receipt ${e.consent.receipt}`, name, 'ok'); log(e, e.manager ? `${e.manager} is your onboarding manager` : 'An onboarding manager will pick this up shortly', 'MTN Cloud');
      M.ev('consent.recorded', a, { receipt: e.consent.receipt, notice: NOTICE_V, terms: TERMS_V }); note(a, 'Consent recorded ' + e.consent.receipt, name);
      say(a, 'Your consent receipt ' + e.consent.receipt, `You acknowledged privacy notice ${NOTICE_V} and guided-support terms ${TERMS_V} on ${fmtDT(e.consent.at)}. ${e.manager ? 'Your onboarding manager is ' + e.manager + '.' : 'An onboarding manager will be in touch shortly.'} Keep this receipt.`); done(a); return { ok: true };
    },
    saveDraft(a, d) { const e = eng(a); Object.assign(e.sub.a, d); if (d.outcome != null) e.plan.outcome = d.outcome; M.save && M.save(); return { ok: true }; },
    addFile(a, f, by) {
      const e = eng(a), cls = /inventory|cmdb|ip|policy|security|network/i.test(f.name) ? 'Confidential' : 'Internal';
      const file = { id: uid('f'), name: f.name, size: f.size || 400000, at: Date.now(), scan: 'scanning', cls, retention: 'Engagement close plus 12 months, then deleted', enc: 'AES-256, key kms-onb-01', by: by || who() }; e.sub.files.push(file); note(a, `Uploaded ${f.name} to the vault`, file.by);
      const fin = () => { file.scan = /eicar|malware|virus/i.test(f.name) ? 'quarantined' : 'clean'; note(a, `Malware scan ${file.scan}: ${f.name}`, 'Vault scanner'); M.commit(); };
      if (SEED.on) { file.scan = 'clean'; } else setTimeout(fin, 1200 + Math.floor(Math.random() * 800)); done(a); return { ok: true };
    },
    removeFile(a, id) { const e = eng(a); e.sub.files = e.sub.files.filter((f) => f.id !== id); done(a); return { ok: true }; },
    submit(a, by) {
      const e = eng(a), s = e.sub.a, miss = [];
      if (!String(s.summary || '').trim()) miss.push('a workload summary'); if (!String(s.outcome || '').trim()) miss.push('the outcome you want'); if (!num(s.vms) || !num(s.vcpu) || !num(s.ram) || !num(s.storage)) miss.push('servers, vCPU, RAM and storage'); if (!(s.tracks || []).length) miss.push('at least one track');
      if (miss.length) return fail('Please add ' + miss.join(', ') + '.'); if (e.sub.files.some((f) => f.scan === 'quarantined')) return fail('A file was blocked by the malware scan. Remove it and upload a clean copy.');
      e.sub.at = Date.now(); e.qualify.requests.forEach((r) => (r.open = false)); e.plan.outcome = s.outcome; setStatus(e, 'submitted');
      log(e, `Discovery submitted: ${s.tracks.length} track${s.tracks.length === 1 ? '' : 's'}, ${e.sub.files.filter((f) => f.scan === 'clean').length} documents`, by || who(), 'ok'); M.ev('submission.received', a, { tracks: s.tracks, documents: e.sub.files.length });
      note(a, 'Submitted discovery', by || who()); say(a, 'We have your discovery details ' + e.id, 'Thanks. ' + e.manager + ' is checking the submission and will assign a cloud architect.'); done(a); return { ok: true };
    },
    requestMissing(a, text, by) { const e = eng(a); if (!String(text || '').trim()) return fail('Say what is missing.'); e.qualify.requests.push({ id: uid('r'), text: text.trim(), at: Date.now(), open: true }); setStatus(e, 'consented'); e.sub.at = null; log(e, 'More information requested: ' + text.trim(), by, 'wa'); note(a, 'Asked for more discovery information', by); say(a, 'We need a little more information', text.trim()); done(a); return { ok: true }; },
    qualify(a, track, architect, engineer, by) {
      const e = eng(a); if (e.status !== 'submitted') return fail('Not waiting for qualification.'); if (!track) return fail('Choose the main track.');
      if (!SEED.on && window.Staff) { if (!sCan('onboarding.manage')) return fail('Your role cannot qualify an engagement.'); if (!architect || !engineer) return fail('Choose a cloud architect and a delivery engineer.'); }
      e.qualify.track = track; e.qualify.architect = architect || ARCHITECTS[0]; e.team = [engineer || ENGINEERS[0]]; if (!e.manager) e.manager = by; setStatus(e, 'qualified');
      log(e, `Qualified as ${track}. Cloud architect ${e.qualify.architect} assigned, and delivery engineer ${e.team[0]} joins.`, by, 'ok'); M.ev('engagement.qualified', a, { track, architect: e.qualify.architect }); note(a, `Qualified (${track}), assigned ${e.qualify.architect}`, by);
      say(a, 'Your onboarding team', `Your cloud architect is ${e.qualify.architect} and your delivery engineer is ${e.team[0]}. Next we will schedule your first sessions.`); done(a); return { ok: true };
    },
    // Sessions: staff propose a time, the customer accepts or asks for another.
    propose(a, o, by) {
      const e = eng(a); if (si(e.status) < si('qualified')) return fail('Qualify the submission first.'); if (mdown()) return fail(NOTM); const t = STYPE[o.type] || STYPE.adhoc; if (!(o.at > Date.now())) return fail('Choose a time in the future.');
      const host = o.host || e.qualify.architect, s = { id: uid('s'), type: o.type, title: t[0], dur: t[1], d: t[2], at: o.at, host, people: [host, ...e.team], link: 'https://meet.mtncloud.ng/' + e.id.toLowerCase() + '-' + uid().slice(-4), status: 'proposed', reason: '' };
      const clash = s.people.map((n) => busy(n, o.at, o.at + s.dur * 60000)[0] && n + ' is busy then').filter(Boolean)[0]; if (clash) return fail(clash + '. Pick another time, or use Find a time.');
      e.sessions.push(s); if (e.status === 'qualified') setStatus(e, 'in_design'); log(e, `Session proposed: ${s.title}, ${fmtDT(s.at)}`, by); note(a, `Proposed ${s.title}`, by);
      say(a, `You are invited: ${s.title}`, `${fmtDT(s.at)} with ${s.people.join(', ')}. Accept it in Guided onboarding, or ask for another time.`); txt(a, `MTN Cloud: you are invited to ${s.title}, ${fmtDT(s.at)}. Accept it in Guided onboarding.`); done(a); return { ok: true };
    },
    respond(a, id, accept, reason, who_) {
      const e = eng(a), s = e.sessions.find((x) => x.id === id); if (!s) return fail('Not found.');
      if (accept) { if (mdown()) return fail(NOTM); s.status = 'accepted'; s.reason = ''; const bk = blockFor(a, s); if (!bk.ok) { s.status = 'proposed'; return fail(bk.error); } log(e, 'Accepted: ' + s.title + '. The Teams meeting was created and the team calendars are blocked.', who_); } else { if (!String(reason || '').trim()) return fail('Say when would suit you better.'); s.status = 'reschedule'; s.reason = reason.trim(); unblock(s); const rq = (e.reqs || []).find((x) => x.sid === s.id); if (rq) { rq.status = 'awaiting'; rq.sid = null; rq.cust = null; } log(e, `Asked for another time for ${s.title}: ${s.reason}`, who_, 'wa'); }
      note(a, `${accept ? 'Accepted' : 'Asked to move'} ${s.title}`, who_); done(a); return { ok: true };
    },
    reschedule(a, id, at, by) { if (mdown()) return fail(NOTM); const e = eng(a), s = e.sessions.find((x) => x.id === id); if (!s || !(at > Date.now())) return fail('Choose a time in the future.'); s.at = at; s.status = 'proposed'; s.reason = ''; const clash = s.people.map((n) => busy(n, at, at + s.dur * 60000, s.id)[0] && n + ' is busy then').filter(Boolean)[0]; if (clash) return fail(clash + '.'); unblock(s); s.link = s.link; log(e, `New time proposed for ${s.title}: ${fmtDT(at)}`, by); say(a, 'New time for ' + s.title, `${fmtDT(at)}. Accept it, or ask for another.`); done(a); return { ok: true }; },
    hold(a, id, outcome, by) {
      const e = eng(a), s = e.sessions.find((x) => x.id === id); if (!s) return fail('Not found.'); s.status = 'held'; s.outcome = String(outcome || '').trim() || 'Held as planned'; log(e, `${s.title} held. ${s.outcome}`, by, 'ok'); note(a, 'Held ' + s.title, by);
      if (s.type === 'kickoff') say(a, 'Kick-off recap', `Thanks for joining. Agreed: ${s.outcome}. Your goals and success measures are in the success plan, which we will ask you to agree.`);
      done(a); return { ok: true };
    },
    task(a, grp, k, v, by) { const e = eng(a); if (!SEED.on && window.Staff) { if (!sCan(grp === 'design' ? 'onboarding.design' : 'onboarding.deliver')) return fail(grp === 'design' ? 'Design work needs the cloud architect role.' : 'Your role cannot do this step.'); if (grp === 'design' && v) e.designBy = sMe().email; } e[grp][k] = !!v; note(a, `${v ? 'Completed' : 'Reopened'} ${grp} ${k}`, by); done(a); return { ok: true }; },
    savePlan(a, p, by) { const e = eng(a); e.plan.outcome = String(p.outcome || '').trim(); e.plan.measures = (p.measures || []).map((x) => String(x).trim()).filter(Boolean); e.plan.agreed = false; e.plan.agreedBy = ''; e.plan.target = p.target || e.plan.target; log(e, 'Success plan updated', by); done(a); return { ok: true }; },
    agreePlan(a, name) { const e = eng(a); if (!e.plan.measures.length) return fail('The team has not added success measures yet.'); e.plan.agreed = true; e.plan.agreedBy = name; e.plan.agreedAt = Date.now(); log(e, 'Success plan agreed', name, 'ok'); note(a, 'Agreed the success plan', name); done(a); return { ok: true }; },
    pricing(a, by) { const e = eng(a); e.proposal.options = priceOptions(e); e.proposal.pricingOk = true; log(e, 'Pricing checked against the pricing calculator', by); done(a); return { ok: true }; },
    // The design authority signs off a design someone else wrote.
    daSign(a, by) { const e = eng(a); if (!SEED.on && window.Staff) { if (!sCan('onboarding.design')) return fail('Only an architect or onboarding manager can sign off the design.'); if (e.designBy && e.designBy === sMe().email) return fail('You worked on this design, so a different person must sign it off.'); } e.proposal.daSigned = true; log(e, 'Design authority sign-off recorded', by, 'ok'); note(a, 'Signed off the solution design', by); done(a); return { ok: true }; },
    issue(a, by) {
      const e = eng(a), g = gates(e).issue; if (!ready(g)) return fail('Not ready: ' + g.filter((x) => !x[1]).map((x) => x[0]).join(', ') + '.');
      e.proposal.issued = true; e.proposal.issuedAt = Date.now(); log(e, 'Order form issued', by, 'in'); note(a, 'Issued the order form', by); say(a, 'Your proposal is ready ' + e.id, 'Compare the options, review the solution design and sign the order form in Guided onboarding.'); txt(a, 'MTN Cloud: your proposal is ready to review in Guided onboarding.'); done(a); return { ok: true };
    },
    approve(a, k, typed) {
      const e = eng(a), o = e.proposal.options && e.proposal.options.find((x) => x.k === k); if (!o) return fail('Choose an option.'); if (!e.proposal.issued) return fail('The order form has not been issued.');
      const me = who().toLowerCase().replace(/[^a-z ]/g, ''), t = String(typed || '').toLowerCase().replace(/[^a-z ]/g, '').trim(); if (!t || t !== me) return fail('Type your full name exactly as it appears in Console 2 to sign.');
      e.proposal.chosen = k; e.proposal.signer = who(); e.proposal.signedAt = Date.now(); e.proposal.sig = 'esig_' + uid().slice(-10); e.handover.model = o.managed ? 'managed' : 'self'; setStatus(e, 'approved');
      log(e, `Order form e-signed by ${who()}: ${o.t}, ${naira(Math.round(o.total))} a month with VAT`, who(), 'ok'); M.ev('proposal.approved', a, { option: o.t, monthly_total: Math.round(o.total), signature: e.proposal.sig }); note(a, `E-signed the order form (${o.t})`, who());
      say(a, 'Order form signed', `Thank you. You chose ${o.t}. Signature ${e.proposal.sig}. Next, we prepare your environment.`); done(a); return { ok: true };
    },
    mob(a, k, v, by) {
      const e = eng(a); if (si(e.status) < si('approved')) return fail('Not approved yet.');
      // The engineer does not set the budget. Mobilising asks Finance for the spend limit the sizing needs; quotas count as
      // ready once Finance has approved it in Billing (or the spend limit already matches).
      if (k === 'quotas' && v) {
        const o = e.proposal.options.find((x) => x.k === e.proposal.chosen), bud = budgetFor(o.monthly);
        if (a.tenant.budget !== bud) {
          const r = SEED.on ? { ok: true } : M.A.requestBudgetForOnboarding(a, bud, e.id); if (!r.ok) return r;
          e.mobilise.budget = bud; log(e, `Asked Finance for a monthly spend limit of ${naira(bud)} from the sizing model`, by);
          if (!SEED.on) { note(a, `Prepared quotas: waiting for Finance to approve ${naira(bud)}`, by); done(a); return { ok: true, waiting: true }; }
        }
        e.mobilise.budget = bud;
      }
      e.mobilise[k] = !!v; note(a, `${v ? 'Prepared' : 'Reverted'} ${k}`, by); done(a); return { ok: true };
    },
    startDelivery(a, by) {
      const e = eng(a), g = gates(e).delivery; if (e.status !== 'approved') return fail('Not approved yet.'); if (!ready(g)) return fail('Not ready: ' + g.filter((x) => !x[1]).map((x) => x[0]).join(', ') + '.');
      const mig = (e.sub.a.tracks || []).includes('migration');
      e.milestones = (e.round === 0 ? [['Landing zone ready', 'team'], [mig ? 'Wave 1 built and migrated' : 'Core workloads built', 'team'], [mig ? 'Wave 2 built and migrated' : 'Integrations complete', 'team'], ['Test results approved', 'customer'], ['Go or no-go for cutover', 'customer'], ['Support period complete', 'team']] : [['Change built', 'team'], ['Change test results approved', 'customer'], ['Change released', 'team']]).map(([t, w]) => ({ t, who: w, status: 'pending', at: null }));
      setStatus(e, 'delivering'); log(e, 'Landing zone ready and delivery started', by, 'ok'); note(a, 'Started delivery', by); say(a, 'Delivery has started', 'Your landing zone is ready. Follow each milestone in Guided onboarding.'); done(a); return { ok: true };
    },
    milestone(a, i, act, by) {
      const e = eng(a), m = e.milestones[i]; if (!m) return fail('Not found.');
      if (act === 'request') { if (m.who !== 'customer') return fail('This one does not need approval.'); m.status = 'awaiting'; log(e, 'Approval requested: ' + m.t, by, 'wa'); say(a, 'Your approval is needed', m.t + '. Review it in Guided onboarding.'); txt(a, 'MTN Cloud: your approval is needed for ' + m.t + '.'); done(a); return { ok: true }; }
      if (act === 'approve' && m.status !== 'awaiting') return fail('Not waiting for approval.');
      m.status = 'done'; m.at = Date.now(); log(e, 'Milestone complete: ' + m.t, by, 'ok'); const next = e.milestones.find((x) => x.status !== 'done'); M.ev('milestone.completed', a, { milestone: m.t }); say(a, 'Milestone complete: ' + m.t, next ? 'Next: ' + next.t + '.' : 'That was the last one.'); note(a, `${act === 'approve' ? 'Approved' : 'Completed'} milestone ${m.t}`, by); done(a); return { ok: true };
    },
    risk(a, text, sev, by) { const e = eng(a); if (!String(text || '').trim()) return fail('Describe the risk.'); e.risks.unshift({ id: uid('k'), text: text.trim(), sev: sev || 'medium', at: Date.now(), open: true, by }); note(a, 'Logged a risk', by); done(a); return { ok: true }; },
    closeRisk(a, id) { const r = eng(a).risks.find((x) => x.id === id); if (r) r.open = false; done(a); return { ok: true }; },
    genPack(a, by) { const e = eng(a), v = e.round + 1, docs = [...HANDOVER_DOCS, ...(e.handover.model === 'managed' ? MANAGED_DOCS : [])]; e.handover.pack = docs.map(([k, t, f, mb]) => ({ k, t, f, mb, v })); e.handover.version = v; log(e, `Handover pack v${v} assembled (${docs.length} documents)`, by); done(a); return { ok: true }; },
    qa(a, k, v, by) { const e = eng(a); e.handover.qa[k] = !!v; note(a, `Quality check ${k}`, by); done(a); return { ok: true }; },
    release(a, by) {
      const e = eng(a); if (e.handover.released) return fail('Already released.'); const g = gates(e).release; if (!ready(g)) return fail('Not ready: ' + g.filter((x) => !x[1]).map((x) => x[0]).join(', ') + '.');
      e.handover.released = true; e.handover.releasedAt = Date.now(); e.handover.link = { id: 'shr_' + uid().slice(-8), expires: Date.now() + 7 * D }; setStatus(e, 'handed_over');
      log(e, `Handover pack v${e.handover.version} released`, by, 'ok'); M.ev('handover.released', a, { version: e.handover.version, model: e.handover.model }); note(a, 'Passed the quality gate and released the pack', by);
      if (e.handover.model === 'managed') { const s2 = M.state(); s2.onbCi = (s2.onbCi || 4000) + 1; e.cmdb = { id: 'CI-' + s2.onbCi, at: Date.now(), site: 'Lagos', system: 'ServiceNow CMDB' }; log(e, `Registered for managed service in the ServiceNow CMDB (${e.cmdb.id})`, by, 'ok'); M.ev('cmdb.registered', a, { ci: e.cmdb.id }); }
      say(a, 'Your documentation pack is ready', `Pack v${e.handover.version} is released. The download link expires on ${fmtDate(e.handover.link.expires)}.`); txt(a, 'MTN Cloud: your handover pack is ready. Download and sign off in Guided onboarding.'); done(a); return { ok: true };
    },
    download(a, k, by) { const e = eng(a), d = e.handover.pack.find((x) => x.k === k); if (!d) return fail('Not found.'); if (e.handover.link && e.handover.link.expires < Date.now()) return fail('The link has expired. Ask your onboarding manager for a new one.'); e.handover.downloads.unshift({ at: Date.now(), who: by, doc: d.t }); note(a, `Downloaded "${d.t}" v${d.v}`, by); done(a); return { ok: true }; },
    renewLink(a, by) { const e = eng(a); e.handover.link = { id: 'shr_' + uid().slice(-8), expires: Date.now() + 7 * D }; log(e, 'Download link renewed', by); done(a); return { ok: true }; },
    accept(a, name) {
      const e = eng(a); if (!e.handover.released) return fail('Nothing to accept yet.'); e.handover.accepted = true; e.handover.acceptedBy = name; e.handover.acceptedAt = Date.now(); setStatus(e, 'operating');
      if (e.proposal.signedAt) e.ttv = Math.max(1, Math.round((Date.now() - e.proposal.signedAt) / D)); log(e, `Handover accepted by ${name}. Onboarding closed.`, name, 'ok'); M.ev('engagement.closed', a, { model: e.handover.model }); note(a, 'Signed off the handover', name);
      say(a, 'How did we do?', 'Your environment is live. Please rate your onboarding in Guided onboarding.'); done(a); return { ok: true };
    },
    rate(a, n, c, name) { const e = eng(a); n = +n; if (!(n >= 1 && n <= 5)) return fail('Choose 1 to 5.'); e.operate.rating = n; e.operate.comment = String(c || '').trim(); e.operate.ratedAt = Date.now(); log(e, `Rated the onboarding ${n} of 5`, name, 'ok'); note(a, `Rated onboarding ${n} of 5`, name); done(a); return { ok: true }; },
    change(a, summary, name) {
      const e = eng(a); if (!String(summary || '').trim()) return fail('Describe the change.'); const cr = { id: 'CR-' + String(e.operate.changes.length + 1).padStart(3, '0'), summary: summary.trim(), at: Date.now() };
      e.operate.changes.push(cr); e.round += 1; e.design = {}; e.validation = {}; e.mobilise = {}; e.sessions = e.sessions.filter((s) => s.status === 'held'); e.proposal = { ...e.proposal, pricingOk: false, daSigned: false, issued: false, chosen: null, signedAt: null }; e.milestones = []; e.handover = { ...e.handover, qa: {}, released: false, accepted: false, pack: [] }; setStatus(e, 'in_design');
      log(e, `Change request ${cr.id}: ${cr.summary}. Back to design.`, name, 'wa'); note(a, 'Raised change request ' + cr.id, name); done(a); return { ok: true };
    },
    review(a, text, by) { const e = eng(a); if (!String(text || '').trim()) return fail('Write a note.'); e.operate.reviews.unshift({ at: Date.now(), note: text.trim(), by }); note(a, 'Logged a service review', by); done(a); return { ok: true }; },
    post(a, text, who_, role) { const e = eng(a); text = String(text || '').trim(); if (!text) return fail('Write a message.'); e.thread.push({ id: uid('m'), at: Date.now(), who: who_, role, text }); if (role === 'team') say(a, 'New message in guided onboarding', text.slice(0, 200)); note(a, 'Posted in discussion', who_); done(a); return { ok: true }; },
  };

  /* ---------- team calendar, availability and booking ---------- */
  // Who must attend, and when it may be held. "after" is an out-of-hours change window.
  const SROLES = { kickoff: [['manager', 'architect'], 'business'], validation: [['engineer', 'architect'], 'business'], proposal: [['manager', 'architect'], 'business'], mobilise: [['manager', 'engineer'], 'business'], cutover: [['engineer', 'architect'], 'after'], handover: [['architect', 'engineer'], 'business'], review: [['manager', 'architect'], 'business'], adhoc: [['architect'], 'business'] };
  TRACKS.forEach((t) => { SROLES['ws_' + t.k] = [['architect', 'engineer'], 'business']; });
  const sroles = (type) => SROLES[type] || SROLES.adhoc;
  const peopleFor = (e, type) => sroles(type)[0].map((r) => (r === 'manager' ? e.manager : r === 'architect' ? e.qualify.architect : e.team[0])).filter(Boolean).filter((x, i, l) => l.indexOf(x) === i);
  // Staff schedules live in Microsoft 365 (see m365.js). The app asks it who is free, books the meeting there, and keeps the event ID.
  const emailOf = (n) => n.toLowerCase().replace(/\s+/g, '.') + '@mtncloud.ng';
  const mdown = () => !window.M365 || !window.M365.status().connected;
  const NOTM = 'Microsoft 365 is not reachable right now, so nothing can be booked. Try again in a few minutes.';
  function busy(who, s_, e_, exceptSid) { const r = window.M365.getSchedule([emailOf(who)], s_, e_); if (!r.ok) return [{ subject: 'Microsoft 365 is not reachable' }]; return r.value[0].scheduleItems.filter((i) => !exceptSid || i.sid !== exceptSid); }
  const d0 = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const at = (day, h, m) => { const d = new Date(day); d.setHours(h, m || 0, 0, 0); return d.getTime(); };
  // Create the Teams meeting on everyone's calendar and invite the customer by email.
  function blockFor(a, s) {
    const e = eng(a); unblock(s);
    const r = window.M365.createEvent({ organizer: emailOf(s.people[0]), subject: `${s.title}: ${tn_(a)}`, start: s.at, end: s.at + s.dur * 60000, attendees: [...s.people.map((n) => ({ email: emailOf(n), name: n })), { email: e.contact.email, name: e.contact.name, external: true }], teams: true, sid: s.id, onb: e.id });
    if (r.ok) { s.event = { id: r.event.id, joinUrl: r.event.onlineMeeting.joinUrl, webLink: r.event.webLink }; s.link = s.event.joinUrl; }
    return r;
  }
  function unblock(s) { if (s && s.event) { window.M365.deleteEvent(s.event.id); s.event = null; } }
  const tn_ = (a) => (a.business && a.business.company) || a.name;
  const inWin = (win, ts) => { const d = new Date(ts), dow = d.getDay(), h = d.getHours() + d.getMinutes() / 60; return win === 'after' ? (dow >= 1 && dow <= 5 && h >= 18 && h < 23) || (dow === 6 && h >= 9 && h < 21) : dow >= 1 && dow <= 5 && h >= 8 && h < 18; };
  // The customer shares blocks of time, for example "Tue 17 Nov, morning". A block is a day plus am (8 to 12), pm (12 to 18) or eve (18 to 23).
  const BLOCK = { am: [8, 12, 'morning'], pm: [12, 18, 'afternoon'], eve: [18, 23, 'evening'] };
  const blockKey = (day, part) => new Date(day).toISOString().slice(0, 10) + '|' + part;
  const blockRange = (k) => { const [ds, part] = k.split('|'), b = BLOCK[part], day = new Date(ds + 'T00:00:00').getTime(); return [at(day, b[0]), at(day, b[1])]; };
  function matches(a, rq, limit) {
    const e = eng(a), t = STYPE[rq.type] || STYPE.adhoc, win = sroles(rq.type)[1], ppl = peopleFor(e, rq.type), blocks = ((rq.cust && rq.cust.blocks) || []).map(blockRange).map(([x, y]) => ({ start: x, end: y }));
    const r = window.M365.findMeetingTimes({ organizer: emailOf(ppl[0]), attendees: ppl.map(emailOf), durationMin: t[1], timeslots: blocks, activityDomain: win === 'after' ? 'unrestricted' : 'work', minStart: Date.now() + 2 * HOUR, max: 60 });
    if (!r.ok) return [];
    const out = r.meetingTimeSuggestions.filter((x) => inWin(win, x.start) && inWin(win, x.end - 60000)).map((x) => ({ at: x.start, people: ppl, confidence: x.confidence }));
    const first = [], seen = new Set(); out.forEach((x) => { const k = d0(x.at) + '|' + (x.at < at(d0(x.at), 12) ? 'am' : 'pm'); if (!seen.has(k)) { seen.add(k); first.push(x); } });
    return (first.length >= (limit || 8) ? first : first.concat(out.filter((x) => !first.includes(x)))).slice(0, limit || 8);
  }
  const icsOf = (a, s) => { const e = eng(a), f = (t) => new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, ''); return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//MTN Cloud//Guided onboarding//EN', 'BEGIN:VEVENT', 'UID:' + s.id + '@mtncloud.ng', 'DTSTAMP:' + f(Date.now()), 'DTSTART:' + f(s.at), 'DTEND:' + f(s.at + s.dur * 60000), 'SUMMARY:' + s.title + ' (' + e.id + ')', 'DESCRIPTION:With ' + s.people.join(', ') + '. Join: ' + s.link, 'LOCATION:' + s.link, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n'); };

  Object.assign(A, {
    // Finance owns these prices. VAT is not set here: it is the one platform rate (MTN.VAT).
    savePrice(o, by) { if (!sCan('finance.decide')) return fail('Only Finance can change onboarding prices.'); const before = JSON.stringify(priceSettings()); const x = { managedBase: +o.managedBase, managedPct: +o.managedPct / 100, landing: +o.landing, wave: +o.wave, vat: M.VAT }; if (![x.managedBase, x.managedPct, x.landing, x.wave, x.vat].every((v) => Number.isFinite(v) && v >= 0)) return fail('Every field needs a number of zero or more.'); if (x.managedPct > 1 || x.vat > 1) return fail('A percentage cannot be more than 100.'); M.state().onbPrice = x; M.audit(by, 'Changed the onboarding price settings', null, Date.now(), { app: 'onboarding', action: 'onboarding.prices', before, after: JSON.stringify(x) }); M.commit(); return { ok: true }; },
    askAvailability(a, types, by) {
      const e = eng(a); if (si(e.status) < si('qualified')) return fail('Qualify the submission first.'); types = (types || []).filter((t) => STYPE[t]); if (!types.length) return fail('Choose at least one session.'); e.reqs = e.reqs || [];
      types.forEach((t) => { if (!e.reqs.some((r) => r.type === t && ['awaiting', 'shared'].includes(r.status))) e.reqs.push({ id: uid('q'), type: t, title: STYPE[t][0], dur: STYPE[t][1], status: 'awaiting', cust: null, sid: null, at: Date.now(), by }); });
      if (e.status === 'qualified') setStatus(e, 'in_design'); log(e, `Asked the customer when they are free for ${types.map((t) => STYPE[t][0]).join(', ')}`, by); note(a, 'Asked for availability', by);
      say(a, 'When are you free?', `Share the times you could do for ${types.map((t) => STYPE[t][0]).join(', ')}. We will match them with your team and confirm one time.`); txt(a, 'MTN Cloud: please share your availability for your guided sessions in Guided onboarding.'); done(a); return { ok: true };
    },
    shareAvailability(a, id, blocks, who_) {
      const e = eng(a), r = (e.reqs || []).find((x) => x.id === id); if (!r) return fail('Not found.'); if (!blocks.length) return fail('Choose at least one time that suits you.');
      r.cust = { blocks, at: Date.now(), by: who_ }; r.status = 'shared'; log(e, `Shared availability for ${r.title}: ${blocks.length} time${blocks.length === 1 ? '' : 's'}`, who_); note(a, 'Shared availability for ' + r.title, who_); done(a); return { ok: true };
    },
    book(a, id, start, by) {
      if (mdown()) return fail(NOTM); const e = eng(a), r = (e.reqs || []).find((x) => x.id === id); if (!r || r.status !== 'shared') return fail('The customer has not shared times yet.'); const t = STYPE[r.type], ppl = peopleFor(e, r.type);
      if (!(start > Date.now())) return fail('Choose a time in the future.'); const clash = ppl.map((n) => busy(n, start, start + t[1] * 60000)[0] && n + ' is busy then').filter(Boolean)[0]; if (clash) return fail(clash + '.');
      const s = { id: uid('s'), type: r.type, title: t[0], dur: t[1], d: t[2], at: start, host: ppl[0], people: ppl, link: 'https://meet.mtncloud.ng/' + e.id.toLowerCase() + '-' + uid().slice(-4), status: 'accepted', reason: '', req: r.id };
      if (mdown()) return fail(NOTM); e.sessions.push(s); const bk = blockFor(a, s); if (!bk.ok) { e.sessions.pop(); return fail(bk.error); } r.status = 'booked'; r.sid = s.id; log(e, `Booked ${s.title}: ${fmtDT(s.at)} with ${s.people.join(', ')}`, by, 'ok'); note(a, 'Booked ' + s.title, by);
      say(a, `Confirmed: ${s.title}`, `${fmtDT(s.at)} with ${s.people.join(', ')}. Join at ${s.link}. Add it to your calendar from Guided onboarding.`); txt(a, `MTN Cloud: ${s.title} confirmed for ${fmtDT(s.at)}. Link in your email.`); done(a); return { ok: true };
    },
    cancelReq(a, id, by) { const e = eng(a), r = (e.reqs || []).find((x) => x.id === id); if (!r) return fail('Not found.'); if (r.sid) { const s = e.sessions.find((x) => x.id === r.sid); if (s) { s.status = 'cancelled'; unblock(s); } } r.status = 'cancelled'; log(e, 'Cancelled: ' + r.title, by); done(a); return { ok: true }; },

    // Withdrawing: the customer can ask us to delete what they sent, until the order form is signed.
    requestDeletion(a, reason, who_) { const e = eng(a); if (si(e.status) >= si('approved') && e.status !== 'withdrawn') return fail('The order form is signed, so changes now go through your onboarding manager.'); if (e.deletion && e.deletion.status === 'requested') return fail('You already asked.'); e.deletion = { status: 'requested', at: Date.now(), by: who_, reason: String(reason || '').trim() }; log(e, 'Asked us to delete their submission and withdraw', who_, 'wa'); note(a, 'Asked to delete the submission', who_); say(a, 'We received your request', 'Your onboarding manager will confirm the deletion. Nothing more is processed in the meantime.'); done(a); return { ok: true }; },
    decideDeletion(a, approve, note_, by) {
      const e = eng(a); if (!e.deletion || e.deletion.status !== 'requested') return fail('No request waiting.'); e.deletion.decidedAt = Date.now(); e.deletion.decidedBy = by; e.deletion.note = String(note_ || '').trim();
      if (approve && !SEED.on && window.Staff && !sCan('onboarding.manage')) return fail('Only an onboarding manager can confirm a deletion.');
      if (approve) { const S = M.state(), ob = S.outbox.length, au = S.audit.length; S.outbox = S.outbox.filter((m) => m.ref !== e.id); S.audit = S.audit.filter((x) => !(x.app === 'onboarding' && x.target === e.id && !/^Consent/i.test(x.text))); S.events = S.events.filter((x) => !(x.acct === a.id && /^(engagement|submission|session|milestone)\./.test(x.name))); e.deletion.erased = { messages: ob - S.outbox.length, audit: au - S.audit.length, at: Date.now() }; e.deletion.status = 'done'; e.sub = { a: { compliance: [], tracks: [] }, files: [], at: null }; e.sessions.forEach((x) => { x.status = 'cancelled'; unblock(x); }); e.reqs = []; e.thread = []; e.notes = []; e.proposal = { pricingOk: false, daSigned: false, issued: false, options: null, chosen: null }; e.plan = { outcome: '', measures: [], agreed: false }; e.summary = null; e.sizing = null; setStatus(e, 'withdrawn'); log(e, 'Submission, files and messages deleted. The engagement is closed.', by, 'ok'); say(a, 'Your submission was deleted', 'Your files, answers and messages were deleted. We kept only your consent receipt, as the law requires. You can start again at any time.'); }
      else { e.deletion.status = 'declined'; log(e, 'Deletion request declined: ' + (e.deletion.note || ''), by, 'wa'); say(a, 'About your deletion request', e.deletion.note || 'We could not delete it yet. Please contact your onboarding manager.'); }
      note(a, approve ? 'Deleted the submission' : 'Declined the deletion request', by); done(a); return { ok: true };
    },
    restart(a) { const e = eng(a); if (!e || e.status !== 'withdrawn') return fail('Nothing to restart.'); (a.onbHistory = a.onbHistory || []).push(e); a.onb = null; done(a); return { ok: true }; },

    // The solution summary: what we will build, what we assume, and what is left out. The customer reads it before signing.
    saveSummary(a, o, by) { const e = eng(a); if (!String(o.assumptions || '').trim()) return fail('Write the assumptions.'); e.summary = { assumptions: o.assumptions.trim(), exclusions: String(o.exclusions || '').trim(), by, at: Date.now() }; e.proposal.daSigned = false; log(e, 'Solution summary written', by); note(a, 'Wrote the solution summary', by); done(a); return { ok: true }; },
    // Change the sizing the prices are built from. The customer's own answers stay as they were.
    resize(a, o, by) { const e = eng(a); if (e.proposal.issued) return fail('The order form is issued. Raise a change instead.'); const z = { vcpu: num(o.vcpu), ram: num(o.ram), storage: num(o.storage), vms: num(o.vms) }; if (!z.vcpu || !z.ram || !z.storage) return fail('Enter vCPU, RAM and storage.'); if (!String(o.reason || '').trim()) return fail('Say why the sizing differs.'); e.sizing = Object.assign(z, { reason: o.reason.trim(), by, at: Date.now() }); e.proposal.pricingOk = false; e.proposal.options = null; log(e, `Sizing set to ${z.vcpu} vCPU, ${z.ram} GB RAM, ${z.storage} TB: ${e.sizing.reason}`, by); done(a); return { ok: true }; },
    staffNote(a, text, by) { const e = eng(a); if (!String(text || '').trim()) return fail('Write a note.'); (e.notes = e.notes || []).unshift({ id: uid('n'), at: Date.now(), by, text: text.trim() }); done(a); return { ok: true }; },
  });
  // A what-if for the customer: prices for other numbers, without changing anything.
  function calc(e, over) { const x = Object.assign({}, e, { sub: Object.assign({}, e.sub, { a: Object.assign({}, e.sub.a, e.sizing || {}, over || {}) }), sizing: null }); return priceOptions(x); }
  const dlIcs = (a, sid) => { const s = eng(a).sessions.find((x) => x.id === sid); if (!s) return; const b = new Blob([icsOf(a, s)], { type: 'text/calendar' }), l = document.createElement('a'); l.href = URL.createObjectURL(b); l.download = s.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase() + '.ics'; document.body.appendChild(l); l.click(); setTimeout(() => { URL.revokeObjectURL(l.href); l.remove(); }, 400); };

  /* ---------- jump to a stage, for demos ---------- */
  function ff(a, target) {
    const e = eng(a); if (!e) return fail('Start an onboarding first.'); const by = { m: MANAGERS[0], a: ARCHITECTS[0], e: ENGINEERS[0] }; if (si(target) <= si(e.status)) return fail('Already at or past that stage.');
    const was = SEED.on; SEED.on = true;
    try {
      const cur = () => si(e.status), name = e.contact.name, T = si(target);
      if (cur() < si('consented')) A.consent(a, name);
      if (cur() < si('submitted')) { const s = e.sub.a; if (!s.summary) Object.assign(s, { summary: 'Move our core applications from on-premises servers to MTN Cloud.', wtype: 'Enterprise applications (ERP/CRM)', hosting: 'On-premises', vms: 16, vcpu: 64, ram: 256, storage: 8, cls: 'Confidential', golive: '2027-03', compliance: ['NDPA 2023'], tracks: ['architecture', 'migration', 'managed'], outcome: 'Core systems running in the cloud with little downtime' }); if (!e.sub.files.length) A.addFile(a, { name: 'server-inventory.xlsx', size: 214000 }, name); A.submit(a, name); }
      if (cur() < si('qualified') && T >= si('qualified')) A.qualify(a, 'Migration', by.a, by.e, by.m);
      if (T === si('in_design') && cur() < si('in_design') && !e.sessions.some((x) => x.type === 'kickoff')) A.propose(a, { type: 'kickoff', at: Date.now() + 3600000 }, by.m);
      if (T >= si('approved') && cur() < si('approved')) {
        if (!e.sessions.some((x) => x.type === 'kickoff')) A.propose(a, { type: 'kickoff', at: Date.now() + 3600000 }, by.m);
        e.sessions.forEach((x) => { if (!['held', 'cancelled'].includes(x.status)) A.hold(a, x.id, x.type === 'kickoff' ? 'Scope and ways of working agreed' : 'Held as planned', by.a); });
        DESIGN.forEach(([k]) => { e.design[k] = true; }); VALIDATION.forEach(([k]) => { e.validation[k] = true; });
        if (!e.plan.measures.length) A.savePlan(a, { outcome: e.sub.a.outcome, measures: ['Live by the target date', 'No more than two hours of downtime at cutover', 'Monthly cost within the agreed spend limit'] }, by.m); if (!e.plan.agreed) A.agreePlan(a, name);
        if (!e.summary) A.saveSummary(a, { assumptions: 'Workloads are as listed in the discovery form. The customer provides firewall exceptions within five working days.', exclusions: 'Application code changes and third-party licences.' }, by.a);
        if (!e.proposal.pricingOk) A.pricing(a, by.m); if (!e.proposal.daSigned) A.daSign(a, 'Design authority'); if (!e.proposal.issued) A.issue(a, by.m);
      }
      if (T >= si('approved') && cur() < si('approved')) { const o = e.proposal.options.find((x) => x.k === 'managed'); e.proposal.chosen = 'managed'; e.proposal.signer = name; e.proposal.signedAt = Date.now() - 14 * D; e.proposal.sig = 'esig_demo' + uid().slice(-4); e.handover.model = 'managed'; setStatus(e, 'approved'); log(e, `Order form e-signed by ${name}: ${o.t}`, name, 'ok'); }
      if (T >= si('delivering') && cur() < si('delivering')) { MOBILISE.forEach(([k]) => A.mob(a, k, true, by.e)); A.startDelivery(a, by.e); }
      if (T >= si('handed_over') && cur() < si('handed_over')) { e.milestones.forEach((m) => { m.status = 'done'; m.at = Date.now() - 2 * D; }); A.genPack(a, by.e); QA.forEach(([k]) => A.qa(a, k, true, by.e)); A.release(a, by.m); }
      if (T >= si('operating') && cur() < si('operating')) A.accept(a, name);
    } finally { SEED.on = was; }
    log(e, 'Moved to ' + ST_L[e.status] + ' (demo shortcut)', staffName()); done(a); return { ok: true };
  }

  /* ---------- seed: two engagements so the staff app has something to show ---------- */
  // Sample sessions are booked at the first hour everyone is free, so the sample data loads at any time of day.
  // (Before, a session one hour from "now" failed out of hours and the page threw an error.)
  const prop = (a, o, by) => { for (let h = 0; h < 24 * 14; h++) { const r = A.propose(a, Object.assign({}, o, { at: o.at + h * 3600000 }), by); if (r.ok) return r; } return { ok: false }; };
  function seed() {
    const s = M.state(); if (s.onbSeeded) return; s.onbSeeded = true;
    const by = { m: MANAGERS[0], a: ARCHITECTS[0], e: ENGINEERS[0] };
    const fill = (e, o) => { Object.assign(e.sub.a, { summary: o.summary, wtype: o.wtype, hosting: o.hosting, vms: o.vms, vcpu: o.vcpu, ram: o.ram, storage: o.storage, cls: o.cls, golive: o.golive, compliance: o.compliance, tracks: o.tracks, outcome: o.outcome }); };
    SEED.on = true;
    try {
      const accts = Object.values(s.accounts), delta = accts.find((a) => a.business && /Delta Shield/.test(a.business.company || '')), ogun = accts.find((a) => a.business && /Ogun Agro/.test(a.business.company || ''));
      if (ogun && ogun.tenant) {
        A.start(ogun, { name: ogun.name, title: ogun.business.role, email: ogun.ownerEmail, phone: '+2348030000000' }); A.consent(ogun, ogun.name);
        fill(ogun.onb, { summary: 'Move our packing-house ERP and cold-chain monitoring from two on-premises servers to MTN Cloud.', wtype: 'Enterprise applications (ERP/CRM)', hosting: 'On-premises', vms: 14, vcpu: 48, ram: 192, storage: 6, cls: 'Confidential', golive: '2027-02', compliance: ['NDPA 2023'], tracks: ['migration', 'managed'], outcome: 'ERP running in the cloud with no downtime during harvest season' });
        A.addFile(ogun, { name: 'server-inventory.xlsx', size: 214000 }, ogun.name); A.addFile(ogun, { name: 'current-architecture-diagram.pdf', size: 812000 }, ogun.name); A.submit(ogun, ogun.name);
      }
      if (delta && delta.tenant) {
        A.start(delta, { name: delta.name, title: delta.business.role, email: delta.ownerEmail, phone: '+2348020000000' }); A.consent(delta, delta.name);
        fill(delta.onb, { summary: 'Bring claims and policy-admin systems into a regulated landing zone and run them as a managed service.', wtype: 'Databases and analytics', hosting: 'Colocation', vms: 36, vcpu: 160, ram: 640, storage: 18, cls: 'Restricted (personal data)', golive: '2026-12', compliance: ['NDPA 2023', 'ISO 27001'], tracks: ['architecture', 'migration', 'managed'], outcome: 'Claims platform live in the Lagos data centre with 99.9% availability' });
        A.addFile(delta, { name: 'security-policy.pdf', size: 540000 }, delta.name); A.submit(delta, delta.name); A.qualify(delta, 'Migration', by.a, by.e, by.m);
        const e = delta.onb; const t0 = Date.now(); prop(delta, { type: 'kickoff', at: t0 + 3600000 }, by.m); A.respond(delta, e.sessions[0].id, true, '', delta.name); A.hold(delta, e.sessions[0].id, 'Scope, team and ways of working agreed', by.m);
        prop(delta, { type: 'ws_migration', at: t0 + 3 * D }, by.a); prop(delta, { type: 'validation', at: t0 + 5 * D }, by.e); e.sessions.slice(1).forEach((x) => A.hold(delta, x.id, x.type === 'validation' ? 'Sizing and landing-zone checks reviewed with the customer' : 'Migration waves agreed', by.a));
        DESIGN.forEach(([k]) => A.task(delta, 'design', k, true, by.a)); VALIDATION.forEach(([k]) => A.task(delta, 'validation', k, true, by.e));
        A.savePlan(delta, { outcome: e.sub.a.outcome, measures: ['Claims system live in the cloud by 15 December', 'No more than 2 hours of downtime at cutover', 'Monthly cost within the agreed spend limit'] }, by.m); A.agreePlan(delta, delta.name);
        A.saveSummary(delta, { assumptions: 'Workloads are as listed in the discovery form. The customer provides firewall exceptions within five working days. Cutover happens outside business hours.', exclusions: 'Application code changes, third-party licences and end-user training.' }, by.a); A.pricing(delta, by.m); A.daSign(delta, 'Design authority'); A.issue(delta, by.m); e.mobilise = {}; const me = who; // customer e-sign needs a session; set directly for the seed
        const o = e.proposal.options.find((x) => x.k === 'managed'); e.proposal.chosen = 'managed'; e.proposal.signer = delta.name; e.proposal.signedAt = Date.now() - 12 * D; e.proposal.sig = 'esig_seed00001'; e.handover.model = 'managed'; setStatus(e, 'approved'); log(e, `Order form e-signed by ${delta.name}: ${o.t}`, delta.name, 'ok');
        MOBILISE.forEach(([k]) => { e.mobilise[k] = true; }); e.mobilise.budget = delta.tenant.budget; A.startDelivery(delta, by.e);
        e.milestones[0].status = 'done'; e.milestones[0].at = Date.now() - 6 * D; e.milestones[1].status = 'done'; e.milestones[1].at = Date.now() - 2 * D; e.milestones[3].status = 'awaiting';
        A.risk(delta, 'Cutover window overlaps the quarter-end claims run', 'high', by.m); A.post(delta, 'Welcome. Please send the list of firewall exceptions you need for the claims platform.', by.m, 'team');
      }
    } finally { SEED.on = false; }
    M.save();
  }

  /* ---------- customer interface (Console 2, route #/onboarding) ---------- */
  const ui = { tab: 'journey', phase: null, files: [] };
  const can = (a) => { const r = M.roleOf(a); return !!r && (r.id === 'owner' || r.id === 'admin' || (r.perms || []).includes('people.manage')); };
  const head = (t, p, right = '') => `<div class="page-h"><div><h1>${t}</h1>${p ? `<p>${p}</p>` : ''}</div>${right}</div>`;
  const tabsBar = (v) => `<div class="tabs" role="tablist">${[['journey', 'Journey'], ['schedule', 'Schedule'], ['discussion', 'Discussion'], ['documents', 'Documents'], ['updates', 'Updates']].map(([k, l]) => `<a role="tab" href="#/onboarding/${k}" aria-selected="${v === k}">${l}</a>`).join('')}</div>`;
  const noteBox = (cls, icon, title, body) => `<div class="note ${cls}">${ic(icon)}<div><b>${title}</b>${body}</div></div>`;
  const stepper = (e, cur) => `<ol class="ostep">${PHASES.map((p) => { const d = phaseDone(e, p.n), now_ = p.n === curPhase(e); return `<li><a href="#/onboarding/journey/${p.n}" class="${d ? 'is-done' : now_ ? 'is-now' : ''} ${p.n === cur ? 'is-sel' : ''}"><span class="od">${d ? ic('check', 'ic-s') : p.n}</span><span><b>${p.t}</b></span></a></li>`; }).join('')}</ol>`;

  function landing(a) {
    const ok = A.eligible(a), mgr = can(a);
    return head('Guided onboarding', 'Get help moving to MTN Cloud: an onboarding manager, a cloud architect and a delivery engineer work with you from the first plan to a live, supported environment.') +
      `<div class="stack"><section class="card card-b stack"><h3>How it works</h3><ol class="ostep ostep-v">${PHASES.map((p) => `<li><span class="od">${p.n}</span><div><b>${p.t}</b><div class="small muted">${p.c}</div></div></li>`).join('')}</ol></section>
      <section class="card card-b stack-s"><h3>What you get</h3><ul class="crit"><li>${ic('check', 'ic-s')}A named team and one place to talk to them, with every document in a secure vault</li><li>${ic('check', 'ic-s')}A success plan with measures you agree before any work starts</li><li>${ic('check', 'ic-s')}A fixed order form to review and sign, with the cost options side by side</li><li>${ic('check', 'ic-s')}You approve the milestones that matter, and we hand over with a full documentation pack</li></ul></section>
      ${ok.ok ? (mgr ? `<div><button class="btn btn-primary" data-act="onb-start">Start guided onboarding</button></div>` : noteBox('note-in', 'lock', 'Ask an Owner or Administrator', 'Only an Owner or Administrator can start guided onboarding for the business.')) : noteBox('note-wa', 'info', 'Not available yet', esc(ok.error))}</div>`;
  }

  function journey(a, e, phase) {
    const cur = curPhase(e), p = phase || cur, P_ = PHASES[p - 1], mgr = can(a);
    if (e.status === 'withdrawn') return head('Guided onboarding', esc(e.id), `<span class="pill p-er">Withdrawn</span>`) + noteBox('note-in', 'check', 'Your submission was deleted', `On ${fmtDate(e.deletion ? e.deletion.decidedAt : e.statusAt)}. Your files, answers and messages are gone. We kept only your consent receipt ${esc(e.consent ? e.consent.receipt : '')}, as the law requires.`) + (mgr ? '<div style="margin-top:14px"><button class="btn btn-primary" data-act="onb-restart">Start again</button></div>' : '');
    return head('Guided onboarding', `${esc(e.id)}. Your onboarding manager is ${esc(e.manager || 'being assigned')}.`, `<span class="pill ${ST_P[e.status]}">${ST_L[e.status]}</span>`) + tabsBar('journey') +
      MTN.stripCard(esc(e.id), cur, PHASES.map((x) => x.t), 'Guided onboarding') + `<div style="height:var(--s4)"></div>` +
      `<div class="onb-grid"><aside class="card card-b">${stepper(e, p)}${teamCard(e)}</aside><div class="stack">${phaseHead(P_, p === cur)}${[null, p1, p2, p3, p4, p5, p6, p7][p](a, e, mgr)}${delBlock(e, mgr)}</div></div>`;
  }
  const delBlock = (e, mgr) => { if (!e.consent || O_si(e) >= O_si({ status: 'approved' })) return ''; const d = e.deletion; if (d && d.status === 'requested') return noteBox('note-wa', 'clock', 'Deletion requested', `Your onboarding manager will confirm. ${esc(d.reason || '')}`); if (d && d.status === 'declined') return noteBox('note-in', 'info', 'Deletion request declined', esc(d.note || '')) + (mgr ? '<div><button class="btn btn-sm btn-ghost" data-act="onb-del">Ask again</button></div>' : ''); return mgr ? '<div class="small muted" style="margin-top:8px">Changed your mind? <button class="btn btn-sm btn-ghost" data-act="onb-del">Withdraw and delete my submission</button></div>' : ''; };
  const O_si = (e) => si(e.status);
  const phaseHead = (P_, now_) => `<div class="row"><div><div class="tiny muted">Step ${P_.n} of 7${now_ ? ', where you are now' : ''}</div><h2>${P_.t}</h2><div class="small muted">${P_.c}</div></div></div>`;
  const teamCard = (e) => `<div class="divider" style="margin:14px 0"></div><div class="small"><b>Your team</b><div class="muted">${[e.manager && e.manager + ', onboarding manager', e.qualify.architect && e.qualify.architect + ', cloud architect', ...(e.team || []).map((x) => x + ', delivery engineer')].filter(Boolean).map(esc).join('<br>') || 'Assigned after you submit your details'}</div></div>`;
  const lock = (txt) => noteBox('note-in', 'lock', 'Waiting for the team', txt);

  function p1(a, e, mgr) {
    if (e.consent) return noteBox('note-ok', 'check', 'Acknowledged', `Receipt <b>${esc(e.consent.receipt)}</b>, privacy notice ${e.consent.notice} and terms ${e.consent.terms}, on ${fmtDT(e.consent.at)} by ${esc(e.consent.by)}.`);
    return `<section class="card card-b stack"><h3>How we handle your information</h3><div class="small muted" style="max-height:170px;overflow:auto;border:1px solid var(--line);border-radius:10px;padding:12px">Privacy notice ${NOTICE_V}. We use the details and documents you give us only to assess, design, build and support your environment. Files are encrypted, scanned for malware and kept for the length of the engagement plus twelve months, then deleted. Do not upload passwords, keys or your own customers' personal data. Our staff can look at your files only for this engagement, and every download is recorded. You can ask us to delete your submission at any time before the order form is signed. Guided-support terms ${TERMS_V}: the order form, once signed, sets the scope, price and timeline. Changes after handover are raised as change requests.</div>
      ${mgr ? `<label class="chk"><input type="checkbox" id="onb-agree"> I have read the privacy notice and guided-support terms, and I am allowed to accept them for ${esc(e.contact.name ? M.tname(a) : 'the business')}.</label><div><button class="btn btn-primary" data-act="onb-consent">Acknowledge and continue</button></div><div class="err" id="onb-err"></div>` : lock('Only an Owner or Administrator can acknowledge.')}</section>`;
  }

  function p2(a, e, mgr) {
    if (si(e.status) >= si('qualified')) return noteBox('note-ok', 'check', 'Qualified', `Your submission was qualified as <b>${esc(e.qualify.track)}</b>. ${esc(e.qualify.architect)} is your cloud architect.`) + summary(e);
    if (e.status === 'submitted') return noteBox('note-y', 'clock', 'Submission received', `${esc(e.manager)} is checking it and will assign a cloud architect. Submitted ${fmtDT(e.sub.at)}.`) + summary(e);
    if (!e.consent) return lock('Acknowledge the privacy notice first, in step 1.');
    if (!mgr) return lock('An Owner or Administrator completes this step.');
    const s = e.sub.a, reqs = e.qualify.requests.filter((r) => r.open), opt = (v, l) => l.map((x) => `<option ${v === x ? 'selected' : ''}>${esc(x)}</option>`).join('');
    return (reqs.length ? noteBox('note-wa', 'alert', 'Your onboarding manager asked for more', reqs.map((r) => `<div class="small">${esc(r.text)}</div>`).join('') + '<div class="tiny muted">Add what is missing, then resubmit.</div>') : '') +
      `<form id="onb-discovery" class="stack" novalidate>
      <section class="card card-b stack"><h3>Your goals</h3><div class="field"><label class="label" for="o-outcome">What do you want to be true when this is done?</label><input class="inp" id="o-outcome" name="outcome" value="${esc(s.outcome || '')}" placeholder="Claims platform live with 99.9% availability"></div><div class="field"><label class="label" for="o-golive">Target go-live</label><input class="inp" id="o-golive" name="golive" type="month" value="${esc(s.golive || '')}" style="max-width:220px"></div></section>
      <section class="card card-b stack"><h3>Your workloads</h3><div class="grid2"><div class="field" style="grid-column:1/-1"><label class="label" for="o-summary">Workload summary</label><textarea class="ta" id="o-summary" name="summary" rows="3" placeholder="What runs today, who uses it, and what you want to change">${esc(s.summary || '')}</textarea></div>
        <div class="field"><label class="label">Main workload</label><select class="sel" name="wtype">${opt(s.wtype, ['Enterprise applications (ERP/CRM)', 'Web and mobile apps', 'Databases and analytics', 'Virtual desktops', 'Backup and disaster recovery'])}</select></div><div class="field"><label class="label">Where it runs today</label><select class="sel" name="hosting">${opt(s.hosting, ['On-premises', 'Another cloud (AWS, Azure, GCP)', 'Colocation', 'Mixed'])}</select></div>
        <div class="field"><label class="label">Servers or VMs</label><input class="inp" name="vms" type="number" min="1" value="${esc(s.vms || '')}"></div><div class="field"><label class="label">Total vCPU</label><input class="inp" name="vcpu" type="number" min="1" value="${esc(s.vcpu || '')}"></div><div class="field"><label class="label">Total RAM (GB)</label><input class="inp" name="ram" type="number" min="1" value="${esc(s.ram || '')}"></div><div class="field"><label class="label">Storage (TB)</label><input class="inp" name="storage" type="number" min="0.1" step="0.1" value="${esc(s.storage || '')}"></div>
        <div class="field"><label class="label">Highest data classification</label><select class="sel" name="cls">${opt(s.cls, ['Public', 'Internal', 'Confidential', 'Restricted (personal data)'])}</select></div></div>
        <div class="field"><span class="label">Compliance requirements</span><div class="row wrap" style="gap:14px">${['NDPA 2023', 'CBN guidelines', 'PCI DSS', 'ISO 27001', 'NCC regulations'].map((c) => `<label class="chk"><input type="checkbox" name="compliance" value="${c}" ${(s.compliance || []).includes(c) ? 'checked' : ''}> ${c}</label>`).join('')}</div></div></section>
      <section class="card card-b stack"><h3>Where you want help</h3><div class="grid2">${TRACKS.map((t) => `<label class="chk" style="align-items:flex-start"><input type="checkbox" name="tracks" value="${t.k}" ${(s.tracks || []).includes(t.k) ? 'checked' : ''}><span><b>${t.t}</b><br><span class="small muted">${t.d}</span></span></label>`).join('')}</div></section>
      <section class="card card-b stack"><h3>Diagrams, inventories and policies</h3><div class="small muted">Encrypted, scanned for malware and classified. Do not upload passwords, keys or your own customers' personal data.</div>${e.sub.files.map((f) => fileRow(f, `<button type="button" class="btn btn-sm btn-ghost" data-act="onb-rm" data-id="${f.id}">Remove</button>`)).join('') || '<p class="small faint">No documents yet.</p>'}
        <div class="row wrap"><label class="btn btn-sm" for="onb-file">${ic('upload', 'ic-s')}Add a file</label><input type="file" id="onb-file" multiple style="display:none"><button type="button" class="btn btn-sm btn-ghost" data-act="onb-sample">Add sample documents</button><button type="button" class="btn btn-sm btn-ghost" data-act="onb-fill">Fill sample answers</button></div></section>
      <div class="err" id="onb-err"></div><div class="row" style="justify-content:flex-end"><button class="btn btn-primary">${reqs.length ? 'Resubmit' : 'Submit discovery'}</button></div></form>`;
  }
  const fileRow = (f, extra = '') => `<div class="row small" style="padding:6px 0;border-bottom:1px solid var(--line);gap:10px"><span class="file-ic">${ic('file')}</span><div style="flex:1;min-width:0"><b>${esc(f.name)}</b><div class="faint">${(f.size / 1024).toFixed(0)} KB, ${f.cls}, ${f.enc ? esc(f.enc) : ''}</div></div><span class="pill ${f.scan === 'clean' ? 'p-ok' : f.scan === 'quarantined' ? 'p-er' : 'p-wa'}">${f.scan === 'clean' ? 'Scanned, clean' : f.scan === 'quarantined' ? 'Blocked' : 'Scanning'}</span>${extra}</div>`;
  const summary = (e) => { const s = e.sub.a; return `<section class="card card-b stack-s"><h3>Your submission</h3><dl class="kv small"><dt>Goal</dt><dd>${esc(s.outcome || '')}</dd><dt>Workload</dt><dd>${esc(s.wtype || '')}, today ${esc(s.hosting || '')}</dd><dt>Footprint</dt><dd>${esc(s.vms)} VMs, ${esc(s.vcpu)} vCPU, ${esc(s.ram)} GB RAM, ${esc(s.storage)} TB</dd><dt>Classification</dt><dd>${esc(s.cls || '')}</dd><dt>Tracks</dt><dd>${(s.tracks || []).map((t) => `<span class="pill">${(TRACKS.find((x) => x.k === t) || { t }).t}</span>`).join(' ')}</dd><dt>Compliance</dt><dd>${esc((s.compliance || []).join(', ') || 'None stated')}</dd><dt>Go-live</dt><dd>${esc(s.golive || 'Not set')}</dd></dl>${e.sub.files.map((f) => fileRow(f)).join('')}</section>`; };

  function p3(a, e, mgr) {
    if (si(e.status) < si('qualified')) return lock('Your guided sessions are scheduled after your submission is qualified.');
    const sess = e.sessions.slice().sort((x, y) => x.at - y.at), pl = e.plan, dn = (grp, list) => list.map(([k, t]) => `<div class="row small" style="padding:5px 0;gap:10px"><span class="pill ${e[grp][k] ? 'p-ok' : ''}">${e[grp][k] ? 'Done' : 'In progress'}</span>${esc(t)}</div>`).join('');
    return `<section class="card"><div class="card-h"><h3>Guided sessions</h3><a class="small" href="#/onboarding/schedule">Open the schedule</a></div>${sess.length ? `<div class="card-b" style="padding-top:0">${sess.map((s) => sessRow(s, mgr)).join('')}</div>` : '<div class="card-b small muted">Your architect will propose times for your first sessions.</div>'}</section>
      <section class="card card-b stack-s"><h3>Success plan</h3>${pl.measures.length ? `<div class="small"><b>Outcome:</b> ${esc(pl.outcome)}</div><ul class="crit">${pl.measures.map((m) => `<li>${ic('flag', 'ic-s')}${esc(m)}</li>`).join('')}</ul>${pl.agreed ? noteBox('note-ok', 'check', 'Agreed', `By ${esc(pl.agreedBy)}, ${fmtDT(pl.agreedAt)}. We use these measures to judge whether the onboarding worked.`) : mgr ? `<div><button class="btn btn-primary btn-sm" data-act="onb-plan">Agree the success plan</button></div>` : lock('An Owner or Administrator agrees the plan.')}` : '<p class="small muted">After the kick-off call, your architect writes down the goals and how success will be measured, and asks you to agree.</p>'}</section>
      <div class="grid2"><section class="card card-b stack-s"><h3>Design work</h3>${dn('design', DESIGN)}</section><section class="card card-b stack-s"><h3>Technical validation</h3>${VALIDATION.map(([k, t, d]) => `<div class="row small" style="padding:5px 0;gap:10px;align-items:flex-start"><span class="pill ${e.validation[k] ? 'p-ok' : ''}">${e.validation[k] ? 'Done' : 'In progress'}</span><span><b>${t}</b><div class="faint">${d}</div></span></div>`).join('')}</section></div>`;
  }
  const sessRow = (s, mgr) => `<div class="row small" style="padding:10px 0;border-bottom:1px solid var(--line);gap:12px;align-items:flex-start"><div style="flex:1;min-width:0"><b>${esc(s.title)}</b><div class="muted">${fmtDT(s.at)}, ${s.dur} min, with ${esc(s.people.join(', '))}</div><div class="faint">${esc(s.d)}</div>${s.status === 'reschedule' ? `<div class="faint">You asked for another time: ${esc(s.reason)}</div>` : ''}${s.status === 'held' ? `<div class="faint">Held. ${esc(s.outcome || '')}</div>` : ''}</div><div class="row">${s.status === 'proposed' && mgr ? `<button class="btn btn-primary btn-sm" data-act="onb-accept" data-id="${s.id}">Accept</button><button class="btn btn-sm" data-act="onb-resched" data-id="${s.id}">Another time</button>` : s.status === 'accepted' ? `<span class="pill p-ok">Accepted</span><button class="btn btn-sm" data-act="onb-ics" data-id="${s.id}">Add to calendar</button><a class="btn btn-sm" href="${esc(s.link)}" target="_blank" rel="noopener">Join in Teams</a>` : `<span class="pill ${s.status === 'held' ? 'p-ok' : s.status === 'reschedule' ? 'p-wa' : ''}">${{ proposed: 'Invited', reschedule: 'New time needed', held: 'Held', cancelled: 'Cancelled' }[s.status] || s.status}</span>`}</div></div>`;

  function p4(a, e, mgr) {
    if (si(e.status) >= si('approved')) { const o = e.proposal.options.find((x) => x.k === e.proposal.chosen); return noteBox('note-ok', 'check', 'Order form signed', `${esc(e.proposal.signer)} signed ${fmtDT(e.proposal.signedAt)}: <b>${esc(o.t)}</b>, ${naira(Math.round(o.total))} a month with VAT. Signature ${esc(e.proposal.sig)}.`); }
    if (!e.proposal.issued) return lock('Your proposal is prepared after the design work and validation are finished, and the success plan is agreed. We will email you.');
    const opts = e.proposal.options, sel = ui.opt || (opts.find((o) => o.rec) || opts[0]).k, o = opts.find((x) => x.k === sel), sm = e.summary, sa = Object.assign({}, e.sub.a, e.sizing || {});
    return `${sm ? `<section class="card card-b stack-s"><h3>Solution summary</h3><dl class="kv small"><dt>Goal</dt><dd>${esc(e.plan.outcome)}</dd><dt>Scope</dt><dd>${(e.sub.a.tracks || []).map((t) => (TRACKS.find((x) => x.k === t) || { t }).t).join(', ')}, main track ${esc(e.qualify.track || '')}</dd><dt>Sizing</dt><dd>${esc(sa.vms)} VMs, ${esc(sa.vcpu)} vCPU, ${esc(sa.ram)} GB RAM, ${esc(sa.storage)} TB${e.sizing ? ' (adjusted by our architect: ' + esc(e.sizing.reason) + ')' : ''}</dd><dt>Where</dt><dd>Lagos and Abuja data centres, ${esc(e.sub.a.cls || '')} data</dd><dt>Checks done</dt><dd>${VALIDATION.map((v) => v[1]).join(', ')}</dd><dt>Target go-live</dt><dd>${esc(e.sub.a.golive || 'Not set')}</dd><dt>We assume</dt><dd>${esc(sm.assumptions)}</dd><dt>Not included</dt><dd>${esc(sm.exclusions || 'Nothing stated')}</dd></dl><div class="faint">Written by ${esc(sm.by)}, ${fmtDate(sm.at)}</div></section>` : ''}<div class="grid3">${opts.map((x) => `<label class="card card-b stack-s" style="cursor:pointer;${x.k === sel ? 'outline:2px solid var(--yellow)' : ''}"><div class="row"><input type="radio" name="opt" value="${x.k}" ${x.k === sel ? 'checked' : ''} data-act="onb-opt" data-v="${x.k}"><b>${esc(x.t)}</b>${x.rec ? '<span class="pill p-y">Recommended</span>' : ''}</div><div class="big" style="font-size:22px">${naira(Math.round(x.total))}<span class="small muted"> a month</span></div><div class="small muted">${esc(x.sub)}</div></label>`).join('')}</div>
      <section class="card"><div class="card-h"><h3>${esc(o.t)}</h3><span class="small muted">VAT ${naira(Math.round(o.vat))} included in the total</span></div><div class="tbl-wrap"><table class="tbl"><tbody>${o.lines.map(([x, y, z]) => `<tr><td><b>${esc(x)}</b><div class="small muted">${esc(y)}</div></td><td style="text-align:right">${naira(Math.round(z))}</td></tr>`).join('')}<tr><td><b>One-off onboarding</b><div class="small muted">${o.waves ? o.waves + ' migration wave' + (o.waves > 1 ? 's' : '') + ' and ' : ''}landing zone</div></td><td style="text-align:right">${naira(Math.round(o.oneOff))}</td></tr><tr><td><b>Monthly total with VAT</b></td><td style="text-align:right"><b>${naira(Math.round(o.total))}</b></td></tr></tbody></table></div>${o.rc ? `<div class="card-b small muted" style="border-top:1px solid var(--line)">How this is worked out: each infrastructure line uses the MTN Cloud rate card (${o.rc.source === 'calculator' ? 'as saved in the pricing calculator' : 'default rates'}, ${o.rc.hours} hours a month, flavour ${esc(o.rc.flavour)}). VAT is ${Math.round(o.rc.vat * 1000) / 10}%. The prices are fixed when we issue the order form, so a later rate change does not move them.</div>` : ''}</section>
      ${calcCard(e)}
      ${mgr ? `<section class="card card-b stack"><h3>Sign the order form</h3><div class="small muted">By typing your full name you sign the order form for ${esc(M.tname(a))}: <b>${esc(o.t)}</b>, ${naira(Math.round(o.total))} a month with VAT, plus a one-off ${naira(Math.round(o.oneOff))}. Your signature is recorded with the time and the version of the terms.</div><div class="field" style="max-width:360px"><label class="label" for="onb-sign">Your full name</label><input class="inp" id="onb-sign" placeholder="${esc(who())}" autocomplete="off"></div><div class="err" id="onb-err"></div><div><button class="btn btn-primary" data-act="onb-sign" data-v="${o.k}">${ic('sign', 'ic-s')}Sign and approve</button></div></section>` : lock('Only an Owner or Administrator can sign.')}`;
  }

  const calcCard = (e) => { const z = Object.assign({}, e.sub.a, e.sizing || {}); return `<section class="card card-b stack-s"><h3>Try different numbers</h3><div class="small muted">See what the options would cost for a different size. This does not change your order.</div><div class="grid3"><div class="field"><label class="label" for="cc-v">vCPU</label><input class="inp" id="cc-v" data-calc type="number" min="1" value="${esc(z.vcpu)}"></div><div class="field"><label class="label" for="cc-r">RAM (GB)</label><input class="inp" id="cc-r" data-calc type="number" min="1" value="${esc(z.ram)}"></div><div class="field"><label class="label" for="cc-s">Storage (TB)</label><input class="inp" id="cc-s" data-calc type="number" min="0.1" step="0.1" value="${esc(z.storage)}"></div></div><div id="onb-calc-out" class="small"></div></section>`; };
  function calcOut() { const a = M.me(), e = a && eng(a); if (!e) return; const v = +document.getElementById('cc-v').value, r = +document.getElementById('cc-r').value, st = +document.getElementById('cc-s').value, el = document.getElementById('onb-calc-out'); if (!el) return; if (!(v > 0 && r > 0 && st > 0)) { el.textContent = 'Enter all three numbers.'; return; } el.innerHTML = calc(e, { vcpu: v, ram: r, storage: st }).map((o) => `<div class="row" style="padding:3px 0"><span style="flex:1">${esc(o.t)}</span><b>${naira(Math.round(o.total))}</b><span class="faint"> a month with VAT</span></div>`).join(''); }
  function p5(a, e, mgr) {
    if (si(e.status) < si('approved')) return lock('Delivery starts after you sign the order form.');
    const mob = `<section class="card card-b stack-s"><h3>Preparing your environment</h3>${MOBILISE.map(([k, t, d]) => `<div class="row small" style="padding:5px 0;gap:10px;align-items:flex-start"><span class="pill ${e.mobilise[k] ? 'p-ok' : ''}">${e.mobilise[k] ? 'Ready' : 'In progress'}</span><span><b>${t}</b><div class="faint">${esc(d)}${k === 'quotas' && e.mobilise.budget ? ', now ' + naira(e.mobilise.budget) + ' a month' : ''}</div></span></div>`).join('')}${e.status === 'approved' ? '<div class="small muted">Delivery starts when all four are ready.</div>' : ''}</section>`;
    if (e.status === 'approved') return mob;
    return `<section class="card"><div class="card-h"><h3>Milestones</h3><span class="small muted">${e.milestones.filter((m) => m.status === 'done').length} of ${e.milestones.length} complete</span></div><div class="card-b" style="padding-top:0">${e.milestones.map((m, i) => `<div class="row small" style="padding:10px 0;border-bottom:1px solid var(--line);gap:12px"><span class="pill ${m.status === 'done' ? 'p-ok' : m.status === 'awaiting' ? 'p-wa' : ''}">${m.status === 'done' ? 'Done' : m.status === 'awaiting' ? 'Needs you' : 'Planned'}</span><div style="flex:1"><b>${esc(m.t)}</b>${m.at ? `<div class="faint">${fmtDate(m.at)}</div>` : ''}</div>${m.status === 'awaiting' && mgr ? `<button class="btn btn-primary btn-sm" data-act="onb-ms" data-i="${i}">Approve</button>` : m.who === 'customer' && m.status === 'pending' ? '<span class="faint">You approve this one</span>' : ''}</div>`).join('')}</div></section>${mob}
      <section class="card card-b stack-s"><h3>Risks we are watching</h3>${e.risks.length ? e.risks.map((r) => `<div class="row small" style="padding:5px 0;gap:10px"><span class="pill ${r.sev === 'high' ? 'p-er' : r.sev === 'medium' ? 'p-wa' : ''}">${esc(r.sev)}</span><span style="flex:1">${esc(r.text)}</span>${r.open ? '' : '<span class="pill p-ok">Closed</span>'}</div>`).join('') : '<p class="small muted">None logged.</p>'}</section>`;
  }

  function p6(a, e, mgr) {
    if (si(e.status) < si('delivering')) return lock('The handover comes after delivery.');
    if (!e.handover.released) return lock('We are assembling the documentation pack and running the quality checks. We will email you when it is ready.');
    const h = e.handover, exp = h.link && h.link.expires < Date.now();
    const cm = e.cmdb ? noteBox('note-ok', 'server', 'Registered for managed service', `Your environment is in our ServiceNow record as ${esc(e.cmdb.id)}, so support and monitoring know it.`) : '';
    return `${cm}${noteBox(exp ? 'note-wa' : 'note-in', 'box', `Pack v${h.version} released ${fmtDate(h.releasedAt)}`, exp ? 'The download link has expired. Ask your onboarding manager for a new one.' : `The secure link expires on ${fmtDate(h.link.expires)}. Every download is recorded.`)}
      <section class="card"><div class="card-h"><h3>Documentation pack</h3></div><div class="card-b" style="padding-top:0">${h.pack.map((d) => `<div class="row small" style="padding:8px 0;border-bottom:1px solid var(--line);gap:10px"><span class="file-ic">${ic('file')}</span><div style="flex:1"><b>${esc(d.t)}</b><div class="faint">${d.f}, ${d.mb} MB, v${d.v}</div></div><button class="btn btn-sm" data-act="onb-dl" data-k="${d.k}" ${exp ? 'disabled' : ''}>${ic('download', 'ic-s')}Download</button></div>`).join('')}</div></section>
      ${h.accepted ? noteBox('note-ok', 'check', 'Handover accepted', `By ${esc(h.acceptedBy)} on ${fmtDate(h.acceptedAt)}.`) : mgr ? `<section class="card card-b stack-s"><h3>Sign off</h3><div class="small muted">Confirm that you have received the documents and that the environment matches what we agreed. We will keep supporting you after sign-off.</div><div><button class="btn btn-primary" data-act="onb-accept-h">Accept the handover</button></div></section>` : lock('An Owner or Administrator signs off.')}`;
  }

  function p7(a, e, mgr) {
    if (e.status !== 'operating') return lock('You are here once you have signed off the handover.');
    const o = e.operate;
    return `<div class="grid3"><section class="card card-b"><div class="stat-l">Signed to live</div><div class="big">${e.ttv || '-'}<span class="small muted"> days</span></div><div class="small muted">from the signed order form</div></section><section class="card card-b"><div class="stat-l">Service model</div><div class="big" style="font-size:20px">${e.handover.model === 'managed' ? 'Managed' : 'Self-managed'}</div><div class="small muted">${e.handover.model === 'managed' ? 'MTN Cloud runs it for you' : 'Your team runs it'}</div></section><section class="card card-b"><div class="stat-l">Support</div><a class="btn btn-sm" href="#/support" style="margin-top:6px">Open Support</a><a class="btn btn-sm btn-ghost" href="#/billing" style="margin-top:6px">Usage and cost</a></section></div>
      <section class="card card-b stack-s"><h3>How did we do?</h3>${o.rating ? noteBox('note-ok', 'check', `You rated us ${o.rating} of 5`, esc(o.comment || '')) : `<div class="row wrap">${[1, 2, 3, 4, 5].map((n) => `<button class="btn btn-sm" data-act="onb-rate" data-n="${n}">${n}</button>`).join('')}</div><input class="inp" id="onb-comment" placeholder="Anything we should know? (optional)"><div class="small muted">1 is poor and 5 is excellent.</div>`}</section>
      <section class="card card-b stack-s"><h3>Need a change?</h3><div class="small muted">Describe what you want to add or change. It goes back to design, and you approve a new order form before any work starts.</div>${o.changes.length ? o.changes.map((c) => `<div class="small"><b>${c.id}</b> ${esc(c.summary)} <span class="faint">${fmtDate(c.at)}</span></div>`).join('') : ''}${mgr ? '<div><button class="btn btn-sm" data-act="onb-change">Raise a change request</button></div>' : ''}</section>
      <section class="card card-b stack-s"><h3>Service reviews</h3>${o.reviews.length ? o.reviews.map((r) => `<div class="small" style="padding:6px 0;border-bottom:1px solid var(--line)">${esc(r.note)}<div class="faint">${esc(r.by)}, ${fmtDate(r.at)}</div></div>`).join('') : '<p class="small muted">Your onboarding manager logs a review of usage, cost and incidents here each month.</p>'}</section>`;
  }

  function schedule(a, e, mgr) {
    const sess = e.sessions.slice().sort((x, y) => x.at - y.at), up = sess.filter((s) => s.status !== 'held' && s.status !== 'cancelled'), past = sess.filter((s) => s.status === 'held');
    const rq = (e.reqs || []).filter((r) => ['awaiting', 'shared'].includes(r.status));
    return head('Guided onboarding', 'Your sessions with the team.') + tabsBar('schedule') + `<div class="stack">${rq.map((r) => availCard(r, mgr)).join('')}<section class="card"><div class="card-h"><h3>Coming up</h3></div><div class="card-b" style="padding-top:0">${up.length ? up.map((s) => sessRow(s, mgr)).join('') : '<p class="small muted">Nothing scheduled right now.</p>'}</div></section><section class="card"><div class="card-h"><h3>Held</h3></div><div class="card-b" style="padding-top:0">${past.length ? past.map((s) => sessRow(s, mgr)).join('') : '<p class="small muted">None yet.</p>'}</div></section></div>`;
  }
  // The customer picks the half-days that suit them. The team matches them with the people who must attend.
  function availCard(r, mgr) {
    const days = [], after = (SROLE(r.type)[1] === 'after'); for (let i = 1, n = 0; n < 10 && i < 30; i++) { const d = O_d0(Date.now()) + i * D, w = new Date(d).getDay(); if (w === 0 || (w === 6 && !after)) continue; days.push(d); n++; }
    const parts = after ? ['eve'] : ['am', 'pm'], on = new Set((r.cust && r.cust.blocks) || []);
    return `<section class="card card-b stack-s" data-req="${r.id}"><div class="row"><h3 style="flex:1">When are you free for ${esc(r.title)}?</h3>${r.status === 'shared' ? '<span class="pill p-ok">Shared, we are matching</span>' : '<span class="pill p-wa">We need your times</span>'}</div><div class="small muted">${r.dur} minutes. Tick every time that suits you. We will match them with your team's Outlook calendars, then send you a Teams invite.${after ? ' This is an out-of-hours change window, so evenings are offered.' : ''}</div>${mgr ? `<div class="grid2">${days.map((d) => `<div class="small"><b>${new Date(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</b><div class="row wrap" style="gap:10px;margin-top:2px">${parts.map((p) => { const k = O_bk(d, p); return `<label class="chk"><input type="checkbox" data-block="${k}" ${on.has(k) ? 'checked' : ''}> ${BLOCKS[p][2]}</label>`; }).join('')}</div></div>`).join('')}</div><div><button class="btn btn-primary btn-sm" data-act="onb-share" data-id="${r.id}">${r.status === 'shared' ? 'Update my times' : 'Share my times'}</button></div>` : lock('An Owner or Administrator shares the times.')}</section>`;
  }
  const SROLE = (t) => O_sroles(t), O_d0 = (t) => d0(t), O_bk = (d, p) => blockKey(d, p), BLOCKS = BLOCK, O_sroles = (t) => sroles(t);
  function updates(a, e) {
    return head('Guided onboarding', 'Everything that has happened, newest first.') + tabsBar('updates') + `<section class="card"><div class="card-b" style="padding-top:0"><ul class="feed">${e.timeline.slice(0, 60).map((t) => `<li>${esc(t.text)}<div class="t">${fmtDT(t.at)}, ${esc(t.who)}</div></li>`).join('')}</ul></div></section>`;
  }
  function discussion(a, e) {
    const me = who();
    return head('Guided onboarding', 'Ask the team anything. Everything stays with this engagement.') + tabsBar('discussion') + `<section class="card"><div class="card-b stack-s">${e.thread.length ? e.thread.map((m) => `<div class="small" style="padding:8px 12px;border-radius:10px;background:${m.role === 'team' ? 'var(--sunk)' : 'var(--yellow-soft)'}"><b>${esc(m.who)}</b> <span class="faint">${m.role === 'team' ? 'MTN Cloud team' : 'You'}, ${fmtRel(m.at)}</span><div style="white-space:pre-wrap;margin-top:2px">${esc(m.text)}</div></div>`).join('') : '<p class="small muted">No messages yet.</p>'}<div class="row" style="align-items:flex-start"><textarea class="ta" id="onb-msg" rows="2" placeholder="Write to your team" style="flex:1"></textarea><button class="btn btn-primary" data-act="onb-post">Send</button></div></div></section>`;
  }
  function documents(a, e) {
    const files = e.sub.files, ho = e.handover.pack || [];
    return head('Guided onboarding', 'Everything you sent us and everything we hand over.') + tabsBar('documents') + `<div class="stack"><section class="card card-b stack-s"><h3>What you uploaded</h3>${files.map((f) => fileRow(f)).join('') || '<p class="small muted">Nothing uploaded.</p>'}</section>${e.proposal.signedAt ? `<section class="card card-b stack-s"><h3>Order form</h3><div class="small">Signed by ${esc(e.proposal.signer)}, ${fmtDT(e.proposal.signedAt)}. Signature ${esc(e.proposal.sig)}.</div></section>` : ''}${ho.length ? `<section class="card card-b stack-s"><h3>Handover pack v${e.handover.version}</h3>${ho.map((d) => `<div class="small row" style="padding:4px 0"><span class="file-ic">${ic('file')}</span><span style="flex:1">${esc(d.t)}</span><span class="faint">${d.f}, ${d.mb} MB</span></div>`).join('')}</section>` : ''}</div>`;
  }

  function render(a, parts) {
    seed();
    const e = eng(a), v = parts[1] || 'journey';
    if (!e) return landing(a);
    const mgr = can(a);
    if (v === 'schedule') return schedule(a, e, mgr);
    if (v === 'discussion') return discussion(a, e);
    if (v === 'documents') return documents(a, e);
    if (v === 'updates') return updates(a, e);
    setTimeout(() => { if (document.getElementById('onb-calc-out')) calcOut(); }, 0);
    return journey(a, e, +parts[2] || null);
  }

  /* ---------- customer actions ---------- */
  const flash = (r, ok, sub) => { if (!r.ok) { const el = document.getElementById('onb-err'); if (el) el.textContent = r.error; else M.toast('Not done', r.error, 'alert'); return false; } M.toast(ok, sub || '', 'check'); return true; };
  const SAMPLE = { summary: 'Move our core business applications and databases from two server rooms to MTN Cloud, then run them as a managed service.', wtype: 'Enterprise applications (ERP/CRM)', hosting: 'On-premises', vms: 20, vcpu: 80, ram: 320, storage: 8, cls: 'Confidential', golive: '2027-03', compliance: ['NDPA 2023'], tracks: ['architecture', 'migration', 'managed'], outcome: 'Our core systems running in the cloud with no more than two hours of downtime' };
  function act(name, el, a) {
    if (!name.startsWith('onb-')) return false; const e = eng(a), me = who();
    switch (name) {
      case 'onb-start': { const r = A.start(a, { name: me }); if (!flash(r, 'Guided onboarding started')) return true; location.hash = '#/onboarding/journey/1'; return true; }
      case 'onb-consent': { if (!document.getElementById('onb-agree').checked) { flash({ ok: false, error: 'Tick the box to continue.' }); return true; } flash(A.consent(a, me), 'Acknowledged', 'A receipt was emailed to you'); return true; }
      case 'onb-sample': ['server-inventory.xlsx', 'network-diagram.pdf', 'security-policy.pdf'].forEach((n) => A.addFile(a, { name: n, size: 300000 + Math.floor(Math.random() * 600000) }, me)); return true;
      case 'onb-fill': A.saveDraft(a, SAMPLE); M.commit(); return true;
      case 'onb-rm': A.removeFile(a, el.dataset.id); return true;
      case 'onb-accept': flash(A.respond(a, el.dataset.id, true, '', me), 'Session accepted'); return true;
      case 'onb-resched': M.modal('Ask for another time', '<div class="field"><label class="label" for="rs">When would suit you better?</label><input class="inp" id="rs" name="why" placeholder="Any morning next week"></div><div class="err" id="rs-e"></div>', { submitLabel: 'Send', onSubmit: (fd) => { const r = A.respond(a, el.dataset.id, false, fd.get('why'), me); if (!r.ok) { document.getElementById('rs-e').textContent = r.error; return false; } M.toast('Request sent', 'Your architect will propose a new time', 'check'); } }); return true;
      case 'onb-plan': flash(A.agreePlan(a, me), 'Success plan agreed'); return true;
      case 'onb-opt': ui.opt = el.dataset.v; if (M.render) M.render(); return true;
      case 'onb-sign': { const r = A.approve(a, el.dataset.v, document.getElementById('onb-sign').value); flash(r, 'Order form signed', 'We will start preparing your environment'); return true; }
      case 'onb-ms': flash(A.milestone(a, +el.dataset.i, 'approve', me), 'Approved'); return true;
      case 'onb-dl': { const r = A.download(a, el.dataset.k, me); flash(r, 'Download started', 'This download is recorded'); return true; }
      case 'onb-accept-h': flash(A.accept(a, me), 'Handover accepted', 'Welcome to MTN Cloud'); return true;
      case 'onb-rate': { const c = document.getElementById('onb-comment'); flash(A.rate(a, el.dataset.n, c ? c.value : '', me), 'Thank you'); return true; }
      case 'onb-change': M.modal('Raise a change request', '<div class="field"><label class="label" for="cr">What do you want to change or add?</label><textarea class="ta" id="cr" name="t" rows="3"></textarea></div><div class="err" id="cr-e"></div>', { submitLabel: 'Send', onSubmit: (fd) => { const r = A.change(a, fd.get('t'), me); if (!r.ok) { document.getElementById('cr-e').textContent = r.error; return false; } M.toast('Change request raised', 'Back to design', 'check'); location.hash = '#/onboarding/journey/3'; } }); return true;
      case 'onb-post': { const t = document.getElementById('onb-msg'); flash(A.post(a, t.value, me, 'customer'), 'Sent'); return true; }
      case 'onb-ics': dlIcs(a, el.dataset.id); return true;
      case 'onb-share': { const card = el.closest('[data-req]'), blocks = [...card.querySelectorAll('input[data-block]:checked')].map((x) => x.dataset.block); flash(A.shareAvailability(a, el.dataset.id, blocks, me), 'Times shared', 'We will confirm one with your team'); return true; }
      case 'onb-del': M.modal('Withdraw and delete my submission', '<div class="stack-s"><p class="small muted">We will delete your answers, files, sessions and messages, and cancel anything booked. We keep only your consent receipt, as the law requires. You can start again later.</p><div class="field"><label class="label" for="dr">Why? (optional)</label><input class="inp" id="dr" name="why"></div><div class="err" id="dr-e"></div></div>', { submitLabel: 'Ask us to delete it', danger: true, onSubmit: (fd) => { const r = A.requestDeletion(a, fd.get('why'), me); if (!r.ok) { document.getElementById('dr-e').textContent = r.error; return false; } M.toast('Request sent', 'Your onboarding manager will confirm', 'check'); } }); return true;
      case 'onb-restart': flash(A.restart(a), 'You can start again'); return true;
      default: return false;
    }
  }
  document.addEventListener('submit', (ev) => {
    if (ev.target.id !== 'onb-discovery') return; ev.preventDefault(); const a = M.me(), f = new FormData(ev.target); if (!a) return;
    const d = { outcome: f.get('outcome'), golive: f.get('golive'), summary: f.get('summary'), wtype: f.get('wtype'), hosting: f.get('hosting'), vms: f.get('vms'), vcpu: f.get('vcpu'), ram: f.get('ram'), storage: f.get('storage'), cls: f.get('cls'), compliance: f.getAll('compliance'), tracks: f.getAll('tracks') };
    A.saveDraft(a, d); flash(A.submit(a, who()), 'Discovery submitted', 'Your onboarding manager has been told');
  });
  document.addEventListener('change', (ev) => { if (ev.target.id !== 'onb-file') return; const a = M.me(); if (!a || !a.onb) return; [...ev.target.files].forEach((f) => A.addFile(a, { name: f.name, size: f.size }, who())); });
  document.addEventListener('input', (ev) => { if (ev.target.matches && ev.target.matches('[data-calc]')) calcOut(); });
  // keep typed answers if the page redraws while someone is filling the form
  document.addEventListener('input', (ev) => { const f = ev.target.closest && ev.target.closest('#onb-discovery'); if (!f) return; const a = M.me(); if (!a || !a.onb) return; const n = ev.target.name; if (!n || n === 'compliance' || n === 'tracks') return; a.onb.sub.a[n] = ev.target.value; });

  function homeCard(a) {
    if (!a || a.type !== 'business' || !(a.onb || A.eligible(a).ok)) return '';
    const e = eng(a);
    if (!e) return `<section class="card card-b row" style="gap:14px;align-items:flex-start"><span class="file-ic">${ic('rocket')}</span><div style="flex:1"><b>Need help moving to MTN Cloud?</b><div class="small muted">Guided onboarding gives you an onboarding manager, a cloud architect and a delivery engineer, from the first plan to a live, supported environment.</div></div><a class="btn btn-sm btn-primary" href="#/onboarding">Learn more</a></section>`;
    const cur = PHASES[curPhase(e) - 1];
    return `<section class="card card-b row" style="gap:14px;align-items:flex-start"><span class="file-ic">${ic('rocket')}</span><div style="flex:1"><b>Guided onboarding: ${esc(cur.t)}</b><div class="small muted">${e.status === 'operating' ? 'You are live. Rate the onboarding or raise a change.' : cur.c}</div></div><span class="pill ${ST_P[e.status]}">${ST_L[e.status]}</span><a class="btn btn-sm" href="#/onboarding">Open</a></section>`;
  }
  /* ---------- helpers for the staff app ---------- */
  const all = () => Object.values(M.state().accounts).filter((a) => a.onb);
  const nav = (a) => !!(a && a.type === 'business' && (a.onb || A.eligible(a).ok));
  const badge = (a) => { const e = eng(a); if (!e) return ''; const n = e.sessions.filter((s) => s.status === 'proposed').length + e.milestones.filter((m) => m.status === 'awaiting').length + (e.status === 'consented' && e.qualify.requests.some((r) => r.open) ? 1 : 0) + (e.proposal.issued && e.status === 'in_design' ? 1 : 0) + (e.handover.released && !e.handover.accepted ? 1 : 0); return n ? `<span class="pill p-y" style="margin-left:auto">${n}</span>` : ''; };

  window.Onb = { rateCard, priceSettings, NETSEC, rn, homeCard, emailOf, mdown, busy, matches, peopleFor, sroles, BLOCK, blockKey, blockRange, d0, at, dlIcs, calc, ff, SEEDON: SEED, A, ST, ST_L, ST_P, si, PHASES, TRACKS, VALIDATION, DESIGN, MOBILISE, QA, STYPE, MANAGERS, ARCHITECTS, ENGINEERS, gates, ready, phaseDone, curPhase, priceOptions, budgetFor, seed, render, act, all, nav, badge, eng, fileRow };
})();
