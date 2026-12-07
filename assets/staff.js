/* MTN staff identity. Staff exist only in MTN's corporate directory (Microsoft Entra ID, simulated). They sign in once,
   with a second step, and every back-office app trusts that sign-in.

   Two levels of access:
   - Level 1, Staff access: an access package says which apps a person may open. Packages carry no rights inside apps.
   - Level 2, inside each app: the app publishes its roles (APP_ROLES). A person gets an app role from a directory
     group (a group mapping), from the app's own admin (a direct grant), or for a few hours (temporary access).

   ONE function, access(u), works out what a person holds from all of those sources. Everything else uses it:
   the screens, separation of duties, the access review, the last-admin rule, app guards and the staff pools in
   the desk, onboarding and Communications. Every change goes through tryChange(), which refuses it if it would
   break a separation-of-duties rule, leave no staff access admin, or take away your own admin right.

   This runs in the browser for the demo. A real build moves each function behind a server API, with the same checks. */
(function () {
  'use strict';
  const M = window.MTN, { esc, ic, uid } = M;
  const DOMAIN = 'mtncloud.ng';
  // Placeholder: the business decides these numbers. Listed in CHANGES.md.
  const STAFF_LIMITS = { codeFails: 5, lockMinutes: 15, tempMaxHours: 24, reviewDays: 14, sessionHours: 8, idleMinutes: 30 };

  const PERMS = [
    ['verify.review', 'Review and decide business verifications'],
    ['verify.view', 'See signup reviews, read only'],
    ['finance.decide', 'Decide invoicing and spend limit requests, run month-end billing, issue credits'],
    ['finance.view', 'See invoices, requests and billing runs, read only'],
    ['tenants.view', 'See tenants and their spend limits'],
    ['tenants.budget', 'Change a tenant spend limit by hand, write notes, set the account manager'],
    ['tenants.suspend', 'Suspend or reactivate a customer account'],
    ['tenants.export', 'Export the customer list'],
    ['platform.view', 'See platform operations: the event stream and integration health'],
    ['platform.manage', 'Pause integrations, replay failed deliveries, test connections'],
    ['insights.view', 'See marketing and product analytics, counts only'],
    ['support.l1', 'Triage and route support tickets'],
    ['support.work', 'Work tickets in a resolver group'],
    ['support.lead', 'Team lead: reassign, team board, ratings'],
    ['support.duty', 'Duty manager: breaches, escalations and major incidents'],
    ['support.admin', 'Edit support rules, SLA targets and calendars'],
    ['onboarding.view', 'See onboarding engagements, read only'],
    ['onboarding.deliver', 'Do the onboarding work: sessions, mobilisation, milestones, handover pack'],
    ['onboarding.design', 'Write and sign off the design (architects)'],
    ['onboarding.manage', 'Run guided onboarding: qualify, assign the team, issue order forms, release the handover'],
    ['comms.view', 'See notices, read only'],
    ['comms.author', 'Write customer notices: compose, run the checks, submit, send approved notices'],
    ['comms.approve', 'Approve or return customer notices for the approver groups you belong to'],
    ['comms.admin', 'Edit communications policy (not the legal settings), templates and approver groups'],
    ['access.desk', 'Give people roles in the Support desk'],
    ['access.verification', 'Give people roles in Verification'],
    ['access.billing', 'Give people roles in Billing'],
    ['access.customers', 'Give people roles in Customers'],
    ['access.onboarding', 'Give people roles in Onboarding'],
    ['access.comms', 'Give people roles in Communications'],
    ['access.platform', 'Give people roles in Platform operations'],
    ['access.insights', 'Give people roles in Insights'],
    ['staff.admin', 'Manage staff access: people, packages, group mappings, directory sync, policy'],
    ['audit.read', 'Read the audit trail and the access log (auditors)'],
  ];
  // The only rights a package may carry. Everything else comes from app roles.
  const CENTRAL_PERMS = ['audit.read'];

  const APPS = [
    { id: 'customers', name: 'Customers', href: 'customers.html', icon: 'building', group: 'Customers', desc: 'Every customer tenant: spend limit, billing, people, tickets and setup steps' },
    { id: 'verification', name: 'Verification', href: 'verification.html', icon: 'shield', group: 'Customers', desc: 'Review and decide business signups, and the risk rules behind the score' },
    { id: 'billing', name: 'Billing', href: 'billing.html', icon: 'receipt', group: 'Money', desc: 'Invoicing applications, spend limit requests, invoices, credits and month-end billing' },
    { id: 'desk', name: 'Support desk', href: 'desk.html', icon: 'life', group: 'Support', desc: 'Tickets, queues, SLA clocks, incidents, rules and policy' },
    { id: 'insights', name: 'Insights', href: 'insights.html', icon: 'gauge', group: 'Insights', desc: 'Marketing and product analytics. Read only, no customer details' },
    { id: 'comms', name: 'Communications', href: 'comms.html', icon: 'bell', group: 'Customers', desc: 'Notices to customers: maintenance, incidents, security, billing and breach. Checks, approval, sending and follow-through' },
    { id: 'onboarding', name: 'Onboarding', href: 'onboarding.html', icon: 'rocket', group: 'Customers', desc: 'Guided onboarding for businesses: intake, design, order form, delivery, handover' },
    { id: 'platform', name: 'Platform operations', href: 'platform.html', icon: 'server', group: 'Platform', desc: 'Event stream, failed deliveries and the health of the connected systems' },
    { id: 'access', name: 'Staff access', href: 'staff-access.html', icon: 'users', group: 'Admin', desc: 'People, access packages, group mappings, directory sync, sign-in policy and the access log' },
    { id: 'cloud', name: 'Cloud console, master tenant', href: '', icon: 'cloud', group: 'Platform', desc: 'Morpheus for MTN operations. Customer tenants open only through an approved ticket. Not part of this demo.' },
  ];
  // Level 2: each app publishes its own roles. [id, name, what it allows, rights]
  const APP_ROLES = {
    desk: [['l1', 'Support L1', 'Triage and route tickets', ['support.l1']], ['l2', 'Support L2', 'Work tickets in a resolver group', ['support.work']], ['l3', 'Support L3', 'Work escalations in a resolver group', ['support.work']], ['lead', 'Team lead', 'Reassign, team board, ratings', ['support.lead', 'support.l1', 'support.work']], ['duty', 'Duty manager', 'Breaches, escalations and major incidents', ['support.duty', 'support.lead', 'support.l1', 'support.work']], ['admin', 'Support admin', 'Edit routing rules, SLA targets and calendars, and give people desk roles', ['support.admin', 'access.desk']]],
    verification: [['viewer', 'Viewer', 'See signup reviews, read only', ['verify.view']], ['reviewer', 'Reviewer', 'Decide business signups', ['verify.review']], ['lead', 'Risk lead', 'Reviewer, and gives people roles in Verification', ['verify.review', 'access.verification']]],
    billing: [['viewer', 'Viewer', 'See invoices and requests, read only', ['finance.view']], ['finance', 'Finance approver', 'Decide invoicing and spend limit requests, run month-end billing, issue credits', ['finance.decide']], ['lead', 'Finance lead', 'Finance approver, and gives people roles in Billing', ['finance.decide', 'access.billing']]],
    customers: [['viewer', 'Viewer', 'See tenants and their spend limits', ['tenants.view']], ['budget', 'Spend limit editor', 'Viewer, change the spend limit of a tenant, write notes', ['tenants.view', 'tenants.budget']], ['account', 'Account control', 'Spend limit editor, and suspend or reactivate a tenant', ['tenants.view', 'tenants.budget', 'tenants.suspend']], ['lead', 'Customers lead', 'Account control, export the list, and gives people roles in Customers', ['tenants.view', 'tenants.budget', 'tenants.suspend', 'tenants.export', 'access.customers']]],
    onboarding: [['viewer', 'Viewer', 'See engagements, read only', ['onboarding.view']], ['architect', 'Cloud architect', 'Write the design, validate and run sessions', ['onboarding.deliver', 'onboarding.design']], ['engineer', 'Delivery engineer', 'Mobilise, build, milestones and the handover pack', ['onboarding.deliver']], ['manager', 'Onboarding manager', 'Qualify, issue order forms, release handovers', ['onboarding.manage', 'onboarding.deliver', 'onboarding.design']], ['lead', 'Onboarding lead', 'Manager, and gives people roles in Onboarding', ['onboarding.manage', 'onboarding.deliver', 'onboarding.design', 'access.onboarding']]],
    comms: [['viewer', 'Viewer', 'See notices, read only', ['comms.view']], ['author', 'Author', 'Write, check, submit and follow up notices', ['comms.author']], ['approver', 'Approver', 'Approve notices for the groups they belong to', ['comms.approve']], ['manager', 'Communications manager', 'Author and approver, policy, templates and approver groups, and gives people roles in Communications', ['comms.author', 'comms.approve', 'comms.admin', 'access.comms']]],
    platform: [['viewer', 'Viewer', 'See the event stream and integration health', ['platform.view']], ['operator', 'Operator', 'Viewer, and pause integrations and replay failed deliveries', ['platform.view', 'platform.manage']], ['lead', 'Platform lead', 'Operator, and gives people roles in Platform operations', ['platform.view', 'platform.manage', 'access.platform']]],
    insights: [['viewer', 'Analyst', 'See analytics. No customer details', ['insights.view']], ['lead', 'Insights lead', 'Analyst, and gives people roles in Insights', ['insights.view', 'access.insights']]],
    access: [['admin', 'Staff access admin', 'People, packages, group mappings, directory, sign-in policy and the access log', ['staff.admin', 'audit.read']]],
  };
  const roleDef = (appId, rid) => (APP_ROLES[appId] || []).find((x) => x[0] === rid);
  // An admin role gives roles to others. Only a staff access admin can hand one out, and nobody can request one for a few hours.
  const isAdminRole = (appId, rid) => { const r = roleDef(appId, rid); return !!r && r[3].some((p) => p === 'staff.admin' || p.startsWith('access.')); };
  // Rights that need two approvers when lent as temporary access.
  const PRIVILEGED = ['finance.decide', 'verify.review', 'tenants.suspend', 'tenants.budget', 'platform.manage', 'comms.approve', 'support.admin', 'support.duty'];

  // Level 1: access packages. They open apps and nothing else (plus, for auditors, the right to read the audit trail).
  const defaultPackages = () => ({
    risk: { name: 'Risk and compliance', desc: 'Opens Verification.', apps: ['verification'], perms: [], morpheus: '' },
    finance: { name: 'Finance', desc: 'Opens Billing and Customers.', apps: ['billing', 'customers'], perms: [], morpheus: '' },
    cloud: { name: 'Cloud operations', desc: 'Opens Customers and Platform operations. The master tenant, not customer tenants.', apps: ['customers', 'platform', 'cloud'], perms: [], morpheus: 'Operator (master tenant only; customer tenants through a ticket grant)' },
    support: { name: 'Support desk team', desc: 'Opens the Support desk. The role there (L1, L2 and so on) comes from a group mapping or the support admin.', apps: ['desk'], perms: [], morpheus: '' },
    onboarding: { name: 'Onboarding team', desc: 'Opens Onboarding. The role there comes from a group mapping or the onboarding lead.', apps: ['onboarding'], perms: [], morpheus: '' },
    comms: { name: 'Communications team', desc: 'Opens Communications. The role there comes from a group mapping or the Communications manager.', apps: ['comms'], perms: [], morpheus: '' },
    insights: { name: 'Product and marketing analytics', desc: 'Opens Insights. Never customer details.', apps: ['insights'], perms: [], morpheus: '' },
    auditor: { name: 'Auditor', desc: 'Every app except the support desk, read only, and the audit trail.', apps: ['customers', 'verification', 'billing', 'onboarding', 'comms', 'platform', 'insights', 'access'], perms: ['audit.read'], morpheus: '' },
    staffadmin: { name: 'Staff access admin', desc: 'MTN IT security. Opens Staff access.', apps: ['access'], perms: [], morpheus: 'Administrator (master tenant only)' },
    demoadmin: { name: 'Demo administrator', desc: 'For demonstrations only. Opens every app with the top role in each. Must not exist in production.', apps: APPS.map((a) => a.id), perms: ['audit.read'], morpheus: 'Administrator (master tenant only)' },
  });
  // Which directory group gives which package, and which roles inside apps. Shown on each app's Access page.
  const defaultGroupMap = () => ({
    'MTN-Cloud-Risk': { pkg: 'risk', appRoles: { verification: ['reviewer'] } },
    'MTN-Cloud-Finance': { pkg: 'finance', appRoles: { billing: ['finance'], customers: ['budget'] } },
    'MTN-Cloud-Ops': { pkg: 'cloud', appRoles: { customers: ['account'], platform: ['operator'] } },
    'MTN-Support-Desk': { pkg: 'support', appRoles: {} },
    'MTN-Support-L1': { pkg: 'support', appRoles: { desk: ['l1'] } },
    'MTN-Support-L2': { pkg: 'support', appRoles: { desk: ['l2'] } },
    'MTN-Support-L3': { pkg: 'support', appRoles: { desk: ['l3'] } },
    'MTN-Support-Leads': { pkg: 'support', appRoles: { desk: ['lead'] } },
    'MTN-Support-Duty': { pkg: 'support', appRoles: { desk: ['duty'] } },
    'MTN-Support-Admin': { pkg: 'support', appRoles: { desk: ['admin'] } },
    'MTN-Onboarding-Managers': { pkg: 'onboarding', appRoles: { onboarding: ['manager'], customers: ['viewer'] } },
    'MTN-Cloud-Architects': { pkg: 'onboarding', appRoles: { onboarding: ['architect'] } },
    'MTN-Cloud-Delivery': { pkg: 'onboarding', appRoles: { onboarding: ['engineer'] } },
    'MTN-Comms-Authors': { pkg: 'comms', appRoles: { comms: ['author'] } },
    'MTN-Comms-Approvers': { pkg: 'comms', appRoles: { comms: ['approver'] } },
    'MTN-Comms-Managers': { pkg: 'comms', appRoles: { comms: ['manager'], customers: ['viewer'] } },
    'MTN-Product-Insights': { pkg: 'insights', appRoles: { insights: ['viewer'] } },
    'MTN-Audit': { pkg: 'auditor', appRoles: { customers: ['viewer'], verification: ['viewer'], billing: ['viewer'], onboarding: ['viewer'], comms: ['viewer'], platform: ['viewer'], insights: ['viewer'] } },
    'MTN-IT-Access': { pkg: 'staffadmin', appRoles: { access: ['admin'] } },
    'MTN-Demo-Admin': { pkg: 'demoadmin', appRoles: { desk: ['admin'], verification: ['lead'], billing: ['lead'], customers: ['lead'], onboarding: ['lead'], comms: ['manager'], platform: ['lead'], insights: ['lead'], access: ['admin'] } },
  });
  // The central roles the old model had, and the package each becomes (used by the migration).
  const OLD_TO_PKG = { l1: 'support', l2: 'support', l3: 'support', lead: 'support', duty: 'support', supportadmin: 'support', support: 'support', onbmgr: 'onboarding', onbarch: 'onboarding', onbeng: 'onboarding', commsauth: 'comms', commsappr: 'comms', commsmgr: 'comms' };

  // What the corporate directory holds. The demo lets you change it to see joiners, movers and leavers arrive.
  const FEED = [
    ['demo.admin@mtncloud.ng', 'Demo Admin', 'Demo administrator, all apps', ['MTN-Demo-Admin']],
    ['kemi.shittu@mtncloud.ng', 'Kemi Shittu', 'Risk and compliance analyst', ['MTN-Cloud-Risk']],
    ['ngozi.adebayo@mtncloud.ng', 'Ngozi Adebayo', 'Finance business partner', ['MTN-Cloud-Finance', 'MTN-Comms-Approvers']],
    ['dayo.cole@mtncloud.ng', 'Dayo Cole', 'Cloud operations engineer', ['MTN-Cloud-Ops']],
    ['grace.akpan@mtncloud.ng', 'Grace Akpan', 'Service desk agent', ['MTN-Support-L1']],
    ['ifeoma.nnaji@mtncloud.ng', 'Ifeoma Nnaji', 'Customer success engineer', ['MTN-Support-L2', 'MTN-Comms-Authors']],
    ['babatunde.ola@mtncloud.ng', 'Babatunde Ola', 'Cloud support engineer', ['MTN-Support-L2']],
    ['tolu.bamidele@mtncloud.ng', 'Tolu Bamidele', 'Onboarding engineer', ['MTN-Support-L2']],
    ['uche.eze@mtncloud.ng', 'Uche Eze', 'Senior cloud engineer', ['MTN-Support-L3']],
    ['funke.adebayo@mtncloud.ng', 'Funke Adebayo', 'Support team lead', ['MTN-Support-Leads']],
    ['emeka.obi@mtncloud.ng', 'Emeka Obi', 'Duty manager', ['MTN-Support-Duty']],
    ['rotimi.alade@mtncloud.ng', 'Rotimi Alade', 'Support operations', ['MTN-Support-Admin']],
    ['aisha.bello@mtncloud.ng', 'Aisha Bello', 'IT security, access management', ['MTN-IT-Access']],
    ['chuka.obi@mtncloud.ng', 'Chuka Obi', 'Internal audit', ['MTN-Audit']],
    ['zainab.musa@mtncloud.ng', 'Zainab Musa', 'Marketing and product analyst', ['MTN-Product-Insights']],
    ['amaka.eze@mtncloud.ng', 'Amaka Eze', 'Risk and compliance lead', ['MTN-Cloud-Risk']],
    ['chiamaka.eze@mtncloud.ng', 'Chiamaka Eze', 'Onboarding manager', ['MTN-Onboarding-Managers']],
    ['kelechi.nwosu@mtncloud.ng', 'Kelechi Nwosu', 'Cloud architect', ['MTN-Cloud-Architects']],
    ['halima.sani@mtncloud.ng', 'Halima Sani', 'Delivery engineer', ['MTN-Cloud-Delivery']],
    ['chinedu.okoro@mtncloud.ng', 'Chinedu Okoro', 'Service owner, compute and storage', ['MTN-Comms-Approvers']],
    ['bola.adeyemi@mtncloud.ng', 'Bola Adeyemi', 'NOC lead and incident commander', ['MTN-Comms-Approvers']],
    ['lola.fashola@mtncloud.ng', 'Lola Fashola', 'Corporate communications manager', ['MTN-Comms-Managers']],
    ['adaora.nwankwo@mtncloud.ng', 'Adaora Nwankwo', 'Legal and regulatory counsel', ['MTN-Comms-Approvers']],
    ['tunde.olaniyan@mtncloud.ng', 'Tunde Olaniyan', 'Cloud security lead', ['MTN-Comms-Approvers']],
    ['kunle.adebayo@mtncloud.ng', 'Kunle Adebayo', 'Head of MTN Cloud', ['MTN-Comms-Approvers']],
    ['ngozi.eze@mtncloud.ng', 'Ngozi Eze', 'Data protection officer', ['MTN-Comms-Approvers']],
    ['chidi.okafor@mtncloud.ng', 'Chidi Okafor', 'New support agent', ['MTN-Support-Desk']],
  ];
  // Separation of duties: rights one person must not hold together, wherever they come from.
  const SOD = [['verify.review', 'finance.decide', 'Reviewing business signups and deciding finance requests'], ['finance.decide', 'staff.admin', 'Deciding finance requests and managing staff access'], ['support.admin', 'finance.decide', 'Editing support rules and deciding finance requests'], ['verify.review', 'staff.admin', 'Reviewing business signups and managing staff access'], ['onboarding.manage', 'finance.decide', 'Approving an onboarding order form and deciding finance requests']];

  /* ---------------- state and migration ---------------- */
  const blankUser = (f, source) => ({ email: f.email, name: f.name, title: f.title, groups: f.groups.slice(), manual: [], extraApps: [], appRoles: {}, appAttrs: {}, temp: [], inDir: true, suspended: null, status: 'active', addedAt: Date.now(), lastSignIn: 0, disabledAt: 0, source: source || 'MTN directory' });
  function seed() {
    const T = Date.now(), d = 86400000, s = M.state();
    s.staffdir = { schema: 2, session: null, method: '', mfa: null, signedAt: 0, lastActive: 0, roles: defaultPackages(), groupMap: defaultGroupMap(), feed: FEED.map(([email, name, title, groups]) => ({ email, name, title, groups: groups.slice() })), users: [], requests: [], locks: {}, policy: { mfa: true, sessionHours: STAFF_LIMITS.sessionHours, idleMinutes: STAFF_LIMITS.idleMinutes, domain: DOMAIN }, reviews: null, seq: 0 };
    s.staffdir.feed.forEach((f, i) => { const u = blankUser(f); u.addedAt = T - (200 - i * 9) * d; u.lastSignIn = T - (i % 5) * 3600000 * 7; s.staffdir.users.push(u); });
    M.audit('MTN directory', 'Staff directory connected (Microsoft Entra ID, SAML)', null, Date.now(), { realm: 'staff', action: 'directory.connected', app: 'access' });
  }
  // From the old model (central roles that carried starting app roles) to packages and group mappings. Runs once, safe twice.
  function migrateV2(d) {
    const oldRoles = d.roles || {}, pk = defaultPackages();
    const roles = Object.assign({}, pk);
    Object.entries(oldRoles).forEach(([id, r]) => { if (!pk[id] && !OLD_TO_PKG[id] && !['auditor', 'insights'].includes(id)) roles[id] = { name: r.name, desc: r.desc || '', apps: (r.apps || []).filter((a) => APPS.some((x) => x.id === a)), perms: (r.perms || []).filter((p) => CENTRAL_PERMS.includes(p)), morpheus: r.morpheus || '' }; });
    const extra = { 'ifeoma.nnaji@mtncloud.ng': 'MTN-Comms-Authors', 'ngozi.adebayo@mtncloud.ng': 'MTN-Comms-Approvers' };
    d.feed = d.feed || []; FEED.forEach(([email, name, title, groups]) => { if (!d.feed.some((f) => f.email === email) && !(d.users || []).some((u) => u.email === email && u.status !== 'active')) d.feed.push({ email, name, title, groups: groups.slice() }); });
    d.feed.forEach((f) => { if (extra[f.email] && !f.groups.includes(extra[f.email])) f.groups.push(extra[f.email]); });
    const now = Date.now();
    (d.users || []).forEach((u) => {
      const f = d.feed.find((x) => x.email === u.email); if (f) u.groups = f.groups.slice();
      u.inDir = !!f; u.suspended = u.status === 'disabled' && u.inDir ? { by: 'Migration', at: u.disabledAt || now, reason: 'Disabled before the upgrade' } : null;
      // A central role given by hand becomes the matching package plus the app roles it used to start with, starred for review.
      const manual = []; const ar = Object.assign({}, u.appRoles || {});
      (u.manual || []).forEach((rid) => { const p = OLD_TO_PKG[rid] || (roles[rid] ? rid : null); if (p && !manual.includes(p)) manual.push(p); const old = oldRoles[rid]; Object.entries((old && old.appRoles) || {}).forEach(([a, ids]) => { ar[a] = [...new Set([...(ar[a] || []), ...ids.filter((x) => roleDef(a, x))])]; }); });
      u.manual = manual; u.appRoles = {}; Object.entries(ar).forEach(([a, ids]) => { const ok = (ids || []).filter((x) => roleDef(a, x)); if (ok.length) u.appRoles[a] = ok; });
      u.extraApps = (u.extraApps || []).filter((a) => APPS.some((x) => x.id === a) && a !== 'workbench'); u.appAttrs = u.appAttrs || {};
      // Live temporary roles become temporary app roles; the old package-wide grants end.
      u.temp = (u.temp || []).flatMap((t) => { if (t.app) return [t]; if (!(t.until > now)) return []; const old = oldRoles[t.role]; return Object.entries((old && old.appRoles) || {}).flatMap(([a, ids]) => ids.filter((x) => roleDef(a, x) && !isAdminRole(a, x)).map((x) => ({ id: uid('tg'), app: a, role: x, until: t.until, reason: t.reason, by: t.by, at: t.at }))); });
      delete u.roles; delete u.commsGroups;
      u.status = u.inDir && !u.suspended ? 'active' : 'disabled';
    });
    // Old requests named central roles. They close, and people ask again for a role inside an app.
    (d.requests || []).forEach((q) => { if (q.status === 'pending' && !q.app) { q.status = 'closed'; q.note = 'Closed by the upgrade: ask again for a role inside an app'; } });
    // The old access log moves into the one audit store.
    (d.audit || []).slice().reverse().forEach((x) => M.audit(x.actor, x.text, null, x.at, { realm: 'staff', action: 'legacy', app: x.app || 'access', system: true }));
    delete d.audit; delete d.appV3;
    d.roles = roles; d.groupMap = defaultGroupMap(); d.requests = d.requests || []; d.locks = {}; d.reviews = null; d.policy = Object.assign(d.policy || {}, { mfa: true });
    d.schema = 2;
    M.audit('Migration', 'Staff access moved to access packages and group mappings', null, now, { realm: 'staff', action: 'migration', app: 'access', after: 'schema 2' });
  }
  let migrated = false;
  const D = () => {
    const s = M.state(); if (!s.staffdir) seed(); const d = s.staffdir;
    if ((d.schema || 1) < 2) { migrateV2(d); migrated = true; }
    if (migrated) { migrated = false; M.save(); }
    return d;
  };
  const userOf = (email) => D().users.find((u) => u.email === email);
  const setStatusField = (u) => { u.status = u.inDir && !u.suspended ? 'active' : 'disabled'; };
  const liveTemp = (u) => (u.temp || []).filter((t) => t.until > Date.now() && !t.ended);

  /* ---------------- effective access: the one source of truth ---------------- */
  // What a person holds right now, and where each piece comes from: 'group' (directory), 'direct' (given by hand,
  // starred for review) or 'temp' (temporary access). A suspended or departed person holds nothing.
  function access(u) {
    const out = { active: false, pkgs: [], apps: {}, roles: {}, perms: new Set() };
    if (!u || u.status !== 'active') return out;
    out.active = true; const d = D();
    const addApp = (a, src, via) => { if (!APPS.some((x) => x.id === a)) return; (out.apps[a] = out.apps[a] || []).push({ src, via }); };
    const addPkg = (id, src, via) => { const r = d.roles[id]; if (!r) return; if (!out.pkgs.some((p) => p.id === id)) out.pkgs.push({ id, src, via }); r.apps.forEach((a) => addApp(a, src, via)); (r.perms || []).forEach((p) => out.perms.add(p)); };
    const addRole = (a, id, src, via, until) => { if (!roleDef(a, id)) return; const l = (out.roles[a] = out.roles[a] || []); if (!l.some((x) => x.id === id)) l.push({ id, src, via, until }); };
    (u.groups || []).forEach((g) => { const m = d.groupMap[g]; if (!m) return; if (m.pkg) addPkg(m.pkg, 'group', g); Object.entries(m.appRoles || {}).forEach(([a, ids]) => { addApp(a, 'group', g); ids.forEach((id) => addRole(a, id, 'group', g)); }); });
    (u.manual || []).forEach((id) => addPkg(id, 'direct'));
    (u.extraApps || []).forEach((a) => addApp(a, 'direct'));
    liveTemp(u).forEach((t) => { addApp(t.app, 'temp'); addRole(t.app, t.role, 'temp', null, t.until); });
    Object.entries(u.appRoles || {}).forEach(([a, ids]) => { if (out.apps[a]) ids.forEach((id) => addRole(a, id, 'direct')); });
    Object.entries(out.roles).forEach(([a, l]) => l.forEach((x) => roleDef(a, x.id)[3].forEach((p) => out.perms.add(p))));
    return out;
  }
  const appsOf = (u) => { const x = access(u).apps; return APPS.map((a) => a.id).filter((id) => x[id]); };
  const appRoleSources = (u, appId) => (access(u).roles[appId] || []).map((x) => ({ id: x.id, from: x.src, via: x.via, until: x.until }));
  const appRolesOf = (u, appId) => (access(u).roles[appId] || []).map((x) => x.id);
  const perms = (u) => [...access(u).perms];
  const allRoles = (u) => access(u).pkgs.map((p) => p.id); // the packages a person holds
  const isDemoAdminU = (u) => allRoles(u).includes('demoadmin');
  const appAttr = (u, appId, k) => ((u && u.appAttrs && u.appAttrs[appId]) || {})[k];
  const sodHits = (ps) => SOD.filter(([a, b]) => ps.has(a) && ps.has(b)).map((x) => x[2]);
  const conflictsOf = (u) => (isDemoAdminU(u) ? [] : sodHits(new Set(perms(u))));
  const hasApp = (id) => { const u = me(); return !!u && appsOf(u).includes(id); };
  const can = (perm) => { const u = me(); return !!u && perms(u).includes(perm); };
  const canAdminApp = (appId) => can('staff.admin') || can('access.' + appId);
  const isDemoAdmin = () => { const u = me(); return !!u && isDemoAdminU(u); };
  const demoOn = () => M.demoOn();

  /* ---------------- the access log ---------------- */
  // Every access change is one structured record in the shared audit store (realm 'staff'), and an event.
  function log(actor, text, app, x = {}) { M.audit(actor, text, null, Date.now(), Object.assign({ realm: 'staff', app: app || 'access' }, x)); if (x.action) M.ev('staff.' + x.action, null, { target: x.target || '', app: app || 'access', before: x.before === undefined ? null : x.before, after: x.after === undefined ? null : x.after }); }
  const accessLog = () => M.state().audit.filter((r) => r.realm === 'staff');
  const appAudit = (appId) => accessLog().filter((x) => x.app === appId);
  const snap = (u) => { const a = access(u); return { packages: a.pkgs.map((p) => p.id + (p.src === 'direct' ? '*' : '')).join(', '), apps: Object.keys(a.apps).join(', '), roles: Object.entries(a.roles).map(([k, l]) => k + ':' + l.map((x) => x.id + (x.src === 'direct' ? '*' : x.src === 'temp' ? '(temp)' : '')).join('/')).join(' ') }; };

  // Every change runs through here. It is refused, and nothing is kept, if it would break a separation-of-duties
  // rule for anyone, leave no staff access admin, or take away your own admin right.
  function tryChange(fn) {
    const s = M.state(), before = JSON.stringify(s.staffdir), d0 = D();
    const had = new Set(d0.users.flatMap((u) => conflictsOf(u).map((c) => u.email + '|' + c)));
    const meE = d0.session, wasAdmin = !!meE && perms(userOf(meE) || {}).includes('staff.admin');
    const restore = (r) => { s.staffdir = JSON.parse(before); return r; };
    let r; try { r = fn(); } catch (e) { return restore({ ok: false, error: e.message }); }
    if (r && r.ok === false) return restore(r);
    const d = D();
    const fresh = d.users.flatMap((u) => conflictsOf(u).filter((c) => !had.has(u.email + '|' + c)).map((c) => [u, c]));
    if (fresh.length) return restore({ ok: false, error: `Separation of duties: ${fresh[0][0].name} would hold both sides of "${fresh[0][1]}".` });
    if (!d.users.some((u) => perms(u).includes('staff.admin'))) return restore({ ok: false, error: 'Keep at least one staff access admin.' });
    if (wasAdmin && !perms(userOf(meE)).includes('staff.admin')) return restore({ ok: false, error: 'You cannot take away your own staff access admin right. Ask another admin.' });
    M.save(); return r || { ok: true };
  }
  const meName = () => { const u = me(); return u ? u.name : 'Staff'; };
  const admin = () => (can('staff.admin') ? null : { ok: false, error: 'Only staff access admins can change this.' });

  /* ---------------- sign-in ---------------- */
  function refuse(email, why, error) { log('System', `Sign-in refused for ${email}: ${why}`, 'access', { action: 'signin.refused', target: email, reason: why, system: true }); M.save(); return { ok: false, error }; }
  function locked(email) { const l = D().locks[email]; return l && l.until > Date.now() ? l : null; }
  // Step 1: the directory recognises the person and asks for the second step. Every refusal is logged.
  function start(email) {
    const d = D(); email = String(email || '').trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: 'Enter your MTN work email.' };
    if (!email.endsWith('@' + d.policy.domain)) return refuse(email, 'not an MTN work account', `Only @${d.policy.domain} accounts can sign in here. Personal Google, GitHub and Microsoft accounts are not accepted.`);
    const u = userOf(email); if (!u) return refuse(email, 'not in the directory', 'This email is not in the MTN directory.');
    if (u.status !== 'active') return refuse(email, u.suspended ? 'access suspended' : 'left the directory', `Your access was removed on ${M.fmtDate(u.disabledAt || (u.suspended && u.suspended.at) || Date.now())}. Ask MTN IT if that is a mistake.`);
    const l = locked(email); if (l) return refuse(email, 'locked after wrong codes', `Too many wrong codes. Try again after ${M.fmtDT(l.until)}.`);
    d.mfa = { email, code: String(100000 + Math.floor(Math.random() * 899999)), at: Date.now(), tries: 0 }; M.save(); return { ok: true, mfa: true, code: d.mfa.code };
  }
  // Step 2. Wrong codes count across restarts, so starting again does not reset the limit.
  function verify(code) {
    const d = D(), p = d.mfa; if (!p) return { ok: false, error: 'Start again.' };
    if (locked(p.email)) { d.mfa = null; M.save(); return { ok: false, error: 'Too many wrong codes. Sign-in is locked for a while.' }; }
    if (Date.now() - p.at > 5 * 60000) { d.mfa = null; M.save(); return { ok: false, error: 'This code has expired. Start again.' }; }
    if (String(code).replace(/\D/g, '') !== p.code) {
      const l = (d.locks[p.email] = d.locks[p.email] || { fails: 0, until: 0 }); l.fails++;
      if (l.fails >= STAFF_LIMITS.codeFails) { l.until = Date.now() + STAFF_LIMITS.lockMinutes * 60000; l.fails = 0; d.mfa = null; log('System', `Sign-in locked for ${p.email} after ${STAFF_LIMITS.codeFails} wrong codes`, 'access', { action: 'signin.locked', target: p.email, system: true }); M.save(); return { ok: false, error: `Too many wrong codes. Sign-in is locked for ${STAFF_LIMITS.lockMinutes} minutes.` }; }
      M.save(); return { ok: false, error: `That code is not right. ${STAFF_LIMITS.codeFails - l.fails} tries left.` };
    }
    delete d.locks[p.email]; return finish(p.email, 'directory and authenticator code');
  }
  function finish(email, how) { const d = D(), u = userOf(email); d.session = email; d.method = how; d.signedAt = Date.now(); d.lastActive = Date.now(); d.mfa = null; u.lastSignIn = Date.now(); log(u.name, `Signed in through the MTN directory (${how})`, 'access', { action: 'signin', target: email }); M.save(); return { ok: true }; }
  // Demo shortcut. Only while the demo shortcuts are on, or for the Demo administrator.
  function demoAs(email) { if (!(demoOn() || isDemoAdmin())) return false; const u = userOf(email); if (!u || u.status !== 'active') return false; finish(email, 'demo shortcut'); return true; }
  function signOut() { const d = D(), u = userOf(d.session); if (u) log(u.name, 'Signed out', 'access', { action: 'signout', target: u.email }); d.session = null; d.method = ''; M.save(); }
  function me() { const s = M.state(); const d = s.staffdir; if (!d || !d.session) return null; const u = d.users.find((x) => x.email === d.session); if (!u || u.status !== 'active') return null; if (Date.now() - d.signedAt > d.policy.sessionHours * 3600000 || Date.now() - (d.lastActive || d.signedAt) > d.policy.idleMinutes * 60000) { d.session = null; return null; } return u; }
  // Everything in the back office calls this first: no session, back to the one staff sign-in.
  function guard(app) { D(); sweepTemp(); const u = me(); if (!u) { location.replace('staff-signin.html'); return null; } if (app && !appsOf(u).includes(app)) { location.replace('staff-home.html?no=' + app); return null; } return u; }

  /* ---------------- leavers, movers and the work they leave behind ---------------- */
  // When someone leaves, moves or is suspended, their open work goes back to a queue and they leave every pool.
  function releaseWork(u, why) {
    const s = M.state(), moved = [];
    ((s.support && s.support.tickets) || []).forEach((t) => { if (t.assignee === u.name && !['resolved', 'closed'].includes(t.status)) { t.assignee = null; if (t.status === 'in_progress') t.status = 'routed'; (t.history = t.history || []).unshift({ at: Date.now(), text: `${u.name} ${why}, so the ticket went back to the ${t.group ? 'group' : 'L1'} queue`, who: 'System', kind: 'wa', pub: false }); moved.push('ticket ' + t.id); } });
    const groups = s.comms && s.comms.policy && s.comms.policy.groups; if (groups) Object.entries(groups).forEach(([k, g]) => { const n = g.members.length; g.members = g.members.filter((m) => m.e !== u.email); if (g.members.length !== n) moved.push('approver group ' + g.n); });
    Object.values(s.accounts || {}).forEach((a) => {
      const v = a.verification; if (v && v.assignee === u.name) { v.assignee = ''; moved.push('signup case ' + (a.business.company || a.name)); }
      const e = a.onb; if (!e) return;
      if (e.manager === u.name) { e.manager = ''; moved.push('onboarding ' + e.id + ' (manager)'); }
      if (e.qualify && e.qualify.architect === u.name) { e.qualify.architect = ''; moved.push('onboarding ' + e.id + ' (architect)'); }
      if (Array.isArray(e.team) && e.team.includes(u.name)) { e.team = e.team.filter((x) => x !== u.name); moved.push('onboarding ' + e.id + ' (engineer)'); }
      if (a.manager === u.name) { a.manager = ''; moved.push('account manager of ' + (a.business.company || a.name)); }
    });
    if (moved.length) log('System', `${u.name} ${why}: ${moved.length} item${moved.length === 1 ? '' : 's'} need a new owner (${moved.slice(0, 6).join('; ')}${moved.length > 6 ? '; …' : ''})`, 'access', { action: 'work.released', target: u.email, after: moved.join('; '), system: true });
    return moved;
  }
  // Anything not given by the person's groups is taken away, and they ask again.
  function stripDirect(u, why) {
    const had = snap(u); u.manual = []; u.extraApps = []; u.appRoles = {}; u.appAttrs = {}; (u.temp || []).forEach((t) => { if (!t.ended) { t.ended = true; t.endedWhy = why; } });
    return had;
  }

  /* ---------------- directory sync: joiners, movers, leavers ---------------- */
  // Sync never turns on a person an admin suspended: a suspension is MTN's own decision and the directory cannot undo it.
  function sync(by) {
    const bad = admin(); if (bad) return Object.assign(bad, { added: 0, moved: 0, left: 0 });
    const d = D(); let added = 0, moved = 0, left = 0, kept = '';
    d.feed.forEach((f) => {
      let u = userOf(f.email);
      if (!u) { u = blankUser(f); d.users.push(u); added++; log('Directory sync', `Joiner: ${f.name} added from the directory with ${(f.groups || []).join(', ') || 'no groups'}`, 'access', { action: 'joiner', target: f.email, after: snap(u).packages, system: true }); return; }
      if (!u.inDir) { u.inDir = true; u.groups = f.groups.slice(); u.title = f.title; setStatusField(u); log('Directory sync', `Rejoiner: ${u.name} is back in the directory and starts with only what their groups give${u.suspended ? '. Still suspended by MTN' : ''}`, 'access', { action: 'rejoiner', target: u.email, after: snap(u).packages, system: true }); return; }
      if (JSON.stringify(u.groups) !== JSON.stringify(f.groups)) {
        const before = snap(u); stripDirect(u, 'moved team'); u.groups = f.groups.slice(); u.title = f.title; moved++; releaseWork(u, 'moved team');
        log('Directory sync', `Mover: ${u.name} now has ${snap(u).packages || 'no packages'}. Access given by hand was removed; they ask again if they still need it`, 'access', { action: 'mover', target: u.email, before: before.packages + ' | ' + before.roles, after: snap(u).packages + ' | ' + snap(u).roles, system: true });
      }
    });
    d.users.forEach((u) => {
      if (u.inDir && !d.feed.some((f) => f.email === u.email)) {
        // The last staff access admin is kept, and an alert is raised, so a directory mistake cannot lock MTN out.
        const others = d.users.filter((x) => x !== u && x.status === 'active' && perms(x).includes('staff.admin'));
        if (perms(u).includes('staff.admin') && !others.length) { kept = u.name; log('Directory sync', `Alert: ${u.name} left the directory but is the last staff access admin, so they were kept. Fix the directory or name another admin`, 'access', { action: 'sync.alert', target: u.email, system: true }); return; }
        const before = snap(u); u.inDir = false; u.disabledAt = Date.now(); setStatusField(u); stripDirect(u, 'left MTN'); releaseWork(u, 'left MTN'); left++;
        log('Directory sync', `Leaver: ${u.name} removed from the directory, so every back-office session ended and all access was removed`, 'access', { action: 'leaver', target: u.email, before: before.packages, after: '', system: true });
        if (d.session === u.email) d.session = null;
      }
    });
    M.save(); return { ok: true, added, moved, left, kept };
  }
  // Demo helpers that change the directory itself, as HR or IT would.
  function dirJoiner() { const d = D(), n = ['Adesuwa Ojo', 'Tayo Bankole', 'Hauwa Garba'][d.seq++ % 3]; d.feed.push({ email: n.toLowerCase().replace(' ', '.') + '@mtncloud.ng', name: n, title: 'Service desk agent', groups: ['MTN-Support-L1'] }); M.save(); return n; }
  function dirMover() { const d = D(), f = d.feed.find((x) => x.email === 'grace.akpan@mtncloud.ng'); if (!f) return null; f.groups = f.groups.includes('MTN-Support-L2') ? ['MTN-Support-L1'] : ['MTN-Support-L2']; f.title = f.groups[0] === 'MTN-Support-L2' ? 'Cloud support engineer' : 'Service desk agent'; M.save(); return f.name + ' to ' + f.groups[0]; }
  function dirLeaver() { const d = D(), f = d.feed.find((x) => x.email === 'tolu.bamidele@mtncloud.ng'); if (!f) return null; d.feed = d.feed.filter((x) => x !== f); M.save(); return f.name; }

  /* ---------------- level 1: staff access admin ---------------- */
  // One person's direct access: packages and exception apps, saved together.
  function setAccess(email, o, reason) {
    const bad = admin(); if (bad) return bad; let before, u;
    const r = tryChange(() => {
      const d = D(); u = userOf(email); if (!u) return { ok: false, error: 'Not found.' }; if (u.status !== 'active') return { ok: false, error: 'This person is not active.' };
      before = snap(u);
      const fromGroups = access(Object.assign({}, u, { manual: [], extraApps: [] })).pkgs.map((p) => p.id);
      u.manual = (o.packages || []).filter((p) => d.roles[p] && !fromGroups.includes(p));
      const pkgApps = u.manual.concat(fromGroups).flatMap((p) => (d.roles[p] ? d.roles[p].apps : []));
      u.extraApps = (o.apps || []).filter((a) => APPS.some((x) => x.id === a) && !pkgApps.includes(a));
      return { ok: true };
    });
    if (r.ok) { const after = snap(u); if (JSON.stringify(after) !== JSON.stringify(before)) log(meName(), `Changed the access given by hand to ${u.name}`, 'access', { action: 'access.changed', target: email, before: before.packages + ' | ' + before.apps, after: after.packages + ' | ' + after.apps, reason }); M.save(); }
    return r;
  }
  // The Demo administrator (or a staff access admin) adds a person directly, as the directory would.
  function addPerson(o) {
    const bad = admin(); if (bad) return bad; const email = String(o.email || '').trim().toLowerCase(), name = String(o.name || '').trim();
    if (name.length < 2) return { ok: false, error: 'Enter the name.' };
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !email.endsWith('@' + DOMAIN)) return { ok: false, error: `Use a work email ending in @${DOMAIN}.` };
    if (userOf(email)) return { ok: false, error: 'This person is already in the list.' };
    const r = tryChange(() => {
      const d = D(), f = { email, name, title: o.title || 'Added by an administrator', groups: [] };
      d.feed.push(f); const u = blankUser(f, 'Added by an administrator'); d.users.push(u);
      u.manual = (o.packages || []).filter((p) => d.roles[p]);
      const pkgApps = u.manual.flatMap((p) => d.roles[p].apps); u.extraApps = (o.apps || []).filter((a) => APPS.some((y) => y.id === a) && !pkgApps.includes(a));
      Object.entries(o.appRoles || {}).forEach(([a, ids]) => { const ok = (ids || []).filter((x) => roleDef(a, x)); if (ok.length && (pkgApps.includes(a) || u.extraApps.includes(a))) u.appRoles[a] = ok; });
      return { ok: true };
    });
    if (r.ok) log(meName(), `Added ${name} (${email})`, 'access', { action: 'person.added', target: email, after: snap(userOf(email)).packages + ' | ' + snap(userOf(email)).roles });
    return r;
  }
  // Suspend or restore a person. A suspension is MTN's own and survives directory sync.
  function setStatus(email, active, reason) {
    const bad = admin(); if (bad) return bad; const d = D(), u = userOf(email); if (!u) return { ok: false };
    if (!active && email === d.session) return { ok: false, error: 'You cannot suspend yourself.' };
    if (!active && !String(reason || '').trim()) return { ok: false, error: 'Give a reason.' };
    const r = tryChange(() => { if (active) u.suspended = null; else { u.suspended = { by: meName(), at: Date.now(), reason: String(reason).trim() }; u.disabledAt = Date.now(); } setStatusField(u); return { ok: true }; });
    if (r.ok) { if (!active) releaseWork(u, 'was suspended'); log(meName(), `${active ? 'Restored' : 'Suspended'} ${u.name}${active ? '' : ': ' + reason}`, 'access', { action: active ? 'person.restored' : 'person.suspended', target: email, before: active ? 'suspended' : 'active', after: active ? 'active' : 'suspended', reason }); M.save(); }
    return r;
  }
  // An access package: name, apps, and (for auditors only) the right to read the audit trail.
  function saveRole(id, data) {
    const bad = admin(); if (bad) return bad; const d = D(), name = String(data.name || '').trim(); if (name.length < 2) return { ok: false, error: 'Give the package a name.' };
    const rid = id || name.toLowerCase().replace(/[^a-z0-9]+/g, '') + uid().slice(-3), before = d.roles[rid] ? JSON.stringify(d.roles[rid]) : null;
    const r = tryChange(() => {
      const apps = (data.apps || (d.roles[rid] && d.roles[rid].apps) || []).filter((a) => APPS.some((x) => x.id === a));
      if (rid === 'staffadmin' && !apps.includes('access')) return { ok: false, error: 'This package must keep the Staff access app.' };
      D().roles[rid] = { name, desc: String(data.desc || '').trim(), apps, perms: (data.perms || []).filter((p) => CENTRAL_PERMS.includes(p)), morpheus: String(data.morpheus || '').trim() };
      return { ok: true };
    });
    if (r.ok) log(meName(), `${id ? 'Changed' : 'Created'} the package ${name}`, 'access', { action: id ? 'package.changed' : 'package.created', target: rid, before, after: JSON.stringify(D().roles[rid]) });
    return r;
  }
  function setRoleApps(roleId, apps) {
    const bad = admin(); if (bad) return bad; const r0 = D().roles[roleId]; if (!r0) return { ok: false }; const before = r0.apps.join(', ');
    const r = tryChange(() => { const r1 = D().roles[roleId]; apps = apps.filter((a) => APPS.some((x) => x.id === a)); if (roleId === 'staffadmin' && !apps.includes('access')) return { ok: false, error: 'The Staff access admin package must keep the Staff access app.' }; r1.apps = apps; return { ok: true }; });
    if (r.ok && before !== apps.join(', ')) log(meName(), `Set the apps for ${r0.name}`, 'access', { action: 'package.apps', target: roleId, before, after: apps.join(', ') });
    return r;
  }
  // A directory group gives a package and roles inside apps. Changing a mapping changes access for everyone in the group.
  function setGroupMap(group, map) {
    const bad = admin(); if (bad) return bad; const before = JSON.stringify(D().groupMap[group] || null);
    const r = tryChange(() => {
      const d = D(), clean = { pkg: map.pkg && d.roles[map.pkg] ? map.pkg : '', appRoles: {} };
      Object.entries(map.appRoles || {}).forEach(([a, ids]) => { const ok = (ids || []).filter((x) => roleDef(a, x)); if (ok.length) clean.appRoles[a] = ok; });
      d.groupMap[group] = clean; return { ok: true };
    });
    if (r.ok) log(meName(), `Changed what the group ${group} gives`, 'access', { action: 'group.mapping', target: group, before, after: JSON.stringify(D().groupMap[group]) });
    return r;
  }

  /* ---------------- level 2: inside each app ---------------- */
  // The app's admin (or a staff access admin) gives roles inside the app to people who can already open it.
  // Nobody changes their own roles. Admin roles are given only by a staff access admin.
  function setAppRoles(appId, email, ids) {
    if (!APP_ROLES[appId]) return { ok: false, error: 'Unknown app.' };
    if (!canAdminApp(appId)) return { ok: false, error: 'Only the admin of this app, or a staff access admin, can give roles here.' };
    const d = D(); if (email === d.session) return { ok: false, error: 'You cannot change your own roles. Ask another admin.' };
    const u = userOf(email); if (!u) return { ok: false, error: 'Not found.' }; if (u.status !== 'active') return { ok: false, error: 'This person is not active.' };
    if (!appsOf(u).includes(appId)) return { ok: false, error: 'This person cannot open the app yet. Staff access gives the app first.' };
    const locked_ = appRoleSources(u, appId).filter((x) => x.from !== 'direct').map((x) => x.id);
    const want = (ids || []).filter((x) => roleDef(appId, x) && !locked_.includes(x)), had = ((u.appRoles || {})[appId]) || [];
    const adminChange = [...want.filter((x) => !had.includes(x)), ...had.filter((x) => !want.includes(x))].some((x) => isAdminRole(appId, x));
    if (adminChange && !can('staff.admin')) return { ok: false, error: 'Admin roles are given only by a staff access admin, so a second person is always involved.' };
    const before = appRolesOf(u, appId).join(', ');
    const r = tryChange(() => { const x = userOf(email); x.appRoles = Object.assign({}, x.appRoles, { [appId]: want }); if (!want.length) delete x.appRoles[appId]; return { ok: true }; });
    if (r.ok) log(meName(), `Set the roles of ${u.name} in ${APPS.find((x) => x.id === appId).name}: ${appRolesOf(userOf(email), appId).map((x) => roleDef(appId, x)[1]).join(', ') || 'none'}`, appId, { action: 'app.roles', target: email, before, after: appRolesOf(userOf(email), appId).join(', ') });
    return r;
  }
  function setAppAttr(appId, email, key, val) {
    if (!canAdminApp(appId)) return { ok: false, error: 'Only the admin of this app can change this.' };
    const u = userOf(email); if (!u || u.status !== 'active') return { ok: false, error: 'This person is not active.' };
    if (!appsOf(u).includes(appId)) return { ok: false, error: 'This person cannot open the app.' };
    const before = appAttr(u, appId, key) || ''; if (before === (val || '')) return { ok: true };
    u.appAttrs = u.appAttrs || {}; u.appAttrs[appId] = Object.assign({}, u.appAttrs[appId], { [key]: val });
    log(meName(), `Set ${key} for ${u.name} in ${APPS.find((x) => x.id === appId).name}: ${val || 'none'}`, appId, { action: 'app.attribute', target: email, before, after: val || '' }); M.save(); return { ok: true };
  }

  /* ---------------- temporary access ---------------- */
  // A person asks for a role inside an app for a few hours. Admin roles can never be asked for. A privileged role
  // needs two different approvers. Nobody approves their own request. It ends by itself, and the end is logged.
  const requestable = (appId, roleId) => !!roleDef(appId, roleId) && !isAdminRole(appId, roleId);
  const isPrivileged = (appId, roleId) => roleDef(appId, roleId)[3].some((p) => PRIVILEGED.includes(p));
  function requestRole(appId, roleId, hours, reason) {
    const d = D(), u = me(); if (!u) return { ok: false, error: 'Sign in first.' };
    if (!requestable(appId, roleId)) return { ok: false, error: 'This role cannot be asked for. Admin roles are given only by a staff access admin.' };
    if (appRolesOf(u, appId).includes(roleId)) return { ok: false, error: 'You already have this role.' };
    if (!String(reason || '').trim()) return { ok: false, error: 'Say why you need it.' };
    if (d.requests.some((q) => q.email === u.email && q.app === appId && q.role === roleId && q.status === 'pending')) return { ok: false, error: 'You already asked for this role.' };
    const h = Math.min(STAFF_LIMITS.tempMaxHours, Math.max(1, Math.round(+hours) || 4));
    d.requests.unshift({ id: uid('rq'), email: u.email, name: u.name, app: appId, role: roleId, hours: h, reason: String(reason).trim(), at: Date.now(), status: 'pending', approvals: [], need: isPrivileged(appId, roleId) ? 2 : 1 });
    log(u.name, `Asked for ${roleDef(appId, roleId)[1]} in ${APPS.find((x) => x.id === appId).name} for ${h} hours: ${reason}`, 'access', { action: 'temp.requested', target: u.email, after: appId + ':' + roleId, reason }); M.save(); return { ok: true };
  }
  function decideRequest(id, approve, hours, note) {
    const bad = admin(); if (bad) return bad; const d = D(), q = d.requests.find((x) => x.id === id); if (!q || q.status !== 'pending') return { ok: false, error: 'Already decided.' };
    const meE = d.session, label = `${roleDef(q.app, q.role)[1]} in ${APPS.find((x) => x.id === q.app).name}`;
    if (q.email === meE) return { ok: false, error: 'You cannot decide your own request. Ask another admin.' };
    if (!approve) { q.status = 'declined'; q.decidedBy = meName(); q.decidedAt = Date.now(); q.note = String(note || '').trim(); log(meName(), `Declined ${q.name}'s request for ${label}`, 'access', { action: 'temp.declined', target: q.email, reason: q.note }); M.save(); return { ok: true }; }
    if (q.approvals.some((x) => x.email === meE)) return { ok: false, error: 'You already approved this. A different admin must give the second approval.' };
    const u = userOf(q.email); if (!u || u.status !== 'active') return { ok: false, error: 'This person is not active.' };
    const h = Math.min(STAFF_LIMITS.tempMaxHours, Math.max(1, Math.round(+hours) || q.hours));
    if (q.approvals.length + 1 < q.need) { q.approvals.push({ email: meE, name: meName(), at: Date.now() }); q.hours = h; log(meName(), `Gave the first approval for ${q.name}'s request for ${label}. A second admin must approve`, 'access', { action: 'temp.first_approval', target: q.email }); M.save(); return { ok: true, second: true }; }
    const r = tryChange(() => { const x = userOf(q.email); x.temp = x.temp || []; x.temp.push({ id: uid('tg'), app: q.app, role: q.role, until: Date.now() + h * 3600000, reason: q.reason, by: [...q.approvals.map((a) => a.name), meName()].join(' and '), at: Date.now() }); return { ok: true }; });
    if (!r.ok) return r;
    q.approvals.push({ email: meE, name: meName(), at: Date.now() }); q.status = 'approved'; q.hours = h; q.decidedBy = q.approvals.map((a) => a.name).join(' and '); q.decidedAt = Date.now();
    log(meName(), `Approved ${q.name}'s request for ${label} for ${h} hours`, 'access', { action: 'temp.approved', target: q.email, after: q.app + ':' + q.role + ' until ' + M.fmtDT(Date.now() + h * 3600000) }); M.save(); return { ok: true };
  }
  function endTemp(email, tempId) {
    const bad = admin(); if (bad) return bad; const u = userOf(email); if (!u) return { ok: false }; const t = (u.temp || []).find((x) => x.id === tempId && !x.ended); if (!t) return { ok: false };
    t.ended = true; t.endedWhy = 'ended early by ' + meName(); log(meName(), `Ended temporary ${roleDef(t.app, t.role)[1]} for ${u.name}`, 'access', { action: 'temp.ended', target: email }); M.save(); return { ok: true };
  }
  // Expired grants are closed and logged the first time anyone looks after they run out.
  function sweepTemp() {
    const d = M.state().staffdir; if (!d) return; let n = 0;
    d.users.forEach((u) => (u.temp || []).forEach((t) => { if (!t.ended && t.until <= Date.now()) { t.ended = true; t.endedWhy = 'expired'; n++; log('System', `Temporary ${(roleDef(t.app, t.role) || [0, t.role])[1]} for ${u.name} ended by itself`, 'access', { action: 'temp.expired', target: u.email, system: true }); } }));
    if (n) M.save();
  }

  // Session and idle limits only. The second step is always required: MTN IT sets it in Entra, not here.
  function savePolicy(p) {
    const bad = admin(); if (bad) return bad; const d = D(), h = Math.round(+p.sessionHours), i = Math.round(+p.idleMinutes);
    if (!(h >= 1 && h <= 12) || !(i >= 5 && i <= 60)) return { ok: false, error: 'Session 1 to 12 hours, idle timeout 5 to 60 minutes.' };
    const before = `${d.policy.sessionHours} h, ${d.policy.idleMinutes} min`; d.policy.sessionHours = h; d.policy.idleMinutes = i; d.policy.mfa = true;
    log(meName(), 'Changed the staff session limits', 'access', { action: 'policy.changed', before, after: `${h} h, ${i} min` }); M.save(); return { ok: true };
  }

  /* ---------------- access review, one line per grant ---------------- */
  // Each grant is reviewed by its owner: packages and exception apps by a staff access admin, roles inside an app by
  // that app's admin. Nobody reviews their own access. Group grants can only be kept or raised with the directory owner.
  function grantsOf(u) {
    const a = access(u), out = [];
    a.pkgs.forEach((p) => out.push({ kind: 'package', app: 'access', id: p.id, label: 'Package: ' + D().roles[p.id].name, src: p.src, via: p.via || '' }));
    (u.extraApps || []).forEach((x) => out.push({ kind: 'app', app: 'access', id: x, label: 'Exception app: ' + APPS.find((y) => y.id === x).name, src: 'direct', via: '' }));
    Object.entries(a.roles).forEach(([app, l]) => l.forEach((r) => out.push({ kind: 'role', app, id: r.id, label: `${APPS.find((y) => y.id === app).name}: ${roleDef(app, r.id)[1]}`, src: r.src, via: r.via || '' })));
    return out;
  }
  function startReview() {
    const bad = admin(); if (bad) return bad; const d = D(), now = Date.now();
    d.reviews = { id: uid('rv'), at: now, due: now + STAFF_LIMITS.reviewDays * 86400000, by: meName(), items: d.users.filter((u) => u.status === 'active').flatMap((u) => grantsOf(u).map((g) => Object.assign({ itemId: uid('ri'), email: u.email, name: u.name, decision: '', decidedBy: '', decidedAt: 0, note: '' }, g))) };
    log(meName(), `Started an access review of ${d.reviews.items.length} grants, due ${M.fmtDate(d.reviews.due)}`, 'access', { action: 'review.started', after: String(d.reviews.items.length) }); M.save(); return { ok: true };
  }
  const canReviewItem = (it) => { const u = me(); if (!u || it.email === u.email) return false; return it.kind === 'role' ? canAdminApp(it.app) : can('staff.admin'); };
  function decideItem(itemId, keep, note) {
    const d = D(), it = d.reviews && d.reviews.items.find((x) => x.itemId === itemId); if (!it) return { ok: false, error: 'Not found.' };
    if (!canReviewItem(it)) return { ok: false, error: it.email === d.session ? 'You cannot review your own access.' : 'Only the owner of this access can review it.' };
    if (it.decision) return { ok: false, error: 'Already decided.' };
    let r = { ok: true };
    if (!keep) {
      if (it.src === 'group') { it.decision = 'raise'; }
      else r = tryChange(() => { const u = userOf(it.email);
        if (it.kind === 'package') u.manual = (u.manual || []).filter((p) => p !== it.id);
        else if (it.kind === 'app') u.extraApps = (u.extraApps || []).filter((a) => a !== it.id);
        else if (it.src === 'temp') (u.temp || []).forEach((t) => { if (t.app === it.app && t.role === it.id && !t.ended) { t.ended = true; t.endedWhy = 'removed in the access review'; } });
        else { const l = ((u.appRoles || {})[it.app] || []).filter((x) => x !== it.id); u.appRoles[it.app] = l; if (!l.length) delete u.appRoles[it.app]; }
        return { ok: true }; });
      if (r.ok && !it.decision) it.decision = 'remove';
    } else it.decision = 'keep';
    if (!r.ok) return r;
    it.decidedBy = meName(); it.decidedAt = Date.now(); it.note = String(note || '').trim();
    log(meName(), `Access review: ${it.decision === 'keep' ? 'kept' : it.decision === 'remove' ? 'removed' : 'raised with the directory owner'} ${it.label} for ${it.name}`, it.kind === 'role' ? it.app : 'access', { action: 'review.' + it.decision, target: it.email, before: it.label, reason: it.note }); M.save(); return { ok: true };
  }
  function reviewCsv() {
    const r = D().reviews; if (!r) return [];
    return [['Person', 'Email', 'Grant', 'Source', 'Directory group', 'Decision', 'Decided by', 'Decided at', 'Note']].concat(r.items.map((x) => [x.name, x.email, x.label, x.src, x.via, x.decision || 'not decided', x.decidedBy, x.decidedAt ? M.fmtDT(x.decidedAt) : '', x.note]));
  }

  /* ---------------- shared screens ---------------- */
  const homeFor = () => 'staff-home.html';
  const tiles = (u) => APPS.filter((a) => appsOf(u).includes(a.id)).map((a) => [a.href, a.icon, a.name, a.desc, a.id]);
  // The people an app can assign work to: active, holding one of the given roles in that app. No fallback names.
  const holders = (appId, roleIds) => D().users.filter((u) => u.status === 'active' && appRolesOf(u, appId).some((r) => !roleIds || roleIds.includes(r)));
  function nsec(id, title, html) {
    let open = true; try { open = sessionStorage.getItem('ns-' + id) !== '0'; } catch (e) { /* storage blocked */ }
    return `<details class="ns" data-ns="${id}" ${open ? 'open' : ''}><summary>${title}</summary><div class="nav-items">${html}</div></details>`;
  }
  document.addEventListener('toggle', (e) => { const el = e.target; if (el && el.matches && el.matches('details.ns')) { try { sessionStorage.setItem('ns-' + el.dataset.ns, el.open ? '1' : '0'); } catch (x) { /* storage blocked */ } } }, true);
  function topbar(app, extra = '') {
    const u = me(); if (!u) return '';
    const links = tiles(u).filter((t) => t[0]).map(([h, i, l]) => `<a href="${h}" ${h === app ? 'aria-current="page"' : ''}>${ic(i, 'ic-s')}${l}</a>`).join('');
    const d = D(), left = Math.max(0, d.policy.sessionHours * 3600000 - (Date.now() - d.signedAt));
    const cur = tiles(u).find((t) => t[0] === app), showDemo = demoOn() || isDemoAdmin();
    return `<a class="brand" href="staff-home.html"><span class="brand-mark">MTN</span><span>Cloud <small>Staff</small></span></a>
      <div class="menu-wrap"><button class="appsw" data-act="apps-toggle" aria-haspopup="menu" title="Switch app">${ic(cur ? cur[1] : 'home', 'ic-s')}<span class="tn">${esc(cur ? cur[2] : 'My apps')}</span><span class="chev"></span></button><div class="menu menu-l" id="apps-menu" hidden><div class="m-h">Switch app</div><a href="staff-home.html">${ic('home', 'ic-s')}All my apps</a>${links}</div></div>
      <div class="top-r">${extra}<div class="menu-wrap"><button class="iconbtn" data-act="staff-toggle" aria-haspopup="menu"><span class="avatar">${esc(M.initials(u.name))}</span><span>${esc(u.name)}</span></button>
        <div class="menu" id="staff-menu" hidden><div class="m-h">${esc(u.email)}</div><div class="m-h" style="padding-top:0;font-weight:500">${allRoles(u).map((r) => esc(d.roles[r].name)).join(', ') || 'No packages'}</div><a href="staff-home.html">${ic('home', 'ic-s')}All my apps</a>${links}<hr><button data-act="staff-signout">${ic('out', 'ic-s')}Sign out</button><hr><div class="m-h">Signed in ${esc(d.method)}. Session ends in ${Math.floor(left / 3600000)} h ${Math.floor((left % 3600000) / 60000)} min</div>
        ${showDemo ? `<div class="m-h"><span class="pill p-wa no-dot">Demo</span> Switch person</div>${d.users.filter((x) => x.status === 'active').sort((p, q) => (isDemoAdminU(q) ? 1 : 0) - (isDemoAdminU(p) ? 1 : 0)).slice(0, 40).map((x) => `<button data-act="staff-demo-as" data-email="${esc(x.email)}">${esc(x.name)} <span class="small muted">${allRoles(x).map((r) => esc(d.roles[r].name)).join(', ')}</span></button>`).join('')}` : ''}</div></div>${M.demoMenu()}</div>`;
  }
  function bind() {
    const touch = () => { const s = M.state().staffdir; if (s && s.session) s.lastActive = Date.now(); };
    document.addEventListener('keydown', touch, true);
    document.addEventListener('click', (e) => {
      touch();
      const el = e.target.closest('[data-act]'), menu = document.querySelector('#staff-menu'); if (menu && !menu.hidden && !e.target.closest('.menu-wrap')) menu.hidden = true; if (!el) return;
      const am = document.querySelector('#apps-menu'); if (am && !am.hidden && !e.target.closest('.menu-wrap')) am.hidden = true;
      if (el.dataset.act === 'apps-toggle') { am.hidden = !am.hidden; e.stopPropagation(); }
      else if (el.dataset.act === 'staff-toggle') { const m = document.querySelector('#staff-menu'); m.hidden = !m.hidden; e.stopPropagation(); }
      else if (el.dataset.act === 'staff-signout') { signOut(); location.href = 'staff-signin.html'; }
      else if (el.dataset.act === 'staff-demo-as') { demoAs(el.dataset.email); location.reload(); }
    });
  }

  window.Staff = { APP_ROLES, roleDef, isAdminRole, requestable, isPrivileged, appRolesOf, appRoleSources, appAttr, canAdminApp, setAppRoles, setAppAttr, appAudit, accessLog, addPerson, nsec, SOD, conflictsOf, liveTemp, requestRole, decideRequest, endTemp, sweepTemp, APPS, appsOf, hasApp, access, holders, grantsOf, setRoleApps, setAccess, setGroupMap, DOMAIN, PERMS, CENTRAL_PERMS, STAFF_LIMITS, D, userOf, allRoles, perms, start, verify, demoAs, signOut, me, can, guard, isDemoAdmin, sync, dirJoiner, dirMover, dirLeaver, setStatus, saveRole, savePolicy, startReview, decideItem, canReviewItem, reviewCsv, log, tiles, homeFor, topbar, bind, releaseWork,
    riskOf(a) {
      const sig = [], c = a.business && a.business.cac;
      if (a.type === 'business' && c) { if (c.result === 'not_found') sig.push(['Company not found in the CAC registry', 50]); else if (c.result === 'name_mismatch') sig.push([`Company name does not match the CAC record (${c.registered})`, 35]); }
      if (a.type === 'individual') sig.push(['Individual account, phone verified, starter spend limit', 10]);
      if (a.billing && a.billing.invoicing && ['applied', 'approved'].includes(a.billing.invoicing.state)) sig.push(['Invoice billing needs a credit check', 30]);
      const score = Math.min(100, sig.reduce((n, x) => n + x[1], 0)); return { score, signals: sig, decision: score < 30 ? 'low' : 'review' };
    } };
})();
