/* MTN Cloud portal demo: shared state, business rules and UI helpers.
   Every page (sign-in, portal, cloud console, staff) reads and writes the same state in
   localStorage, so a change made in one tab shows up in the others. Demo only: passwords are
   weakly hashed and nothing here talks to a server. */
(function () {
  'use strict';

  const KEY = 'mtn-portal-demo-v7';
  const FEATURES = { wallet: true }; // set to false to take the wallet out of every screen
  // Placeholder starting spend limits per customer class. MTN's business decides the real numbers.
  // The spend limit levels Morpheus offers. Customers can only ask for an amount on this list. To be verified before production.
  const BUDGET_LIST = [1000000, 2000000, 5000000, 10000000, 20000000, 50000000, 100000000];
  // Placeholder: the business decides every number in LIMITS and BUDGETS. All of them are listed in CHANGES.md.
  const LIMITS = {
    phoneAccounts: 1,         // verified accounts allowed per mobile number
    pwFails: 5,               // wrong passwords before a sign-in lock
    pwLockMin: 15,            // minutes the sign-in stays locked
    resetTtlMin: 30,          // minutes a password reset code lasts
    ownerMax: 1,              // a tenant has exactly one account owner
    pwMin: 10,                // shortest password, for every user
    mfaMax: 8,                // second-step devices one user may register
    fourEyesBudget: 10000000, // a budget at or above this needs a second person
    creditLimit: 500000,      // a credit note above this needs a second finance approver
    auditKeep: 5000,          // audit entries kept live before older ones move to the archive (never deleted)
    eventsKeep: 2000,         // the same for events
  };
  // Staff can only set budgets Morpheus accepts. The low levels are the starting spend limits. Placeholder until the Morpheus team confirms.
  const LEVELS = [100000, 250000, 500000].concat(BUDGET_LIST);
  const STAFF_DOMAIN = 'mtncloud.ng'; // staff accounts never sign up as customers
  // Placeholder: starting spend limits. Individuals start lower until they have a payment history (review decision).
  const BUDGETS = { individual: 100000, business: 1000000 };
  const CLASS_LABEL = { individual: 'Individual', business: 'Business' };
  const PRICE = { vcpu: 9500, ram: 3200, diskGb: 38 }; // illustrative monthly naira rates
  const SIZES = [
    { k: 'small', n: 'Small', vcpu: 2, ram: 4 }, { k: 'medium', n: 'Medium', vcpu: 4, ram: 16 },
    { k: 'large', n: 'Large', vcpu: 8, ram: 32 }, { k: 'xlarge', n: 'Extra large', vcpu: 16, ram: 64 },
  ];
  const IMAGES = ['Ubuntu 24.04 LTS', 'Rocky Linux 9', 'Debian 12', 'Windows Server 2022'];
  const REGISTRY = { '1843322': 'Kora Freight & Logistics Ltd', '1550192': 'Sahel Agro Exports Ltd', '412907': 'Delta Shield Insurance Plc', '998105': 'Ogun Agro Processing Ltd' };
  const SIZE_OPTIONS = ['1 to 50', '51 to 250', '251 to 1,000', 'More than 1,000'];
  const OTP_TTL = 10 * 60 * 1000;
  const VAT = 0.075; // Nigerian VAT, shown on every invoice
  const SERVICES = [{ k: 'compute', n: 'Compute' }, { k: 'blockstorage', n: 'Block storage' }, { k: 'objectstorage', n: 'Object storage' }, { k: 'network', n: 'Network and security' }, { k: 'backup', n: 'Backup' }];
  const SPLIT = { compute: 0.58, blockstorage: 0.16, objectstorage: 0.06, network: 0.12, backup: 0.08 };
  const MON_FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const naira = (n) => '₦' + Math.round(n).toLocaleString('en-NG');
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const p2 = (n) => String(n).padStart(2, '0');
  const fmtDate = (t) => { const d = new Date(t); return `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}`; };
  const fmtDT = (t) => { const d = new Date(t); return `${fmtDate(t)}, ${p2(d.getHours())}:${p2(d.getMinutes())}`; };
  const fmtRel = (t) => { const s = Math.round((Date.now() - t) / 1000); if (s < 45) return 'just now'; if (s < 3600) return `${Math.round(s / 60)} min ago`; if (s < 86400) return `${Math.round(s / 3600)} h ago`; if (s < 86400 * 30) return `${Math.round(s / 86400)} d ago`; return fmtDate(t); };
  const uid = (p = '') => p + Math.random().toString(36).slice(2, 8);
  const initials = (n) => String(n || '?').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  const first = (n) => String(n || '').trim().split(/\s+/)[0] || 'there';
  const hash = (s) => 'h' + [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const digits = (s) => String(s || '').replace(/\D/g, '');
  const ymOf = (t) => { const d = new Date(t); return d.getFullYear() + '-' + p2(d.getMonth() + 1); };
  const addMonths = (ym, n) => { const d = new Date(+ym.slice(0, 4), +ym.slice(5) - 1 + n, 1); return ymOf(d.getTime()); };
  const monthLabel = (ym) => MON_FULL[+ym.slice(5) - 1] + ' ' + ym.slice(0, 4);
  const rng = (seed) => { let h = 0; for (const c of String(seed)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return () => { h = (h * 1664525 + 1013904223) >>> 0; return h / 4294967296; }; };
  const walletAccount = (a) => '5' + digits(a.id).padStart(9, '0');

  const P = {
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    unlock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/>',
    check: '<path d="M20 6 9 17l-5-5"/>', x: '<path d="M18 6 6 18M6 6l12 12"/>', plus: '<path d="M12 5v14M5 12h14"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>', users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 13.5a6.5 6.5 0 0 1 3.5 6.5"/>',
    building: '<rect x="4" y="3" width="16" height="18" rx="1.5"/><path d="M9 7h1M14 7h1M9 11h1M14 11h1M9 15h1M14 15h1M10 21v-3h4v3"/>',
    phone: '<rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M11 18.5h2"/>', card: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19M6 15h4"/>',
    wallet: '<path d="M3.5 7.5A2.5 2.5 0 0 1 6 5h11v3"/><rect x="3.5" y="8" width="17" height="12" rx="2.5"/><path d="M16 14h2.5"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>', bell: '<path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
    upload: '<path d="M12 15V4m0 0L7.5 8.5M12 4l4.5 4.5"/><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>', file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
    arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>', back: '<path d="M19 12H5m6 6-6-6 6-6"/>', shield: '<path d="M12 3 4 6v6c0 5 3.5 8.5 8 9 4.5-.5 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-5M12 8h.01"/>', alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', out: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 17l-5-5 5-5M5 12h11"/>',
    home: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/>', gauge: '<path d="M4 18a8 8 0 1 1 16 0"/><path d="m12 18 4-6"/>', server: '<rect x="3" y="4" width="18" height="7" rx="1.5"/><rect x="3" y="13" width="18" height="7" rx="1.5"/><path d="M7 7.5h.01M7 16.5h.01"/>',
    cloud: '<path d="M17.5 19a4.5 4.5 0 0 0 .6-8.96A6 6 0 0 0 6.6 9.2 4.5 4.5 0 0 0 7 19z"/>', ext: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>',
    key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="m11 12 9-9M17 6l3 3"/>', trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>', receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
    download: '<path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5"/><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
    list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>', menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    google: '<path d="M21 12.2c0-.7-.1-1.3-.2-1.9H12v3.6h5a4.3 4.3 0 0 1-1.9 2.8v2.3h3c1.8-1.6 2.9-4 2.9-6.8z"/><path d="M12 21c2.5 0 4.6-.8 6.1-2.3l-3-2.3c-.8.6-1.9.9-3.1.9a5.4 5.4 0 0 1-5.1-3.7H3.8v2.4A9 9 0 0 0 12 21z"/><path d="M6.9 13.6a5.4 5.4 0 0 1 0-3.2V8H3.8a9 9 0 0 0 0 8z"/><path d="M12 6.6c1.4 0 2.6.5 3.6 1.4l2.7-2.7A9 9 0 0 0 3.8 8l3.1 2.4A5.4 5.4 0 0 1 12 6.6z"/>',
    github: '<path d="M9 19c-4.3 1.4-4.3-2.5-6-3m12 5v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12 12 0 0 0-6.2 0C6.5 2.8 5.4 3.1 5.4 3.1a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4 9.5c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21"/>',
    windows: '<path d="M3 5.5 11 4.4v7H3zM12 4.3 21 3v8.4h-9zM3 12.6h8v7L3 18.5zM12 12.6h9V21l-9-1.3z"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14.5-4.5L4 8M4 4v4h4M4 13a8 8 0 0 0 14.5 4.5L20 16M20 20v-4h-4"/>', megaphone: '<path d="M3 11v2a1 1 0 0 0 1 1h3l6 4V6L7 10H4a1 1 0 0 0-1 1z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>', wand: '<path d="m4 20 11-11M14 4l1.5 3L19 8.5 15.5 10 14 13l-1.5-3L9 8.5 12.5 7z"/>',
    rocket: '<path d="M5 15c-1.5 1.5-2 5-2 5s3.5-.5 5-2"/><path d="M9 15 6.5 12.5C8 7 12.5 3.5 20.5 3.5 20.5 11.5 17 16 11.5 17.5z"/><circle cx="15" cy="9" r="1.6"/>', cal: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M8 3v4M16 3v4M3.5 10h17"/>', route: '<circle cx="6" cy="19" r="2.5"/><circle cx="18" cy="5" r="2.5"/><path d="M8.5 19H16a3.5 3.5 0 0 0 0-7H8a3.5 3.5 0 0 1 0-7h7.5"/>', layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>', flag: '<path d="M5 21V4m0 0h11l-2 4 2 4H5"/>', box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>', doc: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h4"/>', sign: '<path d="M3 17c3-4 5-9 7-9s-1 9 1 9 3-4 4-4 1 3 3 3 2-1 3-1"/><path d="M3 21h18"/>', search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>', life: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5"/><path d="m5.6 5.6 3.9 3.9M14.5 14.5l3.9 3.9M18.4 5.6l-3.9 3.9M9.5 14.5l-3.9 3.9"/>', chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.9A8 8 0 1 1 21 12z"/>', send: '<path d="M21 3 3 10.5l7 2.5 2.5 7z"/><path d="m10 13 4-4"/>', paperclip: '<path d="m21 11-8.6 8.6a5 5 0 0 1-7-7l8.6-8.6a3.3 3.3 0 0 1 4.7 4.7l-8.6 8.6a1.7 1.7 0 0 1-2.4-2.4l8-8"/>', bot: '<rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01M9.5 17h5"/>', up: '<path d="M12 19V5m-6 6 6-6 6 6"/>', fingerprint: '<path d="M12 11v3a6 6 0 0 1-1 3.3M8 10.5a4 4 0 0 1 8 0V14c0 2 .5 3.5 1.5 5M5 12a7 7 0 0 1 14 0v2c0 1.5.3 3 1 4.5M8.5 15c0 2 .4 3.5 1.2 5"/>',
  };
  const ic = (n, c = '') => `<svg class="ic ${c}" viewBox="0 0 24 24" aria-hidden="true">${P[n] || ''}</svg>`;

  /* ---------------- people, roles and tenants ----------------
     A person (one email, one sign-in) can belong to several tenants. Each membership carries a role.
     Console 2 holds every role. A role that includes the cloud console is also a role in Morpheus:
     Console 2 creates it there, and roles the cloud team adds in Morpheus are read back. */
  const PERMS = [
    ['billing.view', 'See billing and cost'], ['billing.pay', 'Pay invoices, change cards and wallet'], ['budget.request', 'Ask for a higher spend limit'],
    ['people.manage', 'Add and remove people, create roles'], ['security.manage', 'Change security settings and company sign-in'],
    ['support.view', 'See support requests'], ['support.manage', 'Raise and manage support requests'], ['support.access', 'Approve engineer access to the tenant'],
  ];
  // What a linked role may do inside Morpheus. Morpheus owns this; Console 2 mirrors it.
  // Morpheus's own permission model, mirrored here: feature permissions with an access level each, and which groups a role can see.
  // Users, roles, identity sources and tenant settings stay locked because Console 2 and MTN manage them.
  const MLV = { none: 'No access', read: 'Read', user: 'Use', full: 'Full' }, MLV_ORDER = ['none', 'read', 'user', 'full'];
  const MFEATURES = [['instances', 'Instances', 'Provisioning', 4], ['apps', 'Apps', 'Provisioning', 4], ['blueprints', 'Blueprints', 'Provisioning', 3], ['catalog', 'Service catalog', 'Provisioning', 3],
    ['networks', 'Networks', 'Infrastructure', 4], ['storage', 'Storage volumes', 'Infrastructure', 4], ['backups', 'Backups', 'Infrastructure', 4], ['images', 'Images', 'Infrastructure', 3],
    ['monitoring', 'Monitoring', 'Operations', 3], ['logs', 'Logs', 'Operations', 2], ['reports', 'Reports and usage', 'Operations', 3], ['tasks', 'Tasks and workflows', 'Operations', 3]]
    .map(([k, l, area, n]) => ({ k, l, area, lv: n === 4 ? ['none', 'read', 'user', 'full'] : n === 3 ? ['none', 'read', 'full'] : ['none', 'read'] }));
  const MLOCKED = ['Users and roles, managed in the Identity Center', 'Identity sources and sign-in, managed by MTN Cloud', 'Tenant settings, clouds and plans, managed by MTN Cloud'];
  const MGROUPS = ['Production', 'Staging', 'Development'];
  const MPRESET = { read: 'Read only', operate: 'Operator', admin: 'Cloud administrator', full: 'Tenant administrator' };
  const mpreset = (kind) => {
    const p = {}; MFEATURES.forEach((f) => { const top = f.lv[f.lv.length - 1]; p[f.k] = kind === 'read' ? 'read' : kind === 'operate' ? (['instances', 'apps', 'storage', 'backups'].includes(f.k) ? 'user' : 'read') : top; });
    if (kind === 'admin') { p.blueprints = 'read'; p.tasks = 'read'; } return p;
  };
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const mrole = (name, perms, source = 'portal', groups = 'all') => ({ name, perms: typeof perms === 'string' ? mpreset(perms) : perms, groups, source });
  const hasConsole = (r) => !!(r && r.morpheus && Object.values(r.morpheus.perms).some((v) => v !== 'none'));
  const mLabel = (m) => { const k = Object.keys(MPRESET).find((x) => m.groups === 'all' && JSON.stringify(mpreset(x)) === JSON.stringify(MFEATURES.reduce((o, f) => (Object.assign(o, { [f.k]: m.perms[f.k] || 'none' })), {}))); return k ? MPRESET[k] : 'Custom'; };
  const defaultRoles = () => [
    { id: 'owner', name: 'Account owner', desc: 'Every right. Belongs to whoever created the tenant and cannot be removed.', perms: PERMS.map((x) => x[0]), system: true, morpheus: mrole('Tenant administrator', 'full') },
    { id: 'admin', name: 'Administrator', desc: 'Runs the tenant day to day, except security settings.', perms: ['billing.view', 'billing.pay', 'budget.request', 'people.manage', 'support.view', 'support.manage', 'support.access'], system: true, morpheus: mrole('Cloud administrator', 'admin') },
    { id: 'finance', name: 'Finance', desc: 'Billing, payments, budget and spend limit. No cloud console.', perms: ['billing.view', 'billing.pay', 'budget.request', 'support.view', 'support.manage'], system: true, morpheus: null },
    { id: 'operator', name: 'Cloud operator', desc: 'Works in the cloud console and can see billing and cost.', perms: ['billing.view', 'support.view', 'support.manage'], system: true, morpheus: mrole('Operator', 'operate') },
    { id: 'viewer', name: 'Viewer', desc: 'Looks but does not change anything.', perms: ['billing.view', 'support.view'], system: true, morpheus: mrole('Read only', 'read') },
  ];

  /* ---------------- state ---------------- */
  let S = null;
  const MTN = (window.MTN = { FEATURES, BUDGETS, CLASS_LABEL, PRICE, SIZES, IMAGES, SIZE_OPTIONS, REGISTRY, $, $$, esc, naira, fmtDate, fmtDT, fmtRel, ic, initials, first, uid, digits });

  function defaultAlerts() { return [50, 80, 100].map((p) => ({ id: 'al' + p, pct: p, email: true, sms: false, fired: '' })); }
  function blankAcct(o) {
    const a = Object.assign({
      id: 'ACC-' + (S.seq.acc++), tid: mkTid(S.seq.tid = (S.seq.tid || 0) + 1), alias: '', ownerEmail: '', name: '', type: null, cls: null, startBudget: 0, status: 'signed_up', createdAt: Date.now(),
      phone: { number: '', verified: false, otp: null, sentAt: 0, attempts: 0 },
      business: { company: '', rc: '', tin: '', address: '', size: '', role: '', spend: '', docs: [], cac: null, submittedAt: 0 },
      verification: { state: 'not_started', note: '', at: 0, by: '' },
      billing: { details: null, card: null, wallet: { open: false, balance: 0 }, invoicing: { state: 'none', spend: '', contact: '', reason: '', at: 0, decidedAt: 0, terms: 30, note: '' }, invoices: [], payments: [], walletTx: [], months: [], alerts: defaultAlerts(), alertPhone: '', contacts: [], invoiceEmail: true },
      tenant: null, budgetRequests: [], activateAt: 0,
    }, o);
    a.roles = defaultRoles(); a.security = { mfa: false, domain: '', requireCompany: false, externalWatchers: false, session: '8 hours', directory: '' };
    a.members = a.ownerEmail ? [{ email: a.ownerEmail, username: 'root', contact: a.ownerEmail, name: '', roleId: 'owner', status: 'active', by: '', at: a.createdAt, lastSeen: 0 }] : [];
    // a.mph is the Morpheus side of the sync: the roles as Morpheus holds them. a.mUsers are the users Morpheus has created.
    a.mph = a.roles.filter((r) => r.morpheus).map((r) => ({ name: r.morpheus.name, perms: clone(r.morpheus.perms), groups: 'all' })); a.mUsers = {}; a.morpheusSyncedAt = a.createdAt;
    return a;
  }

  function seed() {
    const T = Date.now(), D = 86400000;
    S = { v: 1, users: {}, session: null, pending: null, accounts: {}, outbox: [], audit: [], events: [], seq: { acc: 1040, tid: 0 } };
    const add = (email, name, spec, method = 'google') => { const a = blankAcct(Object.assign({ ownerEmail: email, name }, spec)); S.accounts[a.id] = a; S.users[email] = newUser({ pid: email, kind: 'root', email, name, tenantId: a.id, accountId: a.id, pw: hash(DEMO_PW), method, mfa: [{ id: uid('mf'), type: 'totp', name: 'Authenticator app', secret: 'DEMO' + email.length + 'SECRETXYZ', at: Date.now() }], recovery: recoveryNew().map((c) => hash(c)) }); return a; };
    const biz = (company, rc, tin, address, size, role, spend) => ({ company, rc, tin, address, size, role, spend, docs: [{ id: uid(), kind: 'cac', name: company.split(' ')[0].toLowerCase() + '-cac-certificate.pdf', size: 412000 }, { id: uid(), kind: 'id', name: 'director-id.jpg', size: 880000 }], cac: cacCheck(rc, company), submittedAt: T - D });
    const card = (last4 = '4081') => ({ brand: 'Visa', last4, exp: '09/28' });
    const wal = (b) => ({ open: true, balance: b });
    const bill = (name, address, tin = '', contact = '') => ({ details: { name, address, tin, contact }, card: card(), wallet: wal(0), invoicing: { state: 'none', spend: '', contact: '', reason: '', at: 0, decidedAt: 0, terms: 30, note: '' }, invoices: [], payments: [], walletTx: [], months: [], alerts: defaultAlerts(), alertPhone: '', contacts: [], invoiceEmail: true });

    add('halima@sahelagro.ng', 'Halima Sani', { type: 'business', status: 'setting_up', phone: { number: '+2348062204411', verified: false, otp: null, sentAt: 0, attempts: 0 }, business: biz('Sahel Agro Exports Ltd', 'RC 1550192', '21880011-0001', '14 Zaria Road, Kano', '51 to 250', 'Head of IT', '₦500,000 to ₦2m'), verification: { state: 'in_review', note: '', at: T - D, by: '' }, billing: bill('Sahel Agro Exports Ltd', '14 Zaria Road, Kano', '21880011-0001') });
    const d = add('kunle.ajayi@deltashield.ng', 'Kunle Ajayi', { type: 'business', cls: 'business', startBudget: 50000000, status: 'active', business: biz('Delta Shield Insurance Plc', 'RC 412907', '10044821-0001', '1 Marina, Lagos', 'More than 1,000', 'Head of Infrastructure', 'Over ₦20m'), verification: { state: 'passed', note: '', at: T - 210 * D, by: 'Kemi Shittu' }, billing: Object.assign(bill('Delta Shield Insurance Plc', '1 Marina, Lagos', '10044821-0001'), { invoicing: { state: 'approved', spend: 'Over ₦20m', contact: 'ap@deltashield.ng', reason: 'Group procurement runs on invoice.', at: T - 180 * D, decidedAt: T - 178 * D, terms: 30, note: '' } }), createdAt: T - 210 * D });
    d.tenant = { id: 'tnt-delta-shield-07', name: 'Delta Shield Insurance Plc', budget: 50000000, baseSpend: 31400000, vms: [], createdAt: T - 209 * D };
    d.billing.contacts = ['ap@deltashield.ng', 'kunle.ajayi@deltashield.ng'];
    genHistory(d, { months: 6, base: 28200000, growth: 0.022, invoiced: true, credit: { at: 3, amount: 250000, note: 'Service credit for the planned maintenance overrun in June' } });
    const o = add('bisi.coker@ogunagro.ng', 'Bisi Coker', { type: 'business', cls: 'business', startBudget: BUDGETS.business, status: 'active', business: biz('Ogun Agro Processing Ltd', 'RC 998105', '33100914-0001', '8 Abeokuta Way, Ogun', '51 to 250', 'IT Manager', '₦500,000 to ₦2m'), verification: { state: 'passed', note: '', at: T - 200 * D, by: 'Kemi Shittu' }, billing: bill('Ogun Agro Processing Ltd', '8 Abeokuta Way, Ogun', '33100914-0001'), createdAt: T - 200 * D });
    o.tenant = { id: 'tnt-ogun-agro-31', name: 'Ogun Agro Processing Ltd', budget: BUDGETS.business, baseSpend: 640000, vms: [], createdAt: T - 199 * D };
    o.billing.contacts = ['accounts@ogunagro.ng'];
    genHistory(o, { months: 6, base: 515000, growth: 0.045, topups: [{ i: 6, amount: 400000, channel: 'Bank transfer' }, { i: 3, amount: 300000, channel: 'Card' }, { i: 1, amount: 350000, channel: 'Bank transfer' }], failedAt: 4 });
    d.budgetRequests.push({ id: uid('br'), at: T - 3600000 * 5, from: 50000000, to: 100000000, reason: 'We are moving our remaining group workloads to MTN Cloud this quarter and need room for the migration waves.', status: 'pending', decidedAt: 0, by: '', note: '' });
    const ind = add('tobi.adeyemi@gmail.com', 'Tobi Adeyemi', { type: 'individual', cls: 'individual', startBudget: BUDGETS.individual, status: 'active', phone: { number: '+2348035550142', verified: true, otp: null, sentAt: 0, attempts: 0 }, verification: { state: 'passed', note: '', at: T - 190 * D, by: 'System' }, billing: bill('Tobi Adeyemi', '5 Allen Avenue, Ikeja, Lagos', '', 'tobi.adeyemi@gmail.com'), createdAt: T - 190 * D });
    ind.tenant = { id: 'tnt-tobi-adeyemi-52', name: 'Tobi Adeyemi', budget: BUDGETS.individual, baseSpend: 96000, vms: [], createdAt: T - 189 * D };
    ind.billing.contacts = ['tobi.adeyemi@gmail.com'];
    genHistory(ind, { months: 6, base: 78000, growth: 0.05, topups: [{ i: 5, amount: 60000, channel: 'Card' }, { i: 2, amount: 50000, channel: 'Bank transfer' }] });
    ind.billing.alertPhone = '+2348035550142'; ind.billing.alerts.forEach((r) => { if (r.pct === 100) r.sms = true; });
    ind.budgetRequests.push({ id: uid('br'), at: T - 120 * D, from: BUDGETS.individual, to: 5000000, reason: 'I want to try a larger test environment.', status: 'declined', decidedAt: T - 119 * D, by: 'Ngozi Adebayo (Finance)', note: 'Your usage does not need this yet. Ask for 1,000,000 first and we will look again.' });
    S.outbox.push({ id: uid('m'), at: T - 189 * D, ch: 'email', to: ind.ownerEmail, subject: 'You now have access to the MTN Cloud console', body: 'Your account is ready. You can open the cloud console and deploy services within your monthly spend limit of ' + naira(BUDGETS.individual) + '.', cta: { label: 'Open cloud console', href: 'morpheus.html' }, read: true });
    ev('account.activated', ind, { class: 'individual' }, T - 189 * D);
    S.outbox.push({ id: uid('m'), at: T - 199 * D, ch: 'email', to: o.ownerEmail, subject: 'You now have access to the MTN Cloud console', body: 'Your account is ready. You can open the cloud console and deploy services within your monthly spend limit of ' + naira(BUDGETS.business) + '.', cta: { label: 'Open cloud console', href: 'morpheus.html' }, read: true });
    ev('account.activated', o, { class: 'business' }, T - 199 * D); ev('account.activated', d, { class: 'business' }, T - 209 * D);
    ev('verification.in_review', S.accounts[Object.keys(S.accounts)[0]], {}, T - D);
    // The consultant has a personal tenant of their own and works in two company tenants. Three tenants, three separate sign-ins.
    const pr = add('priya.nwosu@gmail.com', 'Priya Nwosu', { type: 'individual', cls: 'individual', startBudget: BUDGETS.individual, status: 'active', phone: { number: '+2348051112233', verified: true, otp: null, sentAt: 0, attempts: 0 }, verification: { state: 'passed', note: '', at: T - 120 * D, by: 'System' }, billing: bill('Priya Nwosu', '21 Bode Thomas Street, Surulere, Lagos', '', 'priya.nwosu@gmail.com'), createdAt: T - 120 * D });
    pr.tenant = { id: 'tnt-priya-nwosu-18', name: 'Priya Nwosu', budget: BUDGETS.individual, baseSpend: 41000, vms: [], createdAt: T - 119 * D };
    pr.billing.contacts = ['priya.nwosu@gmail.com'];
    genHistory(pr, { months: 4, base: 36000, growth: 0.04, topups: [{ i: 3, amount: 40000, channel: 'Card' }] });
    const team = (a, rows) => rows.forEach(([email, name, roleId, daysAgo, seenH]) => {
      const username = email.split('@')[0], pid = iamPid(a, username);
      S.users[pid] = newUser({ pid, kind: 'iam', username, email, name, tenantId: a.id, pw: hash(DEMO_PW) });
      a.members.push({ email: pid, username, contact: email, name, roleId, status: 'active', by: a.ownerEmail, at: T - daysAgo * D, lastSeen: seenH == null ? 0 : T - seenH * 3600000 });
      audit(a.name, `Added ${name} as ${a.roles.find((r) => r.id === roleId).name}`, a, T - daysAgo * D);
    });
    team(o, [['funmi.adeyemi@ogunagro.ng', 'Funmi Adeyemi', 'finance', 150, 3], ['chidi.eze@ogunagro.ng', 'Chidi Eze', 'operator', 120, 26], ['priya.nwosu@gmail.com', 'Priya Nwosu', 'finance', 60, 50]]);
    { const pid = iamPid(o, 'amaka.obi'); S.users[pid] = newUser({ pid, kind: 'iam', username: 'amaka.obi', email: 'amaka.obi@ogunagro.ng', name: 'Amaka Obi', tenantId: o.id, pw: hash(DEMO_PW), mustChange: true });
      o.members.push({ email: pid, username: 'amaka.obi', contact: 'amaka.obi@ogunagro.ng', name: 'Amaka Obi', roleId: 'viewer', status: 'active', by: o.ownerEmail, at: T - 2 * D, lastSeen: 0 }); }
    audit(o.name, 'Created the user amaka.obi as Viewer', o, T - 2 * D);
    d.roles.push({ id: 'auditor', name: 'Auditor', desc: 'Reads billing, invoices and activity for audits. No cloud console.', perms: ['billing.view'], system: false, morpheus: null });
    const net = mpreset('operate'); net.networks = 'full'; const bak = mpreset('operate'); bak.backups = 'full';
    d.roles.push({ id: 'netops', name: 'Network engineer', desc: 'Added by the cloud team in Morpheus.', perms: ['billing.view'], system: false, morpheus: mrole('Network engineer', net, 'morpheus') });
    d.mph.push({ name: 'Network engineer', perms: clone(net), groups: 'all' }, { name: 'Backup operator', perms: bak, groups: 'all' }); // the second one is not read into Console 2 yet
    team(d, [['tunde.bakare@deltashield.ng', 'Tunde Bakare', 'admin', 190, 5], ['sade.ogunleye@deltashield.ng', 'Sade Ogunleye', 'finance', 170, 1], ['emeka.nwosu@deltashield.ng', 'Emeka Nwosu', 'operator', 160, 8], ['zainab.musa@deltashield.ng', 'Zainab Musa', 'auditor', 90, 72], ['priya.nwosu@gmail.com', 'Priya Nwosu', 'operator', 40, 4]]);
    Object.values(S.accounts).forEach((x) => x.members.forEach((m) => { const r = x.roles.find((q) => q.id === m.roleId); if (m.status === 'active' && x.status === 'active' && hasConsole(r)) x.mUsers[m.email] = { state: 'created', at: m.at + 3600000, role: r.morpheus.name }; }));
    d.alias = 'delta-shield'; o.alias = 'ogun-agro'; S.accounts[Object.keys(S.accounts)[0]].alias = 'sahel-agro';
    migrate(S); save();
  }

  function splitLines(total, r) {
    const raw = SERVICES.map((s) => SPLIT[s.k] * (0.92 + r() * 0.16)), sum = raw.reduce((x, y) => x + y, 0); let acc = 0;
    return SERVICES.map((s, i) => { const amt = i === SERVICES.length - 1 ? total - acc : Math.round((total * raw[i]) / sum); acc += amt; return { svc: s.k, name: s.n, amt }; });
  }
  // What the tenant is running now, split by service. The same split feeds the cost charts and the month-end invoice.
  function currentLines(a) {
    const out = {}; SERVICES.forEach((s) => { out[s.k] = 0; });
    if (a.tenant) {
      SERVICES.forEach((s) => { out[s.k] += Math.round((a.tenant.baseSpend || 0) * SPLIT[s.k]); });
      a.tenant.vms.forEach((v) => { const disk = v.disk * PRICE.diskGb; out.compute += v.cost - disk; out.blockstorage += disk; });
    }
    return SERVICES.map((s) => ({ svc: s.k, name: s.n, amt: out[s.k] }));
  }
  function genHistory(a, o) {
    const r = rng(a.id), b = a.billing, T = Date.now(), D = 86400000, cur = ymOf(T), sfx = digits(a.id).slice(-4);
    const cardTxt = b.card ? `${b.card.brand} ${b.card.last4}` : ''; let bal = 0, n = 0;
    const pay = (p) => b.payments.push(Object.assign({ id: 'PAY-' + (40000000 + Math.floor(r() * 59999999)), status: 'Succeeded' }, p));
    const wtx = (w) => { bal += w.amount; b.walletTx.push(Object.assign({ id: 'WTX-' + (7000 + n++), balanceAfter: bal }, w)); };
    pay({ at: a.createdAt + 60000, kind: 'card_check', method: cardTxt, amount: 100, status: 'Reversed', note: 'Card check, reversed' });
    for (let i = o.months; i >= 1; i--) {
      const ymS = addMonths(cur, -i), Y = +ymS.slice(0, 4), M = +ymS.slice(5) - 1;
      const total = Math.round((o.base * (1 + o.growth * (o.months - i)) * (0.96 + r() * 0.08)) / 100) * 100;
      const lines = splitLines(total, r), vat = Math.round(total * VAT), issued = new Date(Y, M + 1, 1, 8, 0).getTime();
      const credit = o.credit && o.credit.at === i ? o.credit.amount : 0;
      const inv = { id: `INV-${ymS.replace('-', '')}-${sfx}`, ym: ymS, issued, due: issued, status: 'paid', lines, subtotal: total, vat, credits: credit, total: total + vat - credit, wallet: 0, card: 0, paidAt: issued, method: '' };
      if (credit) pay({ at: issued - 2 * D, kind: 'credit', method: 'Credit', amount: credit, note: o.credit.note, invoice: inv.id });
      if (o.invoiced) {
        inv.due = issued + 30 * D;
        if (inv.due > T) { inv.status = 'due'; inv.paidAt = 0; } else { inv.paidAt = inv.due - 3 * D; inv.method = 'Bank transfer'; pay({ at: inv.paidAt, kind: 'invoice_payment', method: 'Bank transfer', amount: inv.total, invoice: inv.id }); }
      } else {
        const tp = (o.topups || []).find((x) => x.i === i);
        if (tp) { const at = issued - 6 * D; wtx({ at, kind: 'topup', channel: tp.channel, amount: tp.amount, ref: 'TRF-' + (100000 + Math.floor(r() * 899999)) }); pay({ at, kind: 'topup', method: tp.channel === 'Card' ? cardTxt : 'Bank transfer', amount: tp.amount, note: 'Wallet top-up' }); }
        const applied = Math.min(bal, inv.total), rest = inv.total - applied;
        if (applied > 0) { wtx({ at: issued, kind: 'applied', channel: 'Invoice', amount: -applied, invoice: inv.id }); pay({ at: issued, kind: 'invoice_payment', method: 'Wallet', amount: applied, invoice: inv.id }); }
        if (rest > 0) { const failed = o.failedAt === i; if (failed) pay({ at: issued, kind: 'invoice_payment', method: cardTxt, amount: rest, status: 'Failed', invoice: inv.id, note: 'Card declined: insufficient funds' }); pay({ at: issued + (failed ? D : 0), kind: 'invoice_payment', method: cardTxt, amount: rest, invoice: inv.id, note: failed ? 'Retry succeeded' : '' }); }
        inv.wallet = applied; inv.card = rest; inv.method = applied && rest ? 'Wallet and card' : applied ? 'Wallet' : 'Card';
      }
      b.invoices.push(inv); b.months.push({ ym: ymS, lines, subtotal: total });
    }
    b.wallet = { open: true, balance: bal };
    b.invoices.sort((x, y) => y.issued - x.issued); b.payments.sort((x, y) => y.at - x.at); b.walletTx.sort((x, y) => y.at - x.at);
  }
  // Two different things. The spend limit (tenant.budget) is set by MTN and is the only block on deployments.
  // The budget (billing.budget) is the customer's own: it only sends alerts. Without one, alerts follow the spend limit.
  const alertBase = (a) => a.billing.budget || a.tenant.budget;
  // Budget alerts: tell the customer once when their estimate reaches each point, and again after it drops back below and returns.
  function fireAlert(a, r, used, test) {
    const own = !!a.billing.budget, b = alertBase(a), what = own ? 'budget' : 'spend limit';
    const subject = test ? 'Test: budget alert' : `You have used ${r.pct}% of your monthly ${what}`;
    const body = `${test ? 'This is a test alert. ' : ''}Your estimate for this month is ${naira(used)}, which is ${Math.round((used / b) * 100)}% of your ${naira(b)} ${what}. ${own ? `Your budget does not block anything. Deployments stop only at your ${naira(a.tenant.budget)} spend limit.` : used >= b ? 'New deployments are blocked until your spend limit is raised.' : 'Deployments that would go over the spend limit are blocked.'}`;
    // Budget alerts go to the Owner and every billing contact, and the text to the alert number.
    if (r.email) send(a, { cat: 'billing', subject, body, cta: { label: 'Review your budget', href: 'console.html#/billing/budget' } });
    if (r.sms && a.billing.alertPhone) send(a, { ch: 'sms', cat: 'billing', to: a.billing.alertPhone, subject, body: `MTN Cloud: ${subject}. Estimate ${naira(used)} of ${naira(b)}.` });
    ev('budget.alert', a, { pct: r.pct, used, test: !!test });
  }
  function checkAlerts(a) {
    if (!a.tenant || !a.tenant.budget) return 0;
    const used = spend(a), pct = (used / alertBase(a)) * 100, cur = ymOf(Date.now()); let n = 0;
    a.billing.alerts.forEach((r) => { if (pct >= r.pct) { if (r.fired !== cur && (r.email || r.sms)) { fireAlert(a, r, used); n++; } r.fired = cur; } else r.fired = ''; });
    // With a budget of their own, the customer is still told once a month before the spend limit blocks them.
    if (a.billing.budget && used >= a.tenant.budget * 0.9 && a.billing.limitWarned !== cur) {
      a.billing.limitWarned = cur; n++;
      send(a, { cat: 'billing', subject: 'You are close to your spend limit', body: `Your estimate for this month is ${naira(used)} of your ${naira(a.tenant.budget)} spend limit. Deployments that would go over it are blocked.`, cta: { label: 'See your spend limit', href: 'console.html#/billing/limit' } });
    }
    return n;
  }
  function addPay(a, p) { a.billing.payments.unshift(Object.assign({ id: 'PAY-' + (50000000 + Math.floor(Math.random() * 49999999)), at: Date.now(), status: 'Succeeded' }, p)); }
  function addWtx(a, w) { const wl = a.billing.wallet; wl.balance += w.amount; a.billing.walletTx.unshift(Object.assign({ id: 'WTX-' + Math.floor(1000 + Math.random() * 8999), at: Date.now(), balanceAfter: wl.balance }, w)); }

  /* Versioned migration of saved data. Each step runs once (S.schema records the last one run) and is safe to run
     twice. The staff side has its own steps in staff.js, recorded in S.staffdir.schema. */
  const SCHEMA = 3;
  function migrate(x) {
    if ((x.schema || 1) < 2) {
      x.demo = x.demo !== false; x.seq = x.seq || { acc: 1040 }; x.seq.inv = x.seq.inv || 100000;
      Object.values(x.users || {}).forEach((u) => { if (u.emailVerified === undefined) u.emailVerified = true; if (!u.links) u.links = [u.method]; if (u.fails === undefined) { u.fails = 0; u.lockUntil = 0; } });
      x.audit = (x.audit || []).map((r) => (r.id ? r : Object.assign({ id: uid('au'), realm: 'legacy', actorId: 'legacy', action: '', app: '', target: '', before: null, after: null, reason: '' }, r)));
      x.events = (x.events || []).map((e) => (e.v ? e : Object.assign({ v: 1, actorId: 'legacy' }, e)));
      const byAddr = (t) => Object.values(x.accounts || {}).find((a) => a.ownerEmail === t || (a.phone && a.phone.number === t) || (a.billing && a.billing.alertPhone === t));
      (x.outbox || []).forEach((m) => {
        if (m.cat) return;
        const invite = /invited you/i.test(m.subject || ''), a = invite ? null : byAddr(m.to);
        m.acct = a ? a.id : null;
        m.cat = /code|confirm your email|password reset/i.test(m.subject || '') ? 'code' : /invoice|budget|spend limit|payment|credit|wallet|reminder|invoicing|alert/i.test((m.subject || '') + ' ' + (m.body || '')) ? 'billing' : 'account';
      });
      x.schema = 2;
    }
    if (x.schema < 3) { if (Object.values(x.users || {}).some((u) => u.kind)) x.schema = 3; else migrateIdentity(x); }
    return x;
  }
  // Schema 3: from "one email, many memberships" to the AWS model. Each tenant keeps its owner as the account owner. Everyone else
  // becomes a team member inside that one tenant, with their old email kept as a contact address. People who held several
  // memberships now hold several separate team members. An account owner must set up a second step at the next sign-in.
  function migrateIdentity(x) {
    x.seq = x.seq || {}; x.seq.tid = x.seq.tid || 0; x.pending = null; const old = x.users || {}, users = {}, rootTaken = {};
    const take = (a) => { if (!a.tid) a.tid = mkTid(x.seq.tid = x.seq.tid + 1); if (a.alias === undefined) a.alias = ''; };
    Object.values(x.accounts || {}).forEach((a) => {
      take(a); const o = old[a.ownerEmail] || {}; let rootPid = a.ownerEmail;
      if (rootTaken[rootPid]) rootPid = a.tid + '/root'; rootTaken[rootPid] = true;
      users[rootPid] = Object.assign(newUser({ pid: rootPid, kind: 'root', email: a.ownerEmail, name: o.name || '', tenantId: a.id, accountId: a.id, pw: o.pw || '', emailVerified: o.emailVerified !== false }), { fails: 0, lockUntil: 0 });
      const mm = a.members.find((m) => m.email === a.ownerEmail && m.roleId === 'owner'); if (mm) { mm.email = rootPid; mm.username = 'root'; mm.contact = a.ownerEmail; }
      a.members.forEach((m) => {
        if (m === mm || m.username) return;
        const u0 = old[m.email] || {}; let un = String(m.email).split('@')[0].toLowerCase().replace(/[^a-z0-9._-]/g, '') || 'user', k = un, n = 1;
        while (users[a.tid + '/' + k] || a.members.some((q) => q.email === a.tid + '/' + k)) k = un + (++n);
        const pid = a.tid + '/' + k; const was = m.email; m.contact = was; m.username = k; m.email = pid; if (m.status === 'invited') m.status = 'active';
        users[pid] = newUser({ pid, kind: 'iam', username: k, email: was, name: m.name || u0.name || k, tenantId: a.id, pw: u0.pw || '', mustChange: true });
        if (a.mUsers && a.mUsers[was]) { a.mUsers[pid] = a.mUsers[was]; delete a.mUsers[was]; }
      });
      if (a.mUsers && rootPid !== a.ownerEmail && a.mUsers[a.ownerEmail]) { a.mUsers[rootPid] = a.mUsers[a.ownerEmail]; delete a.mUsers[a.ownerEmail]; }
    });
    x.users = users; x.session = null; x.active = null; x.pick = false; x.schema = 3; return x;
  }
  function load() { let v = null; try { v = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* private mode */ } if (v && v.v === 1) S = migrate(v); else seed(); Object.values(S.accounts).forEach((x) => (x.roles || []).forEach((r) => { if (r.id === 'owner') r.name = 'Account owner'; })); return S; }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* ignore */ } }
  function commit() { save(); if (typeof MTN.render === 'function') MTN.render(); }
  window.addEventListener('storage', (e) => { if (e.key === KEY) { load(); if (typeof MTN.render === 'function') MTN.render(); } });

  const state = () => S;
  const memberOf = (a, email) => (a ? a.members.find((m) => m.email === email && m.status === 'active') : null) || null;
  const tenantsOf = (email) => Object.values(S.accounts).filter((a) => memberOf(a, email)).sort((x, y) => (y.ownerEmail === email) - (x.ownerEmail === email) || x.createdAt - y.createdAt);
  // The tenant the signed-in person is working in. A person can belong to several, so the choice is remembered.
  const me = () => {
    const u = S.session && S.users[S.session]; if (!u) return null;
    let a = S.accounts[S.active]; if (a && memberOf(a, S.session)) return a;
    a = tenantsOf(S.session)[0] || null; S.active = a ? a.id : null; return a;
  };
  const locked = (a) => !!a && !!a.security.requireCompany && !isOwner(a) && S.method !== 'sso';
  const tname = (a) => a.business.company || a.name || a.ownerEmail;
  const TRANSFER_DAYS = 7;
  function openTransfer(a, d, by) {
    if (a.closed) return { ok: false, error: 'This account is closed.' };
    if (a.type !== 'business') return { ok: false, error: 'An individual account belongs to one person and cannot be transferred.' };
    const email = String(d.email || '').trim().toLowerCase(), name = String(d.name || '').trim();
    if (name.length < 2) return { ok: false, field: 'name', error: "Enter the new owner's full name." };
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.endsWith('@' + STAFF_DOMAIN)) return { ok: false, field: 'email', error: 'Enter a valid email address.' };
    if (S.users[email]) return { ok: false, field: 'email', error: 'This email already owns an account. Use a different address.' };
    a.transfer = { email, name, code: String(Math.floor(100000 + Math.random() * 900000)), at: Date.now(), tries: 0, by };
    sendTo(email, { cat: 'code', subject: `You are asked to own ${tname(a)} on MTN Cloud`, body: `Hi ${first(name)}, accept ownership at index.html#accept=${encodeURIComponent(email)} and enter the code ${a.transfer.code}. It works for ${TRANSFER_DAYS} days.` });
    sendTo(a.ownerEmail, { cat: 'account', subject: 'Ownership transfer started', body: `${by === 'staff' ? 'MTN support' : 'You'} started moving ownership of ${tname(a)} to ${email}. Nothing changes until they accept. If you did not expect this, contact MTN support.` });
    const who2 = by === 'staff' ? staffName() : label(S.session);
    ev('account.transfer_started', a, { to: email, by }); audit(who2, `Started an ownership transfer to ${email}`, a, Date.now(), { action: 'account.transfer_started', after: email, reason: d.reason || '' });
    commit(); return { ok: true };
  }
  // What must be cleared before an account can close.
  function closeBlockers(a) {
    const out = [], n = a.tenant ? a.tenant.vms.length : 0, due = a.billing.invoices.filter((i) => i.status !== 'paid').length;
    if (n) out.push(`Delete your ${n} running ${n === 1 ? 'service' : 'services'} in the cloud console first.`);
    if (due) out.push(`Pay your ${due} open ${due === 1 ? 'invoice' : 'invoices'} first.`);
    return out;
  }
  // Invoicing rules, shared by the billing step and the later application. Approval itself waits for verification.
  function checkInvoicing(a, d) {
    if (a.type !== 'business' || a.verification.state === 'declined') return { ok: false, error: 'Invoicing is for businesses we can verify.' };
    if (['applied', 'approved'].includes(a.billing.invoicing.state)) return { ok: false, error: 'Your application is already with our finance team.' };
    if (!String(d.spend || '').trim()) return { ok: false, field: 'ispend', error: 'Choose your expected monthly spend.' };
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.contact || '')) return { ok: false, field: 'icontact', error: 'Enter your accounts payable email.' };
    return null;
  }
  function openInvoicing(a, d) {
    a.billing.invoicing = { state: 'applied', spend: d.spend, contact: d.contact, reason: d.reason || '', at: Date.now(), decidedAt: 0, terms: 30, note: '' };
    ev('invoicing.applied', a, { spend: d.spend }); audit(a.name, 'Applied for invoicing', a);
  }
  const nameOf = (email, m) => (m && m.name) || (S.users[email] && S.users[email].name) || label(email);
  const who = () => { const u = S.session && S.users[S.session]; return u ? { email: u.pid, pid: u.pid, label: label(u.pid), contact: u.email, username: u.username, name: u.name || '' } : null; };
  const roleById = (a, id) => a.roles.find((r) => r.id === id) || null;
  const roleOf = (a, email) => { const m = memberOf(a, email || S.session); return m ? roleById(a, m.roleId) : null; };
  const isOwner = (a = me(), email = S.session) => { const m = memberOf(a, email); return !!m && m.roleId === 'owner'; };
  const owners = (a) => a.members.filter((m) => m.status === 'active' && m.roleId === 'owner');
  // One mobile number verifies at most LIMITS.phoneAccounts accounts.
  const phoneTaken = (n, self) => Object.values(S.accounts).filter((x) => x !== self && x.phone && x.phone.verified && x.phone.number === n).length >= LIMITS.phoneAccounts;
  // Two people are needed when the budget is large or the risk score is high. The same rule applies to every later spend limit change.
  const needsSecond = (a, budget) => Number(budget) >= LIMITS.fourEyesBudget || (!!window.Staff && window.Staff.riskOf && window.Staff.riskOf(a).score >= 30);
  // Cloud console access is not a permission of its own: a role has it when it is linked to a Morpheus role.
  const can = (perm, a = me(), email = S.session) => {
    const m = memberOf(a, email); if (!m) return false; if (m.roleId === 'owner') return true;
    const r = roleById(a, m.roleId); if (!r) return false;
    return perm === 'console.open' ? hasConsole(r) : r.perms.includes(perm);
  };
  const ord = (v) => MLV_ORDER.indexOf(v || 'none');
  // The highest level the signed-in person holds for a Morpheus feature. Nobody can hand out more than that: the same idea as Morpheus's tenant role ceiling.
  const maxLevel = (a, f) => { if (isOwner(a)) return f.lv[f.lv.length - 1]; const r = roleOf(a); return r && r.morpheus ? (r.morpheus.perms[f.k] || 'none') : 'none'; };
  const canGrant = (a, perms, morpheus) => {
    if (isOwner(a)) return true;
    if (!perms.every((p) => can(p, a))) return false;
    if (!morpheus) return true;
    const mine = roleOf(a), mp = mine && mine.morpheus; if (!mp) return false;
    if (!MFEATURES.every((f) => ord(morpheus.perms[f.k]) <= ord(mp.perms[f.k]))) return false;
    return mp.groups === 'all' || (morpheus.groups !== 'all' && morpheus.groups.every((g) => mp.groups.includes(g)));
  };
  const mphSet = (a, m) => { const v = { name: m.name, perms: clone(m.perms), groups: clone(m.groups) }, x = a.mph.find((q) => q.name === m.name); if (x) Object.assign(x, v); else a.mph.push(v); };
  const mphDel = (a, name) => { a.mph = a.mph.filter((x) => x.name !== name); };
  // Morpheus users follow the people: someone who loses console access is disabled there, in this tenant only.
  const reconcileUsers = (a) => Object.keys(a.mUsers).forEach((email) => {
    const m = memberOf(a, email), r = m && roleById(a, m.roleId), u = a.mUsers[email];
    if ((!m || !hasConsole(r)) && u.state === 'created') { u.state = 'disabled'; u.at = Date.now(); ev('morpheus.user_disabled', a, { email }); }
  });
  // How many Morpheus roles differ from what Console 2 last read. A real build polls or listens, so this is only shown in the demo.
  const mphPending = (a) => a.mph.filter((x) => { const r = a.roles.find((q) => q.morpheus && q.morpheus.name === x.name); return !r ? !a.roles.some((q) => q.name.toLowerCase() === x.name.toLowerCase()) : JSON.stringify([r.morpheus.perms, r.morpheus.groups]) !== JSON.stringify([x.perms, x.groups]); }).length;
  const acct = (id) => S.accounts[id];
  const spend = (a) => (a.tenant ? a.tenant.baseSpend + a.tenant.vms.reduce((n, v) => n + v.cost, 0) : 0);
  const vmCost = (sizeKey, disk) => { const z = SIZES.find((s) => s.k === sizeKey); return z.vcpu * PRICE.vcpu + z.ram * PRICE.ram + disk * PRICE.diskGb; };
  /* ---------------- who is acting, audit and events ----------------
     One audit store for both realms. Each record says who acted (an id from the signed-in session, never a name
     passed in), what they did, to what, and the value before and after. Nothing is deleted: when the live list
     grows past LIMITS.auditKeep, the oldest entries move to an archive, and that move is itself recorded. */
  const SYSTEM_ACTORS = ['System', 'MTN Cloud', 'Billing', 'MTN directory', 'Directory sync', 'SLA engine', 'Migration', 'Morpheus'];
  function actorNow() {
    try { if (window.Staff && typeof window.Staff.me === 'function') { const u = window.Staff.me(); if (u) return { id: u.email, name: u.name, realm: 'staff' }; } } catch (e) { /* staff layer not ready yet */ }
    const u = S && S.session && S.users[S.session]; if (u) return { id: u.pid, name: u.name || label(u.pid), realm: 'customer' };
    return null;
  }
  // A staff right, checked inside the domain function. Customer pages have no staff layer, so this is always false there.
  const staffCan = (perm) => { try { return !!(window.Staff && window.Staff.can && window.Staff.can(perm)); } catch (e) { return false; } };
  const staffName = () => { const w = actorNow(); return w && w.realm === 'staff' ? w.name : ''; };
  const deny = (what) => ({ ok: false, error: `Your role cannot ${what}.` });
  function archive(list, keep, store, label) {
    if (S[list].length <= keep) return;
    const old = S[list].splice(keep); S[store] = (S[store] || []).concat(old);
    if (list === 'audit') S.audit.unshift({ id: uid('au'), at: Date.now(), realm: 'system', actorId: 'system', actor: 'System', action: 'audit.archived', text: `Moved ${old.length} older ${label} to the archive. Nothing was deleted.`, acct: null, app: '', target: '', before: null, after: null, reason: '' });
  }
  function ev(name, a, payload = {}, at = Date.now()) {
    const who = actorNow(), e = { id: uid('e'), v: 1, at, name, acct: a ? a.id : null, actorId: who ? who.id : 'system', payload };
    S.events.unshift(e); archive('events', LIMITS.eventsKeep, 'eventsArchive', 'events'); deliver(e); return e;
  }
  function audit(actor, text, a, at = Date.now(), x = {}) {
    const sys = SYSTEM_ACTORS.includes(actor) || x.system, who = sys ? null : actorNow();
    S.audit.unshift({ id: uid('au'), at, realm: x.realm || (who ? who.realm : 'system'), actorId: who ? who.id : 'system', actor: who ? who.name : actor || 'System', action: x.action || '', text, acct: a ? a.id : x.acct || null, app: x.app || '', target: x.target || '', before: x.before === undefined ? null : x.before, after: x.after === undefined ? null : x.after, reason: x.reason || '' });
    archive('audit', LIMITS.auditKeep, 'auditArchive', 'audit entries');
  }
  // Every published event goes to each subscriber. A subscriber that is down or paused gets it later, from the failed-delivery queue.
  const SUBS = ['Billing system', 'CRM', 'ServiceNow', 'Analytics'];
  function deliver(e) {
    const p = S.plat; if (!p || !p.integ) return;
    SUBS.forEach((sub) => { const i = p.integ[sub]; if (i && (i.state === 'down' || i.paused)) p.dlq.unshift({ id: uid('dl'), eventId: e.id, event: e.name, sub, at: e.at, attempts: i.paused ? 0 : 1, error: i.paused ? `${sub} is paused, so this waits until it resumes` : `${sub} did not answer: connection timed out`, status: 'failed' }); });
  }
  /* Messages. Each one carries the tenant it is about (acct) and a category, so a colleague sees only the billing
     messages of the tenant they are working in, and never a sign-in or verification code. Billing mail goes to the
     billing contacts as well as the Owner. */
  function send(a, m) {
    const cat = m.cat || 'account', ch = m.ch || 'email';
    let to;
    if (m.to) to = [m.to];
    else if (ch === 'sms') to = [a.phone.number];
    else if (cat === 'billing') to = [a.ownerEmail, ...((a.billing && a.billing.invoiceEmail !== false && a.billing.contacts) || [])];
    else to = [a.ownerEmail];
    [...new Set(to.filter(Boolean))].forEach((t) => S.outbox.unshift({ id: uid('m'), at: Date.now(), ch, to: t, acct: a ? a.id : null, cat, ref: m.ref || '', subject: m.subject, body: m.body, cta: m.cta || null, read: false }));
    if (S.outbox.length > 500) S.outbox.length = 500;
  }
  // A message to one person who is not yet in a tenant (an invitation, a code, a confirmation link).
  function sendTo(to, m) { S.outbox.unshift({ id: uid('m'), at: Date.now(), ch: m.ch || 'email', to, acct: null, cat: m.cat || 'account', ref: m.ref || '', subject: m.subject, body: m.body, cta: m.cta || null, read: false }); }
  function visible(m) {
    const a = me();
    if (!a) return m.to === S.session && !m.acct;
    if (m.to === S.session) return !m.acct || m.acct === a.id || !S.accounts[m.acct];
    if (m.acct !== a.id) return false;
    if (m.cat === 'code') return false;
    if (m.ch === 'sms' && m.to === a.phone.number) return isOwner(a);
    return m.cat === 'billing' && can('billing.view', a) && (m.to === a.ownerEmail || m.to === a.billing.alertPhone);
  }
  const demoOn = () => !S || S.demo !== false;

  /* ---------------- rules ---------------- */
  function cacCheck(rc, company) {
    const num = digits(rc); const reg = REGISTRY[num];
    if (!reg) return { result: 'not_found', registered: '' };
    return { result: reg.toLowerCase() === String(company).trim().toLowerCase() ? 'match' : 'name_mismatch', registered: reg };
  }
  function normPhone(p) {
    const d = digits(p);
    if (/^0[789]\d{9}$/.test(d)) return '+234' + d.slice(1);
    if (/^234[789]\d{9}$/.test(d)) return '+' + d;
    return null;
  }
  function luhn(n) { let s = 0, alt = false; for (let i = n.length - 1; i >= 0; i--) { let d = +n[i]; if (alt) { d *= 2; if (d > 9) d -= 9; } s += d; alt = !alt; } return s % 10 === 0; }
  function checkCard(num, exp, cvc) {
    const n = digits(num);
    // Demo: only a light check, so nobody loses time on card validation. A real build would use the payment gateway.
    if (n.length < 12 || n.length > 19) return { ok: false, field: 'card', error: 'Enter the card number.' };
    const m = String(exp).match(/^(\d{1,2})\s*\/\s*(\d{2})$/) || ['', '12', '30'];
    if (!/^\d{3,4}$/.test(cvc || '123')) return { ok: false, field: 'cvc', error: 'Enter the 3 or 4 digit security code.' };
    if (n === '4000000000000002') return { ok: false, field: 'card', error: 'Your bank declined the ₦100 check. Try another card.' };
    const brand = n.startsWith('4') ? 'Visa' : /^5[1-5]|^2[2-7]/.test(n) ? 'Mastercard' : n.startsWith('506') ? 'Verve' : 'Card';
    return { ok: true, card: { brand, last4: n.slice(-4), exp: `${p2(m[1])}/${m[2]}` } };
  }

  /* ---------- identity helpers (AWS model: see the note above A) ---------- */
  const DEMO_PW = 'Demo-Pass-2026'; // every sample sign-in uses it; shown on the sign-in page while the demo flag is on
  const mkTid = (n) => String(480000000000 + n * 90911); // a 12-digit Tenant ID, like an AWS account number
  const iamPid = (a, username) => a.tid + '/' + String(username || '').trim().toLowerCase();
  const isIam = (pid) => String(pid || '').includes('/');
  const label = (pid) => { const u = S && S.users[pid]; return u ? (u.kind === 'iam' ? u.username : u.email) : String(pid || ''); };
  const contactOf = (pid) => { const u = S && S.users[pid]; return u ? u.email || '' : ''; };
  // One rule for creating and editing: required once a company directory is connected, and never shared by two users.
  const workEmailProblem = (a, email, pid) => {
    if (!email) return a.security.directory ? 'Enter their work email. Company sign-in finds them by it.' : '';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return 'Enter a valid email address.';
    if (a.security.domain && !email.endsWith('@' + a.security.domain)) return `This tenant only allows the @${a.security.domain} email domain. Change this under Sign-in and security.`;
    const other = a.members.find((m) => m.email !== pid && m.email.includes('/') && m.contact === email);
    return other ? `${other.username} already uses this work email.` : '';
  };
  // Team members company sign-in cannot find. Requiring it would lock them out.
  const noWorkEmail = (a) => a.members.filter((m) => m.email.includes('/') && !m.contact);
  const tenantByRef = (ref) => { const r = String(ref || '').trim().toLowerCase().replace(/[\s-]/g, ''); return Object.values(S.accounts).find((a) => (a.tid && a.tid === r) || (a.alias && a.alias.replace(/-/g, '') === r) || a.id.toLowerCase() === String(ref || '').trim().toLowerCase()) || null; };
  const newUser = (o) => Object.assign({ pid: '', kind: 'root', username: '', email: '', name: '', tenantId: '', pw: '', mustChange: false, emailVerified: true, verifyCode: '', mfa: [], mfaDraft: '', recovery: [], fails: 0, lockUntil: 0, links: ['password'], method: 'password', pwAt: Date.now() }, o);
  // Password rule for every user. Placeholder numbers sit in LIMITS.
  function pwProblem(pw) {
    pw = String(pw || '');
    if (pw.length < LIMITS.pwMin) return `Use at least ${LIMITS.pwMin} characters.`;
    if (!/[a-z]/.test(pw) || !/[A-Z]/.test(pw) || !/[0-9]/.test(pw)) return 'Use upper case letters, lower case letters and a number.';
    return '';
  }
  // Random characters from the browser's secure generator, with rejection sampling so every character is equally likely.
  const rnd = (n, set) => { const out = [], buf = new Uint32Array(1), lim = Math.floor(0x100000000 / set.length) * set.length; const rc = (typeof crypto !== 'undefined' && crypto.getRandomValues ? crypto : (typeof window !== 'undefined' && window.crypto) || null); if (!rc || !rc.getRandomValues) throw new Error('No secure random generator'); while (out.length < n) { rc.getRandomValues(buf); if (buf[0] < lim) out.push(set[buf[0] % set.length]); } return out.join(''); };
  const tempPassword = () => rnd(6, 'ABCDEFGHJKLMNPQRSTUVWXYZ') + '-' + rnd(4, '23456789') + '-' + rnd(6, 'abcdefghjkmnpqrstuvwxyz');
  const secretNew = () => rnd(32, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'); // 160 bits
  const recoveryNew = () => Array.from({ length: 8 }, () => [rnd(5, 'abcdefghjkmnpqrstuvwxyz23456789'), rnd(5, 'abcdefghjkmnpqrstuvwxyz23456789'), rnd(5, 'abcdefghjkmnpqrstuvwxyz23456789')].join('-')) // about 74 bits each;
  // A simulated authenticator code: six digits that change every 30 seconds and depend on the secret. A real one is TOTP (RFC 6238).
  const totpCode = (secret, t) => { let h = 2166136261; const s = secret + ':' + Math.floor(t / 30000); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return String(h % 1000000).padStart(6, '0'); };
  // Nobody is signed in when a sign-in fails (or someone else is, in the same browser), so the entry names the account that was tried.
  const failedSignIn = (u, why) => audit(label(u.pid), `Failed sign-in: ${why}`, S.accounts[u.tenantId] || null, Date.now(), { action: 'signin.failed', target: u.pid, system: true });
  // Checks a password and the lock. On success the sign-in moves to its next step (confirm, change, enrol, second step or done).
  function checkPassword(u, pw, field, method) {
    if (!u.pw || u.pw !== hash(String(pw))) {
      failedSignIn(u, 'wrong password'); save(); return { ok: false, field: 'pw', error: field === 'email' ? 'The email or password is not right.' : 'The Tenant ID, user name or password is not right.' };
    }
    u.fails = 0; u.lockUntil = 0; return A.advance(u, method);
  }

  const A = {
    /* ---------- Identity: the AWS model ----------
       A tenant owns its identities. It has one account owner (email, password and a compulsory second step) and any number of
       team members (Tenant ID, user name, password). A person who works in three tenants has three separate sign-ins.
       Internally every sign-in is a "principal id": the owner email for an account owner, "<tenant id>/<user name>" for a team member.
       S.session holds a principal id. Nothing is signed in until every step is done, so a half-finished sign-in lives in S.pending. */

    // ---- the pending step (password right, second step or first-time password change still to do) ----
    pending() { return S.pending || null; },
    cancelPending() { S.pending = null; save(); },
    // Where a half-finished sign-in goes next: confirm the email, change a first-time password, set up or give the second step.
    nextStep(u) {
      if (u.kind === 'root' && !u.emailVerified) return 'confirm';
      if (u.mustChange) return 'change';
      const a = S.accounts[u.tenantId];
      if (!u.mfa.length && (u.kind === 'root' || (a && a.security.mfa))) return 'enroll';
      if (u.mfa.length) return 'mfa';
      return 'done';
    },
    advance(u, method) {
      const t = S.accounts[u.tenantId]; if (t && t.closed) { S.pending = null; save(); return { ok: false, field: 'pw', error: 'This account is closed. Contact MTN support.' }; }
      const step = A.nextStep(u);
      if (step === 'done') { S.pending = null; A.enter(u.pid, method); audit(label(u.pid), 'Signed in', me(), Date.now(), { action: 'signin' }); commit(); return { ok: true, next: 'done' }; }
      S.pending = { pid: u.pid, stage: step, method, at: Date.now() }; save(); return { ok: true, next: step };
    },
    // A signed-in or half-signed-in person must still be "ready": an account owner has confirmed the email and set up a second step.
    ready() { const u = S.session && S.users[S.session]; return !!u && !S.pending && !(S.accounts[u.tenantId] || {}).closed && (u.kind !== 'root' || (u.emailVerified && u.mfa.length > 0)); },

    // ---- sign-up: account owner only ----
    signUp(email, pw) {
      email = String(email).trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, field: 'email', error: 'Enter a valid email address.' };
      if (email.endsWith('@' + STAFF_DOMAIN)) return { ok: false, field: 'email', error: 'MTN staff accounts cannot be customer accounts. Staff sign in at the staff sign-in.' };
      const bad = pwProblem(pw); if (bad) return { ok: false, field: 'pw', error: bad };
      if (S.users[email]) return { ok: false, field: 'email', error: 'This email is already the account owner of a tenant. Sign in as the account owner, or use a different email address.', exists: true };
      const a = blankAcct({ ownerEmail: email, name: '' });
      const u = newUser({ pid: email, kind: 'root', email, tenantId: a.id, pw: hash(pw), emailVerified: false });
      a.members[0].email = email; S.accounts[a.id] = a; S.users[email] = u; u.accountId = a.id;
      A.sendConfirm(email); ev('account.created', a, { method: 'password' }); audit(email, 'Created a tenant and its account owner', a, Date.now(), { action: 'account.created' });
      S.pending = { pid: email, stage: 'confirm', method: 'password', at: Date.now() }; commit(); return { ok: true, created: true, next: 'confirm', tid: a.tid };
    },
    // The email code. It proves the owner email is real before anything else happens.
    sendConfirm(email) {
      const u = S.users[email]; if (!u || u.emailVerified) return { ok: false };
      u.verifyCode = String(Math.floor(100000 + Math.random() * 900000)); u.verifyAt = Date.now(); u.verifyTries = 0;
      sendTo(email, { cat: 'code', subject: 'Your MTN Cloud verification code', body: `Your code is ${u.verifyCode}. Enter it to finish creating your account owner. It expires in ${LIMITS.resetTtlMin} minutes.` });
      save(); return { ok: true };
    },
    confirmCode(code) {
      const p = S.pending, u = p && S.users[p.pid]; if (!u || p.stage !== 'confirm') return { ok: false, error: 'Start again from sign-up.' };
      if (!u.verifyCode || Date.now() - u.verifyAt > LIMITS.resetTtlMin * 60000) return { ok: false, field: 'code', error: 'This code has expired. Ask for a new one.' };
      if ((u.verifyTries = (u.verifyTries || 0) + 1) > 5) { u.verifyCode = ''; save(); return { ok: false, field: 'code', error: 'Too many wrong codes. Ask for a new one.' }; }
      if (digits(code) !== u.verifyCode) { save(); return { ok: false, field: 'code', error: 'That code is not right.' }; }
      u.emailVerified = true; u.verifyCode = ''; ev('person.email_confirmed', null, { email: u.email });
      audit(u.email, 'Confirmed the owner email', null, Date.now(), { action: 'person.email_confirmed', target: u.email });
      Object.values(S.accounts).filter((a) => a.ownerEmail === u.email).forEach(activateIfReady);
      return A.advance(u, p.method);
    },

    // ---- sign-in ----
    // Account owner: email, password, then the second step.
    // Demo only: a sample profile picked on the sign-in page gets its sample password back and any old lock cleared.
    demoRestore(ref, username) {
      if (!demoOn()) return false;
      let u;
      if (username) { const a = tenantByRef(ref); u = a && S.users[iamPid(a, username)]; } else u = S.users[String(ref || '').trim().toLowerCase()];
      if (!u) return false;
      u.pw = hash(DEMO_PW); u.fails = 0; u.lockUntil = 0; S.pending = null; save(); return true;
    },
    signInRoot(email, pw) {
      email = String(email).trim().toLowerCase(); const u = S.users[email];
      if (!u || u.kind !== 'root') return { ok: false, field: 'pw', error: 'The email or password is not right.' };
      return checkPassword(u, pw, 'email', 'password');
    },
    // team member: Tenant ID (or alias), user name, password. The message never says which of the three was wrong.
    signInIam(ref, username, pw) {
      const a = tenantByRef(ref), u = a && S.users[iamPid(a, username)];
      if (!u || u.kind !== 'iam') return { ok: false, field: 'pw', error: 'The Tenant ID, user name or password is not right.' };
      if (a.security.requireCompany) return { ok: false, field: 'pw', error: 'This tenant needs company sign-in. Use Continue with company SSO instead.', needsSso: true };
      return checkPassword(u, pw, 'username', 'password');
    },
    // Company sign-in for a tenant that connected its directory. The directory vouches for the work email, which must match a team member's contact email.
    signInSso(ref, workEmail) {
      const a = tenantByRef(ref), em = String(workEmail || '').trim().toLowerCase();
      if (!a || !a.security.directory) return { ok: false, field: 'tenant', error: 'This tenant has not connected a company sign-in.' };
      if (!em) return { ok: false, field: 'email', error: 'Enter your work email.' };
      const m = a.members.find((x) => x.status === 'active' && x.contact === em && x.email.includes('/'));
      if (!m) { audit(em, 'Failed company sign-in: this work email has not been added', a, Date.now(), { action: 'signin.failed', system: true }); save(); }
      if (!m) return { ok: false, field: 'email', error: 'You have not been added yet. Ask your account owner or an administrator to add you.' };
      const u = S.users[m.email]; u.mustChange = false; return A.advance(u, 'sso');
    },
    // The second step. A code from the authenticator app, a passkey, or one recovery code.
    verifyMfa(input) {
      const p = S.pending, u = p && S.users[p.pid]; if (!u || p.stage !== 'mfa') return { ok: false, error: 'Sign in again.' };
      if (u.lockUntil && Date.now() < u.lockUntil) return { ok: false, locked: true, error: `Too many wrong codes. Try again after ${fmtDT(u.lockUntil)}.` };
      let ok = false, how = '';
      if (input && input.passkey) { ok = u.mfa.some((d) => d.type === 'passkey'); how = 'passkey'; }
      else if (input && input.recovery) {
        const h = hash(String(input.recovery).trim().toLowerCase()), i = (u.recovery || []).indexOf(h);
        if (i >= 0) { u.recovery.splice(i, 1); ok = true; how = 'recovery code'; }
      } else { ok = u.mfa.some((d) => d.type === 'totp' && [0, -1, 1].some((k) => totpCode(d.secret, Date.now() + k * 30000) === digits(input && input.code))); how = 'authenticator code'; }
      if (!ok) {
        u.fails = (u.fails || 0) + 1; failedSignIn(u, 'wrong second step');
        if (u.fails >= LIMITS.pwFails) { u.lockUntil = Date.now() + LIMITS.pwLockMin * 60000; u.fails = 0; S.pending = null; audit('System', `Sign-in locked for ${label(u.pid)} after ${LIMITS.pwFails} wrong second steps`, null, Date.now(), { action: 'signin.locked', target: u.pid }); save(); return { ok: false, locked: true, error: `Too many wrong codes. Sign-in is locked until ${fmtDT(u.lockUntil)}.` }; }
        save(); return { ok: false, field: 'code', error: input && input.passkey ? 'No passkey is set up for this user.' : input && input.recovery ? 'That recovery code is not right, or was used already.' : 'That code is not right.' };
      }
      u.fails = 0; u.lockUntil = 0; const method = p.method; S.pending = null; A.enter(u.pid, method);
      audit(label(u.pid), `Signed in with a second step (${how})`, me(), Date.now(), { action: 'signin' });
      if (how === 'recovery code') audit(label(u.pid), `Used a recovery code. ${u.recovery.length} left`, me(), Date.now(), { action: 'mfa.recovery_used', target: u.pid });
      commit(); return { ok: true, usedRecovery: how === 'recovery code', left: (u.recovery || []).length };
    },
    // First-time password: the user must replace the password an administrator set. Also used by a signed-in person who knows the old one.
    changePassword(newPw, oldPw) {
      const p = S.pending, signed = !p && S.session, u = S.users[p ? p.pid : S.session]; if (!u) return { ok: false, error: 'Sign in first.' };
      if (p && p.stage !== 'change') return { ok: false, error: 'Nothing to change right now.' };
      if (signed && u.pw !== hash(String(oldPw || ''))) return { ok: false, field: 'old', error: 'The current password is not right.' };
      const bad = pwProblem(newPw); if (bad) return { ok: false, field: 'pw', error: bad };
      if (u.pw === hash(String(newPw))) return { ok: false, field: 'pw', error: 'Choose a password you have not used before.' };
      u.pw = hash(String(newPw)); u.mustChange = false; u.pwAt = Date.now();
      audit(label(u.pid), 'Changed their password', S.accounts[u.tenantId], Date.now(), { action: 'person.password_changed', target: u.pid });
      if (p) return A.advance(u, p.method); commit(); return { ok: true };
    },
    // Forgotten owner password: a code by email. Team members cannot reset their own; an administrator does it.
    requestReset(email) {
      email = String(email).trim().toLowerCase(); const u = S.users[email];
      if (u && u.kind === 'root') { u.reset = { code: String(Math.floor(100000 + Math.random() * 900000)), at: Date.now(), tries: 0 }; sendTo(email, { cat: 'code', subject: 'Your MTN Cloud password reset code', body: `Your code is ${u.reset.code}. It expires in ${LIMITS.resetTtlMin} minutes. If you did not ask for this, ignore this email. Signing in still needs your second step.` }); save(); }
      return { ok: true, message: 'If an account owner uses this email, we sent it a reset code.' };
    },
    // A reset proves the email, never the second step: the person still passes it at the next sign-in.
    resetPassword(email, code, pw) {
      email = String(email).trim().toLowerCase(); const u = S.users[email], r = u && u.reset;
      if (!r || Date.now() - r.at > LIMITS.resetTtlMin * 60000) return { ok: false, field: 'code', error: 'This code has expired. Ask for a new one.' };
      if (r.tries >= 5) { u.reset = null; save(); return { ok: false, field: 'code', error: 'Too many wrong codes. Ask for a new one.' }; }
      if (digits(code) !== r.code) { r.tries++; save(); return { ok: false, field: 'code', error: 'That code is not right.' }; }
      const bad = pwProblem(pw); if (bad) return { ok: false, field: 'pw', error: bad };
      u.pw = hash(pw); u.reset = null; u.fails = 0; u.lockUntil = 0; u.emailVerified = true; u.verifyCode = ''; u.mustChange = false;
      audit(email, 'Reset the owner password', S.accounts[u.tenantId], Date.now(), { action: 'person.password_reset', target: email }); commit(); return { ok: true };
    },
    // Lost second step on an account owner: an emailed request that support handles with proof of identity. Design only in this demo.
    requestMfaRecovery(email) {
      email = String(email).trim().toLowerCase(); const u = S.users[email];
      if (u && u.kind === 'root') { audit(email, 'Asked support to recover a lost second step', S.accounts[u.tenantId], Date.now(), { action: 'mfa.recovery_requested', target: email }); sendTo(email, { cat: 'account', subject: 'We received your request to recover your second step', body: 'Support will contact you to confirm who you are. This can take up to two working days. Nothing changes until then.' }); save(); }
      return { ok: true, message: 'If an account owner uses this email, support will contact it to confirm who you are.' };
    },

    // ---- second steps (authenticator app and passkeys). Several devices are allowed. ----
    // Step 1 of adding an authenticator app: a secret to put in the app. Step 2 (mfaAdd) proves the app shows the right code.
    mfaDraft() {
      const p = S.pending, u = S.users[p && p.stage === 'enroll' ? p.pid : S.session]; if (!u) return { ok: false, error: 'Sign in first.' };
      u.mfaDraft = u.mfaDraft || secretNew(); save(); return { ok: true, secret: u.mfaDraft, uri: `otpauth://totp/MTN%20Cloud:${encodeURIComponent(label(u.pid))}?secret=${u.mfaDraft}&issuer=MTN%20Cloud`, demoCode: demoOn() ? totpCode(u.mfaDraft, Date.now()) : '' };
    },
    mfaAdd(kind, code, name) {
      const p = S.pending, enrolling = p && p.stage === 'enroll', u = S.users[enrolling ? p.pid : S.session]; if (!u) return { ok: false, error: 'Sign in first.' };
      if (!enrolling && S.pending) return { ok: false, error: 'Finish signing in first.' };
      if (u.mfa.length >= LIMITS.mfaMax) return { ok: false, error: `At most ${LIMITS.mfaMax} devices.` };
      name = String(name || '').trim() || (kind === 'passkey' ? 'Passkey' : 'Authenticator app');
      if (u.mfa.some((d) => d.name.toLowerCase() === name.toLowerCase())) return { ok: false, field: 'name', error: 'A device with this name already exists.' };
      let dev;
      if (kind === 'totp') {
        if (!u.mfaDraft) return { ok: false, error: 'Start again.' };
        if (totpCode(u.mfaDraft, Date.now()) !== digits(code) && totpCode(u.mfaDraft, Date.now() - 30000) !== digits(code)) return { ok: false, field: 'code', error: 'That code is not right. Check the time on your phone and try the next code.' };
        dev = { id: uid('mf'), type: 'totp', name, secret: u.mfaDraft, at: Date.now() }; u.mfaDraft = '';
      } else dev = { id: uid('mf'), type: 'passkey', name, at: Date.now() };
      u.mfa.push(dev); let codes = null;
      if (u.kind === 'root' && !(u.recovery || []).length) { codes = recoveryNew(); u.recovery = codes.map((c) => hash(c)); }
      audit(label(u.pid), `Added a second step: ${dev.type === 'totp' ? 'authenticator app' : 'passkey'} "${name}"`, S.accounts[u.tenantId], Date.now(), { action: 'mfa.added', target: u.pid, after: dev.type });
      if (enrolling) { S.pending = { pid: u.pid, stage: codes ? 'recovery' : 'enrolled', method: p.method, at: Date.now() }; save(); return { ok: true, recovery: codes, next: S.pending.stage }; }
      commit(); return { ok: true, recovery: codes };
    },
    mfaRemove(id) {
      const u = S.users[S.session]; if (!u) return { ok: false, error: 'Sign in first.' };
      const d = u.mfa.find((x) => x.id === id); if (!d) return { ok: false, error: 'This device is already gone.' };
      const a = S.accounts[u.tenantId]; if (u.mfa.length <= 1 && (u.kind === 'root' || (a && a.security.mfa))) return { ok: false, error: u.kind === 'root' ? 'An account owner must keep at least one second step. Add another device first.' : 'This tenant requires a second step. Add another device first.' };
      u.mfa = u.mfa.filter((x) => x !== d); audit(label(u.pid), `Removed the second step "${d.name}"`, a, Date.now(), { action: 'mfa.removed', target: u.pid }); commit(); return { ok: true };
    },
    newRecoveryCodes() {
      const u = S.users[S.session]; if (!u || u.kind !== 'root') return { ok: false, error: 'Only the account owner has recovery codes.' };
      const codes = recoveryNew(); u.recovery = codes.map((c) => hash(c)); audit(label(u.pid), 'Made new recovery codes', S.accounts[u.tenantId], Date.now(), { action: 'mfa.recovery_new', target: u.pid }); commit(); return { ok: true, recovery: codes };
    },
    // The recovery codes have been shown and saved: the sign-up is complete.
    finishEnrol() {
      const p = S.pending, u = p && S.users[p.pid]; if (!u || !['recovery', 'enrolled'].includes(p.stage)) return { ok: false, error: 'Nothing to finish.' };
      S.pending = null; A.enter(u.pid, p.method); audit(label(u.pid), 'Signed in after setting up a second step', me(), Date.now(), { action: 'signin' }); commit(); return { ok: true };
    },
    // Signing out of Console 2 also ends the Morpheus session (to confirm with the Morpheus team).
    signOut() { if (S.session && S.users[S.session]) audit(label(S.session), 'Signed out', me(), Date.now(), { action: 'signout' }); S.session = null; S.active = null; S.method = ''; S.pending = null; S.pick = false; commit(); },
    // How the person signed in is remembered (password or sso), because a tenant can require company sign-in.
    enter(pid, method = 'demo') {
      S.session = pid; S.method = method; const ts = tenantsOf(pid), a = ts[0] || null;
      S.pick = false; S.active = a ? a.id : null; if (a) { const m = memberOf(a, pid); if (m) m.lastSeen = Date.now(); const u = S.users[pid]; if (u) u.lastTenant = a.id; }
    },

    // ---- ownership transfer (business accounts) and closing the account ----
    startTransfer(a, d) {
      if (!isOwner(a)) return { ok: false, error: 'Only the account owner can transfer ownership.' };
      const u = S.users[S.session]; if (!u || u.pw !== hash(String(d.password || ''))) return { ok: false, field: 'password', error: 'That password is not right.' };
      return openTransfer(a, d, 'owner');
    },
    // When the owner has already left, MTN staff start it after checking the company's documents.
    staffTransfer(a, d) {
      if (!staffCan('tenants.suspend')) return deny('move the ownership of an account');
      if (!String(d.reason || '').trim()) return { ok: false, field: 'reason', error: 'Say what you checked.' };
      return openTransfer(a, d, 'staff');
    },
    cancelTransfer(a) {
      if (!isOwner(a)) return { ok: false, error: 'Only the account owner can cancel a transfer.' };
      if (!a.transfer) return { ok: false, error: 'There is no transfer to cancel.' };
      audit(label(S.session), `Cancelled the ownership transfer to ${a.transfer.email}`, a); a.transfer = null; commit(); return { ok: true };
    },
    // The new owner proves the email with the code, picks a password, then sets up a second step like any account owner.
    acceptTransfer(email, code, pw) {
      email = String(email || '').trim().toLowerCase();
      const a = Object.values(S.accounts).find((x) => x.transfer && x.transfer.email === email && !x.closed), t = a && a.transfer;
      if (!t || Date.now() - t.at > TRANSFER_DAYS * 86400000 || t.tries >= 5) return { ok: false, field: 'code', error: 'There is no open transfer for this email and code. Ask for a new one.' };
      if (digits(code) !== t.code) { t.tries++; save(); return { ok: false, field: 'code', error: 'There is no open transfer for this email and code. Ask for a new one.' }; }
      const bad = pwProblem(pw); if (bad) return { ok: false, field: 'pw', error: bad };
      if (S.users[email]) return { ok: false, field: 'email', error: 'This email already owns an account.' };
      const old = a.ownerEmail, m = a.members.find((x) => x.roleId === 'owner');
      delete S.users[old]; if (S.session === old) S.session = null;
      const u = newUser({ pid: email, kind: 'root', email, name: t.name, tenantId: a.id, pw: hash(pw), emailVerified: true }); u.accountId = a.id; S.users[email] = u;
      Object.assign(m, { email, name: t.name, lastSeen: 0 }); if (m.contact) m.contact = email;
      a.ownerEmail = email; a.name = t.name; a.business.role = '';
      a.billing.contacts = [...new Set(a.billing.contacts.map((c) => (c === old ? email : c)))];
      if (a.billing.details && a.billing.details.contact === old) a.billing.details.contact = email;
      if (a.mUsers) delete a.mUsers[old];
      a.transfer = null;
      sendTo(old, { cat: 'account', subject: 'You no longer own this MTN Cloud account', body: `Ownership of ${tname(a)} moved to ${email}. If you did not expect this, contact MTN support now.` });
      ev('account.transferred', a, { to: email }); audit(email, `Accepted ownership of the account from ${old}`, a, Date.now(), { action: 'account.transferred', before: old, after: email });
      const r = A.advance(u, 'password'); commit(); return r;
    },
    closeAccount(a, d) {
      if (!isOwner(a)) return { ok: false, error: 'Only the account owner can close the account.' };
      const u = S.users[S.session]; if (!u || u.pw !== hash(String(d.password || ''))) return { ok: false, field: 'password', error: 'That password is not right.' };
      if (digits(d.confirm) !== String(a.tid)) return { ok: false, field: 'confirm', error: 'Type the 12-digit Tenant ID to confirm.' };
      const stop = closeBlockers(a); if (stop.length) return { ok: false, error: stop.join(' ') };
      a.closed = { at: Date.now(), by: S.session }; a.transfer = null; a.mUsers = {};
      sendTo(a.ownerEmail, { cat: 'account', subject: 'Your MTN Cloud account is closed', body: `${tname(a)} is closed. Nobody can sign in to it. MTN keeps your invoices.${a.billing.wallet.balance > 0 ? ` We will refund your wallet balance of ${naira(a.billing.wallet.balance)}.` : ''}` });
      ev('account.closed', a, {}); audit(label(S.session), 'Closed the account', a, Date.now(), { action: 'account.closed' });
      S.session = null; S.pending = null; commit(); return { ok: true };
    },

    // ---- the tenant's alias (the readable half of the sign-in address) ----
    setAlias(a, alias) {
      if (!isOwner(a)) return { ok: false, error: 'Only the account owner can change the alias.' };
      alias = String(alias || '').trim().toLowerCase();
      if (alias && !/^[a-z][a-z0-9-]{2,39}$/.test(alias)) return { ok: false, field: 'alias', error: 'Use 3 to 40 letters, digits or hyphens, starting with a letter.' };
      if (alias && Object.values(S.accounts).some((x) => x !== a && x.alias === alias)) return { ok: false, field: 'alias', error: 'Another tenant already uses this alias.' };
      const before = a.alias; a.alias = alias; audit(label(S.session), `Changed the tenant alias from ${before || 'none'} to ${alias || 'none'}`, a, Date.now(), { action: 'tenant.alias', before, after: alias }); commit(); return { ok: true };
    },

    // ---- team members: an administrator creates them with a first-time password ----
    createUser(a, d) {
      if (!can('people.manage', a)) return { ok: false, error: 'Your role cannot add users.' };
      if (a.type === 'individual') return { ok: false, error: 'An individual tenant has one person. Start a business tenant to add a team.' };
      const username = String(d.username || '').trim().toLowerCase(), name = String(d.name || '').trim(), contact = String(d.contact || '').trim().toLowerCase();
      if (!/^[a-z0-9][a-z0-9._-]{1,31}$/.test(username)) return { ok: false, field: 'username', error: 'A user name has 2 to 32 letters, digits, dots, hyphens or underscores.' };
      if (username === 'root') return { ok: false, field: 'username', error: 'This name is reserved for the account owner.' };
      if (a.members.some((m) => m.email === iamPid(a, username))) return { ok: false, field: 'username', error: 'This tenant already has a user with this name.' };
      const wrong = workEmailProblem(a, contact); if (wrong) return { ok: false, field: 'contact', error: wrong };
      const r = roleById(a, d.roleId); if (!r || r.id === 'owner') return { ok: false, field: 'role', error: 'Choose a role.' };
      if (!canGrant(a, r.perms, r.morpheus)) return { ok: false, field: 'role', error: 'You cannot give a role with more rights than your own.' };
      const pw = d.password ? String(d.password) : tempPassword(); const bad = pwProblem(pw); if (bad) return { ok: false, field: 'password', error: bad };
      const pid = iamPid(a, username);
      S.users[pid] = newUser({ pid, kind: 'iam', username, email: contact, name: name || username, tenantId: a.id, pw: hash(pw), mustChange: true, emailVerified: true });
      a.members.push({ email: pid, username, contact, name: name || username, roleId: r.id, status: 'active', by: S.session, at: Date.now(), lastSeen: 0 });
      const by = nameOf(S.session);
      ev('member.created', a, { user: username, role: r.id }); audit(by, `Created the user ${username} as ${r.name}`, a, Date.now(), { action: 'member.created', target: pid, after: r.id }); commit();
      return { ok: true, password: pw, username, tid: a.tid };
    },
    // The work email is what company sign-in matches on, so it can be added or corrected after the user exists.
    setWorkEmail(a, pid, email) {
      if (!can('people.manage', a)) return { ok: false, error: 'Your role cannot change users.' };
      const m = a.members.find((x) => x.email === pid), u = S.users[pid]; if (!m || !u || u.kind !== 'iam') return { ok: false, error: 'Only a user created in this tenant can be changed here.' };
      const contact = String(email || '').trim().toLowerCase(), wrong = workEmailProblem(a, contact, pid); if (wrong) return { ok: false, field: 'contact', error: wrong };
      const before = m.contact; m.contact = contact; u.email = contact;
      audit(nameOf(S.session), `Changed the work email of ${m.username}`, a, Date.now(), { action: 'person.work_email', target: pid, before, after: contact }); commit(); return { ok: true };
    },
    // An administrator gives a user a new first-time password. The user must change it at the next sign-in. The account owner resets through email instead.
    resetUserPassword(a, pid, password) {
      if (!can('people.manage', a)) return { ok: false, error: 'Your role cannot reset passwords.' };
      const m = a.members.find((x) => x.email === pid), u = S.users[pid]; if (!m || !u || u.kind !== 'iam') return { ok: false, error: 'Only a user created in this tenant can be reset here. The account owner resets by email.' };
      if (pid === S.session) return { ok: false, error: 'Change your own password under Sign-in and security.' };
      const pw = password ? String(password) : tempPassword(); const bad = pwProblem(pw); if (bad) return { ok: false, field: 'password', error: bad };
      u.pw = hash(pw); u.mustChange = true; u.fails = 0; u.lockUntil = 0;
      audit(nameOf(S.session), `Reset the password of ${m.username}`, a, Date.now(), { action: 'person.password_reset', target: pid }); commit(); return { ok: true, password: pw };
    },
    // Removes a second step for a user who lost the device. Only an administrator, and never for the account owner.
    resetUserMfa(a, pid) {
      if (!can('people.manage', a)) return { ok: false, error: 'Your role cannot do this.' };
      const u = S.users[pid]; if (!u || u.kind !== 'iam' || u.tenantId !== a.id) return { ok: false, error: 'Only a user created in this tenant can be reset here.' };
      if (pid === S.session) return { ok: false, error: 'You cannot reset your own second step.' };
      u.mfa = []; audit(nameOf(S.session), `Removed all second steps of ${u.username}`, a, Date.now(), { action: 'mfa.reset', target: pid }); commit(); return { ok: true };
    },
    changeRole(a, email, roleId) {
      if (!can('people.manage', a)) return { ok: false, error: 'Your role cannot change roles.' };
      const m = a.members.find((x) => x.email === email), r = roleById(a, roleId); if (!m || !r) return { ok: false, error: 'This person or role no longer exists.' };
      if (m.roleId === 'owner' || r.id === 'owner') return { ok: false, error: 'The Owner role cannot be changed here.' };
      if (email === S.session) return { ok: false, error: 'Ask an Owner to change your own role.' };
      if (!canGrant(a, r.perms, r.morpheus)) return { ok: false, error: 'You cannot give a role with more rights than your own.' };
      const before = roleById(a, m.roleId); m.roleId = r.id; let note = '';
      if (m.status === 'active' && hasConsole(before) && !hasConsole(r)) { reconcileUsers(a); note = 'Their Morpheus user is disabled.'; }
      else if (m.status === 'active' && !hasConsole(before) && hasConsole(r)) note = 'Their Morpheus user is created the first time they open the console.';
      else if (m.status === 'active' && hasConsole(r) && a.mUsers[email]) note = 'Their Morpheus role updates the next time they open the console.';
      ev('member.role_changed', a, { email, from: before.id, to: r.id }); audit(nameOf(S.session), `Changed ${nameOf(email, m)} from ${before.name} to ${r.name}`, a); commit(); return { ok: true, note };
    },
    removeMember(a, email) {
      if (!can('people.manage', a)) return { ok: false, error: 'Your role cannot remove people.' };
      const m = a.members.find((x) => x.email === email); if (!m) return { ok: false, error: 'This person is already gone.' };
      if (m.roleId === 'owner' && (!isOwner(a) || owners(a).length <= 1)) return { ok: false, error: 'A tenant always keeps at least one Owner, and only an Owner can remove another Owner.' };
      if (email === S.session) return { ok: false, error: 'Ask an Owner or Administrator to remove you.' };
      const r = roleById(a, m.roleId), hadConsole = m.status === 'active' && hasConsole(r) && !!a.mUsers[email]; a.members = a.members.filter((x) => x !== m); reconcileUsers(a); if (S.users[email] && S.users[email].kind === 'iam') delete S.users[email];
      ev('member.removed', a, { email }); audit(nameOf(S.session), m.status === 'invited' ? `Cancelled the invitation for ${nameOf(email, m)}` : `Removed ${nameOf(email, m)}${hadConsole ? ' and disabled their Morpheus user' : ''}`, a); commit(); return { ok: true, console: !!hadConsole, invited: m.status === 'invited' };
    },
    saveRole(a, d) {
      if (!can('people.manage', a)) return { ok: false, error: 'Your role cannot create or change roles.' };
      const name = String(d.name || '').trim(); if (name.length < 2 || name.length > 40) return { ok: false, field: 'name', error: 'Give the role a name of 2 to 40 characters.' };
      const cur = d.id ? roleById(a, d.id) : null; if (d.id && !cur) return { ok: false, error: 'This role no longer exists.' };
      if (cur && cur.id === 'owner') return { ok: false, error: 'The Owner role cannot be changed.' };
      if (a.roles.some((x) => x !== cur && x.name.toLowerCase() === name.toLowerCase())) return { ok: false, field: 'name', error: 'A role with this name already exists.' };
      const perms = PERMS.map((x) => x[0]).filter((k) => (d.perms || []).includes(k)), had = cur && cur.morpheus ? cur.morpheus : null;
      let morpheus = null;
      if (d.morpheus) {
        const mp = {}; MFEATURES.forEach((f) => { const v = (d.morpheus.perms || {})[f.k] || 'none'; mp[f.k] = f.lv.includes(v) ? v : 'none'; });
        if (!Object.values(mp).some((v) => v !== 'none')) return { ok: false, field: 'morpheus', error: 'Choose at least one thing this role can use in the cloud console, or turn console access off.' };
        const groups = d.morpheus.groups === 'all' ? 'all' : (d.morpheus.groups || []).filter((g) => MGROUPS.includes(g));
        if (groups !== 'all' && !groups.length) return { ok: false, field: 'morpheus', error: 'Choose at least one group, or all groups.' };
        // A role keeps its Morpheus name once linked. Roles we created follow a rename; the starting roles and roles from Morpheus keep theirs.
        const mname = had && (cur.system || had.source === 'morpheus') ? had.name : name;
        if (a.mph.some((x) => x.name === mname && (!had || x.name !== had.name))) return { ok: false, field: 'name', error: 'Morpheus already has a role with this name.' };
        morpheus = { name: mname, perms: mp, groups, source: had ? had.source : 'portal' };
      }
      if (!canGrant(a, perms, morpheus)) return { ok: false, error: 'You cannot give a role more rights than your own.' };
      const next = { id: cur ? cur.id : name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + uid().slice(-4), name: cur && had && had.source === 'morpheus' ? cur.name : name, desc: String(d.desc || '').trim(), perms, system: cur ? cur.system : false, morpheus };
      let sync = ''; if (!had && morpheus) sync = 'created'; else if (had && morpheus && JSON.stringify(had) !== JSON.stringify(morpheus)) sync = 'updated'; else if (had && !morpheus) sync = 'removed';
      if (cur) a.roles[a.roles.indexOf(cur)] = next; else a.roles.push(next);
      // The write goes to Morpheus through its API, and Console 2 keeps the same copy.
      if (had && (!morpheus || had.name !== morpheus.name)) mphDel(a, had.name); if (morpheus) mphSet(a, morpheus);
      reconcileUsers(a); if (sync) ev('morpheus.role_' + sync, a, { role: next.name });
      audit(nameOf(S.session), `${cur ? 'Changed' : 'Created'} the role ${next.name}${sync ? ` (${sync === 'removed' ? 'removed from' : sync + ' in'} Morpheus)` : ''}`, a); commit(); return { ok: true, sync, created: !cur };
    },
    deleteRole(a, id) {
      if (!can('people.manage', a)) return { ok: false, error: 'Your role cannot delete roles.' };
      const r = roleById(a, id); if (!r) return { ok: false, error: 'This role is already gone.' };
      if (r.system) return { ok: false, error: 'This is one of the starting roles. You can change it but not delete it.' };
      const n = a.members.filter((m) => m.roleId === id).length; if (n) return { ok: false, error: `${n} ${n === 1 ? 'person has' : 'people have'} this role. Give them another role first.` };
      a.roles = a.roles.filter((x) => x !== r); if (r.morpheus) { mphDel(a, r.morpheus.name); ev('morpheus.role_removed', a, { role: r.name }); }
      audit(nameOf(S.session), `Deleted the role ${r.name}${r.morpheus ? ' (and in Morpheus)' : ''}`, a); commit(); return { ok: true, console: !!r.morpheus };
    },
    // Console 2 reads Morpheus regularly. New roles are added here, and permission changes made in Morpheus replace the copy held here.
    syncMorpheus(a) {
      let added = 0, updated = 0, unlinked = 0;
      a.mph.forEach((x) => {
        const r = a.roles.find((q) => q.morpheus && q.morpheus.name === x.name);
        if (!r) { if (!a.roles.some((q) => q.name.toLowerCase() === x.name.toLowerCase())) { a.roles.push({ id: 'm-' + uid().slice(-5), name: x.name, desc: 'Added by the cloud team in Morpheus.', perms: ['billing.view'], system: false, morpheus: mrole(x.name, clone(x.perms), 'morpheus', clone(x.groups)) }); added++; } }
        else if (JSON.stringify([r.morpheus.perms, r.morpheus.groups]) !== JSON.stringify([x.perms, x.groups])) { r.morpheus.perms = clone(x.perms); r.morpheus.groups = clone(x.groups); updated++; }
      });
      a.roles.forEach((r) => { if (r.morpheus && !a.mph.some((x) => x.name === r.morpheus.name)) { r.morpheus = null; unlinked++; } });
      a.morpheusSyncedAt = Date.now(); reconcileUsers(a);
      if (added || updated || unlinked) { ev('morpheus.roles_read', a, { added, updated, unlinked }); audit('MTN Cloud', `Read Morpheus: ${added} new, ${updated} changed${unlinked ? `, ${unlinked} no longer there` : ''}`, a); }
      commit(); return { ok: true, added, updated, unlinked };
    },
    // Demo only: the cloud team changes Morpheus directly.
    morpheusAddRole(a, name, kind) {
      name = String(name || '').trim(); if (name.length < 2) return { ok: false, error: 'Enter a role name.' };
      if (a.mph.some((x) => x.name.toLowerCase() === name.toLowerCase())) return { ok: false, error: 'Morpheus already has a role with this name.' };
      a.mph.push({ name, perms: mpreset(MPRESET[kind] ? kind : 'operate'), groups: 'all' }); commit(); return { ok: true };
    },
    morpheusChangeRole(a, name, kind) {
      const x = a.mph.find((q) => q.name === name); if (!x) return { ok: false, error: 'Choose a role.' };
      x.perms = mpreset(MPRESET[kind] ? kind : 'operate'); x.groups = 'all'; commit(); return { ok: true };
    },
    // The first time a person opens the cloud console, Morpheus creates their user and gives it the role their Console 2 role maps to.
    morpheusLogin(a) {
      const email = S.session, m = memberOf(a, email), r = m && roleById(a, m.roleId); if (!m || !hasConsole(r)) return false;
      const u = a.mUsers[email];
      if (!u || u.state !== 'created' || u.role !== r.morpheus.name) {
        a.mUsers[email] = { state: 'created', at: u && u.state === 'created' ? u.at : Date.now(), role: r.morpheus.name }; ev('morpheus.user_' + (u ? 'updated' : 'created'), a, { email, role: r.morpheus.name });
        audit('MTN Cloud', `${u ? 'Updated' : 'Created'} the Morpheus user for ${nameOf(email, m)} with the role ${r.morpheus.name}`, a); save();
      }
      return true;
    },
    // Company sign-in required: only the Owner is exempt, so a directory outage can never lock the company out of its own tenant.
    verifyCompany(a) {
      const email = contactOf(S.session), dom = a.security.domain;
      if (dom && !email.endsWith('@' + dom)) return { ok: false, error: `${email} is not in ${a.security.directory || 'the company directory'}. Company sign-in only accepts accounts from @${dom}, so a personal account cannot get in.` };
      S.method = 'sso'; audit(nameOf(email), 'Signed in with company sign-in', a); commit(); return { ok: true };
    },
    saveSecurity(a, d) {
      if (!can('security.manage', a)) return { ok: false, error: 'Only the Owner can change security settings.' };
      const dom = String(d.domain || '').trim().toLowerCase().replace(/^@/, ''); if (dom && !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(dom)) return { ok: false, field: 'domain', error: 'Enter a domain such as ogunagro.ng.' };
      const dir = d.directory !== undefined ? d.directory : a.security.directory;
      if (d.requireCompany && !dir) return { ok: false, field: 'requireCompany', error: 'Connect your company directory first, so people have somewhere to sign in. To disconnect it, turn this off first.' };
      Object.assign(a.security, { mfa: !!d.mfa, domain: dom, requireCompany: !!d.requireCompany, externalWatchers: d.externalWatchers !== undefined ? !!d.externalWatchers : a.security.externalWatchers, session: d.session || a.security.session, directory: dir });
      audit(nameOf(S.session), 'Changed security settings', a); commit(); return { ok: true };
    },
    // The account type and the verified details are locked once verified. A change goes through re-verification by staff.
    // For a business, biz = { company, role } is asked on the same screen. a.name stays the person; tname() shows the company.
    setType(a, name, type, biz) {
      if (!isOwner(a)) return deny('set up this account');
      if (a.verification.state === 'passed' || a.tenant) return { ok: false, error: 'Your account type is set once you are verified. Contact support if it needs to change.' };
      name = String(name).trim(); if (name.length < 2) return { ok: false, field: 'name', error: 'Enter your full name.' };
      if (!['individual', 'business'].includes(type)) return { ok: false, error: 'Choose how you will use MTN Cloud.' };
      if (type === 'business' && biz) {
        const company = String(biz.company || '').trim(), role = String(biz.role || '').trim();
        if (company.length < 2) return { ok: false, field: 'company', error: 'Enter the registered company name.' };
        if (!role) return { ok: false, field: 'role', error: 'Enter your role.' };
        // A new company name makes the earlier registry check and documents stale.
        if (a.business.submittedAt && company.toLowerCase() !== a.business.company.toLowerCase()) a.verification = { state: 'not_started', note: '', at: 0, by: '' };
        a.business.company = company; a.business.role = role;
      }
      if (type === 'individual') { a.business.company = ''; a.business.role = ''; }
      if (a.type && a.type !== type) { a.verification = { state: 'not_started', note: '', at: 0, by: '' }; a.cls = null; a.startBudget = 0; a.phone.verified = false; }
      a.name = name; a.type = type; if (a.status === 'signed_up') a.status = 'setting_up';
      if (S.users[a.ownerEmail]) S.users[a.ownerEmail].name = name;
      ev('account.type_set', a, { type }); audit(name, type === 'business' ? 'Chose a business account' : 'Chose an individual account', a); commit(); return { ok: true };
    },
    sendOtp(a, phone) {
      if (!isOwner(a)) return deny('verify this account');
      if (a.verification.state === 'passed') return { ok: false, error: 'This account is already verified.' };
      const n = normPhone(phone); if (!n) return { ok: false, field: 'phone', error: 'Enter a Nigerian mobile number, for example 0803 123 4567.' };
      if (phoneTaken(n, a)) return { ok: false, field: 'phone', error: 'This number already verifies another MTN Cloud account. Use your own number, or contact support.' };
      const code = String(Math.floor(100000 + Math.random() * 900000));
      a.phone = { number: n, verified: false, otp: code, sentAt: Date.now(), attempts: 0 };
      send(a, { ch: 'sms', cat: 'code', subject: 'Verification code', body: `MTN Cloud: your verification code is ${code}. It expires in 10 minutes. Do not share it.` });
      ev('phone.code_sent', a, { to: n.slice(0, 7) + '••••' }); commit(); return { ok: true, number: n };
    },
    verifyOtp(a, code) {
      if (!isOwner(a)) return deny('verify this account');
      const p = a.phone; code = digits(code);
      if (!p.otp) return { ok: false, error: 'Request a code first.' };
      if (phoneTaken(p.number, a)) return { ok: false, error: 'This number already verifies another MTN Cloud account.' };
      if (p.attempts >= 5) return { ok: false, locked: true, error: 'Too many wrong codes. Request a new code.' };
      if (Date.now() - p.sentAt > OTP_TTL) return { ok: false, error: 'This code has expired. Request a new one.' };
      if (code !== p.otp) { p.attempts++; commit(); return { ok: false, error: p.attempts >= 5 ? 'Too many wrong codes. Request a new code.' : `That code is not right. ${5 - p.attempts} ${5 - p.attempts === 1 ? 'try' : 'tries'} left.` }; }
      p.verified = true; p.otp = null; a.cls = 'individual'; a.startBudget = BUDGETS.individual;
      a.verification = { state: 'passed', note: '', at: Date.now(), by: 'System' };
      ev('verification.passed', a, { method: 'phone' }); audit(a.name, 'Verified phone number', a); activateIfReady(a); commit(); return { ok: true };
    },
    submitBusiness(a, d) {
      if (!isOwner(a)) return deny('submit business details');
      if (!['not_started', 'needs_info', 'declined'].includes(a.verification.state)) return { ok: false, error: a.verification.state === 'in_review' ? 'Your details are already with our team.' : 'Your business is verified. Contact support if its details changed.' };
      // After the console is open, the company and its CAC number stay as verified. Only documents and contact details can be updated.
      if (a.tenant && a.business.company && (String(d.company).trim().toLowerCase() !== a.business.company.toLowerCase() || digits(d.rc) !== digits(a.business.rc))) return { ok: false, field: 'company', error: `The company name and CAC number stay as verified (${a.business.company}, ${a.business.rc}). To change them, contact support.` };
      const need = (v, f, m) => (String(v || '').trim() ? null : { ok: false, field: f, error: m });
      const bad = need(d.company, 'company', 'Enter the registered company name.') || need(d.rc, 'rc', 'Enter the CAC registration number.') || (digits(d.rc).length < 5 || digits(d.rc).length > 8 ? { ok: false, field: 'rc', error: 'A CAC number has 5 to 8 digits, for example RC 1843322.' } : null) || need(d.address, 'address', 'Enter the registered address.') || need(d.size, 'size', 'Choose a company size.') || need(d.role, 'role', 'Enter your role at the company.');
      if (bad) return bad;
      if (!d.docs.some((x) => x.kind === 'cac')) return { ok: false, field: 'doc-cac', error: 'Add the CAC certificate.' };
      if (!d.docs.some((x) => x.kind === 'id')) return { ok: false, field: 'doc-id', error: "Add a director's ID." };
      a.business = { company: d.company.trim(), rc: 'RC ' + digits(d.rc), tin: d.tin || '', address: d.address.trim(), size: d.size, role: d.role.trim(), spend: d.spend || '', docs: d.docs, cac: cacCheck(d.rc, d.company), submittedAt: Date.now() };
      a.verification = { state: 'in_review', note: '', at: Date.now(), by: '' };
      send(a, { subject: 'We have your business details', body: `Hi ${first(a.name)}, we received the details for ${a.business.company}. A member of our team will review your documents and email you when it is done.` });
      ev('verification.in_review', a, { company: a.business.company, cac: a.business.cac.result }); audit(a.name, 'Submitted business details', a); commit(); return { ok: true };
    },
    // A staff decision on a business. The reviewer comes from the staff session. A risky case needs two different reviewers.
    review(a, decision, o = {}) {
      if (!staffCan('verify.review')) return deny('decide business signups');
      const by = staffName(), meEmail = window.Staff.me().email, v = a.verification;
      if (decision === 'approve') {
        if (!(o.budget > 0)) return { ok: false, error: 'Enter a starting spend limit.' };
        if (needsSecond(a, o.budget)) { if (!v.proposal) return { ok: false, needsProposal: true, error: 'This case needs two reviewers. Recommend it first.' }; if (v.proposal.email === meEmail) return { ok: false, error: 'You made the recommendation, so a different reviewer must approve.' }; if (+o.budget !== +v.proposal.budget) return { ok: false, error: 'The second reviewer approves the recommended spend limit as it is.' }; }
      }
      if (decision === 'approve') {
        a.cls = o.cls; a.startBudget = o.budget; a.verification = { state: 'passed', note: '', at: Date.now(), by };
        send(a, { subject: 'Your business is verified', body: `Hi ${first(a.name)}, ${a.business.company} is verified.${a.billing.card ? '' : ' Add your billing details to open the cloud console.'}` });
        ev('verification.passed', a, { method: 'business_review', class: o.cls, budget: o.budget }); audit(by, `Approved ${a.business.company} as ${CLASS_LABEL[o.cls]}, starting spend limit ${naira(o.budget)}`, a); activateIfReady(a);
      } else if (decision === 'info') {
        a.verification = { state: 'needs_info', note: o.note, at: Date.now(), by };
        send(a, { subject: 'We need a little more information', body: `Hi ${first(a.name)}, to finish verifying ${a.business.company} we need this from you:\n\n${o.note}` });
        ev('verification.needs_info', a, {}); audit(by, `Asked ${a.business.company} for more information`, a);
      } else {
        a.verification = { state: 'declined', note: o.note, at: Date.now(), by };
        send(a, { subject: 'We could not verify your business', body: `Hi ${first(a.name)}, we could not verify ${a.business.company}.\n\nReason: ${o.note}\n\nYou can reply to this email or contact support.` });
        ev('verification.declined', a, {}); audit(by, `Declined ${a.business.company}`, a);
      }
      commit(); return { ok: true };
    },
    saveBilling(a, details, card) {
      if (!can('billing.pay', a)) return deny('change billing details');
      const d = details; const bad = (!d.name.trim() && { field: 'bname', error: 'Enter the name for invoices.' }) || (!d.address.trim() && { field: 'baddress', error: 'Enter the billing address.' });
      if (bad) return Object.assign({ ok: false }, bad);
      const inv = d.invoicing; // optional: a business asks to pay by invoice while adding its card
      if (inv) { const r = checkInvoicing(a, inv); if (r) return r; }
      let c = a.billing.card;
      if (card) { const r = checkCard(card.num, card.exp, card.cvc); if (!r.ok) return r; c = r.card; }
      if (!c) return { ok: false, field: 'card', error: 'Add a card to continue.' };
      a.billing.details = { name: d.name.trim(), address: d.address.trim(), tin: d.tin || '', contact: d.contact || '' }; a.billing.card = c;
      if (card) addPay(a, { kind: 'card_check', method: `${c.brand} ${c.last4}`, amount: 100, status: 'Reversed', note: 'Card check, reversed' });
      if (!a.billing.wallet.open) { a.billing.wallet.open = true; ev('wallet.opened', a, {}); }
      ev('billing.card_added', a, { brand: c.brand, last4: c.last4 }); audit(a.name, `Added ${c.brand} card ending ${c.last4}`, a);
      if (inv) openInvoicing(a, inv);
      activateIfReady(a); commit(); return { ok: true };
    },
    topUp(a, amount, channel = 'Card') {
      if (!can('billing.pay', a)) return deny('add funds');
      amount = Math.round(+amount); if (!(amount >= 1000)) return { ok: false, error: 'Add at least ₦1,000.' };
      addWtx(a, { kind: 'topup', channel, amount, ref: 'TRF-' + Math.floor(100000 + Math.random() * 899999) });
      addPay(a, { kind: 'topup', method: channel === 'Card' && a.billing.card ? `${a.billing.card.brand} ${a.billing.card.last4}` : 'Bank transfer', amount, note: 'Wallet top-up' });
      ev('wallet.topped_up', a, { amount }); audit(a.name, `Added ${naira(amount)} to the wallet`, a); commit(); return { ok: true };
    },
    applyInvoicing(a, d) {
      if (!can('billing.pay', a)) return deny('apply for invoicing');
      const bad = checkInvoicing(a, d); if (bad) return bad;
      openInvoicing(a, d); commit(); return { ok: true };
    },
    decideInvoicing(a, ok, o = {}) {
      if (!staffCan('finance.decide')) return deny('decide invoicing');
      const i = a.billing.invoicing; if (i.state !== 'applied') return { ok: false, error: 'There is no open application.' };
      if (ok && a.verification.state !== 'passed') return { ok: false, error: 'Verify the business before approving invoicing.' };
      i.state = ok ? 'approved' : 'declined'; i.decidedAt = Date.now(); i.terms = o.terms || 30; i.note = o.note || '';
      send(a, ok ? { cat: 'billing', subject: 'Invoicing approved', body: `Hi ${first(a.name)}, you will be invoiced from your next billing period, with payment due ${i.terms} days after each invoice. Your card stays on file as a backup.` } : { cat: 'billing', subject: 'About your invoicing application', body: `Hi ${first(a.name)}, we could not approve invoicing right now.\n\n${i.note}\n\nYou stay on card and wallet, and you can apply again later.` });
      ev(ok ? 'invoicing.approved' : 'invoicing.declined', a, {}); audit(staffName(), `${ok ? 'Approved' : 'Declined'} invoicing for ${a.business.company}`, a, Date.now(), { action: ok ? 'invoicing.approved' : 'invoicing.declined', before: 'applied', after: i.state, reason: i.note }); commit(); return { ok: true };
    },
    requestBudget(a, to, reason) {
      to = Math.round(+to); const t = a.tenant;
      if (!can('budget.request', a)) return { ok: false, error: 'Your role cannot ask for a higher spend limit.' };
      if (!t) return { ok: false, error: 'Your cloud console is not open yet.' };
      if (a.budgetRequests.some((r) => ['pending', 'first_approved'].includes(r.status))) return { ok: false, error: 'You already have a request waiting for review.' };
      if (!BUDGET_LIST.includes(to)) return { ok: false, field: 'bamount', error: 'Choose one of the spend limit levels.' };
      if (!(to > t.budget)) return { ok: false, field: 'bamount', error: `Choose a level above your current spend limit of ${naira(t.budget)}.` };
      if (!String(reason).trim()) return { ok: false, field: 'breason', error: 'Tell us why you need more, so we can approve it faster.' };
      a.budgetRequests.unshift({ id: uid('br'), at: Date.now(), from: t.budget, to, reason: String(reason).trim(), status: 'pending', decidedAt: 0, by: '', note: '' });
      send(a, { cat: 'billing', subject: 'We received your spend limit request', body: `Hi ${first(a.name)}, we received your request to raise your monthly spend limit from ${naira(t.budget)} to ${naira(to)}. We will email you when it is decided.` });
      ev('budget.requested', a, { from: t.budget, to }); audit(a.name, `Requested a spend limit of ${naira(to)}`, a); commit(); return { ok: true };
    },
    // Finance decides a request. It can approve the amount asked for or less, never more. A budget at or above
    // LIMITS.fourEyesBudget needs a second, different person before it reaches Morpheus.
    decideBudget(a, id, ok, o = {}) {
      if (!staffCan('finance.decide')) return deny('decide spend limit requests');
      const r = a.budgetRequests.find((x) => x.id === id); if (!r || !['pending', 'first_approved'].includes(r.status)) return { ok: false, error: 'This request was already decided.' };
      const meE = window.Staff.me().email, by = staffName();
      if (!ok) {
        r.status = 'declined'; r.decidedAt = Date.now(); r.by = by; r.note = o.note || '';
        send(a, { cat: 'billing', subject: 'About your spend limit request', body: `Hi ${first(a.name)}, we could not raise your spend limit to ${naira(r.to)} right now.\n\n${r.note}\n\nYour spend limit stays at ${naira(a.tenant.budget)}.` });
        audit(by, `Declined spend limit request for ${a.business.company || a.name}`, a, Date.now(), { action: 'budget.request_declined', target: r.id, reason: r.note }); commit(); return { ok: true };
      }
      if (r.status === 'first_approved') {
        if (r.firstEmail === meE) return { ok: false, error: 'You gave the first approval, so a different person must give the second.' };
        r.status = 'approved'; r.decidedAt = Date.now(); r.by = `${r.firstBy} and ${by}`; _setBudget(a, r.to, 'Approved request (two approvers)', true); audit(by, `Gave the second approval for a spend limit of ${naira(r.to)}`, a, Date.now(), { action: 'budget.request_approved', target: r.id, before: r.from, after: r.to }); commit(); return { ok: true };
      }
      const amt = Math.round(+o.amount || r.to);
      if (!LEVELS.includes(amt)) return { ok: false, error: 'Choose one of the spend limit levels Morpheus accepts.' };
      if (amt > r.to) return { ok: false, error: `You can approve up to the ${naira(r.to)} asked for. To give more, the customer asks again.` };
      if (amt <= a.tenant.budget) return { ok: false, error: 'Choose a level above the current spend limit, or decline.' };
      r.to = amt;
      if (needsSecond(a, amt)) { r.status = 'first_approved'; r.firstBy = by; r.firstEmail = meE; r.firstAt = Date.now(); audit(by, `Gave the first approval for a spend limit of ${naira(amt)}. A second person must approve`, a, Date.now(), { action: 'budget.request_first_approval', target: r.id, after: amt }); commit(); return { ok: true, second: true }; }
      r.status = 'approved'; r.decidedAt = Date.now(); r.by = by; _setBudget(a, amt, 'Approved request', true);
      audit(by, `Approved spend limit request for ${a.business.company || a.name}`, a, Date.now(), { action: 'budget.request_approved', target: r.id, before: r.from, after: amt }); commit(); return { ok: true };
    },
    // Onboarding asks for the budget its sizing needs. Finance decides it in Billing, like any other request.
    requestBudgetForOnboarding(a, to, ref) {
      if (!staffCan('onboarding.deliver')) return deny('ask for a spend limit for this engagement');
      if (!a.tenant) return { ok: false, error: 'The cloud console is not open yet.' };
      if (to === a.tenant.budget) return { ok: true, same: true };
      if (a.budgetRequests.some((r) => ['pending', 'first_approved'].includes(r.status))) return { ok: true, waiting: true };
      a.budgetRequests.unshift({ id: uid('br'), at: Date.now(), from: a.tenant.budget, to, reason: `Guided onboarding ${ref}: the spend limit the agreed sizing needs.`, status: 'pending', decidedAt: 0, by: '', note: '', source: 'onboarding', ref });
      ev('budget.requested', a, { from: a.tenant.budget, to, source: 'onboarding', ref }); audit(staffName(), `Asked Finance for a spend limit of ${naira(to)} for onboarding ${ref}`, a, Date.now(), { action: 'budget.requested', target: ref, before: a.tenant.budget, after: to }); commit(); return { ok: true, requested: true };
    },
    // A spend limit change made by hand by staff. Only levels Morpheus accepts. Going below current spend must be confirmed.
    // A budget at or above LIMITS.fourEyesBudget waits for a second, different person.
    setBudget(a, amount, why, opts = {}) {
      if (!staffCan('tenants.budget')) return deny('change a budget');
      amount = Math.round(+amount); if (!a.tenant || !(amount > 0)) return { ok: false, error: 'Enter a spend limit above zero.' };
      if (!LEVELS.includes(amount)) return { ok: false, error: `Choose a level Morpheus accepts: ${LEVELS.map(naira).join(', ')}.` };
      if (amount < spend(a) && !opts.confirmBelow) return { ok: false, below: true, error: `That is below what this tenant already spends this month (${naira(spend(a))}). Running services keep running, but nothing new can be deployed. Tick the box to confirm.` };
      if (needsSecond(a, amount) && amount > a.tenant.budget) {
        a.budgetChanges = a.budgetChanges || []; if (a.budgetChanges.some((x) => x.status === 'pending')) return { ok: false, error: 'A spend limit change is already waiting for a second person.' };
        a.budgetChanges.unshift({ id: uid('bc'), at: Date.now(), from: a.tenant.budget, to: amount, why: why || 'Changed by hand', by: staffName(), byEmail: window.Staff.me().email, status: 'pending' });
        audit(staffName(), `Asked for a spend limit change to ${naira(amount)}. A second person must approve`, a, Date.now(), { action: 'budget.change_requested', before: a.tenant.budget, after: amount, reason: why }); commit(); return { ok: true, second: true };
      }
      _setBudget(a, amount, why || 'Changed spend limit by hand'); return { ok: true };
    },
    approveBudgetChange(a, id, ok) {
      if (!(staffCan('tenants.budget') || staffCan('finance.decide'))) return deny('approve a spend limit change');
      const c = (a.budgetChanges || []).find((x) => x.id === id && x.status === 'pending'); if (!c) return { ok: false, error: 'Nothing is waiting.' };
      if (c.byEmail === window.Staff.me().email) return { ok: false, error: 'You asked for this change, so a different person must approve it.' };
      c.status = ok ? 'approved' : 'declined'; c.decidedBy = staffName(); c.decidedAt = Date.now();
      if (ok) _setBudget(a, c.to, `${c.why} (approved by ${c.decidedBy})`); else { audit(staffName(), `Declined the spend limit change to ${naira(c.to)}`, a, Date.now(), { action: 'budget.change_declined', before: c.from, after: c.to }); commit(); }
      return { ok: true };
    },
    deploy(a, v) {
      if (!a.tenant) return { ok: false, error: 'No access.' };
      if (a.suspension) return { ok: false, error: 'This account is suspended. Contact MTN support.' };
      if (a.closed) return { ok: false, error: 'This account is closed.' };
      const name = String(v.name).trim();
      if (!/^[a-z][a-z0-9-]{2,30}$/.test(name)) return { ok: false, field: 'vname', error: 'Use 3 to 31 lowercase letters, numbers or hyphens, starting with a letter.' };
      if (a.tenant.vms.some((x) => x.name === name)) return { ok: false, field: 'vname', error: 'You already have an instance with this name.' };
      const cost = vmCost(v.size, v.disk), projected = spend(a) + cost;
      if (projected > a.tenant.budget) return { ok: false, blocked: true, projected, budget: a.tenant.budget, cost };
      a.tenant.vms.push({ id: uid('i-'), name, image: v.image, size: v.size, disk: v.disk, cost, state: 'running', at: Date.now() });
      ev('instance.created', a, { name, cost }); audit(a.name, `Deployed ${name}`, a, Date.now(), { action: 'instance.created', target: name }); const alerts = checkAlerts(a); commit(); return { ok: true, alerts };
    },
    removeVm(a, id) {
      const v = a.tenant.vms.find((x) => x.id === id); if (!v) return;
      a.tenant.vms = a.tenant.vms.filter((x) => x !== v); ev('instance.deleted', a, { name: v.name }); audit(a.name, `Deleted ${v.name}`, a, Date.now(), { action: 'instance.deleted', target: v.name }); checkAlerts(a); commit();
    },
    // Month-end billing: turn this month's usage into an invoice, then settle it. Cards pay from the wallet first and the card covers the rest.
    // Month-end bills the period that has closed: last month. In the demo, with the demo shortcuts on, finance can also
    // close the current month early to show an invoice being made. One invoice per tenant and month, whoever runs it.
    runMonthEnd(a, opts = {}) {
      if (!staffCan('finance.decide')) return deny('run billing');
      if (!a.tenant) return { ok: false, error: 'No cloud console yet.' };
      const early = !!opts.early && demoOn();
      const b = a.billing, T = Date.now(), D = 86400000, cur = early ? ymOf(T) : addMonths(ymOf(T), -1), who = a.business.company || a.name;
      if (!early && a.tenant.createdAt > new Date(+cur.slice(0, 4), +cur.slice(5), 1).getTime()) return { ok: false, error: `${who} had no console in ${monthLabel(cur)}.` };
      if (b.invoices.some((i) => i.ym === cur)) return { ok: false, error: `${who} is already billed for ${monthLabel(cur)}.` };
      const lines = currentLines(a), subtotal = lines.reduce((x, l) => x + l.amt, 0);
      if (!subtotal) return { ok: false, error: `${who} has no usage to bill yet.` };
      const vat = Math.round(subtotal * VAT), total = subtotal + vat, invoiced = b.invoicing.state === 'approved';
      S.seq.inv = (S.seq.inv || 100000) + 1;
      const inv = { id: `INV-${cur.replace('-', '')}-${S.seq.inv}`, ym: cur, issued: T, due: invoiced ? T + (b.invoicing.terms || 30) * D : T, status: invoiced ? 'due' : 'paid', lines, subtotal, vat, credits: 0, total, wallet: 0, card: 0, paidAt: invoiced ? 0 : T, method: '' };
      if (!invoiced) {
        const applied = Math.min(b.wallet.balance, total), rest = total - applied, cardTxt = `${b.card.brand} ${b.card.last4}`;
        if (applied > 0) { addWtx(a, { kind: 'applied', channel: 'Invoice', amount: -applied, invoice: inv.id }); addPay(a, { kind: 'invoice_payment', method: 'Wallet', amount: applied, invoice: inv.id }); }
        if (rest > 0) addPay(a, { kind: 'invoice_payment', method: cardTxt, amount: rest, invoice: inv.id });
        inv.wallet = applied; inv.card = rest; inv.method = applied && rest ? 'Wallet and card' : applied ? 'Wallet' : 'Card';
      }
      b.invoices.unshift(inv); b.months.push({ ym: cur, lines, subtotal });
      send(a, { cat: 'billing', subject: `Your MTN Cloud invoice ${inv.id}`, body: invoiced ? `Hi ${first(a.name)}, your invoice for ${monthLabel(cur)} is ${naira(total)} including VAT. Payment is due ${fmtDate(inv.due)} by bank transfer.` : `Hi ${first(a.name)}, your invoice for ${monthLabel(cur)} is ${naira(total)} including VAT. We paid it for you: ${inv.method === 'Wallet and card' ? naira(inv.wallet) + ' from your wallet and ' + naira(inv.card) + ' from your card' : inv.method === 'Wallet' ? 'from your wallet' : 'from your card'}.`, cta: { label: 'View invoice', href: 'console.html#/billing/invoices' } });
      ev('invoice.issued', a, { invoice: inv.id, total, settled: inv.method || 'awaiting transfer', period: cur }); audit(staffName(), `Issued ${inv.id} for ${naira(total)} to ${who}${early ? ' (demo: month closed early)' : ''}`, a, Date.now(), { action: 'invoice.issued', target: inv.id, after: total }); commit(); return { ok: true, invoice: inv };
    },
    // A bank transfer arrives. Finance records it with the bank's reference. In the demo, with the shortcuts on, a customer
    // with the right to pay can simulate the transfer arriving.
    payInvoice(a, id, ref) {
      const staff = staffCan('finance.decide');
      if (!staff && !(can('billing.pay', a) && demoOn())) return deny('record a payment');
      if (staff && String(ref || '').trim().length < 6) return { ok: false, field: 'ref', error: "Enter the bank's transfer reference, at least 6 characters." };
      const inv = a.billing.invoices.find((x) => x.id === id); if (!inv || inv.status === 'paid') return { ok: false, error: 'This invoice is already paid.' };
      inv.status = 'paid'; inv.paidAt = Date.now(); inv.method = 'Bank transfer'; inv.bankRef = staff ? String(ref).trim() : 'DEMO-' + uid().toUpperCase();
      addPay(a, { kind: 'invoice_payment', method: 'Bank transfer', amount: inv.total, invoice: inv.id, note: 'Reference ' + inv.bankRef });
      send(a, { cat: 'billing', subject: `Payment received for ${inv.id}`, body: `Hi ${first(a.name)}, we received your bank transfer of ${naira(inv.total)}. Thank you.` });
      ev('invoice.paid', a, { invoice: inv.id, ref: inv.bankRef }); audit(staff ? staffName() : a.name, `Recorded payment of ${inv.id} by bank transfer (${inv.bankRef})${staff ? '' : ', simulated in the demo'}`, a, Date.now(), { action: 'invoice.paid', target: inv.id, before: 'due', after: 'paid' }); commit(); return { ok: true };
    },
    saveAlerts(a, rules, phone) {
      if (!can('billing.pay', a)) return deny('change budget alerts');
      const seen = new Set(); if (rules.length > 6) return { ok: false, error: 'You can have up to 6 alerts.' };
      for (const r of rules) { if (!Number.isInteger(r.pct) || r.pct < 1 || r.pct > 100) return { ok: false, error: 'Use a whole number from 1 to 100.' }; if (seen.has(r.pct)) return { ok: false, error: `You already have an alert at ${r.pct}%.` }; seen.add(r.pct); }
      let p = a.billing.alertPhone; if (phone !== undefined) { if (!String(phone).trim()) p = ''; else { p = normPhone(phone); if (!p) return { ok: false, field: 'aphone', error: 'Enter a Nigerian mobile number, for example 0803 123 4567.' }; } }
      const used = a.tenant ? (spend(a) / alertBase(a)) * 100 : 0, cur = ymOf(Date.now());
      a.billing.alerts = rules.slice().sort((x, y) => x.pct - y.pct).map((r) => ({ id: r.id || uid('al'), pct: r.pct, email: !!r.email, sms: !!r.sms && !!p, fired: r.fired !== undefined ? r.fired : (used >= r.pct ? cur : '') }));
      a.billing.alertPhone = p; audit(a.name, 'Changed budget alerts', a); commit(); return { ok: true };
    },
    // The customer's own monthly budget. 0 removes it. It never blocks.
    setOwnBudget(a, amount) {
      if (!can('billing.pay', a)) return deny('change the budget');
      if (!a.tenant) return { ok: false, error: 'Your cloud console is not open yet.' };
      amount = Math.round(+amount || 0);
      if (amount !== 0 && !(amount >= 1000)) return { ok: false, field: 'own', error: 'Enter at least ₦1,000, or remove the budget.' };
      a.billing.budget = amount;
      const pct = (spend(a) / alertBase(a)) * 100, cur = ymOf(Date.now());
      a.billing.alerts.forEach((r) => { r.fired = pct >= r.pct ? cur : ''; }); // points already passed are shown on screen, not sent again
      audit(a.name, amount ? `Set a monthly budget of ${naira(amount)}` : 'Removed the monthly budget', a); commit(); return { ok: true };
    },
    testAlert(a) {
      if (!can('billing.pay', a)) return deny('send a test alert');
      if (!a.tenant) return { ok: false, error: 'Your cloud console is not open yet.' };
      const rules = a.billing.alerts, p = a.billing.alertPhone; if (!rules.length || (!rules.some((r) => r.email) && !(p && rules.some((r) => r.sms)))) return { ok: false, error: 'Turn on at least one alert first.' };
      fireAlert(a, { pct: rules[rules.length - 1].pct, email: rules.some((r) => r.email), sms: !!p && rules.some((r) => r.sms) }, spend(a), true); commit(); return { ok: true };
    },
    saveContacts(a, list, invoiceEmail) {
      if (!can('billing.pay', a)) return deny('change billing contacts');
      const bad = list.find((e) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)); if (bad) return { ok: false, error: `${bad} is not a valid email address.` };
      const before = (a.billing.contacts || []).join(', '); a.billing.contacts = list; a.billing.invoiceEmail = !!invoiceEmail; audit(a.name, 'Changed billing contacts', a, Date.now(), { action: 'billing.contacts_changed', before, after: list.join(', ') }); commit(); return { ok: true };
    },
    resetAll() { try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } seed(); commit(); },
  };

  // The one place a live spend limit changes. Every caller has already checked who may do it.
  function _setBudget(a, amount, why, quiet) {
    const from = a.tenant.budget; a.tenant.budget = amount;
    send(a, { cat: 'billing', subject: 'Your monthly spend limit changed', body: `Hi ${first(a.name)}, your monthly spend limit is now ${naira(amount)} (it was ${naira(from)}). You can deploy up to this amount each month.` });
    ev('budget.changed', a, { from, to: amount, why }); audit(staffName() || 'System', `${why}: ${naira(from)} to ${naira(amount)}`, a, Date.now(), { action: 'budget.changed', before: from, after: amount, reason: why }); checkAlerts(a);
    if (!quiet) commit();
  }
  // Everything is ready: move to the short "creating your cloud console" stage, then open it.
  // The Owner must have confirmed their email, verification must have passed, and billing must be set up.
  function activateIfReady(a) {
    if (a.status === 'active' || a.status === 'activating') return;
    const owner = S.users[a.ownerEmail];
    if (a.verification.state === 'passed' && a.billing.details && a.billing.card && (!owner || owner.emailVerified !== false)) { a.status = 'activating'; a.activateAt = Date.now() + 2800; ev('account.activating', a, {}); }
  }
  function finishActivations() {
    let changed = false;
    Object.values(S.accounts).forEach((a) => {
      if (a.status === 'activating' && Date.now() >= a.activateAt) {
        a.status = 'active';
        a.tenant = a.tenant || { id: 'tnt-' + (a.business.company || a.name || 'customer').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 18) + '-' + (10 + Math.floor(Math.random() * 89)), name: a.business.company || a.name, budget: a.startBudget || BUDGETS[a.cls] || BUDGETS.individual, baseSpend: 0, vms: [], createdAt: Date.now() };
        send(a, { subject: 'You now have access to the MTN Cloud console', body: `Hi ${first(a.name)}, your account is ready. You can open the cloud console and deploy your services now.\n\nYour monthly spend limit is ${naira(a.tenant.budget)}. If you need more later, you can ask for it in the portal.`, cta: { label: 'Open cloud console', href: 'morpheus.html' } });
        ev('tenant.created', a, { tenant: a.tenant.id, budget: a.tenant.budget }); ev('account.activated', a, { class: a.cls }); audit('System', `Opened the cloud console for ${a.business.company || a.name}`, a);
        changed = true;
      }
    });
    return changed;
  }

  /* ---------------- UI helpers ---------------- */
  function toast(msg, sub = '', icon = 'check') {
    let box = $('.toasts'); if (!box) { box = document.createElement('div'); box.className = 'toasts'; box.setAttribute('aria-live', 'polite'); document.body.appendChild(box); }
    const t = document.createElement('div'); t.className = 'toast'; t.innerHTML = `${ic(icon)}<div>${esc(msg)}${sub ? `<small>${esc(sub)}</small>` : ''}</div>`; box.appendChild(t);
    setTimeout(() => { t.style.transition = 'opacity .3s'; t.style.opacity = '0'; setTimeout(() => t.remove(), 300); }, 3600);
    while (box.children.length > 3) box.firstChild.remove();
  }
  function modal(title, body, { submitLabel = 'Confirm', onSubmit, danger = false, wide = false } = {}) {
    const bg = document.createElement('div'); bg.className = 'scrim';
    bg.innerHTML = `<form class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="modal-h"><h2>${esc(title)}</h2><button type="button" class="iconbtn" data-close aria-label="Close">${ic('x')}</button></div><div class="card-b">${body}</div>${onSubmit ? `<div class="card-f"><button type="button" class="btn" data-close>Cancel</button><button class="btn ${danger ? 'btn-danger' : 'btn-primary'}">${esc(submitLabel)}</button></div>` : ''}</form>`;
    const close = () => { bg.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    bg.addEventListener('click', (e) => { if (e.target === bg || e.target.closest('[data-close]')) close(); });
    bg.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); if (!onSubmit) return close(); if (onSubmit(new FormData(e.target), e.target) !== false) close(); });
    document.body.appendChild(bg); const f = bg.querySelector('input,select,textarea'); if (f) f.focus(); return close;
  }

  let viewerFilter = () => true;
  function viewerMessages() { return S.outbox.filter(viewerFilter); }
  function unreadCount() { return viewerMessages().filter((m) => !m.read).length; }
  function openMessages() {
    closeDrawer(); const list = viewerMessages();
    const wrap = document.createElement('div'); wrap.id = 'drawer-root';
    wrap.innerHTML = `<div class="drawer-scrim" data-act="drawer-close"></div><aside class="drawer" role="dialog" aria-label="Messages"><div class="drawer-h"><div><h2>Messages</h2><p class="small muted">Emails and texts sent for this demo</p></div><button class="iconbtn" data-act="drawer-close" aria-label="Close">${ic('x')}</button></div><div class="drawer-b">${list.length ? list.map((m) => `<div class="msg ${m.read ? '' : 'unread'}" data-act="msg-open" data-id="${m.id}"><div class="row small faint">${ic(m.ch === 'sms' ? 'phone' : 'mail', 'ic-s')}<span>${m.ch === 'sms' ? 'Text' : 'Email'} to ${esc(m.to)}</span><span class="sp"></span><span>${fmtRel(m.at)}</span></div><div class="msg-s">${esc(m.subject)}</div><div class="msg-body" hidden>${m.ch === 'sms' ? (m.body.match(/\d{6}/) ? `${esc(m.body.replace(/\d{6}/, ''))}<br><span class="otp">${m.body.match(/\d{6}/)[0]}</span>` : esc(m.body)) : esc(m.body)}${m.cta ? `<div style="margin-top:12px"><a class="btn btn-sm btn-primary" href="${esc(m.cta.href)}">${esc(m.cta.label)}</a></div>` : ''}</div></div>`).join('') : `<div class="empty">${ic('mail')}<b>No messages yet</b>Emails and texts for this demo appear here.</div>`}</div></aside>`;
    document.body.appendChild(wrap); const first1 = $('.msg', wrap); if (first1 && list.length && !list[0].read) { first1.querySelector('.msg-body').hidden = false; }
  }
  function closeDrawer() { const d = $('#drawer-root'); if (d) d.remove(); }

  // Demo shortcuts sit behind one switch. On: everyone sees them, labelled Demo. Off: only the Demo administrator does.
  // Turn them back on from the sign-in page with ?demo=on.
  const demoVisible = () => demoOn() || (!!window.Staff && typeof window.Staff.isDemoAdmin === 'function' && window.Staff.isDemoAdmin());
  function setDemo(on) { S.demo = !!on; audit('System', `Demo shortcuts turned ${on ? 'on' : 'off'}`, null, Date.now(), { action: 'demo.flag', after: on ? 'on' : 'off' }); save(); }
  function demoMenu() {
    if (!demoVisible()) return '';
    return `<div class="menu-wrap"><button class="iconbtn" data-act="demo-toggle" aria-haspopup="menu" aria-label="Demo, controls">${ic('gauge')}<span>Demo</span></button><div class="menu" id="demo-menu" role="menu" hidden>
      <div class="m-h">Demo shortcuts are ${demoOn() ? 'on for everyone' : 'off (only the Demo administrator sees them)'}</div><button data-act="demo-flag">${ic('gauge', 'ic-s')}Turn demo shortcuts ${demoOn() ? 'off' : 'on'}</button>
      <div class="m-h">Go to</div>
      <a href="index.html">${ic('user', 'ic-s')}Public sign-in</a><a href="console.html">${ic('home', 'ic-s')}Customer portal</a><a href="morpheus.html">${ic('server', 'ic-s')}Cloud console (Morpheus)</a><a href="staff-signin.html">${ic('users', 'ic-s')}MTN staff sign-in</a><a href="staff.html">${ic('building', 'ic-s')}Staff apps</a><a href="desk.html">${ic('life', 'ic-s')}Support desk</a><a href="staff-access.html">${ic('shield', 'ic-s')}Staff access</a><hr>
      <div class="m-h">Sign in as an account owner (skips the second step)</div>
      <button data-act="demo-as" data-pid="tobi.adeyemi@gmail.com">${ic('user', 'ic-s')}Individual, active</button>
      <button data-act="demo-as" data-pid="bisi.coker@ogunagro.ng">${ic('building', 'ic-s')}Business, card and wallet</button>
      <button data-act="demo-as" data-pid="kunle.ajayi@deltashield.ng">${ic('building', 'ic-s')}Business, invoiced</button>
      <button data-act="demo-as" data-pid="halima@sahelagro.ng">${ic('building', 'ic-s')}Business waiting for review</button>
      <div class="m-h">Sign in as a team member</div>
      ${[['ogun-agro', 'funmi.adeyemi', 'users', 'Finance, no console'], ['delta-shield', 'emeka.nwosu', 'users', 'Cloud operator'], ['ogun-agro', 'priya.nwosu', 'users', 'Consultant, in Ogun Agro'], ['delta-shield', 'priya.nwosu', 'users', 'Same consultant, in Delta Shield']].map(([t, un, icon, txt]) => { const a = tenantByRef(t); return a ? `<button data-act="demo-as" data-pid="${esc(iamPid(a, un))}">${ic(icon, 'ic-s')}${esc(txt)}</button>` : ''; }).join('')}<hr>
      <button data-act="demo-reset">${ic('trash', 'ic-s')}Reset the demo</button></div></div>`;
  }

  document.addEventListener('click', (ev) => {
    const menu = $('#demo-menu'); if (menu && !ev.target.closest('.menu-wrap')) menu.hidden = true;
    const el = ev.target.closest('[data-act]'); if (!el) return; const name = el.dataset.act;
    if (name === 'demo-toggle') { const m = $('#demo-menu'); m.hidden = !m.hidden; return; }
    if (name === 'demo-as') { if (!demoVisible()) return; A.enter(el.dataset.pid); save(); location.href = el.dataset.to || 'console.html'; return; }
    if (name === 'demo-flag') { setDemo(!demoOn()); location.reload(); return; }
    if (name === 'demo-reset') { if (confirm('Reset the demo to its starting data?')) { A.resetAll(); location.href = 'index.html'; } return; }
    if (name === 'open-messages') { openMessages(); return; }
    if (name === 'drawer-close') { closeDrawer(); return; }
    if (name === 'msg-open') { const m = S.outbox.find((x) => x.id === el.dataset.id); if (m && !m.read) { m.read = true; save(); } const b = $('.msg-body', el); b.hidden = !b.hidden; el.classList.remove('unread'); const badge = $('.badge'); if (badge) { const n = unreadCount(); badge.textContent = n; badge.hidden = !n; } return; }
    if (name === 'signout') { A.signOut(); location.href = 'index.html'; return; }
    if (typeof MTN.act === 'function') { ev.preventDefault(); MTN.act(name, el, ev); }
  });

  load();
  try { if (/[?&]demo=on\b/.test(location.search)) { S.demo = true; save(); } } catch (e) { /* no location in tests */ }
  // Opening the cloud console takes a moment, like a real tenant being created. Reload first so two
  // open tabs never both finish the same account.
  setInterval(() => {
    if (Object.values(S.accounts).some((a) => a.status === 'activating' && Date.now() >= a.activateAt)) { load(); if (finishActivations()) commit(); }
  }, 600);

  const fmtTid = (t) => String(t || '').replace(/(\d{4})(?=\d)/g, '$1 ');
  const idCard = (a, o = {}) => `<div class="idcard"><div class="hd"><span>Tenant ID</span><span class="brand-mark">MTN</span></div><div class="digits" role="img" aria-label="Tenant ID ${fmtTid(a.tid)}">${[0, 1, 2].map((i) => `<span class="grp" aria-hidden="true">${String(a.tid).slice(i * 4, i * 4 + 4).split('').map((c) => `<span class="d on">${c}</span>`).join('')}</span>`).join('')}</div>${o.foot ? `<div class="foot">${o.foot}</div>` : ''}</div>`;
  const balCard = (t, used, foot) => { const pct = Math.min(100, Math.round((used / t.budget) * 100)), left = Math.max(0, t.budget - used); return `<div class="idcard bal"><div class="hd"><span>Left to deploy this month</span><span class="brand-mark">MTN</span></div><div class="amt" role="img" aria-label="${naira(left)} left to deploy">${naira(left)}</div><div class="foilbar" aria-hidden="true"><i class="used" style="width:${pct}%"></i><i class="left"></i></div><div class="foot"><span>${naira(used)} used</span><b>of ${naira(t.budget)}</b></div>${pct >= 100 ? '<div class="foot"><b>Spend limit reached. New deployments are blocked.</b></div>' : pct >= 80 ? '<div class="foot"><b>' + pct + '% used</b></div>' : ''}${foot ? `<div class="foot">${foot}</div>` : ''}</div>`; };
  const stripCard = (ref, now, names, line) => `<div class="idcard strip"><div class="hd"><span>${line}</span><span class="brand-mark">MTN</span></div><div class="amt" style="font-size:clamp(26px,2.6vw,34px)">${ref}</div><div class="segs" role="img" aria-label="Step ${now} of ${names.length}: ${names[now - 1]}">${names.map((n, i) => `<i class="${i + 1 < now ? 'done' : i + 1 === now ? 'now' : 'ahead'}"></i>`).join('')}</div><div class="foot"><span>Step ${now} of ${names.length}</span><b>${names[now - 1]}</b></div></div>`;
  const gaugeCard = (o) => `<div class="idcard bal"><div class="hd"><span>${o.title}</span><span class="brand-mark">MTN</span></div><div class="amt" role="img" aria-label="${o.title}: ${o.amt}">${o.amt}</div><div class="foilbar" aria-hidden="true"><i class="used" style="width:${Math.max(0, Math.min(100, o.pct))}%"></i><i class="left"></i></div><div class="foot"><span>${o.l}</span><b>${o.r}</b></div>${o.rows ? `<div class="rows">${o.rows.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}</div>` : ''}</div>`;
  Object.assign(MTN, { closeBlockers, noWorkEmail, gaugeCard, balCard, stripCard, idCard, fmtTid, LIMITS, LEVELS, VAT, STAFF_DOMAIN, demoOn, demoVisible, setDemo, staffCan, sendTo, owners, needsSecond, audit, ev, send, locked, PERMS, MLV, MLV_ORDER, MFEATURES, MLOCKED, MGROUPS, MPRESET, mpreset, hasConsole, mLabel, maxLevel, mphPending, tenantsOf, memberOf, label, contactOf, tenantByRef, iamPid, isIam, DEMO_PW, totpCode, pwProblem, can, canGrant, isOwner, roleOf, roleById, tname, nameOf, who, visible, BUDGET_LIST, mine: (a, m) => m.to === a.ownerEmail || (!!a.phone.number && m.to === a.phone.number) || (!!a.billing.alertPhone && m.to === a.billing.alertPhone), SERVICES, VAT, ymOf, addMonths, monthLabel, currentLines, walletAccount, state, me, acct, spend, vmCost, A, cacCheck, normPhone, toast, modal, openMessages, closeDrawer, unreadCount, demoMenu, commit, save, load,
    setViewer(fn) { viewerFilter = fn; }, finishActivations });
})();
