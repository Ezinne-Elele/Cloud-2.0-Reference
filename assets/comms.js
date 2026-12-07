/* Communications: notices from MTN Cloud to its customers. One record per notice (state.comms.msgs), written and approved in the staff app, delivered into Console 2.
   This file holds the rules (types, audience, checks, approval route, quiet hours, follow-through) and the customer pages (banner, notices, status, who we contact). */
(function () {
  'use strict';
  const M = window.MTN, { esc, ic, uid } = M;
  const HOUR = 3600000, DAY = 86400000, MIN = 60000;

  /* ---------- time, always shown in West Africa Time ---------- */
  const WAT = (o) => new Intl.DateTimeFormat('en-GB', Object.assign({ timeZone: 'Africa/Lagos' }, o));
  const fW = (t) => (t ? WAT({ weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(t) + ' WAT' : '—');
  const fWd = (t) => WAT({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(t);
  const fWt = (t) => WAT({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(t);
  const fWlong = (t) => `${fWd(t)} at ${fWt(t)}`;
  const fDay = (t, o) => WAT(o || { day: 'numeric', month: 'short', year: 'numeric' }).format(t);
  const watH = (t) => +WAT({ hour: '2-digit', hourCycle: 'h23' }).format(t);
  const toInput = (t) => new Date(t + HOUR).toISOString().slice(0, 16);
  const fromInput = (s) => (s ? Date.parse(s + ':00Z') - HOUR : null);
  const fmtDur = (ms) => { const a = Math.abs(ms), tm = Math.round(a / MIN), h = Math.floor(tm / 60), m = tm % 60; return a < HOUR ? `${Math.max(1, Math.round(a / MIN))} min` : a < 2 * DAY ? `${h} h ${m} min` : `${Math.round(a / DAY)} days`; };
  const rel = (t) => { const d = t - now(); return d >= 0 ? `in ${fmtDur(d)}` : `${fmtDur(d)} ago`; };

  /* ---------- reference data ---------- */
  const SVC = { compute: 'Compute', block: 'Block storage', object: 'Object storage', k8s: 'Kubernetes', db: 'Databases', net: 'Networking', backup: 'Backup' };
  const ROLES = { tech: 'Technical contacts', sec: 'Security contacts', billing: 'Billing contacts', exec: 'Executive sponsors' };
  const RG = { LOS1: 'Lagos (LOS1)', ABV1: 'Abuja (ABV1)' };
  const GROUPS0 = () => ({
    svc: { n: 'Service owner', sla: 24, members: [{ e: 'chinedu.okoro@mtncloud.ng', n: 'Chinedu Okoro' }] },
    noc: { n: 'NOC lead and incident commander', sla: 4, members: [{ e: 'bola.adeyemi@mtncloud.ng', n: 'Bola Adeyemi' }] },
    comms: { n: 'Corporate communications', sla: 24, members: [{ e: 'lola.fashola@mtncloud.ng', n: 'Lola Fashola' }] },
    legal: { n: 'Legal and regulatory', sla: 48, members: [{ e: 'adaora.nwankwo@mtncloud.ng', n: 'Adaora Nwankwo' }] },
    fin: { n: 'Finance (billing)', sla: 24, members: [{ e: 'ngozi.adebayo@mtncloud.ng', n: 'Ngozi Adebayo' }] },
    sec: { n: 'Cloud security lead', sla: 4, members: [{ e: 'tunde.olaniyan@mtncloud.ng', n: 'Tunde Olaniyan' }] },
    head: { n: 'Head of MTN Cloud', sla: 24, members: [{ e: 'kunle.adebayo@mtncloud.ng', n: 'Kunle Adebayo' }] },
    dpo: { n: 'Data protection officer', sla: 2, members: [{ e: 'ngozi.eze@mtncloud.ng', n: 'Ngozi Eze' }] },
  });
  // notice: hours of warning before the change takes effect. roles: who in each customer hears about it.
  const TYPES = {
    maint: { n: 'Planned maintenance', ic: 'clock', sev: 'maint', notice: 72, noticeMajor: 168, groups: [['svc', 'noc'], ['comms']], roles: ['tech'], banner: true, email: true, sms: false },
    incident: { n: 'Incident update', ic: 'alert', sev: 'incident', notice: 0, groups: [['noc']], roles: ['tech', 'exec'], banner: true, email: true, sms: true, fast: true },
    change: { n: 'Service change or retirement', ic: 'refresh', sev: 'info', notice: 90 * 24, groups: [['svc'], ['comms', 'legal']], roles: ['tech'], banner: true, email: true, sms: false },
    security: { n: 'Security advisory', ic: 'shield', sev: 'security', notice: 0, groups: [['sec'], ['comms', 'legal']], roles: ['tech', 'sec', 'exec'], banner: true, email: true, sms: false },
    launch: { n: 'Product launch or promotion', ic: 'megaphone', sev: 'promo', notice: 0, groups: [['comms', 'legal']], roles: ['tech', 'exec'], banner: true, email: true, sms: false, marketing: true },
    billing: { n: 'Billing or pricing change', ic: 'card', sev: 'info', notice: 30 * 24, groups: [['fin'], ['legal', 'comms']], roles: ['billing', 'exec'], banner: true, email: true, sms: false },
    policy: { n: 'Terms or policy update', ic: 'doc', sev: 'info', notice: 30 * 24, groups: [['legal'], ['comms'], ['head']], roles: ['tech', 'billing', 'exec'], banner: true, email: true, sms: false },
    breach: { n: 'Personal data breach notice', ic: 'lock', sev: 'security', notice: 0, groups: [['dpo', 'sec'], ['legal'], ['head']], roles: ['exec', 'sec'], banner: false, email: true, sms: false, hidden: true },
    correction: { n: 'Correction', ic: 'refresh', sev: 'info', notice: 0, groups: [['comms']], roles: ['tech'], banner: true, email: true, sms: false, hidden: true },
    pir: { n: 'Incident report', ic: 'doc', sev: 'info', notice: 0, groups: [['noc'], ['svc', 'comms']], roles: ['tech', 'exec'], banner: false, email: true, sms: false, hidden: true },
  };
  const STAGES = { investigating: 'Investigating', identified: 'Cause identified', monitoring: 'Fix in place, monitoring', resolved: 'Resolved' };
  const SEV = { info: ['Information', 'in'], maint: ['Maintenance', 'wa'], incident: ['Service issue', 'er'], promo: ['New', 'ok'], security: ['Security advisory', 'er'], resolved: ['Resolved', 'ok'] };
  const ST = { draft: ['Draft', ''], review: ['In review', 'p-in'], changes: ['Changes requested', 'p-wa'], scheduled: ['Scheduled', 'p-in'], sent: ['Sent', 'p-ok'], rejected: ['Rejected', 'p-er'], withdrawn: ['Withdrawn', ''] };
  const FIELDS = ['contact_first_name', 'customer_name', 'regions', 'services', 'window_start', 'window_end', 'affected_resources', 'change_ref', 'console_link', 'status_link'];
  const JARGON = { hypervisor: 'host server', 'live migration': 'moving your server without stopping it', ceph: 'storage platform', ovn: 'network platform', 'i/o': 'disk', rca: 'root cause report', neutron: 'networking service', nova: 'compute service', cinder: 'block storage service', osd: 'storage node', kernel: 'operating system', 'packet loss': 'dropped network traffic' };
  const RISKY = ['guarantee', '100%', 'never', 'zero downtime', 'no impact whatsoever', 'free forever'];
  const BREACH_SECTIONS = ['What happened', 'What information was involved', "What we're doing", 'What you can do', 'Contact our Data Protection Officer'];
  const DTYPES = ['Names', 'Email addresses', 'Phone numbers', 'Business registration details', 'Billing addresses', 'Access logs'];
  const TITLE0 = { maint: 'Block storage upgrade', incident: 'Degraded block storage', change: 'Ubuntu 20.04 images retire', launch: 'GPU instances in Lagos', security: 'OpenSSH flaw in older Linux images', billing: 'Object storage price drops to ₦20/GB', policy: 'Clearer data processing terms', breach: 'Unauthorised access to a backup export', pir: 'Incident report', correction: 'Correction' };

  /* ---------- state ---------- */
  function freezeDefault() { const y = new Date().getFullYear(); return [{ n: 'Year-end change freeze', from: Date.UTC(y, 11, 15), to: Date.UTC(y + 1, 0, 6) }]; }
  function st() { const s = M.state(); if (s.comms && s.comms.audit && s.comms.audit.length && !s.comms.auditMoved) { s.comms.audit.slice().reverse().forEach((x) => M.audit(x.who, x.what, null, x.at, { app: 'comms', action: 'legacy', target: x.mid || '', system: true })); s.comms.audit = []; s.comms.auditMoved = true; } if (!s.comms) { s.comms = { v: 1, off: 0, seq: 1036, msgs: [], audit: [], prefs: {}, dismissed: {}, tplReq: [], tplVer: {}, policy: { quietFrom: 21, quietTo: 7, bannerMax: 180, ndpcHours: 72, ackLateHours: 24, leadMin: 15, cadenceMin: 30, pirDays: 7, freeze: freezeDefault(), notice: {}, groups: GROUPS0() } }; seed(s.comms); } return s.comms; }
  const P = () => st().policy;
  const now = () => Date.now() + (st().off || 0);
  const save = () => M.save();
  const byId = (id) => st().msgs.find((m) => m.id === id);
  // Every step goes into the one audit store, tagged with the app and the notice. The Activity page filters it.
  function log(m, who, what) { M.audit(who === 'system' || !who ? 'System' : who, what, null, now(), { app: 'comms', action: 'notice', target: m ? m.id : '', system: who === 'system' }); }
  const commsLog = () => M.state().audit.filter((x) => x.app === 'comms').map((x) => ({ at: x.at, mid: x.target, who: x.actor, what: x.text }));
  // Who is acting, from the staff session. Customer pages have no staff layer.
  const staffMe = () => (window.Staff && window.Staff.me && window.Staff.me()) || null;
  const staffCan = (p) => !!(window.Staff && window.Staff.can && window.Staff.can(p));
  // The groups Legal owns. Only a staff access admin changes who is in them; the Communications manager cannot.
  const PROTECTED = ['legal', 'dpo', 'head'];
  // Settings Legal owns: the breach clock and the notice periods. Only a member of the Legal group changes them.
  const LEGAL_KEYS = ['ndpcHours'];
  const BOUNDS = { quietFrom: [18, 23], quietTo: [5, 9], bannerMax: [60, 400], ndpcHours: [1, 72], ackLateHours: [1, 168], leadMin: [0, 60], cadenceMin: [15, 240] };

  /* ---------- the customers we can write to ---------- */
  const AMS = ['Ada Obi', 'Ibrahim Yusuf', 'Tolu Fashola', 'Nkechi Eze'];
  const hash = (s) => String(s).split('').reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
  const CRM = [
    ['kora', 'Kora Freight & Logistics Ltd', ['LOS1'], ['compute', 'block', 'object', 'k8s', 'db'], 'Business', true, [['Adaeze Okafor', 'tech'], ['Chinedu Eze', 'tech'], ['Ahmed Bello', 'billing'], ['Kola Martins', 'exec']], { block: 'erp-data, app-shared, ml-datasets (5 volumes)', compute: 'web-01 to web-03, app-01, app-02 (12 instances)', object: 'kora-exports, kora-static-assets', k8s: 'analytics-k8s', db: 'kora-pg-prod, kora-cache' }],
    ['lekki', 'Lekki Mart Retail', ['LOS1'], ['compute', 'object', 'net'], 'Growth', true, [['Femi Lawal', 'tech'], ['Joy Okon', 'billing', true]], { compute: 'shop-web-01, shop-web-02', object: 'product-images' }],
    ['savanna', 'Savanna Health Network', ['ABV1'], ['compute', 'block', 'backup', 'db'], 'Business', false, [['Dr. Amina Garba', 'exec'], ['Musa Bello', 'tech'], ['Hauwa Sani', 'billing']], { block: 'emr-data (6 volumes)', compute: 'emr-app-01, emr-app-02', db: 'emr-mysql' }],
    ['bluepeak', 'Bluepeak Fintech Ltd', ['LOS1'], ['compute', 'block', 'k8s', 'db', 'net'], 'Strategic', true, [['Tobi Akande', 'tech'], ['Seyi Bankole', 'tech'], ['Uche Nnamdi', 'billing'], ['Lara Coker', 'exec'], ['Bluepeak CISO', 'sec']], { block: 'ledger-vol (14 volumes)', k8s: 'payments-k8s, risk-k8s', compute: 'api-gw-01 to api-gw-06', db: 'ledger-pg' }],
    ['fedmin', 'Federal Ministry pilot (GovCloud)', ['ABV1'], ['compute', 'block', 'backup', 'net'], 'Strategic', false, [['Director ICT', 'exec'], ['Sani Garba', 'tech'], ['Accounts unit', 'billing'], ['Gov CSIRT liaison', 'sec']], { block: 'records-vol (40 volumes)', compute: 'records-app-01 to records-app-12', backup: 'gov-daily' }],
    ['calabar', 'Calabar Logistics Ltd', ['LOS1'], ['compute', 'block', 'object'], 'Business', false, [['Effiong Bassey', 'tech'], ['Mfon Etim', 'billing']], { block: 'tms-vol (3 volumes)', compute: 'tms-app-01', object: 'pod-scans' }],
  ];
  const mail = (n, id) => `${n.toLowerCase().replace(/[^a-z ]/g, '').trim().split(' ').join('.')}@${id}.ng`;
  const roleKind = (a, m) => (m.roleId === 'owner' ? 'exec' : m.roleId === 'finance' ? 'billing' : m.roleId === 'admin' ? 'tech' : ((a.roles || []).find((r) => r.id === m.roleId) && M.hasConsole((a.roles || []).find((r) => r.id === m.roleId))) ? 'tech' : null);
  function realDir() {
    return Object.values(M.state().accounts).filter((a) => (a.type === 'business' || a.type === 'individual') && a.tenant && a.status === 'active').map((a) => {
      const solo = a.type === 'individual';
      const co = (a.business && a.business.company) || a.name, big = /delta/i.test(co), og = /ogun/i.test(co), b = a.tenant.budget;
      const pf = st().prefs[a.id];
      const derived = (a.members || []).filter((m) => m.status === 'active').map((m) => ({ n: m.name || String(m.contact || m.email).split('@')[0], e: m.contact || m.email, role: roleKind(a, m) })).filter((c) => c.role);
      return { id: a.id, real: true, solo, n: co, rg: big ? ['LOS1', 'ABV1'] : /sahel/i.test(co) ? ['ABV1'] : ['LOS1'], sv: big ? ['compute', 'block', 'db', 'backup', 'net'] : og ? ['compute', 'block'] : ['compute'], tier: b >= 20000000 ? 'Strategic' : b >= 5000000 ? 'Business' : 'Growth', mkt: pf && 'mkt' in pf ? pf.mkt : !big, am: AMS[hash(a.id) % 4], contacts: pf && pf.contacts ? pf.contacts : derived,
        res: { compute: (a.tenant.vms || []).map((v) => v.name).join(', ') || 'your virtual machines in this region', block: 'your block storage volumes', db: 'your managed databases', backup: 'your backup policies', net: 'your networks and load balancers', object: 'your object storage buckets' } };
    });
  }
  const dir = () => realDir().concat(CRM.map(([id, n, rg, sv, tier, mkt, cs, res]) => { const pf = st().prefs[id]; return { id, real: false, n, rg, sv, tier, mkt: pf && 'mkt' in pf ? pf.mkt : mkt, am: AMS[hash(id) % 4], contacts: pf && pf.contacts ? pf.contacts : cs.map(([cn, role, bounced]) => ({ n: cn, role, e: mail(cn, id), bounced: !!bounced })), res }; }));
  const tenant = (id) => dir().find((t) => t.id === id);
  const contactsFor = (t, m) => { if (t.solo) return t.contacts; /* one person gets every kind of notice */ const pick = t.contacts.filter((c) => m.aud.roles.includes(c.role)); if (m.aud.roles.includes('sec') && !t.contacts.some((c) => c.role === 'sec')) t.contacts.filter((c) => c.role === 'tech' && !pick.includes(c)).forEach((c) => pick.push(Object.assign({}, c, { fallback: true }))); return pick; };
  function audience(m) {
    const t = TYPES[m.type]; const all = dir();
    let ts = m.aud.scope === 'all' ? all : m.aud.scope === 'list' ? all.filter((x) => m.aud.ids.includes(x.id)) : all.filter((x) => x.rg.some((r) => m.rgs.includes(r)) && (!m.svcs.length || x.sv.some((s) => m.svcs.includes(s))));
    const okPerson = (x, c) => !t.marketing || (x.real ? A.consentOf(x.id, c.e) : x.mkt);
    const before = ts.length; const people = ts.flatMap((x) => contactsFor(x, m).filter((c) => okPerson(x, c)).map((c) => Object.assign({}, c, { t: x })));
    if (t.marketing) ts = ts.filter((x) => people.some((p) => p.t === x));
    return { tenants: ts, people, excluded: before - ts.length };
  }

  /* ---------- wording ---------- */
  const svcList = (m) => (m.svcs.length ? m.svcs.map((s) => SVC[s]).join(', ') : 'All services');
  const rgList = (m) => (m.rgs.length === 2 ? 'Lagos and Abuja' : m.rgs[0] === 'ABV1' ? 'Abuja (ABV1)' : 'Lagos (LOS1)');
  const dmy = (t) => fDay(t, { day: 'numeric', month: 'long', year: 'numeric' });
  const TPL = {
    maint: (m) => ({ subject: `Planned maintenance: ${svcList(m)} in ${rgList(m)}, ${fDay(m.win.start, { day: 'numeric', month: 'short' })}`, motd: `Planned maintenance: ${svcList(m)} in ${rgList(m)} on ${fW(m.win.start)} to ${fWt(m.win.end)}. Short pauses possible; no action needed for most workloads.`, sms: `MTN Cloud: planned maintenance on ${svcList(m)} (${rgList(m)}) ${fW(m.win.start)}-${fWt(m.win.end)}. Details by email. Ref ${m.ref || 'CHG'}`,
      body: `Hello {{contact_first_name}},\n\nWe're carrying out planned maintenance on ${svcList(m).toLowerCase()} in {{regions}} to improve performance and reliability.\n\n## When\n{{window_start}} to {{window_end}} (West Africa Time)\n\n## What to expect\n- Your resources stay online.\n- You may notice up to 30 seconds of slower response once during the window.\n\n## What you need to do\n- Nothing for most workloads.\n- If you run latency-sensitive databases, consider pausing heavy batch jobs during the window.\n\n## Affected in your account\n{{affected_resources}}\n\n## Need help?\nReply to this email or open a case in the console. Reference: {{change_ref}}\n\nMTN Cloud Operations` }),
    incident: (m) => ({ subject: `Service issue: ${svcList(m)} in ${rgList(m)}, we're working on it`, motd: `We're investigating degraded ${svcList(m).toLowerCase()} in ${rgList(m)} since ${fW(m.win.start)}. Updates every 30 minutes on the status page.`, sms: `MTN Cloud: degraded ${svcList(m).toLowerCase()} in ${rgList(m)} since ${fW(m.win.start)}. Engineers are working on it. Updates: status.cloud.mtn.ng`,
      body: `Hello {{contact_first_name}},\n\nSince {{window_start}}, some customers in {{regions}} are seeing slower ${svcList(m).toLowerCase()} and occasional errors. Our engineers are working on it now.\n\n## What you may notice\n- Requests take longer than usual or time out and succeed on retry.\n- Your data is safe.\n\n## Affected in your account\n{{affected_resources}}\n\n## What we're doing\nWe're working to find the cause. We'll update you within 30 minutes, or sooner if things change.\n\nLive updates: {{status_link}}\n\nMTN Cloud Operations` }),
    identified: (m) => ({ subject: `Update: ${svcList(m)} in ${rgList(m)}, cause found, fix under way`, motd: `Update: we've found the cause of slower ${svcList(m).toLowerCase()} in ${rgList(m)} and are rolling out a fix. Next update within 30 minutes.`, sms: '',
      body: `Hello {{contact_first_name}},\n\nAn update on the issue affecting ${svcList(m).toLowerCase()} in {{regions}}.\n\n## What we found\nOne storage node was overloaded and slowing down requests for some customers.\n\n## What we're doing\nWe're moving the load to healthy nodes and replacing the faulty disk. Most customers should see things improve within 30 minutes.\n\n## What you may notice\n- Occasional slow requests until the fix is complete.\n- Your data is safe.\n\nLive updates: {{status_link}}\n\nMTN Cloud Operations` }),
    monitoring: (m) => ({ subject: `Update: ${svcList(m)} in ${rgList(m)}, fix in place, monitoring`, motd: `Update: a fix is in place for ${svcList(m).toLowerCase()} in ${rgList(m)}. We're monitoring closely before we mark it resolved.`, sms: '',
      body: `Hello {{contact_first_name}},\n\nThe fix for ${svcList(m).toLowerCase()} in {{regions}} is in place and performance is back to normal levels.\n\n## What happens next\nWe're watching closely for the next hour before we mark this resolved.\n\n## Do you need to do anything?\nNo. If you still see errors, retry the request or open a case.\n\nLive updates: {{status_link}}\n\nMTN Cloud Operations` }),
    resolved: (m) => ({ subject: `Resolved: ${svcList(m)} in ${rgList(m)}`, motd: `Resolved: ${svcList(m).toLowerCase()} in ${rgList(m)} is back to normal. Thank you for your patience.`, sms: `MTN Cloud: resolved. ${svcList(m)} in ${rgList(m)} is back to normal. A summary will follow by email.`,
      body: `Hello {{contact_first_name}},\n\nThe issue affecting ${svcList(m).toLowerCase()} in {{regions}} is resolved. Everything has been working normally since {{window_end}}.\n\n## What happened\nA storage node became overloaded and slowed down requests. We moved the load and replaced the faulty disk.\n\n## Do you need to do anything?\nNo. If you still see problems, reply to this email or open a case.\n\nWe'll send a full incident report within 5 working days.\n\nMTN Cloud Operations` }),
    pir: (m) => ({ subject: `Incident report: ${m.title}`, motd: '', sms: '',
      body: `Hello {{contact_first_name}},\n\nAs promised, here is our report on the incident affecting ${svcList(m).toLowerCase()} in {{regions}}.\n\n## Summary\nFrom {{window_start}} to {{window_end}}, some customers saw slower responses and occasional errors.\n\n## Timeline (WAT)\n- {{window_start}}: our monitoring alerted the on-call engineer.\n- 30 minutes later: cause identified and customers updated.\n- {{window_end}}: service fully restored.\n\n## Root cause\nA failing disk caused one storage node to retry requests repeatedly, which slowed the whole group of nodes it belonged to.\n\n## What we're changing\n- Faster automatic removal of failing disks.\n- An alert that fires on slow nodes before customers notice.\n\n## Service credits\nIf this incident breached your SLA, a credit will appear on your next statement automatically.\n\nWe're sorry for the disruption.\n\nMTN Cloud Operations` }),
    change: (m) => ({ subject: `Action needed by ${dmy(m.win.start)}: ${m.title}`, motd: `${m.title} on ${fDay(m.win.start)}. Check your email for what to do.`, sms: '',
      body: `Hello {{contact_first_name}},\n\n${m.title} on {{window_start}}.\n\n## Why\nThe vendor stops security updates for this version, so we can no longer keep it safe for you.\n\n## What you need to do\n- Move affected workloads to a supported version before the date above.\n- Our migration guide walks you through it step by step.\n\n## Affected in your account\n{{affected_resources}}\n\n## What happens if you don't act\nExisting resources keep running, but you won't be able to create new ones from this version after the date.\n\nQuestions? Reply to this email or talk to your account manager.\n\nMTN Cloud Product team` }),
    security: (m) => ({ subject: `Security advisory ${m.ref || 'MTN-SA-2026-0XX'}: ${m.title}`, motd: `${m.title}. ${m.sev === 'major' ? 'Action needed now' : 'Please review'}, see your email for steps.`, sms: m.sev === 'major' ? `MTN Cloud security advisory ${m.ref || ''}: ${m.title}. Action needed - details sent by email.` : '',
      body: `Hello {{contact_first_name}},\n\nWe're letting you know about a security issue that may affect resources in your account. This advisory is ${m.sev === 'major' ? '**critical**' : '**important**'}.\n\n## Summary\n${m.title}. A flaw in an operating system component could let an attacker gain access to affected servers if they are reachable from the internet.\n\n## Am I affected?\n{{affected_resources}}\n\n## What we've done\n- Patched all MTN-managed platforms and public images.\n- Added a detection rule to the managed firewall and WAF.\n\n## What you need to do\n- Update affected servers to the latest package version, or rebuild from the current MTN image.\n- Until you do, restrict SSH access to known IP ranges with a security group.\n\n## Severity\n${m.sev === 'major' ? 'Critical, known to be exploited elsewhere.' : 'High, no known exploitation on MTN Cloud.'} Advisory reference: {{change_ref}}\n\nIf you see signs of compromise, open a P1 case or call the MTN Cloud SOC.\n\nMTN Cloud Security` }),
    launch: (m) => ({ subject: `New on MTN Cloud: ${m.title}`, motd: `New: ${m.title}. Available now in ${rgList(m)}.`, sms: '',
      body: `Hello {{contact_first_name}},\n\n${m.title}, available now in {{regions}}, billed in naira on your MTN Cloud account.\n\n## Why it matters\n- Run more of your workloads in Nigeria, close to your users.\n- Your data stays in the country.\n\n## Get started\nOpen the console and look for it under Services: {{console_link}}\n\nMTN Cloud` }),
    billing: (m) => ({ subject: `Changes to your MTN Cloud prices from ${dmy(m.win.start)}`, motd: `Price changes take effect ${fDay(m.win.start)}. See your email or Billing and cost.`, sms: '',
      body: `Hello {{contact_first_name}},\n\nWe're updating our price book from {{window_start}}.\n\n## What's changing\n- ${m.title}.\n\n## What it means for {{customer_name}}\nBased on last month's usage, your estimated monthly change is shown in the console under Billing and cost.\n\n## What you need to do\nNothing. The new prices apply automatically. You can lock in today's prices with a 1-year reservation before the date.\n\nQuestions? Reply to this email.\n\nMTN Cloud Billing` }),
    policy: (m) => ({ subject: 'Updates to the MTN Cloud terms of service', motd: `We're updating our terms of service from ${fDay(m.win.start)}. Read the summary in your email.`, sms: '',
      body: `Hello {{contact_first_name}},\n\nWe're updating the MTN Cloud terms of service. The new terms apply from {{window_start}}.\n\n## Summary of changes\n- ${m.title}.\n\n## What you need to do\nNothing. If you keep using MTN Cloud after the date, the new terms apply. The full text and a comparison are in the console.\n\nMTN Cloud Legal` }),
    breach: (m) => ({ subject: 'Important: a data incident involving your information', motd: '', sms: '',
      body: `Dear {{contact_first_name}},\n\nWe are writing to tell you about a data security incident that involved some information we hold about {{customer_name}}. We take this very seriously and we are sorry.\n\n## What happened\nOn {{window_start}} we discovered that a backup export was accessible to an unauthorised party for a short period. We closed access as soon as we found it.\n\n## What information was involved\n${(m.dtypes || []).map((d) => `- ${d}`).join('\n') || '- (list the data types)'}\nNo passwords or payment card details were involved.\n\n## What we're doing\n- We have secured the system and are working with independent investigators.\n- We have notified the Nigeria Data Protection Commission (NDPC) as required by the Nigeria Data Protection Act 2023.\n\n## What you can do\n- Be alert to unexpected emails or calls asking for information or payment.\n- Tell us straight away if you notice anything unusual.\n\n## Contact our Data Protection Officer\nEmail dpo@cloud.mtn.ng or call your account manager. Reference: {{change_ref}}\n\nMTN Cloud` }),
    correction: (m) => { const p = byId(m.parent); return { subject: `Correction: ${p ? p.subject : m.title}`, motd: p && p.ch.banner ? `${p.motd} (updated)` : '', sms: '', body: `Hello {{contact_first_name}},\n\nWe sent you a message earlier${p ? ` ("${p.subject}")` : ''}. One detail in it was wrong, and we're sorry for any confusion.\n\n## What changed\n- Before: (what was wrong)\n- Now: (the correct detail)\n\nEverything else in the original message is still correct.\n\nMTN Cloud` }; },
  };
  const tplOf = (m) => (m.type === 'incident' && m.stage && TPL[m.stage] ? TPL[m.stage] : TPL[m.type]);
  function merge(text, m, tn, person) {
    const map = { contact_first_name: person ? person.n.split(' ')[0].replace('Dr.', 'Dr') : 'there', customer_name: tn ? tn.n : 'your organisation', regions: rgList(m), services: svcList(m), window_start: fWlong(m.win.start), window_end: fWlong(m.win.end), affected_resources: tn ? (m.svcs.map((s) => tn.res[s] && `- ${SVC[s]}: ${tn.res[s]}`).filter(Boolean).join('\n') || '- No affected resources found in your account.') : '- (listed per customer)', change_ref: m.ref || '—', console_link: 'https://console.cloud.mtn.ng', status_link: 'https://status.cloud.mtn.ng' };
    return String(text || '').replace(/\{\{\s*(\w+)\s*\}\}/g, (x, k) => (k in map ? map[k] : x));
  }
  function md(text) {
    let out = '', ul = false; const inl = (s) => s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(https:\/\/[^\s<]+)/g, '<a href="#" onclick="return false">$1</a>');
    esc(text).split('\n').forEach((l) => { if (l.startsWith('- ')) { if (!ul) { out += '<ul>'; ul = true; } out += `<li>${inl(l.slice(2))}</li>`; return; } if (ul) { out += '</ul>'; ul = false; } if (l.startsWith('## ')) out += `<h4>${inl(l.slice(3))}</h4>`; else if (l.trim()) out += `<p>${inl(l)}</p>`; });
    return out + (ul ? '</ul>' : '');
  }
  const plainText = (m, t, person) => merge(m.body, m, t, person).split('\n').map((l) => (l.startsWith('## ') ? `\n${l.slice(3).toUpperCase()}` : l.replace(/\*\*(.+?)\*\*/g, '$1').replace(/^- /, '  * '))).join('\n') + `\n\n--\n${TYPES[m.type].marketing ? 'You can unsubscribe in Console, Notices, Who we contact.\n' : "This is a service notice. You can't unsubscribe from service notices.\n"}MTN Nigeria Communications Plc, Lagos. Privacy notice (NDPA 2023): https://cloud.mtn.ng/privacy`;
  function emailHtml(m, tn, person, ackBtn) {
    const t = TYPES[m.type], sv = SEV[m.resolved ? 'resolved' : t.sev];
    return `<div class="cm-em"><div class="cm-em-top"><b>MTN Cloud</b><span class="pill p-${sv[1]} no-dot">${sv[0]}</span></div><div class="cm-em-b">${md(merge(m.body, m, tn, person))}${ackBtn || ''}</div><div class="cm-em-f">${t.marketing ? `You are receiving this because ${esc(tn ? tn.n : 'your organisation')} opted in to product news. Unsubscribe in the console.` : `This is a service notice for ${esc(tn ? tn.n : 'your organisation')}. You cannot unsubscribe from service notices.`} MTN Nigeria Communications Plc, Lagos. Privacy notice (NDPA 2023).</div></div>`;
  }

  /* ---------- rules ---------- */
  const quiet = (t) => { const h = watH(t); return h >= P().quietFrom || h < P().quietTo; };
  const next7 = (t) => { let x = t; while (quiet(x)) x += 15 * MIN; return x - (x % (15 * MIN)); };
  const urgent = (m) => ['incident', 'breach', 'correction'].includes(m.type) || (m.type === 'security' && m.sev === 'major');
  const ackReq = (m) => (m.opts || []).includes('ack') || m.type === 'breach' || (m.type === 'security' && m.sev === 'major');
  const sendAt = (m) => m.sentAt || (m.sched.mode === 'at' && m.sched.at ? m.sched.at : now());
  const inFreeze = (m) => P().freeze.some((f) => m.win.start < f.to && m.win.end > f.from);
  const noticeNeed = (m) => { const t = TYPES[m.type], o = P().notice[m.type]; const base = o != null ? o : t.notice; return m.sev === 'major' && t.noticeMajor && o == null ? t.noticeMajor : base; };
  const seqOffsets = (m) => (m.type === 'change' ? [30, 7, 1] : [7, 1]);
  const slaFor = (m, s) => (m.type === 'incident' ? 15 * MIN : m.type === 'breach' || m.type === 'correction' || (m.type === 'security' && m.sev === 'major') ? 2 * HOUR : P().groups[s.k].sla * HOUR);
  function checks(m) {
    const out = [], t = TYPES[m.type], add = (lvl, title, detail, fix) => out.push({ lvl, title, detail, fix });
    const all = [m.subject, m.body, m.motd, m.sms].join('\n'), lower = all.toLowerCase();
    if (!m.ch.email && !m.ch.banner && !m.ch.sms) add('block', 'No channel selected', 'Pick at least one of console banner, email or SMS.');
    const aud = audience(m);
    if (!aud.people.length && (m.ch.email || m.ch.sms)) add('block', 'No recipients', 'The audience is empty. Widen regions, services or contact roles.');
    else add('ok', 'Audience', `${aud.people.length} contacts at ${aud.tenants.length} customers${aud.excluded ? `, ${aud.excluded} left out (no product news consent)` : ''}`);
    const bad = [...all.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((x) => x[1]).filter((k) => !FIELDS.includes(k)); if (bad.length) add('block', 'Unknown merge field', `{{${bad[0]}}} can't be filled in. Use one of: ${FIELDS.join(', ')}.`);
    if (m.win.end && m.win.start && m.win.end <= m.win.start) add('block', 'Window ends before it starts', 'Fix the start and end times.');
    const need = noticeNeed(m);
    if (need) { const have = (m.win.start - sendAt(m)) / HOUR, pol = need >= 48 ? need / 24 + ' days' : need + ' hours'; if (have < need) add(m.just ? 'warn' : 'block', `Short notice: ${Math.max(0, Math.round(have / (have > 48 ? 24 : 1)))} ${have > 48 ? 'days' : 'hours'} (policy ${pol})`, m.just ? `Justification given: "${m.just}". The Head of MTN Cloud is added to the approvals.` : 'Customers need time to prepare. Move the window, or add a justification (adds the Head of MTN Cloud as an approver).', 'just'); else add('ok', 'Notice period', `${Math.round(have / 24)} days of notice (policy ${pol})`); }
    if (inFreeze(m)) add('warn', 'Overlaps a change freeze', `${P().freeze.map((f) => f.n).join(', ')}. The Head of MTN Cloud is added to the approvals.`);
    const clash = st().msgs.find((x) => x.id !== m.id && x.type === 'maint' && m.type === 'maint' && !['rejected', 'withdrawn', 'draft'].includes(x.status) && x.rgs.some((r) => m.rgs.includes(r)) && x.win.start < m.win.end && m.win.start < x.win.end);
    if (clash) add('warn', 'Clashes with another maintenance window', `${clash.id} (${clash.title}) overlaps. Customers may get two notices for the same night.`);
    if (m.ch.email && m.subject.length > 78) add('warn', 'Long subject line', `${m.subject.length} characters. Phones cut off around 60 to 78.`); else if (m.ch.email) add('ok', 'Subject length', `${m.subject.length} characters`);
    if (m.ch.banner && m.motd.length > P().bannerMax) add('block', 'Banner text too long', `${m.motd.length}/${P().bannerMax} characters. The console banner shows one line.`);
    if (m.ch.sms) { const seg = Math.ceil(m.sms.length / 153) || 1; add(m.sms.length > 160 ? 'warn' : 'ok', 'SMS length', m.sms.length > 160 ? `${m.sms.length} characters is ${seg} messages per contact (${aud.people.length * seg} in total)` : `${m.sms.length}/160 characters`); }
    const jar = Object.keys(JARGON).filter((j) => new RegExp(`\\b${j.replace('/', '\\/')}\\b`, 'i').test(all)); if (jar.length) add('warn', 'Technical jargon', `Customers may not know "${jar.join('", "')}". Try "Make it clearer".`, 'clear');
    const risky = RISKY.filter((r) => lower.includes(r)); if (risky.length) add('warn', 'Wording Legal will query', `Avoid absolute promises like "${risky[0]}".`);
    if (['maint', 'change'].includes(m.type) && m.ch.email && !/what you need to do/i.test(m.body)) add('warn', 'No "What you need to do" section', 'Customers act faster when the action is explicit.');
    if (t.marketing) add('ok', 'Marketing consent (NDPA 2023)', 'Only customers who opted in to product news receive it, and an unsubscribe note is added.');
    if (m.type === 'security') {
      const leak = ['exploit code', 'proof of concept', 'payload', 'github.com', 'how to exploit', 'reverse shell'].filter((w) => lower.includes(w));
      if (leak.length) add('block', 'Exploit details in a customer message', `Remove "${leak[0]}". Advisories say what to do, never how to attack.`); else add('ok', 'No exploit details', 'Wording checked for attack instructions and links');
      if (!m.ref) add('block', 'No advisory reference', 'Add the MTN advisory ID (MTN-SA-…) and any CVE IDs.');
      if (m.ch.email && !/what you need to do/i.test(m.body)) add('block', 'No "What you need to do" section', 'Security advisories must tell customers how to protect themselves.');
      if (m.embargo && sendAt(m) < m.embargo) add('block', 'Before the embargo lifts', `Coordinated disclosure date is ${fW(m.embargo)}. Schedule the send for then or later.`);
      if (m.aud.scope !== 'all' && !m.aud.roles.includes('sec')) add('warn', 'Security contacts not included', "Customers' security teams usually need this first.");
      if (m.ch.banner && /cve-|exploit/i.test(m.motd)) add('warn', 'Banner says too much', 'Keep the banner short. Details belong in the email, which only goes to named contacts.');
    }
    if (m.type === 'incident' && !/status/i.test(m.body + m.motd)) add('warn', 'No link to live updates', 'Add {{status_link}} so customers can follow progress.');
    if (!m.ref && ['maint', 'incident'].includes(m.type)) add('warn', 'No ServiceNow reference', 'Link the change or incident (CHG or INC) for traceability.');
    if (m.ch.sms && !urgent(m) && quiet(sendAt(m))) add('warn', 'SMS during quiet hours', `No non-urgent SMS between ${P().quietFrom}:00 and 0${P().quietTo}:00. SMS is held until ${fW(next7(sendAt(m)))}. Email and banner go out as planned.`);
    const bounced = aud.people.filter((p) => p.bounced); if (bounced.length) add('warn', `${bounced.length} address${bounced.length > 1 ? 'es' : ''} bounced last time`, `${bounced.map((p) => `${p.n} (${p.t.n})`).join(', ')}. Ask the account manager to confirm.`);
    if (m.aud.roles.includes('sec')) { const miss = aud.tenants.filter((x) => !x.contacts.some((c) => c.role === 'sec')); if (miss.length) add('warn', `${miss.length} customers have no security contact`, `Their technical contacts get it instead: ${miss.slice(0, 4).map((x) => x.n).join(', ')}${miss.length > 4 ? '…' : ''}.`); }
    if (ackReq(m)) add('ok', 'Acknowledgement required', `Customers click "I've seen this". Strategic customers who don't within ${P().ackLateHours} hours are flagged to their account manager.`);
    if ((m.opts || []).includes('seq') && m.win.start > now()) add('ok', 'Reminder sequence', `Approved once. Reminders go ${seqOffsets(m).map((d) => `${d} day${d > 1 ? 's' : ''}`).join(', ')} before ${fW(m.win.start)}, only to customers who haven't acted.`);
    if (m.type === 'breach') {
      if (!m.discovered) add('block', 'Discovery time missing', `Record when the breach was discovered. The NDPC must be told within ${P().ndpcHours} hours of that time.`);
      else { const left = m.discovered + P().ndpcHours * HOUR - now(); add(m.ndpc && m.ndpc.filed ? 'ok' : left < 24 * HOUR ? 'block' : 'warn', m.ndpc && m.ndpc.filed ? `NDPC notified (${m.ndpc.ref})` : `NDPC not yet notified: ${left > 0 ? fmtDur(left) + ' left' : 'deadline passed'}`, m.ndpc && m.ndpc.filed ? `Filed ${fW(m.ndpc.at)} by ${m.ndpc.by}.` : 'File with the Nigeria Data Protection Commission, then record the filing on the notice. With under 24 hours left this blocks sending.'); }
      const missing = BREACH_SECTIONS.filter((x) => !m.body.includes(`## ${x}`)); if (missing.length) add('block', 'Required section missing', `Locked sections can't be removed: ${missing.join(', ')}.`); else add('ok', 'Required sections present', BREACH_SECTIONS.join(', '));
      if (m.ch.banner || m.ch.sms || m.ch.status) add('block', 'Wrong channel for a breach notice', 'Breach notices go by email to named contacts only. Not banners, SMS or the status page.');
      if (m.aud.scope !== 'list') add('warn', 'Not limited to affected customers', 'Choose "Specific customers" so only those whose data was involved are told.');
      if (!(m.dtypes || []).length) add('block', 'Data involved not listed', 'Say which types of personal data were involved.');
    }
    if (m.type === 'correction' && /\((what was wrong|the correct detail)\)/.test(m.body)) add('block', 'Correction details not filled in', 'Replace "(what was wrong)" and "(the correct detail)".');
    if (m.type === 'incident' && m.stage && m.stage !== 'investigating') add('ok', `Incident update: ${STAGES[m.stage]}`, `Part of the ${m.thread} thread. Replaces the previous banner when sent.`);
    return out;
  }
  const blocked = (m) => checks(m).some((c) => c.lvl === 'block');
  function route(m) {
    const t = TYPES[m.type], g = t.groups.map((x) => x.slice()), G = P().groups, nm = (k) => G[k].n;
    const reasons = [`${t.n}: ${t.groups.map((x) => x.map(nm).join(' and ')).join(', then ')}`];
    if (m.type === 'security' && m.sev === 'major') { g.length = 0; g.push(['sec', 'comms', 'legal']); reasons.push('Critical advisory: Security, Communications and Legal review in parallel with a 2-hour limit'); }
    if (m.type === 'security' && m.embargo) reasons.push(`Embargoed until ${fW(m.embargo)}. It cannot be sent before then.`);
    const need = noticeNeed(m), short = need && (m.win.start - sendAt(m)) / HOUR < need;
    const addHead = (why) => { if (!g.flat().includes('head')) g.push(['head']); reasons.push(why); };
    if (m.sev === 'major' && !['incident', 'security', 'breach'].includes(m.type)) addHead('Major impact: the Head of MTN Cloud signs off last');
    if (short) addHead('Short notice: the Head of MTN Cloud approves the exception');
    if (inFreeze(m)) addHead('Change freeze: the Head of MTN Cloud approves the exception');
    if (!['launch', 'policy', 'billing', 'breach'].includes(m.type) && m.aud.roles.includes('billing') && !g.flat().includes('fin')) { g[g.length - 1].push('fin'); reasons.push('Billing contacts included: Finance reviews'); }
    if (t.fast) reasons.push('Fast track: the incident commander only, 15-minute limit. Corporate communications reviews after sending.');
    if (m.type === 'breach') reasons.push('Personal data breach: the data protection officer and security first, then Legal, then the Head of MTN Cloud. 2-hour limit at every stage.');
    if (m.type === 'correction') { const p = byId(m.parent), first = p && p.steps && p.steps.find((s) => s.g === 0 && s.k !== 'comms'); if (first && !g[0].includes(first.k)) g[0].push(first.k); reasons.push('Correction: corporate communications and whoever approved the original, 2-hour limit'); }
    if (m.type === 'pir') reasons.push('Incident report: incident commander, then service owner and corporate communications. Due within 5 working days of resolution.');
    return { groups: g, reasons };
  }
  const buildSteps = (m) => route(m).groups.flatMap((grp, gi) => grp.map((k) => ({ k, g: gi, st: 'waiting', due: null })));
  const activeGroup = (m) => { const g = [...new Set(m.steps.map((s) => s.g))].sort((a, b) => a - b); return g.find((x) => m.steps.some((s) => s.g === x && s.st !== 'approved')); };
  function activate(m) { const g = activeGroup(m); if (g === undefined) return; m.steps.filter((s) => s.g === g && s.st === 'waiting').forEach((s) => { s.st = 'pending'; s.since = now(); s.due = now() + slaFor(m, s); log(m, 'system', `Approval request sent to ${P().groups[s.k].n} by email and Teams`); }); }
  const hashText = (m) => [m.subject, m.body, m.motd, m.sms].join('\u0001');
  const snapshot = (m, by) => ({ subject: m.subject, body: m.body, motd: m.motd, sms: m.sms, win: Object.assign({}, m.win), at: now(), by });

  /* ---------- internal brief ---------- */
  const section = (body, h) => { const i = body.indexOf(`## ${h}`); return i < 0 ? '' : body.slice(i + h.length + 3).split('\n## ')[0].trim(); };
  function makeBrief(m, silent) {
    const a = audience(m), ams = [...new Set(a.tenants.map((t) => t.am))], custAt = m.sched.mode === 'at' && m.sched.at > now() ? m.sched.at : now();
    const todo = section(m.body, 'What you need to do') || section(m.body, 'What you can do') || section(m.body, 'Do you need to do anything?') || 'Nothing.';
    const esc2 = { incident: 'NOC on-call (Bola Adeyemi)', security: 'Cloud security (Tunde Olaniyan)', breach: 'Data protection officer (Ngozi Eze)', billing: 'Finance (Ngozi Adebayo)', change: 'Service owner (Chinedu Okoro)', maint: 'NOC on-call (Bola Adeyemi)' }[m.type] || 'Corporate communications (Lola Fashola)';
    m.brief = { at: now(), custAt, to: ams.map((x) => `${x} (account manager)`).concat(['Cloud service desk (L1, all shifts)', 'NOC shift lead'], m.type === 'breach' ? ['Data protection office', 'Corporate communications press desk'] : [], m.type === 'security' ? ['MTN security operations centre'] : []),
      faq: [["What's happening?", `${m.title}. ${['maint', 'incident'].includes(m.type) ? `${fW(m.win.start)} to ${fWt(m.win.end)}` : `From ${fW(m.win.start)}`}.`], ['Who is affected?', `${a.tenants.length} customers: ${a.tenants.map((t) => t.n).join(', ')}.`], ['Do customers need to do anything?', todo.replace(/^- /gm, '• ')], ['Where can customers get updates?', m.ch.status ? 'The status page and by email.' : 'By email. They can reply or open a case.'], ['What should I not say?', m.type === 'breach' ? "Don't speculate about cause, scale or who was responsible. Refer every question to the data protection officer." : m.type === 'security' ? "Don't share technical attack details. Point to the advisory steps." : "Don't promise times we haven't published."], ['Who do I escalate to?', esc2]] };
    if (!silent) log(m, 'system', `Internal brief sent to ${m.brief.to.length} recipients (account managers, service desk, NOC)${custAt > now() ? `, ${fmtDur(custAt - now())} before customers` : ''}`);
  }

  /* ---------- sending ---------- */
  function pushOut(t, c, m, ch, rem) {
    if (!t.real) return; const S = M.state(), sub = rem ? `Reminder, ${rem} day${rem > 1 ? 's' : ''} left: ${merge(m.subject, m, t, c)}` : ch === 'sms' ? 'Service notice' : merge(m.subject, m, t, c);
    S.outbox.unshift({ id: uid('m'), at: now(), ch, to: c.e, subject: sub, body: ch === 'sms' ? merge(m.sms, m, t, c) : plainText(m, t, c).split('\n\n--\n')[0], cta: { label: 'Open the notice', href: 'console.html#/notices' }, read: false, notice: m.id, tenant: t.id });
    if (S.outbox.length > 300) S.outbox.length = 300;
  }
  function deliverSms(m) { const aud = audience(m); aud.people.filter((p) => p.role !== 'billing' && !p.noSms && !p.bounced).forEach((p) => pushOut(p.t, p, m, 'sms')); }
  function dispatch(m, by) {
    const aud = audience(m), Sx = st();
    m.status = 'sent'; m.sentAt = now(); m.sentTo = aud.tenants.map((t) => t.id); m.approvedAt = m.approvedAt || now();
    const h = hash(m.id), n = aud.people.length, bounced = aud.people.filter((p) => p.bounced).length, smsPeople = aud.people.filter((p) => p.role !== 'billing' && !p.noSms && !p.bounced).length;
    m.stats = { recipients: n, tenants: aud.tenants.length, bounced, delivered: m.ch.email ? n - bounced : 0, opened: Math.round((n - bounced) * (0.55 + (h % 20) / 100)), clicked: Math.round((n - bounced) * (0.12 + (h % 9) / 100)), smsTarget: m.ch.sms ? smsPeople : 0, sms: 0, smsHeld: null };
    if (m.ch.email) aud.people.filter((p) => !p.bounced).forEach((p) => pushOut(p.t, p, m, 'email'));
    if (m.ch.sms) { const hold = !urgent(m) && quiet(m.sentAt) ? next7(m.sentAt) : null; if (hold) m.stats.smsHeld = hold; else { deliverSms(m); m.stats.sms = m.stats.smsTarget; } }
    if (m.type === 'incident') { m.thread = m.thread || m.id; const root = byId(m.thread); if (m.resolved) { m.nextUpd = null; if (root) { root.resolvedAt = m.sentAt; } } else m.nextUpd = m.sentAt + P().cadenceMin * MIN; Sx.msgs.filter((x) => x.thread === m.thread && x.id !== m.id).forEach((x) => { x.nextUpd = null; x.superseded = true; }); }
    if (m.type === 'correction') { const p = byId(m.parent); if (p) p.corrected = m.id; }
    if (m.type === 'pir') { const p = byId(m.parent); if (p) p.pir = m.id; }
    if ((m.opts || []).includes('seq') && m.win.start > now()) m.reminders = seqOffsets(m).map((d) => ({ d, at: m.win.start - d * DAY, st: m.win.start - d * DAY > m.sentAt ? 'scheduled' : 'skipped' }));
    log(m, by || 'system', `Sent to ${n} contacts at ${aud.tenants.length} customers${m.stats.smsHeld ? `. SMS held until ${fW(m.stats.smsHeld)} (quiet hours)` : ''}`);
  }
  function finishApproval(m) {
    m.approvedAt = now(); log(m, 'system', 'All approvals complete');
    if (m.sched.mode === 'at' && m.sched.at > now()) { m.status = 'scheduled'; makeBrief(m); log(m, 'system', `Scheduled for ${fW(m.sched.at)}`); return; }
    if (urgent(m)) { dispatch(m); if (m.type === 'incident') m.postReview = 'pending'; return; }
    makeBrief(m); m.status = 'scheduled'; m.sched = { mode: 'at', at: now() + P().leadMin * MIN, auto: true }; m.brief.custAt = m.sched.at;
  }
  function tick() {
    let ch = false; const S = st();
    S.msgs.forEach((m) => {
      if (m.status === 'scheduled' && m.sched.at && m.sched.at <= now()) { dispatch(m); ch = true; }
      if (m.status === 'sent' && m.stats && m.stats.smsHeld && !m.stats.smsReleased && m.stats.smsHeld <= now()) { deliverSms(m); m.stats.sms = m.stats.smsTarget; m.stats.smsReleased = true; log(m, 'system', 'Quiet hours ended. Held SMS released'); ch = true; }
      (m.reminders || []).forEach((r) => { if (r.st === 'scheduled' && r.at <= now()) { sendReminder(m, r); ch = true; } });
    });
    if (ch) save(); return ch;
  }
  const acted = (m, tid) => !!(m.acks || {})[tid] || (m.done || []).includes(tid);
  function sendReminder(m, r) {
    const ts = audience(m).tenants.filter((t) => !acted(m, t.id)); const aud = audience(m);
    ts.forEach((t) => aud.people.filter((p) => p.t.id === t.id && !p.bounced).forEach((p) => pushOut(t, p, m, 'email', r.d)));
    r.st = 'sent'; r.sentAt = now(); r.to = ts.length; r.skipped = aud.tenants.length - ts.length; r.ids = ts.map((t) => t.id);
    log(m, 'system', `Reminder (${r.d} day${r.d > 1 ? 's' : ''} before) sent to ${ts.length} customers who haven't acted. ${r.skipped} skipped.`);
  }
  const ackRows = (m) => audience(m).tenants.map((t) => { const a = (m.acks || {})[t.id], late = !a && t.tier === 'Strategic' && m.sentAt && now() - m.sentAt > P().ackLateHours * HOUR, call = (m.calls || {})[t.id]; return { t, a, late, call }; });

  /* ---------- building a notice ---------- */
  function blank(type, extra) {
    const S = st(), t = TYPES[type], n = now();
    const off = { incident: -40 * MIN, security: -40 * MIN, breach: -20 * HOUR, change: 95 * DAY, billing: 33 * DAY, policy: 33 * DAY, launch: DAY, maint: 5 * DAY }[type]; let start = n + (off == null ? 0 : off);
    if (type === 'maint') { const d = new Date(start); d.setUTCHours(0, 0, 0, 0); start = d.getTime() + DAY; }
    const m = { id: 'COM-' + S.seq++, type, sev: 'minor', title: TITLE0[type], svcs: type === 'incident' ? ['block'] : ['launch', 'security', 'change'].includes(type) ? ['compute'] : type === 'billing' ? ['object'] : type === 'maint' ? ['block'] : type === 'breach' ? ['backup'] : [], rgs: type === 'security' ? ['LOS1', 'ABV1'] : type === 'breach' ? ['ABV1'] : ['LOS1'], win: { start, end: start + (type === 'incident' ? 2 * HOUR : type === 'breach' ? HOUR : 3 * HOUR) },
      ch: { banner: t.banner, email: t.email, sms: t.sms, status: type === 'incident' || type === 'maint' }, aud: { scope: type === 'policy' || type === 'billing' ? 'all' : type === 'breach' ? 'list' : 'affected', ids: type === 'breach' ? ['savanna'] : [], roles: t.roles.slice() }, sched: { mode: 'approved', at: null },
      ref: { maint: 'CHG0042187', incident: 'INC0091544', security: 'MTN-SA-2026-014', breach: 'DPN-2026-003' }[type] || '', just: '', status: 'draft', steps: [], versions: [], comments: [], author: '', created: n, subject: '', body: '', motd: '', sms: '', opts: { change: ['seq', 'ack'], billing: ['seq'], policy: ['seq'], breach: ['ack'], security: ['ack'] }[type] || [], sentTo: [], acks: {}, calls: {} };
    if (type === 'breach') { m.discovered = n - 20 * HOUR; m.dtypes = ['Names', 'Email addresses', 'Phone numbers']; m.ndpc = { filed: false }; }
    Object.assign(m, extra || {}); Object.assign(m, tplOf(m)(m)); return m;
  }
  function newMsg(type, by) { const m = blank(type); m.author = by; m.authorEmail = staffMe() ? staffMe().email : ''; m.editors = m.authorEmail ? [m.authorEmail] : []; S_add(m); log(m, by, `Started a ${TYPES[type].n.toLowerCase()}`); save(); return m; }
  const S_add = (m) => st().msgs.unshift(m);
  function follow(parent, type, extra, by) {
    const m = blank(type, Object.assign({ svcs: parent.svcs.slice(), rgs: parent.rgs.slice(), aud: JSON.parse(JSON.stringify(parent.aud)), ref: parent.ref, parent: parent.id, sev: parent.sev, win: Object.assign({}, parent.win), title: parent.title, dtypes: parent.dtypes, thread: parent.thread || (parent.type === 'incident' ? parent.id : undefined) }, extra || {}));
    m.author = by; S_add(m); log(m, by, `Started ${type === 'incident' ? 'an incident update' : type === 'pir' ? 'the incident report' : 'a correction'} for ${parent.id}`); save(); return m;
  }
  const threadOf = (m) => { const root = m.thread || (m.type === 'incident' ? m.id : null); return root ? st().msgs.filter((x) => (x.thread || (x.type === 'incident' ? x.id : null)) === root || (x.type === 'pir' && x.parent === root)).sort((a, b) => (a.sentAt || a.created) - (b.sentAt || b.created)) : []; };
  const pirDue = (root) => { let t = root.resolvedAt, n = 0; while (n < 5) { t += DAY; const d = new Date(t + HOUR).getUTCDay(); if (d !== 0 && d !== 6) n++; } return t; };

  /* ---------- actions ---------- */
  const CONSENT_WORDING = 'I agree to receive product news and launches from MTN Cloud by email. I can withdraw this at any time.';
  const A = {
    save(m, patch, by) { if (!['draft', 'changes'].includes(m.status)) return { ok: false, error: 'This notice is already with approvers or sent.' }; Object.assign(m, patch); const e = staffMe(); if (e) { m.editors = [...new Set([...(m.editors || []), e.email])]; } save(); return { ok: true }; },
    refill(m) { Object.assign(m, tplOf(m)(m)); save(); return { ok: true }; },
    clearer(m) { let n = 0; ['subject', 'body', 'motd', 'sms'].forEach((k) => { Object.keys(JARGON).forEach((j) => { const re = new RegExp(`\\b${j.replace('/', '\\/')}\\b`, 'gi'); if (re.test(m[k])) { m[k] = m[k].replace(re, JARGON[j]); n++; } }); }); save(); return { ok: true, n }; },
    submit(m, by) {
      if (!['draft', 'changes'].includes(m.status)) return { ok: false, error: 'This notice was already submitted.' };
      if (blocked(m)) return { ok: false, error: 'Fix the blocking checks first.' };
      const old = m.steps || [], h = hashText(m), snap = m.versions[m.versions.length - 1];
      m.steps = buildSteps(m).map((s) => { const o = old.find((x) => x.k === s.k && x.st === 'approved' && x.hash === h); return o ? Object.assign(s, { st: 'approved', by: o.by, at: o.at, hash: h }) : s; });
      if (!snap || hashText(snap) !== h || snap.at < (m.submitted || 0)) m.versions.push(snapshot(m, by)); m.submitted = now(); m.status = 'review'; log(m, by, old.length ? 'Resubmitted for approval' : 'Submitted for approval'); activate(m);
      if (activeGroup(m) === undefined) finishApproval(m); save(); return { ok: true };
    },
    withdraw(m, by) { if (!['review', 'changes', 'draft', 'scheduled'].includes(m.status)) return { ok: false, error: 'Too late to withdraw it.' }; m.status = 'withdrawn'; log(m, by, 'Withdrew the notice'); save(); return { ok: true }; },
    // A member decides only while active and holding the Approver role (or Communications manager).
    canDecide(m, k, who) { const g = P().groups[k]; if (!g || !g.members.some((x) => x.e === who.e)) return false; if (!window.Staff) return true; const u = window.Staff.userOf(who.e); return !!u && u.status === 'active' && window.Staff.perms(u).includes('comms.approve'); },
    decide(m, k, verdict, comment, who) {
      const s = m.steps.find((x) => x.k === k && x.st === 'pending'); if (!s || m.status !== 'review') return { ok: false, error: 'Nothing is waiting on this group.' };
      if (!A.canDecide(m, k, who)) return { ok: false, error: `Only members of "${P().groups[k].n}" can decide this step.` };
      if (who.e && (who.e === m.authorEmail || (m.editors || []).includes(who.e)) || (!m.authorEmail && who.n === m.author)) return { ok: false, error: 'You wrote or edited this notice, so someone else must approve it.' };
      // One person decides at most one step of a notice, so several approver groups always mean several people.
      if (verdict === 'approve' && m.steps.some((x) => x.st === 'approved' && x.byEmail === who.e)) return { ok: false, error: 'You already approved another step of this notice. A different person must approve this one.' };
      if (verdict !== 'approve' && !String(comment || '').trim()) return { ok: false, error: 'Say what needs to change.' };
      if (comment) m.comments.push({ at: now(), who: who.n, k, txt: String(comment).trim() });
      if (verdict === 'approve') { s.st = 'approved'; s.by = who.n; s.byEmail = who.e; s.at = now(); s.hash = hashText(m); log(m, who.n, `Approved as ${P().groups[k].n}`); if (activeGroup(m) === undefined) finishApproval(m); else activate(m); }
      else if (verdict === 'changes') { s.st = 'changes'; s.by = who.n; s.at = now(); m.steps.forEach((x) => { if (x.st === 'pending' && x !== s) x.st = 'waiting'; }); m.status = 'changes'; log(m, who.n, `Asked for changes as ${P().groups[k].n}`); }
      else { s.st = 'rejected'; m.status = 'rejected'; log(m, who.n, `Rejected as ${P().groups[k].n}`); }
      save(); return { ok: true };
    },
    sendNow(m, by) { if (m.status !== 'scheduled') return { ok: false, error: 'Only a scheduled notice can be sent early.' }; dispatch(m, by); save(); return { ok: true }; },
    incUpdate(m, stage, by) { const m2 = follow(m, 'incident', { stage, resolved: stage === 'resolved', thread: m.thread || m.id, win: { start: m.win.start, end: stage === 'resolved' ? now() : m.win.end }, sev: m.sev }, by); return { ok: true, m: m2 }; },
    pir(m, by) { const m2 = follow(m, 'pir', { thread: m.id }, by); return { ok: true, m: m2 }; },
    correct(m, by) { const m2 = follow(m, 'correction', {}, by); return { ok: true, m: m2 }; },
    ndpc(m, ref, by) { if (!String(ref || '').trim()) return { ok: false, error: 'Enter the filing reference.' }; m.ndpc = { filed: true, ref: String(ref).trim(), at: now(), by }; log(m, by, `Recorded the NDPC filing ${m.ndpc.ref}`); save(); return { ok: true }; },
    logCall(m, tid, note, by) { m.calls = m.calls || {}; m.calls[tid] = { at: now(), note: String(note || '').trim() || 'Spoke to the customer', by }; log(m, by, `Logged a call to ${tenant(tid) ? tenant(tid).n : tid}`); save(); return { ok: true }; },
    remNow(m, i, by) { const r = m.reminders[i]; if (r && r.st === 'scheduled') { sendReminder(m, r); log(m, by, 'Sent a reminder early'); save(); } return { ok: true }; },
    remSkip(m, i, by) { const r = m.reminders[i]; if (r && r.st === 'scheduled') { r.st = 'skipped'; log(m, by, 'Skipped a reminder'); save(); } return { ok: true }; },
    recall(m, by) { m.recalled = true; log(m, by, 'Took the banner down'); save(); return { ok: true }; },
    review(m, by) { m.postReview = 'done'; log(m, by, 'Reviewed after sending (fast track)'); save(); return { ok: true }; },
    tplPropose(type, note, by) { const S = st(); if (!String(note || '').trim()) return { ok: false, error: 'Say what should change.' }; S.tplReq.unshift({ id: 'TPL-' + (S.tplReq.length + 11), type, note: String(note).trim(), by, at: now(), steps: { comms: 'pending', legal: 'pending' }, st: 'pending' }); log(null, by, `Proposed a change to the ${TYPES[type] ? TYPES[type].n : type} template`); save(); return { ok: true }; },
    tplDecide(id, k, ok, who) { const r = st().tplReq.find((x) => x.id === id); if (!r || r.steps[k] !== 'pending') return { ok: false, error: 'Nothing to decide.' }; if (!A.canDecide(null, k, who)) return { ok: false, error: 'You are not in this approver group.' }; r.steps[k] = ok ? 'approved' : 'rejected'; if (!ok) r.st = 'rejected'; else if (r.steps.comms === 'approved' && r.steps.legal === 'approved') { r.st = 'approved'; st().tplVer[r.type] = (st().tplVer[r.type] || 3) + 1; } log(null, who.n, `${ok ? 'Approved' : 'Rejected'} ${r.id} as ${P().groups[k].n}`); save(); return { ok: true }; },
    // Every value has limits. The breach clock and the notice periods belong to Legal: only a member of the Legal
    // group may change them. Everything else needs the Communications admin right.
    savePolicy(p, by) {
      const q = P(), me_ = staffMe(), legal = !!me_ && staffCan('comms.approve') && P().groups.legal.members.some((x) => x.e === me_.email);
      const changes = [];
      for (const k of Object.keys(BOUNDS)) { if (p[k] == null || p[k] === '' || +p[k] === q[k]) continue; const v = +p[k], [lo, hi] = BOUNDS[k]; if (!Number.isFinite(v) || v < lo || v > hi) return { ok: false, error: `${k} must be between ${lo} and ${hi}.` }; if (LEGAL_KEYS.includes(k) ? !legal : !staffCan('comms.admin')) return { ok: false, error: LEGAL_KEYS.includes(k) ? 'The breach clock belongs to Legal. A member of the Legal group changes it.' : 'Your role cannot change this setting.' }; changes.push([k, q[k], v]); }
      if (p.notice && Object.keys(p.notice).length) { if (!legal) return { ok: false, error: 'Notice periods belong to Legal. A member of the Legal group changes them.' }; for (const [k, v] of Object.entries(p.notice)) { if (!(+v >= (TYPES[k] ? TYPES[k].notice : 0))) return { ok: false, error: `A notice period cannot be shorter than the standard ${TYPES[k] ? TYPES[k].notice : 0} hours.` }; } }
      changes.forEach(([k, a, b]) => { q[k] = b; M.audit(by, `Changed ${k} from ${a} to ${b}`, null, Date.now(), { app: 'comms', action: 'comms.policy', target: k, before: a, after: b }); });
      if (p.notice) Object.assign(q.notice, p.notice);
      log(null, by, 'Changed communications policy'); save(); return { ok: true };
    },
    // Members of an approver group must be active staff who hold the Approver role. Legal, DPO and Head groups are
    // changed only by a staff access admin.
    setMembers(k, emails, names, by) {
      const g = P().groups[k]; if (!g) return { ok: false, error: 'Unknown group.' };
      if (PROTECTED.includes(k) ? !staffCan('staff.admin') : !staffCan('comms.admin')) return { ok: false, error: PROTECTED.includes(k) ? `${g.n} is owned outside Communications. A staff access admin changes it.` : 'Your role cannot change approver groups.' };
      const bad = emails.find((e) => { const u = window.Staff && window.Staff.userOf(e); return !u || u.status !== 'active' || !window.Staff.perms(u).includes('comms.approve'); });
      if (bad) return { ok: false, error: `${bad} must be active and hold the Approver role in Communications before joining a group.` };
      const before = g.members.map((x) => x.e).join(', '); g.members = emails.map((e, i) => ({ e, n: names[i] }));
      M.audit(by, `Changed members of ${g.n}`, null, Date.now(), { app: 'comms', action: 'comms.group', target: k, before, after: emails.join(', ') }); save(); return { ok: true };
    },
    advance(ms) { st().off = (st().off || 0) + ms; tick(); save(); },
    resetClock() { st().off = 0; save(); },
    /* the customer side */
    ack(m, tid, by) { m.acks = m.acks || {}; if (!m.acks[tid]) { m.acks[tid] = { by, at: now() }; log(m, by, `Acknowledged for ${tenant(tid) ? tenant(tid).n : tid}`); save(); } return { ok: true }; },
    dismiss(m, tid) { st().dismissed[tid + '|' + m.id] = true; save(); },
    // Who we contact: changed by people who manage the tenant's people.
    setPref(a, patch) { if (!M.can('people.manage', a)) return { ok: false, error: 'Your role cannot change who we contact.' }; const S = st(), cur = S.prefs[a.id] || {}, t = tenant(a.id); delete patch.mkt; S.prefs[a.id] = Object.assign({ contacts: JSON.parse(JSON.stringify(t.contacts)), mkt: t.mkt }, cur, patch); M.audit(M.who() ? M.who().name : 'Customer', 'Changed who we contact', a, Date.now(), { app: 'comms', action: 'comms.contacts' }); save(); return { ok: true }; },
    // Marketing consent is personal (NDPA 2023): each person gives or withdraws their own, recorded with the time and wording.
    setConsent(a, on) { const w = M.who(); if (!w || !M.memberOf(a, w.email)) return { ok: false, error: 'Sign in first.' }; const S = st(), cur = (S.prefs[a.id] = S.prefs[a.id] || {}); cur.consent = cur.consent || {}; cur.consent[w.email] = { on: !!on, at: Date.now(), wording: CONSENT_WORDING }; M.audit(w.name, `${on ? 'Gave' : 'Withdrew'} consent to product news`, a, Date.now(), { app: 'comms', action: 'consent.' + (on ? 'given' : 'withdrawn'), target: w.email }); M.ev('consent.' + (on ? 'given' : 'withdrawn'), a, { email: w.email }); save(); return { ok: true }; },
    consentOf(tid, email) { const c = ((st().prefs[tid] || {}).consent || {})[email]; return !!(c && c.on); },
  };

  /* ---------- what a customer sees ---------- */
  const sentTo = (a) => st().msgs.filter((m) => m.status === 'sent' && (m.sentTo || []).includes(a.id)).sort((x, y) => y.sentAt - x.sentAt);
  const bannerEnd = (m) => (m.type === 'incident' ? (m.resolved ? m.sentAt + HOUR : null) : m.type === 'maint' ? m.win.end : m.type === 'security' || m.type === 'launch' ? m.sentAt + 14 * DAY : m.win.start);
  const live = (m) => m.status === 'sent' && m.ch.banner && !m.recalled && !m.superseded && now() >= m.sentAt && (!bannerEnd(m) || now() < Math.max(bannerEnd(m), m.sentAt + HOUR));
  const prio = (m) => ({ incident: 3, security: 2, maint: 1 }[m.type] || 0);
  const liveFor = (a) => sentTo(a).filter((m) => live(m) && !st().dismissed[a.id + '|' + m.id]).sort((x, y) => prio(y) - prio(x));
  const dir0 = (a) => tenant(a.id);
  function banners(a) {
    if (!dir0(a)) return '';
    return liveFor(a).slice(0, 3).map((m) => { const sv = SEV[m.resolved ? 'resolved' : TYPES[m.type].sev], can = !['incident'].includes(m.type) || m.resolved; return `<div class="cm-bn cm-${sv[1]}" role="status">${ic(m.type === 'incident' && !m.resolved ? 'alert' : m.type === 'security' ? 'shield' : m.type === 'maint' ? 'clock' : m.resolved ? 'check' : 'info')}<div><b>${sv[0]}</b> ${esc(merge(m.motd, m, dir0(a)))} <a href="#/notices${m.ch.status && m.type === 'incident' ? '/status' : ''}">Details</a></div>${can ? `<button class="iconbtn" data-act="cm-dismiss" data-id="${m.id}" aria-label="Dismiss">${ic('x', 'ic-s')}</button>` : ''}</div>`; }).join('');
  }
  const waiting = (a) => (dir0(a) ? sentTo(a).filter((m) => ackReq(m) && !(m.acks || {})[a.id]).length : 0); // notices still to acknowledge
  const nav = (a) => !!dir0(a);
  const head = (t, s) => `<div class="page-h"><div><h1>${t}</h1><p>${s}</p></div></div>`;
  const tag = (m) => { const sv = SEV[m.resolved ? 'resolved' : TYPES[m.type].sev]; return `<span class="pill p-${sv[1]} no-dot">${m.type === 'security' && m.sev === 'major' ? 'Critical advisory' : sv[0]}</span>`; };
  function noticesTab(a) {
    const t = dir0(a), L = sentTo(a), up = L.filter((m) => ['maint', 'change', 'billing', 'policy'].includes(m.type) && m.win.start > now()).sort((x, y) => x.win.start - y.win.start);
    const card = (m) => { const ack = (m.acks || {})[a.id]; return `<section class="card card-b"><div class="row small faint" style="gap:8px">${tag(m)}<span>${esc(fW(m.sentAt))}</span><span class="mono">${m.id}</span></div><h3 style="margin:8px 0 4px;font-size:17px">${esc(merge(m.subject, m, t))}</h3><details><summary class="small" style="cursor:pointer;color:var(--in)">Read the notice</summary><div class="cm-em" style="margin-top:10px">${emailHtml(m, t, null, '')}</div></details>${ackReq(m) ? `<div class="row" style="margin-top:12px;gap:10px">${ack ? `<span class="pill p-ok">${ic('check', 'ic-s')} Acknowledged by ${esc(ack.by)}, ${esc(fW(ack.at))}</span>` : `<button class="btn btn-sm btn-primary" data-act="cm-ack" data-id="${m.id}">I've seen this</button><span class="small muted">Please confirm so we know it reached the right person.</span>`}</div>` : ''}${m.corrected ? `<p class="small" style="margin-top:8px;color:var(--wa)">${ic('alert', 'ic-s')} A correction was sent for this notice.</p>` : ''}</section>`; };
    return (up.length ? `<section class="card card-b" style="margin-bottom:16px"><h2 style="font-size:16px;margin-bottom:8px">Coming up</h2>${up.map((m) => `<div class="row small" style="padding:8px 0;border-top:1px solid var(--line);gap:12px"><span style="width:150px;flex:none"><b>${esc(fDay(m.win.start, { weekday: 'short', day: 'numeric', month: 'short' }))}</b></span><span style="flex:1">${esc(m.title)}</span>${tag(m)}</div>`).join('')}</section>` : '') + (L.length ? `<div class="stack">${L.map(card).join('')}</div>` : `<section class="card"><div class="empty">${ic('bell')}<b>No notices yet</b>Planned maintenance, incidents and changes that affect you will appear here and in your email.</div></section>`);
  }
  function threads() { const S = st(); return S.msgs.filter((m) => m.type === 'incident' && m.status === 'sent' && m.ch.status && !m.thread || (m.type === 'incident' && m.status === 'sent' && m.ch.status && m.thread === m.id)); }
  // Opens a new request already filled in with the incident, so support knows which one it is about.
  const affected = (r) => { const what = `${svcList(r)} in ${rgList(r)}`, cat = [[/storage|backup/i, 'Storage and backup'], [/network|vpn|load/i, 'Networking and VPN'], [/kubernetes/i, 'Kubernetes'], [/database/i, 'Database'], [/compute|virtual/i, 'Compute and VMs']].find(([k]) => k.test(what)); return '#/support/new?' + new URLSearchParams({ kind: 'technical', category: cat ? cat[1] : '', subject: `Affected by the issue with ${what}`, desc: `About service issue ${r.id}.\nWhat we are seeing: ` }); };
  function statusTab(a) {
    const roots = threads().filter((r, i, arr) => arr.findIndex((x) => x.id === r.id) === i), open = [], done = [];
    roots.forEach((r) => { const th = st().msgs.filter((x) => (x.thread || x.id) === r.id && x.type === 'incident' && x.status === 'sent').sort((x, y) => x.sentAt - y.sentAt); (th.some((x) => x.resolved) ? done : open).push({ r, th }); });
    const card = ({ r, th }) => { const last = th[th.length - 1], res = last.resolved, pir = st().msgs.find((x) => x.type === 'pir' && x.parent === r.id && x.status === 'sent'); return `<section class="card card-b"><div class="row" style="gap:8px;margin-bottom:6px"><span class="pill p-${res ? 'ok' : 'er'}">${res ? 'Resolved' : STAGES[last.stage || 'investigating']}</span><b>${esc(svcList(r))} in ${esc(rgList(r))}</b></div><ol class="cm-thr">${th.slice().reverse().map((x) => `<li><b class="small">${STAGES[x.stage || (x.resolved ? 'resolved' : 'investigating')]}</b> <span class="small faint">${esc(fW(x.sentAt))}</span><div class="small muted">${esc(merge(x.motd, x, dir0(a)))}</div></li>`).join('')}</ol>${!res && last.nextUpd ? `<p class="small muted">${last.nextUpd < now() ? 'An update is due now.' : 'Next update ' + esc(rel(last.nextUpd)) + '.'} We update every ${P().cadenceMin} minutes until it is resolved.</p>` : ''}${pir ? `<details style="margin-top:8px"><summary class="small" style="cursor:pointer;color:var(--in)">Read the incident report</summary><div class="cm-em" style="margin-top:8px">${emailHtml(pir, dir0(a), null, '')}</div></details>` : res ? '<p class="small muted">An incident report follows within 5 working days.</p>' : ''}<p class="small" style="margin-top:8px"><a href="${esc(affected(r))}">${res ? 'Still affected? Tell us' : 'Tell us how this affects you'}</a></p></section>`; };
    const up = st().msgs.filter((m) => m.status === 'sent' && m.type === 'maint' && m.ch.status && m.win.end > now()).sort((x, y) => x.win.start - y.win.start);
    return `<div class="stack">${open.length ? open.map(card).join('') : `<section class="card card-b" style="display:flex;gap:12px;align-items:center">${ic('check')}<div><b>All systems operating normally</b><div class="small muted">No open incidents right now.</div></div></section>`}${up.length ? `<section class="card card-b"><h2 style="font-size:16px;margin-bottom:8px">Planned maintenance</h2>${up.map((m) => `<div class="row small" style="padding:8px 0;border-top:1px solid var(--line);gap:12px"><span style="width:200px;flex:none"><b>${esc(fW(m.win.start))}</b></span><span style="flex:1">${esc(svcList(m))} in ${esc(rgList(m))}</span></div>`).join('')}</section>` : ''}${done.length ? `<h2 style="font-size:16px;margin:8px 0 0">Recent incidents</h2>${done.map(card).join('')}` : ''}</div>`;
  }
  const receiveCard = (t) => `<section class="card card-b"><h2 style="font-size:16px;margin-bottom:8px">What you'll receive</h2><label class="chk small"><input type="checkbox" checked disabled> Service notices (maintenance, incidents, security, billing, terms). Required, can't be turned off.</label><label class="chk small" style="margin-top:8px"><input type="checkbox" data-cmpref="mkt" ${M.who() && A.consentOf(t.id, M.who().email) ? 'checked' : ''}> Product news and launches, for you. Optional: your own consent under NDPA 2023, which you can withdraw at any time.</label><label class="chk small" style="margin-top:8px"><input type="checkbox" checked disabled> SMS only for urgent issues, never between ${P().quietFrom}:00 and 0${P().quietTo}:00 unless critical.</label></section>`;
  function contactsTab(a) {
    const t = dir0(a), can = M.can('people.manage', a), roleOpts = (cur) => Object.entries(ROLES).map(([k, l]) => `<option value="${k}" ${cur === k ? 'selected' : ''}>${l.replace(' contacts', '').replace(' sponsors', '')}</option>`).join('');
    return `<div class="grid2"><section class="card card-b"><h2 style="font-size:16px">Who we contact</h2><p class="small muted" style="margin-bottom:10px">Keep this up to date so the right people hear from us. ${can ? '' : 'Only Owners and Administrators can change it.'}</p><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Contact</th><th>Role</th><th>SMS</th><th></th></tr></thead><tbody>${t.contacts.map((c, i) => `<tr><td class="small"><b>${esc(c.n)}</b><div class="tiny faint">${esc(c.e)}</div></td><td><select class="sel" data-cmpref="role" data-i="${i}" ${can ? '' : 'disabled'} aria-label="Role of ${esc(c.n)}">${roleOpts(c.role)}</select></td><td><input type="checkbox" data-cmpref="sms" data-i="${i}" ${c.noSms || c.role === 'billing' ? '' : 'checked'} ${can && c.role !== 'billing' ? '' : 'disabled'} aria-label="SMS to ${esc(c.n)}"></td><td style="text-align:right">${can && t.contacts.length > 1 ? `<button class="btn btn-sm btn-ghost" data-act="cm-rm" data-i="${i}">Remove</button>` : ''}</td></tr>`).join('')}</tbody></table></div>${can ? `<div style="margin-top:12px"><button class="btn btn-sm" data-act="cm-add">${ic('plus', 'ic-s')}Add a contact</button></div>` : ''}</section>
      <div class="stack">${receiveCard(t)}<section class="card card-b"><h2 style="font-size:16px;margin-bottom:8px">Your account manager</h2><div class="row"><span class="avatar">${esc(M.initials(t.am))}</span><div class="small"><b>${esc(t.am)}</b><div class="faint">Calls you if a critical notice isn't acknowledged.</div></div></div></section></div></div>`;
  }
  function render(a, parts, intro, email, unread) {
    const solo = a.type === 'individual', sub = (solo && parts[1] === 'contacts' ? '' : parts[1]) || 'notices', tabs = [['notices', 'Notices'], ['status', 'Service status'], ['email', 'Messages' + (unread && sub !== 'email' ? ` <span class="pill p-wa no-dot">${unread}</span>` : '')], ...(solo ? [] : [['contacts', 'Who we contact']])];
    return head('Notifications', intro) + `<div class="tabs" role="tablist">${tabs.map(([k, l]) => `<a role="tab" href="#/notices/${k}" aria-selected="${sub === k}">${l}</a>`).join('')}</div>` + (sub === 'status' ? statusTab(a) : sub === 'email' ? email() + (solo ? `<div style="margin-top:16px">${receiveCard(dir0(a))}</div>` : '') : sub === 'contacts' ? contactsTab(a) : noticesTab(a));
  }
  function act(name, el, a) {
    const who = () => (M.who() ? M.who().name || M.who().email : 'Customer');
    switch (name) {
      case 'cm-ack': { const m = byId(el.dataset.id); if (m) { A.ack(m, a.id, who()); M.toast('Thank you', 'We have recorded that you saw this.', 'check'); M.render(); } return true; }
      case 'cm-dismiss': { const m = byId(el.dataset.id); if (m) { A.dismiss(m, a.id); M.render(); } return true; }
      case 'cm-rm': { const t = dir0(a), c = JSON.parse(JSON.stringify(t.contacts)); c.splice(+el.dataset.i, 1); A.setPref(a, { contacts: c }); M.toast('Contact removed', '', 'check'); M.render(); return true; }
      case 'cm-add': M.modal('Add a contact', `<div class="stack-s"><div class="field"><label class="label" for="cn">Name</label><input class="inp" id="cn" name="n" required placeholder="Security operations"></div><div class="field"><label class="label" for="ce">Email</label><input class="inp" id="ce" name="e" type="email" required placeholder="soc@company.ng"></div><div class="field"><label class="label" for="cr">Role</label><select class="sel" id="cr" name="r">${Object.entries(ROLES).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></div></div>`, { submitLabel: 'Add', onSubmit: (fd) => { const c = JSON.parse(JSON.stringify(dir0(a).contacts)); c.push({ n: fd.get('n'), e: fd.get('e'), role: fd.get('r') }); A.setPref(a, { contacts: c }); M.toast('Contact added', 'They will get notices for their role.', 'users'); M.render(); } }); return true;
      default: return false;
    }
  }
  document.addEventListener('change', (e) => {
    const el = e.target; if (!el.matches || !el.matches('[data-cmpref]')) return; const a = M.me(); if (!a) return; const t = dir0(a); if (!t) return;
    if (el.dataset.cmpref === 'mkt') { A.setConsent(a, el.checked); M.toast('Preference saved', el.checked ? 'You will get product news.' : 'No more product news.', 'check'); M.render(); return; }
    const c = JSON.parse(JSON.stringify(t.contacts)), i = +el.dataset.i; if (el.dataset.cmpref === 'role') c[i].role = el.value; else c[i].noSms = !el.checked;
    A.setPref(a, { contacts: c }); M.toast('Saved', 'Your contacts were updated.', 'check'); M.render();
  });

  /* ---------- seed: a believable week ---------- */
  function seed(S) {
    const mk = (type, f) => { const m = blank(type, { author: 'Ifeoma Nnaji' }); f(m); S.msgs.unshift(m); return m; };
    const approveAll = (m, from, by) => { m.steps = buildSteps(m); m.steps.forEach((s, i) => { s.st = 'approved'; s.at = from + i * HOUR; s.by = S.policy.groups[s.k].members[0].n; s.hash = hashText(m); }); };
    mk('policy', (m) => { m.created = now() - 2 * HOUR; });
    const b = mk('billing', (m) => { m.created = now() - 12 * DAY; m.win.start = now() + 23 * DAY; m.win.end = m.win.start + HOUR; Object.assign(m, TPL.billing(m)); approveAll(m, now() - 9 * DAY); m.versions = [snapshot(m, 'Ifeoma Nnaji')]; m.status = 'review'; });
    const l = mk('launch', (m) => { m.title = 'GPU instances (NVIDIA L40S) in Lagos'; Object.assign(m, TPL.launch(m)); m.created = now() - 3 * DAY; approveAll(m, now() - DAY); m.versions = [snapshot(m, 'Ifeoma Nnaji')]; m.status = 'scheduled'; const d = new Date(now() + HOUR + HOUR); d.setUTCHours(9, 0, 0, 0); m.sched = { mode: 'at', at: d.getTime() <= now() ? d.getTime() + DAY : d.getTime() }; makeBrief(m, true); });
    const c = mk('change', (m) => { m.win.start = now() + 120 * DAY; m.win.end = m.win.start + HOUR; m.title = 'Ubuntu 20.04 images retire on ' + dmy(m.win.start); Object.assign(m, TPL.change(m)); m.body = m.body.replace("Existing resources keep running, but you won't be able to create new ones from this version after the date.", 'We guarantee your existing servers will never be affected.'); m.created = now() - 4 * DAY; m.steps = buildSteps(m); m.versions = [snapshot(m, 'Ifeoma Nnaji')]; m.status = 'changes'; m.submitted = now() - 3 * DAY; m.steps[0].st = 'approved'; m.steps[0].by = 'Chinedu Okoro'; m.steps[0].at = now() - 3 * DAY; m.steps.filter((s) => s.g === 1).forEach((s) => { s.st = s.k === 'legal' ? 'changes' : 'approved'; s.at = now() - 26 * HOUR; s.by = S.policy.groups[s.k].members[0].n; }); m.comments.push({ at: now() - 26 * HOUR, who: 'Adaora Nwankwo', k: 'legal', txt: 'Please remove "We guarantee your existing servers will never be affected". We can\'t promise that for an end-of-life OS. Say existing resources keep running but get no security updates.' }, { at: now() - 25 * HOUR, who: 'Lola Fashola', k: 'comms', txt: "Approved from my side once Legal's point is fixed. The subject line is good." }); });
    const inc = mk('incident', (m) => { m.created = now() - 90 * MIN; m.win.start = now() - 100 * MIN; m.win.end = now() + HOUR; m.ref = 'INC0091544'; Object.assign(m, TPL.incident(m)); m.steps = buildSteps(m); m.steps[0].st = 'approved'; m.steps[0].by = 'Bola Adeyemi'; m.steps[0].at = now() - 82 * MIN; m.steps[0].hash = hashText(m); m.versions = [snapshot(m, 'Ifeoma Nnaji')]; m.sentAt = now() - 80 * MIN; });
    const mt = mk('maint', (m) => { m.created = now() - 20 * HOUR; m.body = m.body.replace('to improve performance and reliability.', 'to improve performance and reliability. This upgrades the Ceph OSD firmware, so I/O may pause during live migration of placement groups.'); m.steps = buildSteps(m); m.versions = [snapshot(m, 'Ifeoma Nnaji')]; m.status = 'review'; m.submitted = now() - 19 * HOUR; m.steps[0].st = 'approved'; m.steps[0].by = 'Chinedu Okoro'; m.steps[0].at = now() - 18 * HOUR; m.steps[0].hash = hashText(m); m.steps[1].st = 'pending'; m.steps[1].since = now() - 19 * HOUR; m.steps[1].due = now() - 15 * HOUR; });
    const sa = mk('security', (m) => { m.sev = 'major'; m.created = now() - 35 * MIN; m.win.start = now() - 3 * HOUR; m.win.end = m.win.start + HOUR; Object.assign(m, TPL.security(m)); m.ch.sms = true; m.body = m.body.replace('## What you need to do', 'A public proof of concept is on github.com, so please act quickly.\n\n## What you need to do'); m.steps = buildSteps(m); m.versions = [snapshot(m, 'Ifeoma Nnaji')]; m.status = 'review'; m.submitted = now() - 30 * MIN; m.steps.forEach((s) => { s.st = 'pending'; s.since = now() - 30 * MIN; s.due = now() + 90 * MIN; }); });
    // the billing notice already went out last week; the incident went out 80 minutes ago
    [b, inc].forEach((m) => { m.status = 'review'; });
    b.steps.forEach((s) => (s.st = 'approved')); b.status = 'scheduled'; b.sched = { mode: 'approved', at: null }; dispatch(b); b.sentAt = now() - 7 * DAY; b.stats.delivered = Math.max(0, b.stats.recipients - 2); b.stats.bounced = 2;
    S.off = 0; inc.status = 'scheduled'; dispatch(inc); inc.sentAt = now() - 25 * MIN; inc.nextUpd = inc.sentAt + P().cadenceMin * MIN; inc.postReview = 'pending'; inc.stats.smsHeld = null;
    S.audit = [];
    [[b, 'Ifeoma Nnaji', 'Sent to customers'], [l, 'Ifeoma Nnaji', 'Approved and scheduled'], [c, 'Adaora Nwankwo', 'Asked for changes as Legal and regulatory'], [inc, 'Ifeoma Nnaji', 'Sent under incident fast track'], [mt, 'Ifeoma Nnaji', 'Submitted for approval'], [sa, 'Ifeoma Nnaji', 'Submitted a critical security advisory']].forEach(([m, who, w]) => log(m, who, w));
  }

  /* On staff pages every action checks the staff right inside the engine, not only in the screen. */
  const NEED = { save: 'comms.author', refill: 'comms.author', clearer: 'comms.author', submit: 'comms.author', withdraw: 'comms.author', sendNow: 'comms.author', incUpdate: 'comms.author', pir: 'comms.author', correct: 'comms.author', ndpc: 'comms.author', logCall: 'comms.author', remNow: 'comms.author', remSkip: 'comms.author', recall: 'comms.author', tplPropose: 'comms.author', decide: 'comms.approve', review: 'comms.approve', tplDecide: 'comms.approve' };
  const gate = (k, fn) => function () { if (window.Staff && window.Staff.me && window.Staff.me() && !staffCan(NEED[k])) return { ok: false, error: 'Your role in Communications cannot do this.' }; return fn.apply(this, arguments); };
  Object.keys(NEED).forEach((k) => { if (A[k]) A[k] = gate(k, A[k]); });
  // The demo clock moves only while the demo shortcuts are visible.
  const adv0 = A.advance, rst0 = A.resetClock; A.advance = (ms) => (M.demoVisible() ? adv0(ms) : undefined); A.resetClock = () => (M.demoVisible() ? rst0() : undefined);
  const newMsgGated = (type, by) => (window.Staff && !staffCan('comms.author') ? null : newMsg(type, by));
  window.Comms = { commsLog, TYPES, STAGES, SEV, ST, SVC, ROLES, RG, GROUPS0, JARGON, FIELDS, DTYPES, BREACH_SECTIONS, st, P, now, A, dir, tenant, audience, merge, md, emailHtml, plainText, checks, blocked, route, buildSteps, activeGroup, makeBrief, tplOf, blank, newMsg: newMsgGated, byId, threadOf, pirDue, ackReq, ackRows, urgent, quiet, next7, sendAt, inFreeze, noticeNeed, seqOffsets, acted, live, sentTo, tick, svcList, rgList, fW, fWt, fWd, fDay, fmtDur, rel, toInput, fromInput, tag, waiting, nav, banners, render, act, threads, hash, HOUR, DAY, MIN, log };
})();
