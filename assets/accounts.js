/* Identity Center of the portal (users, roles, sign-in and security) and the activity log.
   A tenant owns its identities: one account owner and any number of team members, each with one role. A role that includes the
   cloud console is also a role in Morpheus. Console 2 creates it there, and roles the cloud team adds in
   Morpheus are read back. Rules live in core.js; this file only draws screens and calls them. */
(function () {
  'use strict';
  const { $, $$, esc, ic, A, fmtRel, fmtDT } = MTN;
  const ui = { };

  const TABS = (a) => [['overview', 'Overview'], ['users', 'Users'], ['roles', 'Roles'], ['security', 'Sign-in and security']];
  const sess = () => MTN.state().session;
  const manage = (a) => MTN.can('people.manage', a);
  const where = (r) => (!MTN.hasConsole(r) ? 'Console 2 only' : r.morpheus.source === 'morpheus' ? 'Started in Morpheus' : 'Console 2 and Morpheus');
  const consoleCell = (r) => (MTN.hasConsole(r) ? `<div>${esc(r.morpheus.name)}${MTN.mLabel(r.morpheus) === 'Custom' ? ' (custom)' : ''}</div>` : '<div class="muted">Portal only</div>');
  // The person's own user in Morpheus. It does not exist until they have accepted and opened the console once.
  const mUser = (a, m, r) => {
    if (!MTN.hasConsole(r)) return a.mUsers[m.email] && a.mUsers[m.email].state === 'disabled' ? 'Console user disabled' : '';
    const u = a.mUsers[m.email];
    if (u && u.state === 'created') return `Created ${fmtRel(u.at)}`;
    return m.status === 'invited' ? 'Created after they accept and open it' : 'Created on first visit';
  };
  const sorted = (a) => a.members.slice().sort((x, y) => (y.roleId === 'owner') - (x.roleId === 'owner') || (x.status === 'invited') - (y.status === 'invited') || MTN.nameOf(x.email, x).localeCompare(MTN.nameOf(y.email, y)));

  function head(sub) { return `<div class="page-h"><div><h1>Identity Center</h1><p>${sub}</p></div></div>`; }

  /* ---------- overview ---------- */
  // Only the account owner sees this: hand the account to someone else, or close it.
  function ownership(a) {
    if (!MTN.isOwner(a)) return '';
    const t = a.transfer, biz = a.type === 'business';
    const transfer = !biz ? '<p class="small muted">An individual account belongs to you and cannot be transferred.</p>'
      : t ? `<div class="note note-y small">${ic('clock')}<span><b>Waiting for ${esc(t.email)} to accept.</b> Nothing changes until they do.${MTN.demoOn() ? ` Demo code: <code>${esc(t.code)}</code>.` : ''}</span></div><div class="row wrap"><button class="btn btn-sm" data-act="transfer-cancel">Cancel the transfer</button>${MTN.demoOn() ? `<a class="btn btn-sm btn-ghost" href="index.html#accept=${encodeURIComponent(t.email)}">Open the new owner's link</a>` : ''}</div>`
      : '<p class="small muted">Give the account to another person, for example when you change jobs. You lose access when they accept.</p><div><button class="btn btn-sm" data-act="transfer">Transfer ownership</button></div>';
    return `<section class="card"><div class="card-h"><h3>Ownership</h3></div><div class="card-b stack">${transfer}<hr><p class="small muted">Closing stops all sign-ins to this account. It cannot be undone from the portal.</p><div><button class="btn btn-sm btn-danger" data-act="close-account">Close account</button></div></div></section>`;
  }
  const field = (id, label, type, extra = '') => `<div class="field"><label class="label" for="${id}">${label}</label><input class="inp" id="${id}" name="${id}" type="${type}" ${extra}><div class="err" id="e-${id}"></div></div>`;
  const showErr = (r, fallback) => { const el = document.getElementById('e-' + (r.field || fallback)) || document.getElementById('e-' + fallback); if (el) el.textContent = r.error; return false; };
  function transferModal() {
    MTN.modal('Transfer ownership', `<div class="stack-s"><p class="muted small">We email the new owner a code. When they accept and set up their own sign-in, you lose access. They can add you back as a team member.</p>${field('name', "New owner's full name", 'text')}${field('email', "New owner's email", 'email')}${field('password', 'Your password, to confirm', 'password', 'autocomplete="current-password"')}</div>`,
      { submitLabel: 'Send the code', onSubmit: (fd) => { const r = A.startTransfer(MTN.me(), { name: fd.get('name'), email: fd.get('email'), password: fd.get('password') }); if (!r.ok) return showErr(r, 'password'); MTN.toast('Code sent', 'Nothing changes until they accept', 'mail'); } });
  }
  function closeModal(a) {
    const stop = MTN.closeBlockers(a);
    if (stop.length) { MTN.modal('Close account', `<div class="note note-wa">${ic('alert')}<div><b>Not yet</b>${stop.map(esc).join('<br>')}</div></div>`, { submitLabel: 'OK', onSubmit: () => {} }); return; }
    MTN.modal('Close account', `<div class="stack-s"><p class="muted small">Nobody will be able to sign in, including your team. MTN keeps your invoices, and anything you used this month is still billed.${a.billing.wallet.balance > 0 ? ' Your wallet balance is refunded.' : ''}</p>${field('confirm', `Type the Tenant ID ${esc(a.tid)}`, 'text', 'inputmode="numeric" autocomplete="off"')}${field('password', 'Your password', 'password', 'autocomplete="current-password"')}</div>`,
      { submitLabel: 'Close account', danger: true, onSubmit: (fd) => { const r = A.closeAccount(MTN.me(), { confirm: fd.get('confirm'), password: fd.get('password') }); if (!r.ok) return showErr(r, 'confirm'); location.href = 'index.html'; } });
  }
  function overview(a) {
    const u = MTN.state().users[sess()], r = MTN.roleOf(a), root = u.kind === 'root', vlab = { not_started: 'Not started', in_review: 'In review', needs_info: 'Needs more information', passed: 'Verified', declined: 'Not approved' }[a.verification.state];
    const tid = String(a.tid).replace(/(\d{4})(?=\d)/g, '$1 '), url = 'index.html#iam=' + (a.alias || a.tid);
    return `<div class="stack"><div class="hero2"><section class="card"><div class="card-h"><div><h3>Sign-in address</h3><p class="small muted" style="margin-top:var(--s1)">Team members type the Tenant ID or the alias, then their own user name and password.</p></div>${MTN.isOwner(a) ? `<button class="btn btn-sm" data-act="alias-edit">${a.alias ? 'Change alias' : 'Set an alias'}</button>` : ''}</div><div class="card-b"><dl class="kv"><dt>Alias</dt><dd>${a.alias ? `<span class="tid">${esc(a.alias)}</span>` : '<span class="muted">None. A readable name that replaces the number at sign-in.</span>'}</dd><dt>Sign-in page</dt><dd><a class="tid" href="${esc(url)}">${esc(url)}</a></dd></dl></div></section>${MTN.idCard(a, { foot: `<span>${a.alias ? 'Alias <b>' + esc(a.alias) + '</b>' : 'No alias yet'}</span><button class="btn btn-sm btn-primary" data-act="copy" data-v="${esc(a.tid)}">Copy ID</button>` })}</div><section class="card"><div class="card-h"><h3>You</h3></div><div class="card-b"><dl class="kv"><dt>Signed in as</dt><dd>${root ? 'Account owner' : 'Team member'}, ${esc(MTN.label(u.pid))}</dd><dt>Name</dt><dd>${esc(u.name || 'Not added')}</dd>${u.email ? `<dt>${root ? 'Email' : 'Contact email'}</dt><dd>${esc(u.email)}</dd>` : ''}<dt>Sign-in</dt><dd>${root ? 'Email, password and a second step' : 'Tenant ID, user name and password' + (u.mfa.length ? ', and a second step' : '')}. The cloud console uses the same sign-in.</dd><dt>Your role here</dt><dd>${esc(r ? r.name : '')}${MTN.hasConsole(r) ? ` <span class="muted">with cloud console access (${esc(r.morpheus.name)})</span>` : ' <span class="muted">portal only, no cloud console</span>'}</dd></dl>
      <div class="row wrap" style="margin-top:var(--s4)"><button class="btn" data-act="signout">${ic('out', 'ic-s')}Sign out</button><span class="small muted">Signing out also ends your cloud console session.</span></div></div></section>
      <section class="card"><div class="card-h"><h3>${esc(MTN.tname(a))}</h3></div><div class="card-b"><dl class="kv"><dt>Account type</dt><dd>${a.type ? (a.cls ? MTN.CLASS_LABEL[a.cls] : a.type === 'business' ? 'Business' : 'Individual') : 'Not chosen yet'}</dd>${a.type === 'business' && a.business.company ? `<dt>Company</dt><dd>${esc(a.business.company)} (${esc(a.business.rc)})</dd>` : ''}${a.type === 'individual' && a.phone.number ? `<dt>Phone</dt><dd>${esc(a.phone.number)}</dd>` : ''}<dt>Verification</dt><dd>${vlab}</dd><dt>Account ID</dt><dd>${esc(a.id)}</dd>${a.tenant ? `<dt>Cloud console tenant</dt><dd>${esc(a.tenant.id)}</dd>` : ''}<dt>Users</dt><dd>${a.members.filter((m) => m.status === 'active').length} (one account owner, ${a.members.filter((m) => m.status === 'active').length - 1} team members)</dd></dl></div></section>${ownership(a)}</div>`;
  }

  /* ---------- users ---------- */
  const mfaCell = (m) => { const u = MTN.state().users[m.email]; return u && u.mfa.length ? `<span class="pill p-ok">On</span><div class="small muted" style="margin-top:4px">${u.mfa.length} device${u.mfa.length === 1 ? '' : 's'}</div>` : u && u.kind === 'root' ? '<span class="pill p-wa">Not set</span>' : '<span class="pill">Off</span>'; };
  function users(a) {
    if (a.type !== 'business') {
      return `<section class="card"><div class="empty">${ic('user')}<b>${a.type === 'individual' ? 'This tenant has one user: you' : 'Choose your account type first'}</b>${a.type === 'individual' ? 'An individual tenant has no team. To add colleagues, create a separate business tenant with a different owner email. It has its own spend limit and billing and never shares anything with this one.' : 'You can add users once you have chosen a type on Home.'}</div></section>`;
    }
    const m1 = manage(a), me1 = sess();
    const rows = sorted(a).map((m) => {
      const r = MTN.roleById(a, m.roleId), self = m.email === me1, owner = m.roleId === 'owner', u = MTN.state().users[m.email] || {};
      const roleCell = m1 && !owner && !self
        ? `<select class="sel" style="width:auto;min-width:150px" data-role-sel data-email="${esc(m.email)}" aria-label="Role for ${esc(MTN.nameOf(m.email, m))}">${a.roles.filter((x) => x.id !== 'owner').map((x) => `<option value="${x.id}" ${x.id === m.roleId ? 'selected' : ''} ${MTN.canGrant(a, x.perms, x.morpheus) ? '' : 'disabled'}>${esc(x.name)}</option>`).join('')}</select>`
        : `<b>${esc(r ? r.name : 'Account owner')}</b>`;
      const mail = m1 && !owner ? `<div><button class="linkish" style="min-height:24px" data-act="user-email" data-email="${esc(m.email)}">${m.contact ? 'Change' : 'Add'} work email</button></div>` : '';
      const actions = self || !m1 || owner ? '' : `${a.security.requireCompany ? '' : `<button class="btn btn-sm" data-act="user-reset-pw" data-email="${esc(m.email)}">Reset password</button> `}${u.mfa && u.mfa.length ? `<button class="btn btn-sm btn-ghost" data-act="user-reset-mfa" data-email="${esc(m.email)}">Reset second step</button> ` : ''}<button class="btn btn-sm btn-ghost" data-act="member-remove" data-email="${esc(m.email)}">Remove</button>`;
      const id = owner ? esc(m.contact || u.email || '') : `<span class="tid">${esc(m.username)}</span>${m.contact ? ' · ' + esc(m.contact) : a.security.directory ? ' · no work email' : ''}`;
      return `<tr><td><b>${esc(MTN.nameOf(m.email, m))}</b>${self ? ' <span class="pill p-y">You</span>' : ''}<div class="small muted">${id}</div>${mail ? `<div class="small">${mail}</div>` : ''}</td><td>${roleCell}</td><td>${consoleCell(r)}<div class="small muted nw">${mUser(a, m, r)}</div></td><td>${mfaCell(m)}</td><td class="small"><span class="pill ${m.lastSeen || owner ? 'p-ok' : 'p-wa'}">${u.mustChange && !(a.security.requireCompany && !owner) ? 'Must change password' : m.lastSeen ? 'Active' : 'Never signed in'}</span><div class="muted" style="margin-top:4px">${m.lastSeen ? 'Signed in ' + fmtRel(m.lastSeen) : ''}</div></td><td><div class="acts">${actions}</div></td></tr>`;
    }).join('');
    return `<div class="stack"><section class="card"><div class="card-h"><div><h3>Users in ${esc(MTN.tname(a))}</h3><p class="small muted" style="margin-top:var(--s1)">The account owner owns the tenant. Team members sign in with Tenant ID <span class="tid">${esc(a.alias || a.tid)}</span>${a.security.requireCompany ? ' and their work email, through company SSO' : ', their user name and their password'}.</p></div>${m1 ? `<button class="btn btn-primary btn-sm" data-act="create-user">${ic('plus', 'ic-s')}Create a user</button>` : ''}</div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>User</th><th>Role</th><th>Cloud console</th><th>Second step</th><th>Status</th><th></th></tr></thead><tbody>${rows}</tbody></table></div></section>
      <div class="note note-in small">${ic('info')}<span>The account owner cannot be removed or given another role. Removing a user ends their access here and disables their cloud console user. Their user name can then be used again.${m1 ? '' : ' Only the account owner or an Administrator can change users and roles.'}</span></div></div>`;
  }

  // The password an administrator sets or generates is shown once. The user must change it at the first sign-in.
  function passwordShown(a, title, username, password) {
    const url = 'index.html#iam=' + (a.alias || a.tid);
    if (a.security.requireCompany) {
      const m = a.members.find((x) => x.username === username) || {}, mail = m.contact || '';
      MTN.modal(title, `<div class="stack-s"><p class="muted small">This tenant requires company sign-in, so there is no password to share. Ask them to choose <b>Continue with company SSO</b> on the sign-in page.</p><dl class="kv"><dt>Tenant ID</dt><dd class="tid">${esc(a.alias || a.tid)}</dd><dt>Work email</dt><dd>${esc(mail)}</dd></dl><div class="row wrap"><button type="button" class="btn btn-sm btn-primary" data-act="copy" data-v="Sign in at: ${esc(url)}\nChoose: Continue with company SSO\nTenant ID: ${esc(a.alias || a.tid)}\nWork email: ${esc(mail)}">Copy instructions</button></div></div>`);
      return;
    }
    MTN.modal(title, `<div class="stack-s"><p class="muted small">Share these with the user in person or through a safe channel. The password is shown only now, and the user must choose a new one at the first sign-in.</p><dl class="kv"><dt>Tenant ID</dt><dd class="tid">${esc(a.alias || a.tid)}</dd><dt>User name</dt><dd class="tid">${esc(username)}</dd><dt>First-time password</dt><dd><span class="veil tid" id="veil">${esc(password)}</span></dd></dl><div class="row wrap"><button type="button" class="btn btn-sm btn-primary" data-act="reveal">Reveal password</button><button type="button" class="btn btn-sm" data-act="copy" data-v="Tenant ID: ${esc(a.alias || a.tid)}\nUser name: ${esc(username)}\nPassword: ${esc(password)}\nSign in at: ${esc(url)}">Copy all</button></div></div>`);
  }
  function createUserModal(a) {
    const roles = a.roles.filter((x) => x.id !== 'owner'), dom = a.security.domain || (a.ownerEmail.split('@')[1] || 'example.ng');
    const hint = (id) => { const r = MTN.roleById(a, id); return r ? `${r.desc} ${MTN.hasConsole(r) ? 'Includes the cloud console (Morpheus role: ' + r.morpheus.name + '). The Morpheus user is created the first time they open it.' : 'Portal only. The cloud console stays closed.'}` : ''; };
    const close = MTN.modal('Create a user', `<div class="stack-s"><div class="field"><label class="label" for="iuser">User name</label><input class="inp tid" id="iuser" name="username" autocomplete="off" placeholder="funmi.adeyemi"><div class="hint">Unique in this tenant. Letters, digits, dots, hyphens and underscores.</div><div class="err" id="i-err-username"></div></div>
      <div class="field"><label class="label" for="iname">Full name <span class="opt">optional</span></label><input class="inp" id="iname" name="name" autocomplete="off"></div>
      <div class="field"><label class="label" for="icontact">Work email ${a.security.directory ? '' : '<span class="opt">optional</span>'}</label><input class="inp" id="icontact" name="contact" type="email" autocomplete="off"><div class="hint">${a.security.directory ? 'Company sign-in finds them by this email. Notices go here too.' : 'Used for billing, support and budget notices, and for company sign-in if you connect it.'}</div><div class="err" id="i-err-contact"></div></div>
      <div class="field"><label class="label" for="irole">Role</label><select class="sel" id="irole" name="role">${roles.map((x) => `<option value="${x.id}" ${x.id === 'viewer' ? 'selected' : ''} ${MTN.canGrant(a, x.perms, x.morpheus) ? '' : 'disabled'}>${esc(x.name)}</option>`).join('')}</select><div class="hint" id="irole-hint">${esc(hint('viewer'))}</div><div class="err" id="i-err-role"></div></div>
      ${a.security.requireCompany ? '' : `<div class="field"><label class="label" for="ipw">First-time password <span class="opt">optional</span></label><input class="inp tid" id="ipw" name="password" autocomplete="off" placeholder="Leave empty to generate one"><div class="err" id="i-err-password"></div></div>`}
      ${MTN.demoOn() ? `<button type="button" class="btn btn-sm btn-ghost" data-act="fill-user" data-domain="${esc(dom)}">Fill sample details</button>` : ''}</div>`,
    { submitLabel: 'Create user', onSubmit: (fd) => { const r = A.createUser(MTN.me(), { username: fd.get('username'), name: fd.get('name'), contact: fd.get('contact'), roleId: fd.get('role'), password: fd.get('password') }); if (!r.ok) { const e = $('#i-err-' + (r.field || 'username')); if (e) e.textContent = r.error; return false; } setTimeout(() => passwordShown(MTN.me(), 'User created', r.username, r.password), 0); } });
    const sel = $('#irole'); sel.addEventListener('change', () => { $('#irole-hint').textContent = hint(sel.value); });
    return close;
  }

  /* ---------- roles ---------- */
  function roles(a) {
    const m1 = manage(a), cnt = (r) => a.members.filter((m) => m.roleId === r.id).length, pend = MTN.mphPending(a);
    const rows = a.roles.map((r) => {
      const editable = m1 && r.id !== 'owner' && MTN.canGrant(a, r.perms, r.morpheus);
      return `<tr><td><b>${esc(r.name)}</b><div class="small muted" style="max-width:440px">${esc(r.desc)}</div></td><td>${cnt(r)}</td><td>${consoleCell(r)}</td><td style="text-align:right;white-space:nowrap"><button class="btn btn-sm" data-act="role-edit" data-id="${r.id}">${editable ? 'Edit' : 'View'}</button>${editable && !r.system ? ` <button class="btn btn-sm btn-ghost" data-act="role-del" data-id="${r.id}">Delete</button>` : ''}</td></tr>`;
    }).join('');
    return `<section class="card"><div class="card-h"><div><h3>Roles</h3><p class="small muted" style="margin-top:2px">A role decides what a user can see and do. Roles with cloud console access also exist in Morpheus and stay in step with it. Last read from Morpheus ${fmtRel(a.morpheusSyncedAt)}.</p></div><div class="row" style="flex:none;flex-wrap:nowrap">${m1 ? `<button class="btn btn-sm" data-act="morpheus-sync">${ic('clock', 'ic-s')}Read Morpheus now</button><button class="btn btn-primary btn-sm" data-act="role-new">${ic('plus', 'ic-s')}Create role</button>` : ''}</div></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Role</th><th>Users</th><th>Cloud console</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
      ${m1 ? `<div class="card-b"><details class="demo"><summary>Demo shortcut: change things in Morpheus</summary><p style="margin:6px 0 10px">The cloud team works inside Morpheus. Make a change there, then use Read Morpheus now. A real build reads automatically, on a schedule or when Morpheus tells us.</p><div class="row wrap"><button class="btn btn-sm" data-act="morpheus-add">Add a role in Morpheus</button><button class="btn btn-sm" data-act="morpheus-change">Change a role's permissions in Morpheus</button>${pend ? `<span class="small muted">Morpheus has ${pend} ${pend === 1 ? 'change' : 'changes'} not read yet</span>` : ''}</div></details></div>` : ''}</section>`;
  }

  function featureRows(a, cur) {
    return ['Provisioning', 'Infrastructure', 'Operations'].map((area) => `<div class="small muted" style="margin:10px 0 4px;font-weight:700">${area}</div>${MTN.MFEATURES.filter((f) => f.area === area).map((f) => {
      const top = MTN.maxLevel(a, f), v = cur ? cur.perms[f.k] || 'none' : 'none';
      return `<div class="row" style="padding:3px 0"><label for="m-${f.k}" style="flex:1">${esc(f.l)}</label><select class="sel" style="width:auto;min-width:130px" id="m-${f.k}" name="m-${f.k}">${f.lv.map((l) => `<option value="${l}" ${l === v ? 'selected' : ''} ${MTN.MLV_ORDER.indexOf(l) > MTN.MLV_ORDER.indexOf(top) ? 'disabled' : ''}>${MTN.MLV[l]}</option>`).join('')}</select></div>`;
    }).join('')}`).join('');
  }
  function roleModal(a, r, view) {
    const had = r && MTN.hasConsole(r) ? r.morpheus : null, fromM = !!(r && r.morpheus && r.morpheus.source === 'morpheus'), own = r ? r.perms : ['billing.view'], groups = had ? had.groups : 'all';
    MTN.modal(r ? `${view ? 'View' : 'Edit'} ${r.name}` : 'Create role', `<fieldset ${view ? 'disabled' : ''} style="border:0;padding:0;margin:0;min-width:0"><div class="stack-s"><div class="field"><label class="label" for="rname">Role name</label><input class="inp" id="rname" name="name" value="${esc(r ? r.name : '')}" ${fromM ? 'readonly' : ''} placeholder="For example: Procurement" autocomplete="off"><div class="err" id="r-err-name"></div></div>
      <div class="field"><label class="label" for="rdesc">What is it for? <span class="opt">optional</span></label><input class="inp" id="rdesc" name="desc" value="${esc(r ? r.desc : '')}" autocomplete="off"></div>
      <div class="field"><span class="label">In the portal</span><div class="stack-s">${MTN.PERMS.map(([k, l]) => `<label class="chk"><input type="checkbox" name="p-${k}" ${own.includes(k) ? 'checked' : ''} ${own.includes(k) || MTN.canGrant(a, [k], null) ? '' : 'disabled'}>${l}</label>`).join('')}</div></div>
      <div class="field"><label class="chk"><input type="checkbox" name="console" id="rconsole" ${had ? 'checked' : ''}><span><b>Include the cloud console</b><br><span class="small muted">The role is also created in Morpheus with the permissions below, and kept in step with it.</span></span></label></div>
      <div id="mph" ${had ? '' : 'hidden'} class="stack-s" style="padding:14px 16px;border:1px solid var(--line);border-radius:var(--r)"><div class="row wrap" style="gap:6px"><span class="small muted">Start from</span>${Object.entries(MTN.MPRESET).map(([k, l]) => `<button type="button" class="btn btn-sm" data-act="mph-preset" data-k="${k}">${l}</button>`).join('')}</div>
        <div>${featureRows(a, had)}</div>
        <div class="field"><span class="label">Groups they can see</span><label class="chk"><input type="radio" name="gmode" value="all" ${groups === 'all' ? 'checked' : ''}>All groups</label><label class="chk"><input type="radio" name="gmode" value="some" ${groups === 'all' ? '' : 'checked'}>Only these</label><div class="row wrap" style="padding-left:26px">${MTN.MGROUPS.map((g) => `<label class="chk"><input type="checkbox" name="g-${g}" ${groups !== 'all' && groups.includes(g) ? 'checked' : ''}>${g}</label>`).join('')}</div></div>
        <p class="small muted">Users, roles, sign-in settings and tenant settings are not here. They are managed in the Identity Center and by MTN Cloud. A level you do not hold yourself is greyed out.</p></div>
      <div class="err" id="r-err-morpheus"></div></div></fieldset>`,
    { wide: true, submitLabel: r ? 'Save role' : 'Create role', onSubmit: view ? undefined : (fd) => {
      const morpheus = fd.get('console') ? { perms: Object.fromEntries(MTN.MFEATURES.map((f) => [f.k, fd.get('m-' + f.k) || 'none'])), groups: fd.get('gmode') === 'all' ? 'all' : MTN.MGROUPS.filter((g) => fd.get('g-' + g)) } : null;
      const res = A.saveRole(MTN.me(), { id: r ? r.id : '', name: fd.get('name'), desc: fd.get('desc'), perms: MTN.PERMS.map((x) => x[0]).filter((k) => fd.get('p-' + k)), morpheus });
      if (!res.ok) { const e = $('#r-err-' + (res.field || 'name')) || $('#r-err-morpheus'); if (e) e.textContent = res.error; return false; }
      MTN.toast(res.created ? 'Role created' : 'Role saved', { created: 'Also created in Morpheus, with its permissions', updated: 'Morpheus updated to match', removed: 'Removed from Morpheus. It is now portal only.', '': '' }[res.sync], 'users');
    } });
    const form = $('.modal'); form.addEventListener('change', (e) => { if (e.target.id === 'rconsole') $('#mph').hidden = !e.target.checked; });
  }

  /* ---------- sign-in and security ---------- */
  const lockedOut = (a) => { const n = MTN.noWorkEmail(a); return `${n.length === 1 ? '1 user has' : n.length + ' users have'} no work email and cannot use company sign-in: ${n.map((m) => m.username).join(', ')}.`; };
  function security(a) {
    const s = a.security, u = MTN.state().users[sess()] || {}, root = u.kind === 'root', can2 = MTN.can('security.manage', a);
    const dev = (u.mfa || []).map((d) => `<tr><td><b>${esc(d.name)}</b></td><td>${d.type === 'totp' ? 'Authenticator app' : 'Passkey'}</td><td class="small muted">${fmtRel(d.at)}</td><td style="text-align:right"><button class="btn btn-sm btn-ghost" data-act="mfa-remove" data-id="${d.id}">Remove</button></td></tr>`).join('');
    const mine = `<section class="card"><div class="card-h"><div><h3>Your second step</h3><p class="small muted" style="margin-top:var(--s1)">${root ? 'Compulsory for the account owner.' : s.mfa ? 'This tenant requires one for every user.' : 'Optional, and recommended.'} You can register up to ${MTN.LIMITS.mfaMax} devices.</p></div><div class="row wrap"><button class="btn btn-sm" data-act="mfa-add" data-v="totp">Add an authenticator app</button><button class="btn btn-sm" data-act="mfa-add" data-v="passkey">Add a passkey</button></div></div>
      ${dev ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Name</th><th>Type</th><th>Added</th><th></th></tr></thead><tbody>${dev}</tbody></table></div>` : `<div class="empty">${ic('shield')}<b>No second step yet</b>Add an authenticator app or a passkey.</div>`}
      ${root ? `<div class="card-f"><span class="small muted" style="margin-right:auto">${(u.recovery || []).length} recovery code${(u.recovery || []).length === 1 ? '' : 's'} left. Each works once if you lose your devices.</span><button class="btn btn-sm" data-act="recovery-new">Make new recovery codes</button></div>` : ''}</section>
      <section class="card"><div class="card-h"><div><h3>Password</h3><p class="small muted" style="margin-top:var(--s1)">${root ? 'Forgotten it? Use Forgot your password on the sign-in page.' : 'Forgotten it? Ask an administrator to reset it.'}</p></div><button class="btn btn-sm" data-act="pw-change">Change password</button></div></section>`;
    const form = `<section class="card"><div class="card-h"><h3>Rules for this tenant</h3></div><form id="f-sec" class="card-b stack-s" novalidate>
      <label class="chk"><input type="checkbox" name="mfa" ${s.mfa ? 'checked' : ''}><span><b>Require a second step for every team member</b><br><span class="small muted">Users without one set it up at their next sign-in. The account owner always needs one.</span></span></label>
      <label class="chk"><input type="checkbox" name="requireCompany" ${s.requireCompany ? 'checked' : ''} ${s.directory || s.requireCompany ? '' : 'disabled'}><span><b>Require company sign-in</b><br><span class="small muted">${s.directory ? 'Team members must sign in through the company directory instead of a password. The account owner is exempt, so a directory problem never locks the company out.' : 'Connect a company directory below first.'}</span></span></label><div class="err" id="e-requireCompany"></div>${s.directory && MTN.noWorkEmail(a).length ? `<div class="note note-in small">${ic('info')}<span>${esc(lockedOut(a))} Add it under Users.</span></div>` : ''}
      <div class="field" style="max-width:360px"><label class="label" for="sdomain">Only allow work emails from this domain <span class="opt">optional</span></label><div class="pre" data-pre="@"><input class="inp" id="sdomain" name="domain" value="${esc(s.domain)}" placeholder="ogunagro.ng"></div><div class="err" id="e-sdomain"></div></div>
      <label class="chk"><input type="checkbox" name="externalWatchers" ${s.externalWatchers ? 'checked' : ''}><span><b>Allow outside email addresses as watchers on support requests</b><br><span class="small muted">Off by default. When off, only users in this tenant can follow a request.</span></span></label>
      <div class="field" style="max-width:260px"><label class="label" for="ssess">Stay signed in for <span class="pill p-wa no-dot">Design only</span></label><select class="sel" id="ssess" name="session">${['1 hour', '8 hours', '24 hours', '7 days'].map((x) => `<option ${s.session === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
      <div class="row wrap"><button class="btn btn-primary">Save</button><span class="small muted">The second step, company sign-in and domain rules are enforced. The session length is saved but not enforced in this demo.</span></div></form></section>`;
    return `<div class="stack">${mine}${can2 ? form : ''}${can2 ? `
      <section class="card"><div class="card-h"><div><h3>Company sign-in</h3><p class="small muted" style="margin-top:2px">Let users sign in with the login their company already has.</p></div>${s.directory ? '<span class="pill p-ok">Connected</span>' : ''}</div><div class="card-b">${s.directory ? `<p style="margin-bottom:12px">Connected to <b>${esc(s.directory)}</b>. People sign in there first and MTN Cloud passes that on, so the cloud console never needs to know about it.</p><button class="btn btn-sm" data-act="dir-off">Disconnect</button>` : `<p class="muted small" style="margin-bottom:12px">Connect Microsoft Entra, Okta or Google Workspace. People still sign in once, and they are added and removed here, not twice.</p><button class="btn btn-sm" data-act="dir-on">Connect a company directory</button>`}</div></section>` : ''}</div>`;
  }

  /* ---------- activity log: everything done in this tenant ---------- */
  const AREAS = [['signin', 'Sign-in'], ['users', 'Users and roles'], ['billing', 'Billing'], ['servers', 'Servers'], ['support', 'Support'], ['other', 'Other']];
  // The action code decides when there is one; older entries only have their wording.
  const areaOf = (x) => {
    const c = x.action || '', t = x.text || '';
    if (/^(signin|signout|mfa)/.test(c) || /^(signed|failed|sign-in)/i.test(t) || /second step|recovery code|own password/i.test(t)) return 'signin';
    if (/^ticket/.test(c) || /MTC-\d/.test(t)) return 'support';
    if (/^instance/.test(c) || /^(deployed|deleted [a-z0-9-]+$)|morpheus|cloud console/i.test(t)) return 'servers';
    if (/^(billing|invoice|budget|credit)/.test(c) || /invoic|card|wallet|budget|spend limit|payment|\bINV-|₦/i.test(t)) return 'billing';
    if (/^(member|person|role)/.test(c) || /\buser\b|\brole\b|password|work email|owner|invit|removed|^added .+ as /i.test(t)) return 'users';
    return 'other';
  };
  const filter = { who: '', area: '', from: '', to: '' };
  // What a customer may see. Their own actions show as written. Anything done by MTN is hidden unless it is listed
  // here, so a new staff action stays private until someone decides otherwise. Each returns the wording to show.
  const same = (x) => x.text;
  const FROM_MTN = {
    ticket: same, 'invoice.issued': same, 'invoice.paid': same, 'invoicing.approved': same, 'invoicing.declined': same, 'account.transfer_started': same,
    'budget.changed': (x) => `Spend limit changed from ${MTN.naira(x.before)} to ${MTN.naira(x.after)}`,
    'budget.request_declined': () => 'Declined your spend limit request',
    'credit.issued': (x) => `Issued a credit of ${MTN.naira(x.after)} against ${x.target}`,
    engagement: (x) => (/^(Asked for (more discovery|availability)|Proposed |Booked |Held |Qualified |Signed off|Issued the order form|Started delivery|(Approved|Completed) milestone|Passed the quality gate)/.test(x.text) ? x.text : ''),
  };
  // Older entries have no action code, only wording.
  const wording = (x) => (/^Suspended the account/.test(x.text) ? 'Suspended the account'
    : /^(Approved .+ as |Asked .+ for more information$|Reactivated the account|Sent reminder \d|Read Morpheus|(Created|Updated) the Morpheus user|Opened the cloud console)/.test(x.text) || /^Declined (?!the |spend )/.test(x.text) ? x.text : '');
  const forCustomer = (a) => {
    const own = new Set([a.name, ...a.members.map((m) => MTN.nameOf(m.email, m))]);
    return MTN.state().audit.filter((x) => x.acct === a.id).map((x) => {
      if (x.realm === 'customer' || /^signin/.test(x.action || '') || (x.realm !== 'staff' && own.has(x.actor))) return x;
      const rule = x.action ? FROM_MTN[x.action] : wording, text = rule ? rule(x) : '';
      // support requests keep the engineer's name, which the customer already knows
      return text ? Object.assign({}, x, { actor: x.action === 'ticket' ? x.actor : 'MTN Cloud', text }) : null;
    }).filter(Boolean);
  };
  const logRows = (a) => forCustomer(a).sort((x, y) => y.at - x.at);
  const filtered = (a) => logRows(a).filter((x) => (!filter.who || x.actor === filter.who) && (!filter.area || areaOf(x) === filter.area)
    && (!filter.from || x.at >= new Date(filter.from + 'T00:00').getTime()) && (!filter.to || x.at <= new Date(filter.to + 'T23:59:59').getTime()));
  const areaName = (x) => AREAS.find((q) => q[0] === areaOf(x))[1];
  // A cell that starts like a formula is quoted off, so a user's name cannot run in a spreadsheet.
  const cell = (v) => { const t = String(v); return '"' + (/^[=+\-@\t\r]/.test(t) ? "'" + t : t).replace(/"/g, '""') + '"'; };
  const csv = (a) => [['When', 'Who', 'Area', 'What'], ...filtered(a).map((x) => [new Date(x.at).toISOString(), x.actor, areaName(x), x.text])].map((r) => r.map(cell).join(',')).join('\n');
  function download(a) {
    const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob(['﻿' + csv(a)], { type: 'text/csv' })); link.download = `activity-${a.alias || a.tid}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link); link.click(); setTimeout(() => { URL.revokeObjectURL(link.href); link.remove(); }, 500);
  }
  function activityPage(a) {
    const top = (body) => `<div class="page-h"><div><h1>Activity log</h1><p>Who did what in ${esc(MTN.tname(a))}, and when.</p></div></div>${body}`;
    if (!MTN.can('people.manage', a)) return top(`<section class="card"><div class="empty">${ic('lock')}<b>The activity log is not part of your role</b>Ask the account owner or an Administrator.</div></section>`);
    const all = logRows(a), list = filtered(a), people = [...new Set(all.map((x) => x.actor))].sort(), opt = (v, l, cur) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(l)}</option>`;
    const field = (k, label, control) => `<div class="field" style="margin:0"><label class="label" for="log-${k}">${label}</label>${control}</div>`;
    return top(`<section class="card"><div class="card-b row wrap" style="align-items:flex-end;gap:12px">
      ${field('who', 'Person', `<select class="sel" id="log-who" data-log="who">${opt('', 'Everyone', filter.who)}${people.map((p) => opt(p, p, filter.who)).join('')}</select>`)}
      ${field('area', 'Area', `<select class="sel" id="log-area" data-log="area">${opt('', 'All areas', filter.area)}${AREAS.map(([k, l]) => opt(k, l, filter.area)).join('')}</select>`)}
      ${field('from', 'From', `<input class="inp" type="date" id="log-from" data-log="from" value="${filter.from}">`)}
      ${field('to', 'To', `<input class="inp" type="date" id="log-to" data-log="to" value="${filter.to}">`)}
      <span class="sp"></span><button class="btn btn-sm" data-act="log-csv" ${list.length ? '' : 'disabled'}>Download CSV</button></div>
      ${list.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>When</th><th>Who</th><th>Area</th><th>What</th></tr></thead><tbody>${list.slice(0, 100).map((x) => `<tr><td class="small nw">${fmtDT(x.at)}</td><td>${esc(x.actor)}</td><td class="small">${areaName(x)}</td><td>${esc(x.text)}</td></tr>`).join('')}</tbody></table></div>` : `<div class="empty">${ic('list')}<b>Nothing to show</b>${all.length ? 'No activity matches these filters.' : 'Actions in this account appear here.'}</div>`}
      <div class="card-f"><span class="small muted" style="margin-right:auto">${list.length > 100 ? `Showing the newest 100 of ${list.length}. The download has all of them.` : `${list.length} ${list.length === 1 ? 'entry' : 'entries'}`}</span></div></section>`);
  }
  document.addEventListener('change', (e) => { const k = e.target.dataset && e.target.dataset.log; if (!k) return; filter[k] = e.target.value; MTN.render(); const el = $('#log-' + k); if (el) el.focus(); });

  /* ---------- page, banner, switcher ---------- */
  function render(a, sub) {
    const tabs = TABS(a), t = tabs.some((x) => x[0] === sub) ? sub : 'overview';
    return head('Your sign-in, the users in this tenant, and what each of them may do.') + `<div class="tabs" role="tablist">${tabs.map(([k, l]) => `<a role="tab" href="#/identity/${k}" aria-selected="${t === k}">${l}</a>`).join('')}</div>` + { overview, users, roles, security }[t](a);
  }
  // Nothing is shown above the pages any more: a sign-in is only complete once the email is confirmed and the second step is set up.
  function banner() { return ''; }
  // The tenant and the signed-in user. A user belongs to one tenant, so there is nothing to switch.
  // A company name is only a claim until staff approve it, so the top bar says where it stands.
  const vtag = (a) => {
    if (a.type !== 'business' || a.verification.state === 'passed') return '';
    const t = { in_review: 'In review', needs_info: 'Info needed', declined: 'Not approved' }[a.verification.state] || 'Not verified';
    return `<span class="pill ${a.verification.state === 'declined' ? 'p-er' : 'p-wa'} vtag">${t}</span>`;
  };
  function switcher(a) {
    const r = MTN.roleOf(a), u = MTN.state().users[sess()];
    return `<span class="tenant-chip" title="Tenant ID ${esc(a.tid)}"><span class="tn">${esc(MTN.tname(a))}</span>${vtag(a)}<small>${u && u.kind === 'root' ? 'Account owner' : esc(u ? MTN.label(u.pid) : '') + (r ? ' · ' + esc(r.name) : '')}</small></span>`;
  }
  // A signed-in user whose tenant no longer has them (removed while signed in).
  function noTenant() {
    return `<div class="page-h"><div><h1>You are no longer in this tenant</h1><p>An administrator removed this user. Sign in with another user, or create a new tenant with a different email.</p></div></div><div class="stack" style="max-width:640px"><section class="card card-b"><button class="btn btn-primary" data-act="signout">Back to sign-in</button></section></div>`;
  }
  const chooser = noTenant;
  // A tenant can require company sign-in. A user who signed in with a password sees this instead of the tenant.
  function locked(a) {
    return `<div class="page-h"><div><h1>${esc(MTN.tname(a))} requires company sign-in</h1><p>You signed in with a password. This tenant only accepts the login your company already gives you${a.security.directory ? ' (' + esc(a.security.directory) + ')' : ''}.</p></div></div><div class="stack" style="max-width:640px"><section class="card card-b stack-s"><div><button class="btn btn-primary" data-act="company-login">${ic('building', 'ic-s')}Sign out and use company sign-in</button></div><p class="small muted">Only the account owner can sign in another way.</p></section></div>`;
  }

  /* ---------- actions ---------- */
  function mfaAddModal(kind) {
    if (kind === 'totp') {
      const d = A.mfaDraft(); if (!d.ok) { MTN.toast('Not started', d.error, 'info'); return; }
      MTN.modal('Add an authenticator app', `<div class="stack-s"><p class="muted small">Add this key to your authenticator app, then type the six-digit code it shows.</p><div class="secret">${esc(d.secret.replace(/(.{4})/g, '$1 ').trim())}</div>${d.demoCode ? `<div class="note note-wa small"><span class="pill p-wa no-dot">Demo</span> The app would show <b class="tid">${esc(d.demoCode)}</b> now.</div>` : ''}<div class="field"><label class="label" for="mc">Code</label><input class="inp tid" id="mc" name="code" inputmode="numeric" maxlength="6" autocomplete="one-time-code"></div><div class="field"><label class="label" for="mn">Name <span class="opt">optional</span></label><input class="inp" id="mn" name="name" placeholder="Authenticator app"></div><div class="err" id="mc-e"></div></div>`,
        { submitLabel: 'Add', onSubmit: (fd) => { const r = A.mfaAdd('totp', fd.get('code'), fd.get('name')); if (!r.ok) { $('#mc-e').textContent = r.error; return false; } MTN.toast('Second step added', '', 'shield'); if (r.recovery) setTimeout(() => codesShown(r.recovery), 0); } });
    } else {
      MTN.modal('Add a passkey', `<div class="stack-s"><div class="note note-in small">${ic('info')}<span>Simulated for the demo. A real one asks your device to confirm.</span></div><div class="field"><label class="label" for="pn">Name</label><input class="inp" id="pn" name="name" value="Passkey on this device"></div><div class="err" id="pn-e"></div></div>`,
        { submitLabel: 'Create passkey', onSubmit: (fd) => { const r = A.mfaAdd('passkey', '', fd.get('name')); if (!r.ok) { $('#pn-e').textContent = r.error; return false; } MTN.toast('Passkey added', '', 'shield'); if (r.recovery) setTimeout(() => codesShown(r.recovery), 0); } });
    }
  }
  function codesShown(codes) {
    MTN.modal('Your recovery codes', `<div class="stack-s"><p class="muted small">If you lose your second step, one of these codes lets you in. Each works once. They are shown only now.</p><ul class="codes" id="codes">${codes.map((c, i) => `<li style="--i:${i}">${esc(c)}</li>`).join('')}</ul><div class="row wrap"><button type="button" class="btn btn-sm btn-primary" data-act="reveal">Reveal codes</button><button type="button" class="btn btn-sm" data-act="copy" data-v="${esc(codes.join('\n'))}">Copy</button></div></div>`);
  }
  function pwModal() {
    MTN.modal('Change your password', `<div class="stack-s"><div class="field"><label class="label" for="op">Current password</label><input class="inp" id="op" name="old" type="password" autocomplete="current-password"><div class="err" id="pw-e-old"></div></div><div class="field"><label class="label" for="np">New password</label><input class="inp" id="np" name="pw" type="password" autocomplete="new-password"><div class="hint">At least ${MTN.LIMITS.pwMin} characters, with upper case, lower case and a number.</div><div class="err" id="pw-e-pw"></div></div></div>`,
      { submitLabel: 'Change password', onSubmit: (fd) => { const r = A.changePassword(fd.get('pw'), fd.get('old')); if (!r.ok) { const e = $('#pw-e-' + (r.field || 'pw')); if (e) e.textContent = r.error; return false; } MTN.toast('Password changed', '', 'shield'); } });
  }
  function act(name, el, a) {
    switch (name) {
      case 'copy': { try { navigator.clipboard.writeText(el.dataset.v); MTN.toast('Copied', '', 'check'); } catch (e) { MTN.toast('Copy not available', 'Select the text and copy it by hand', 'info'); } return true; }
      case 'transfer': transferModal(); return true;
      case 'transfer-cancel': A.cancelTransfer(a); MTN.toast('Transfer cancelled', '', 'check'); return true;
      case 'close-account': closeModal(a); return true;
      case 'company-login': A.signOut(); location.href = 'index.html'; return true;
      case 'log-csv': download(a); return true;
      case 'create-user': createUserModal(a); return true;
      case 'user-email': { const m = a.members.find((x) => x.email === el.dataset.email); if (!m) return true;
        MTN.modal('Work email', `<div class="field"><label class="label" for="wemail">Work email for ${esc(MTN.nameOf(m.email, m))}</label><input class="inp" id="wemail" name="contact" type="email" value="${esc(m.contact || '')}" autocomplete="off"><div class="hint">Company sign-in finds them by this email. Notices go here too.</div><div class="err" id="we-err"></div></div>`,
          { submitLabel: 'Save', onSubmit: (fd) => { const r = A.setWorkEmail(MTN.me(), m.email, fd.get('contact')); if (!r.ok) { $('#we-err').textContent = r.error; return false; } MTN.toast('Work email saved', '', 'check'); } }); return true; }
      case 'fill-user': { const n = [['kemi.balogun', 'Kemi Balogun'], ['ngozi.akin', 'Ngozi Akin'], ['bayo.lawal', 'Bayo Lawal']][Math.floor(Math.random() * 3)]; $('#iuser').value = n[0]; $('#iname').value = n[1]; $('#icontact').value = n[0] + '@' + el.dataset.domain; return true; }
      case 'user-reset-pw': { const m = a.members.find((x) => x.email === el.dataset.email); if (!m) return true;
        MTN.modal('Reset this password?', `<p>${esc(MTN.nameOf(m.email, m))} gets a new first-time password and must change it at the next sign-in. Their current password stops working now.</p>`, { submitLabel: 'Reset password', onSubmit: () => { const r = A.resetUserPassword(MTN.me(), m.email); if (!r.ok) { MTN.toast('Not reset', r.error, 'info'); return; } setTimeout(() => passwordShown(MTN.me(), 'New first-time password', m.username, r.password), 0); } }); return true; }
      case 'user-reset-mfa': { const m = a.members.find((x) => x.email === el.dataset.email); if (!m) return true;
        MTN.modal('Reset the second step?', `<p>This removes every second step of ${esc(MTN.nameOf(m.email, m))}. They can add a new one after signing in${a.security.mfa ? ', and this tenant asks for it straight away' : ''}.</p>`, { submitLabel: 'Reset second step', danger: true, onSubmit: () => { const r = A.resetUserMfa(MTN.me(), m.email); MTN.toast(r.ok ? 'Second step removed' : 'Not reset', r.ok ? '' : r.error, r.ok ? 'shield' : 'info'); } }); return true; }
      case 'mfa-add': mfaAddModal(el.dataset.v); return true;
      case 'mfa-remove': { const r = A.mfaRemove(el.dataset.id); MTN.toast(r.ok ? 'Second step removed' : 'Not removed', r.ok ? '' : r.error, r.ok ? 'shield' : 'info'); return true; }
      case 'reveal': { const t = document.querySelector('#veil, #codes'); if (t) { t.classList.add('reveal'); el.remove(); setTimeout(() => { t.classList.remove('reveal'); t.classList.add('shown'); }, 900); } return true; }
      case 'recovery-new': MTN.modal('Make new recovery codes?', '<p>The old codes stop working. The new ones are shown once.</p>', { submitLabel: 'Make new codes', onSubmit: () => { const r = A.newRecoveryCodes(); if (r.ok) setTimeout(() => codesShown(r.recovery), 0); } }); return true;
      case 'pw-change': pwModal(); return true;
      case 'alias-edit': MTN.modal('Tenant alias', `<div class="stack-s"><p class="muted small">A readable name for the Tenant ID at sign-in. Anyone can try it, so do not put anything private in it.</p><div class="field"><label class="label" for="al">Alias</label><input class="inp tid" id="al" name="alias" value="${esc(a.alias)}" placeholder="ogun-agro"><div class="err" id="al-e"></div></div></div>`, { submitLabel: 'Save', onSubmit: (fd) => { const r = A.setAlias(MTN.me(), fd.get('alias')); if (!r.ok) { $('#al-e').textContent = r.error; return false; } MTN.toast('Alias saved'); } }); return true;
      case 'member-remove': { const m = a.members.find((x) => x.email === el.dataset.email); if (!m) return true;
        MTN.modal('Remove this user?', `<p>${esc(MTN.nameOf(m.email, m))} loses access to ${esc(MTN.tname(a))} straight away, and their cloud console user in this tenant is disabled. Their user name can be used again.</p>`,
          { submitLabel: 'Remove', danger: true, onSubmit: () => { const r = A.removeMember(MTN.me(), el.dataset.email); if (!r.ok) { MTN.toast('Not removed', r.error, 'info'); return; } MTN.toast('User removed', r.console ? 'Their Morpheus user is disabled' : '', 'trash'); } }); return true; }
      case 'role-new': roleModal(a, null); return true;
      case 'role-edit': { const r = MTN.roleById(a, el.dataset.id); roleModal(a, r, !(manage(a) && r.id !== 'owner' && MTN.canGrant(a, r.perms, r.morpheus))); return true; }
      case 'role-del': { const r = A.deleteRole(a, el.dataset.id); MTN.toast(r.ok ? 'Role deleted' : 'Not deleted', r.ok ? (r.console ? 'Also removed from Morpheus' : '') : r.error, r.ok ? 'trash' : 'info'); return true; }
      case 'mph-preset': { const k = el.dataset.k, p = MTN.mpreset(k); MTN.MFEATURES.forEach((f) => { const sel = $('#m-' + f.k); if (!sel) return; const top = MTN.maxLevel(MTN.me(), f); sel.value = MTN.MLV_ORDER.indexOf(p[f.k]) <= MTN.MLV_ORDER.indexOf(top) ? p[f.k] : top; }); const all = $('input[name=gmode][value=all]'); if (all) all.checked = true; return true; }
      case 'morpheus-sync': { const r = A.syncMorpheus(a), n = r.added + r.updated + r.unlinked; MTN.toast(n ? [r.added && `${r.added} new`, r.updated && `${r.updated} changed`, r.unlinked && `${r.unlinked} gone`].filter(Boolean).join(', ') + ' from Morpheus' : 'Morpheus has nothing new', n ? 'The list and the permissions below are updated' : 'Console 2 already matches Morpheus', 'clock'); return true; }
      case 'morpheus-add': MTN.modal('Add a role in Morpheus (demo)', `<div class="stack-s"><div class="field"><label class="label" for="mrname">Role name</label><input class="inp" id="mrname" name="name" placeholder="Database administrator" autocomplete="off"><div class="err" id="mr-err"></div></div><div class="field"><label class="label" for="mrkind">Permissions to start from</label><select class="sel" id="mrkind" name="kind">${Object.entries(MTN.MPRESET).filter(([k]) => k !== 'full').map(([k, l]) => `<option value="${k}" ${k === 'operate' ? 'selected' : ''}>${l}</option>`).join('')}</select></div></div>`, { submitLabel: 'Add in Morpheus', onSubmit: (fd) => { const r = A.morpheusAddRole(MTN.me(), fd.get('name'), fd.get('kind')); if (!r.ok) { $('#mr-err').textContent = r.error; return false; } MTN.toast('Role added in Morpheus', 'Use Read Morpheus now to bring it in', 'server'); } }); return true;
      case 'morpheus-change': MTN.modal("Change a role's permissions in Morpheus (demo)", `<div class="stack-s"><div class="field"><label class="label" for="mcrole">Role</label><select class="sel" id="mcrole" name="role">${a.mph.filter((x) => x.name !== 'Tenant administrator').map((x) => `<option>${esc(x.name)}</option>`).join('')}</select></div><div class="field"><label class="label" for="mckind">Set its permissions to</label><select class="sel" id="mckind" name="kind">${Object.entries(MTN.MPRESET).filter(([k]) => k !== 'full').map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></div></div>`, { submitLabel: 'Change in Morpheus', onSubmit: (fd) => { const r = A.morpheusChangeRole(MTN.me(), fd.get('role'), fd.get('kind')); if (!r.ok) { MTN.toast('Not changed', r.error, 'info'); return; } MTN.toast('Changed in Morpheus', 'Use Read Morpheus now to bring it in', 'server'); } }); return true;
      case 'dir-on': MTN.modal('Connect a company directory', `<div class="stack-s"><div class="field"><label class="label" for="dir">Directory</label><select class="sel" id="dir" name="dir"><option>Microsoft Entra ID</option><option>Okta</option><option>Google Workspace</option></select></div><p class="muted small">Simulated for the demo. A real connection asks for your directory's sign-in settings.</p></div>`, { submitLabel: 'Connect', onSubmit: (fd) => { const x = MTN.me(), r = A.saveSecurity(x, Object.assign({}, x.security, { directory: fd.get('dir') })); if (!r.ok) { MTN.toast('Not connected', r.error, 'info'); return; } MTN.toast('Directory connected', fd.get('dir'), 'building'); } }); return true;
      case 'dir-off': { const r = A.saveSecurity(a, Object.assign({}, a.security, { directory: '' })); MTN.toast(r.ok ? 'Directory disconnected' : 'Not changed', r.ok ? '' : r.error, r.ok ? 'check' : 'info'); return true; }
      default: return false;
    }
  }

  document.addEventListener('change', (e) => {
    const sel = e.target.closest('select[data-role-sel]'); if (!sel) return;
    const r = A.changeRole(MTN.me(), sel.dataset.email, sel.value); if (!r.ok) { MTN.toast('Role not changed', r.error, 'info'); MTN.render(); return; } MTN.toast('Role changed', r.note, 'users');
  });
  document.addEventListener('submit', (e) => {
    if (e.target.id !== 'f-sec') return; e.preventDefault();
    const fd = new FormData(e.target), d = { mfa: !!fd.get('mfa'), requireCompany: !!fd.get('requireCompany'), externalWatchers: !!fd.get('externalWatchers'), domain: fd.get('domain'), session: fd.get('session') }, a = MTN.me();
    const save = () => {
      const r = A.saveSecurity(MTN.me(), d);
      if (!r.ok) { $$('#f-sec .err').forEach((x) => { x.textContent = ''; }); const el = $(r.field === 'requireCompany' ? '#e-requireCompany' : '#e-sdomain'); if (el) el.textContent = r.error; return; } MTN.toast('Security settings saved', '', 'shield');
    };
    if (d.requireCompany && !a.security.requireCompany && MTN.noWorkEmail(a).length) MTN.modal('Some users will be locked out', `<p>${esc(lockedOut(a))} If you require it now, they cannot sign in until you add one.</p>`, { submitLabel: 'Require it anyway', danger: true, onSubmit: () => { save(); } });
    else save();
  });
  document.addEventListener('click', (e) => { const m = $('#tenant-menu'); if (m && !m.hidden && !e.target.closest('.menu-wrap')) m.hidden = true; });

  window.Acc = { render, forCustomer, activityPage, areaOf, csv, act, banner, switcher, noTenant, chooser, locked, tabs: TABS };
})();
