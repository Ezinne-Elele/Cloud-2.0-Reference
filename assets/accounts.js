/* Identity Center of the portal: users, roles, sign-in and security, activity, and the tenant switcher.
   A person (one sign-in) can belong to several tenants, each with its own role. A role that includes the
   cloud console is also a role in Morpheus. Console 2 creates it there, and roles the cloud team adds in
   Morpheus are read back. Rules live in core.js; this file only draws screens and calls them. */
(function () {
  'use strict';
  const { $, $$, esc, ic, A, fmtRel, fmtDT } = MTN;
  const ui = { };

  const TABS = (a) => [['overview', 'Overview'], ['users', 'Users'], ['roles', 'Roles'], MTN.can('security.manage', a) && ['security', 'Sign-in and security'], MTN.can('people.manage', a) && ['activity', 'Activity']].filter(Boolean);
  const sess = () => MTN.state().session;
  const manage = (a) => MTN.can('people.manage', a);
  const where = (r) => (!MTN.hasConsole(r) ? 'Console 2 only' : r.morpheus.source === 'morpheus' ? 'Started in Morpheus' : 'Console 2 and Morpheus');
  const consoleCell = (r) => (MTN.hasConsole(r) ? `<span class="pill p-ok">Yes</span><div class="small muted" style="margin-top:4px">Morpheus role: ${esc(r.morpheus.name)}${MTN.mLabel(r.morpheus) === 'Custom' ? ' (custom)' : ''}</div>` : '<span class="pill">Portal only</span>');
  // The person's own user in Morpheus. It does not exist until they have accepted and opened the console once.
  const mUser = (a, m, r) => {
    if (!MTN.hasConsole(r)) return a.mUsers[m.email] && a.mUsers[m.email].state === 'disabled' ? '<span class="pill p-er">Disabled</span>' : '<span class="faint">None</span>';
    const u = a.mUsers[m.email];
    if (u && u.state === 'created') return `<span class="pill p-ok">Created</span><div class="small muted" style="margin-top:4px">${fmtRel(u.at)}</div>`;
    return `<span class="pill">Not created yet</span><div class="small muted" style="margin-top:4px">${m.status === 'invited' ? 'After they accept and open the console' : 'On their first console visit'}</div>`;
  };
  const sorted = (a) => a.members.slice().sort((x, y) => (y.roleId === 'owner') - (x.roleId === 'owner') || (x.status === 'invited') - (y.status === 'invited') || MTN.nameOf(x.email, x).localeCompare(MTN.nameOf(y.email, y)));

  function head(sub) { return `<div class="page-h"><div><h1>Identity Center</h1><p>${sub}</p></div></div>`; }

  /* ---------- overview ---------- */
  function overview(a) {
    const u = MTN.state().users[sess()], r = MTN.roleOf(a), vlab = { not_started: 'Not started', in_review: 'In review', needs_info: 'Needs more information', passed: 'Verified', declined: 'Not approved' }[a.verification.state];
    const ts = MTN.tenantsOf(sess());
    return `<div class="stack"><section class="card"><div class="card-h"><h3>You</h3></div><div class="card-b"><dl class="kv"><dt>Name</dt><dd>${esc(u.name || 'Not added')}</dd><dt>Email</dt><dd>${esc(u.email)}</dd><dt>Sign-in</dt><dd>${u.method === 'password' ? 'Email and password' : esc(u.method)}. The cloud console uses the same sign-in.</dd><dt>Your role here</dt><dd>${esc(r ? r.name : '')}${MTN.hasConsole(r) ? ` <span class="muted">with cloud console access (${esc(r.morpheus.name)})</span>` : ' <span class="muted">portal only, no cloud console</span>'}</dd></dl>
      <div style="margin-top:18px"><button class="btn" data-act="signout">${ic('out', 'ic-s')}Sign out</button><span class="small muted" style="margin-left:10px">Signing out also ends your cloud console session.</span></div></div></section>
      <section class="card"><div class="card-h"><h3>${esc(MTN.tname(a))}</h3></div><div class="card-b"><dl class="kv"><dt>Account type</dt><dd>${a.type ? (a.cls ? MTN.CLASS_LABEL[a.cls] : a.type === 'business' ? 'Business' : 'Individual') : 'Not chosen yet'}</dd>${a.type === 'business' && a.business.company ? `<dt>Company</dt><dd>${esc(a.business.company)} (${esc(a.business.rc)})</dd>` : ''}${a.type === 'individual' && a.phone.number ? `<dt>Phone</dt><dd>${esc(a.phone.number)}</dd>` : ''}<dt>Verification</dt><dd>${vlab}</dd><dt>Account ID</dt><dd>${esc(a.id)}</dd>${a.tenant ? `<dt>Cloud console tenant</dt><dd>${esc(a.tenant.id)}</dd>` : ''}<dt>Users</dt><dd>${a.members.filter((m) => m.status === 'active').length} active${a.members.some((m) => m.status === 'invited') ? `, ${a.members.filter((m) => m.status === 'invited').length} invited` : ''}</dd></dl></div></section>
      <section class="card"><div class="card-h"><div><h3>Your tenants</h3><p class="small muted" style="margin-top:2px">One sign-in, one role in each. Every tenant keeps its own budget, billing, people and cloud console, and tenants never see each other.</p></div><button class="btn btn-sm" data-act="tenant-new">${ic('plus', 'ic-s')}Start another tenant</button></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Tenant</th><th>Your role</th><th>Cloud console</th><th></th></tr></thead><tbody>${ts.map((t) => { const rr = MTN.roleOf(t); return `<tr><td><b>${esc(MTN.tname(t))}</b><div class="small muted">${t.type === 'business' ? 'Business' : t.type === 'individual' ? 'Personal' : 'Not set up yet'}</div></td><td>${esc(rr ? rr.name : '')}</td><td>${MTN.hasConsole(rr) ? 'Yes' : 'Portal only'}</td><td style="text-align:right">${t.id === a.id ? '<span class="pill p-y">You are here</span>' : `<button class="btn btn-sm" data-act="tenant-switch" data-id="${t.id}">Switch</button>`}</td></tr>`; }).join('')}</tbody></table></div></section></div>`;
  }

  /* ---------- users ---------- */
  function users(a) {
    if (a.type !== 'business') {
      return `<section class="card"><div class="empty">${ic('user')}<b>${a.type === 'individual' ? 'This tenant has one user: you' : 'Choose your account type first'}</b>${a.type === 'individual' ? 'An individual tenant has no team. To add colleagues, start a business tenant. It is separate, with its own budget and billing, and it never shares anything with this one.' : 'You can add people once you have chosen a type on Home.'}${a.type === 'individual' ? '<div style="margin-top:14px"><button class="btn btn-primary" data-act="tenant-new">Start a business tenant</button></div>' : ''}</div></section>`;
    }
    const m1 = manage(a), me1 = sess();
    const rows = sorted(a).map((m) => {
      const r = MTN.roleById(a, m.roleId), self = m.email === me1, owner = m.roleId === 'owner', invited = m.status === 'invited';
      const roleCell = m1 && !owner && !self && !invited
        ? `<select class="sel" style="width:auto;min-width:150px" data-role-sel data-email="${esc(m.email)}" aria-label="Role for ${esc(MTN.nameOf(m.email, m))}">${a.roles.filter((x) => x.id !== 'owner').map((x) => `<option value="${x.id}" ${x.id === m.roleId ? 'selected' : ''} ${MTN.canGrant(a, x.perms, x.morpheus) ? '' : 'disabled'}>${esc(x.name)}</option>`).join('')}</select>`
        : `<b>${esc(r ? r.name : '')}</b>`;
      const iAmOwner = MTN.isOwner(a), owners = MTN.owners(a).length;
      const actions = self ? (owner && owners > 1 ? `<button class="btn btn-sm btn-ghost" data-act="owner-step-down">Step down as Owner</button>` : '') : !m1 || (owner && !iAmOwner) ? '' : invited
        ? `${MTN.demoOn() ? `<button class="btn btn-sm" data-act="demo-join" data-email="${esc(m.email)}">Open invitation (demo)</button> ` : ''}<button class="btn btn-sm btn-ghost" data-act="member-remove" data-email="${esc(m.email)}">Cancel</button>`
        : `${iAmOwner && !owner && owners < MTN.LIMITS.ownerMax ? `<button class="btn btn-sm" data-act="owner-make" data-email="${esc(m.email)}">Make Owner</button> ` : ''}${owner && owners < 2 ? '' : `<button class="btn btn-sm btn-ghost" data-act="member-remove" data-email="${esc(m.email)}">Remove</button>`}`;
      return `<tr><td><b>${esc(MTN.nameOf(m.email, m))}</b>${self ? ' <span class="pill p-y">You</span>' : ''}<div class="small muted">${esc(m.email)}</div></td><td>${roleCell}</td><td>${consoleCell(r)}</td><td>${mUser(a, m, r)}</td><td class="small">${invited ? `<span class="pill p-wa">Invited</span><div class="muted" style="margin-top:4px">${fmtRel(m.at)}</div>` : `<span class="pill p-ok">Active</span><div class="muted" style="margin-top:4px">${m.lastSeen ? 'Signed in ' + fmtRel(m.lastSeen) : 'Not yet'}</div>`}</td><td style="text-align:right;white-space:nowrap">${actions}</td></tr>`;
    }).join('');
    return `<div class="stack"><section class="card"><div class="card-h"><div><h3>Users in ${esc(MTN.tname(a))}</h3><p class="small muted" style="margin-top:2px">Each person signs in once at MTN Cloud. Their role decides what they see in the portal, and whether the cloud console opens for them.</p></div>${m1 ? `<button class="btn btn-primary btn-sm" data-act="invite">${ic('plus', 'ic-s')}Invite a user</button>` : ''}</div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Person</th><th>Role</th><th>Cloud console</th><th>Morpheus user</th><th>Status</th><th></th></tr></thead><tbody>${rows}</tbody></table></div></section>
      <div class="note note-in small">${ic('info')}<span>The Owner cannot be removed, and a tenant always keeps its Owner. Removing someone ends their access here and disables their cloud console user in this tenant. Their sign-in and any other tenants they belong to are not touched.${m1 ? '' : ' Only an Owner or Administrator can change people and roles.'}</span></div></div>`;
  }

  function inviteModal(a) {
    const roles = a.roles.filter((x) => x.id !== 'owner'), dom = a.security.domain || (a.ownerEmail.split('@')[1] || 'example.ng');
    const hint = (id) => { const r = MTN.roleById(a, id); return r ? `${r.desc} ${MTN.hasConsole(r) ? 'Includes the cloud console (Morpheus role: ' + r.morpheus.name + ').' : 'Portal only. The cloud console stays closed.'} They are added here first. Nothing is created in Morpheus until they accept and open the console.` : ''; };
    const close = MTN.modal('Invite a user', `<div class="stack-s"><div class="field"><label class="label" for="iemail">Email address</label><input class="inp" id="iemail" name="email" type="email" autocomplete="off"><div class="err" id="i-err-email"></div></div>
      <div class="field"><label class="label" for="iname">Name <span class="opt">optional</span></label><input class="inp" id="iname" name="name" autocomplete="off"></div>
      <div class="field"><label class="label" for="irole">Role</label><select class="sel" id="irole" name="role">${roles.map((x) => `<option value="${x.id}" ${x.id === 'viewer' ? 'selected' : ''} ${MTN.canGrant(a, x.perms, x.morpheus) ? '' : 'disabled'}>${esc(x.name)}</option>`).join('')}</select><div class="hint" id="irole-hint">${esc(hint('viewer'))}</div><div class="err" id="i-err-role"></div></div>
      <button type="button" class="btn btn-sm btn-ghost" data-act="fill-invite" data-domain="${esc(dom)}">Fill sample details</button></div>`,
    { submitLabel: 'Send invitation', onSubmit: (fd) => { const r = A.invite(MTN.me(), { email: fd.get('email'), name: fd.get('name'), roleId: fd.get('role') }); if (!r.ok) { const e = $('#i-err-' + (r.field || 'email')); if (e) e.textContent = r.error; return false; } MTN.toast('Invitation sent', 'They get an email with a link to sign in', 'mail'); } });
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
  function security(a) {
    const s = a.security, u = MTN.state().users[sess()] || {}, links = u.links || [u.method];
    const linked = `<section class="card"><div class="card-h"><div><h3>Your ways to sign in</h3><p class="small muted" style="margin-top:2px">These belong to you, not the tenant. A provider can only reach your account once you have linked it here, and only with this same, verified email.</p></div></div><div class="card-b row wrap" style="gap:8px">${['password', 'google', 'github', 'microsoft', 'passkey'].map((k) => links.includes(k) ? `<span class="pill p-ok">${esc(k)}</span>` : k === 'password' ? '' : `<button class="btn btn-sm" data-act="link-provider" data-v="${k}">Link ${esc(k)}</button>`).join('')}</div></section>`;
    return `<div class="stack">${linked}<section class="card"><div class="card-h"><h3>How users sign in</h3></div><form id="f-sec" class="card-b stack-s" novalidate>
      <p class="muted small">Everyone signs in once at MTN Cloud. The cloud console trusts that sign-in, so nobody types a second password. These settings apply to everyone in this tenant.</p>
      <label class="chk"><input type="checkbox" name="mfa" ${s.mfa ? 'checked' : ''}><span>Ask for a second step (passkey or text code) when someone signs in <span class="pill p-wa no-dot">Design only</span><br><span class="small muted">Saved, but not enforced in this demo. The identity provider enforces it in a real build.</span></span></label>
      <label class="chk"><input type="checkbox" name="requireCompany" ${s.requireCompany ? 'checked' : ''} ${s.directory || s.requireCompany ? '' : 'disabled'}><span><b>Require company sign-in</b><br><span class="small muted">${s.directory ? 'Everyone except the Owner must sign in through the company directory. A person invited with a personal email cannot get in while this is on. The Owner is exempt, so a directory problem never locks the company out.' : 'Connect a company directory below first.'}</span></span></label><div class="err" id="e-requireCompany"></div>
      <div class="field" style="max-width:360px"><label class="label" for="sdomain">Only invite users with this email domain <span class="opt">optional</span></label><div class="pre" data-pre="@"><input class="inp" id="sdomain" name="domain" value="${esc(s.domain)}" placeholder="ogunagro.ng"></div><div class="err" id="e-sdomain"></div></div>
      <label class="chk"><input type="checkbox" name="externalWatchers" ${s.externalWatchers ? 'checked' : ''}><span><b>Allow outside email addresses as watchers on support requests</b><br><span class="small muted">Off by default. When off, only people in this tenant can follow a request.</span></span></label>
      <div class="field" style="max-width:260px"><label class="label" for="ssess">Stay signed in for <span class="pill p-wa no-dot">Design only</span></label><select class="sel" id="ssess" name="session">${['1 hour', '8 hours', '24 hours', '7 days'].map((x) => `<option ${s.session === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
      <div class="row wrap"><button class="btn btn-primary">Save</button><span class="small muted">Company sign-in and the email domain rule are enforced. The two settings marked Design only are saved but not enforced in this demo.</span></div></form></section>
      <section class="card"><div class="card-h"><div><h3>Company sign-in</h3><p class="small muted" style="margin-top:2px">Let users sign in with the login their company already has.</p></div>${s.directory ? '<span class="pill p-ok">Connected</span>' : ''}</div><div class="card-b">${s.directory ? `<p style="margin-bottom:12px">Connected to <b>${esc(s.directory)}</b>. People sign in there first and MTN Cloud passes that on, so the cloud console never needs to know about it.</p><button class="btn btn-sm" data-act="dir-off">Disconnect</button>` : `<p class="muted small" style="margin-bottom:12px">Connect Microsoft Entra, Okta or Google Workspace. People still sign in once, and they are added and removed here, not twice.</p><button class="btn btn-sm" data-act="dir-on">Connect a company directory</button>`}</div></section></div>`;
  }

  /* ---------- activity ---------- */
  function activity(a) {
    const list = MTN.state().audit.filter((x) => x.acct === a.id).slice(0, 60);
    return `<section class="card"><div class="card-h"><div><h3>Activity</h3><p class="small muted" style="margin-top:2px">Who did what and when. Invitations, role changes, removals and sign-ins are all kept for audits.</p></div></div>${list.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>When</th><th>Who</th><th>What</th></tr></thead><tbody>${list.map((x) => `<tr><td class="small" style="white-space:nowrap">${fmtDT(x.at)}</td><td>${esc(x.actor)}</td><td>${esc(x.text)}</td></tr>`).join('')}</tbody></table></div>` : `<div class="empty">${ic('list')}<b>Nothing yet</b>Changes to people and roles appear here.</div>`}</section>`;
  }

  /* ---------- page, banner, switcher ---------- */
  function render(a, sub) {
    const tabs = TABS(a), t = tabs.some((x) => x[0] === sub) ? sub : 'overview', pend = a.members.filter((m) => m.status === 'invited').length;
    return head('Your sign-in, the users in this tenant, and what each of them may do.') + `<div class="tabs" role="tablist">${tabs.map(([k, l]) => `<a role="tab" href="#/identity/${k}" aria-selected="${t === k}">${l}${k === 'users' && pend && manage(a) ? `<span class="pill p-wa">${pend}</span>` : ''}</a>`).join('')}</div>` + { overview, users, roles, security, activity }[t](a);
  }
  // Open invitations for the signed-in person, shown above every page.
  function banner() {
    const u = MTN.state().users[sess()];
    const confirm = u && u.emailVerified === false ? `<div class="note note-wa" style="margin-bottom:16px">${ic('mail')}<div style="flex:1"><b>Confirm your email</b>We sent a link to ${esc(u.email)}. Until you confirm it, you cannot join a team or open the cloud console.</div><div class="row"><button class="btn btn-sm" data-act="open-messages">Open my email</button><button class="btn btn-sm btn-ghost" data-act="resend-confirm">Send again</button></div></div>` : '';
    return confirm + MTN.invitesFor(sess()).map((t) => { const m = t.members.find((x) => x.email === sess() && x.status === 'invited'), r = MTN.roleById(t, m.roleId); return `<div class="note note-y" style="margin-bottom:16px">${ic('mail')}<div style="flex:1"><b>${esc(MTN.nameOf(m.by, null) )} invited you to ${esc(MTN.tname(t))}</b>You would join as ${esc(r.name)}${MTN.hasConsole(r) ? ', with the cloud console.' : ', in the portal only.'}</div><div class="row"><button class="btn btn-sm btn-primary" data-act="invite-accept" data-id="${t.id}">Accept</button><button class="btn btn-sm" data-act="invite-decline" data-id="${t.id}">Decline</button></div></div>`; }).join('');
  }
  function switcher(a) {
    const ts = MTN.tenantsOf(sess()), r = MTN.roleOf(a), label = `<span class="tn">${esc(MTN.tname(a))}</span><small>${esc(r ? r.name : '')}</small>`;
    if (ts.length < 2) return `<div class="menu-wrap"><button class="tenant-chip" data-act="tenant-toggle" aria-haspopup="menu" aria-label="Tenant">${label}<i aria-hidden="true">▾</i></button>${menu(a, ts)}</div>`;
    return `<div class="menu-wrap"><button class="tenant-chip" data-act="tenant-toggle" aria-haspopup="menu" aria-label="Switch tenant">${label}<i aria-hidden="true">▾</i></button>${menu(a, ts)}</div>`;
  }
  function menu(a, ts) {
    return `<div class="menu menu-l" id="tenant-menu" role="menu" hidden><div class="m-h">${ts.length > 1 ? 'Switch tenant' : 'Your tenant'}</div>${ts.map((t) => { const r = MTN.roleOf(t); return `<button data-act="tenant-switch" data-id="${t.id}" ${t.id === a.id ? 'aria-current="true"' : ''}>${ic(t.id === a.id ? 'check' : t.type === 'business' ? 'building' : 'user', 'ic-s')}<span style="flex:1;min-width:0"><b style="display:block">${esc(MTN.tname(t))}</b><span class="small muted">${esc(r ? r.name : '')}</span></span></button>`; }).join('')}<hr><button data-act="tenant-new">${ic('plus', 'ic-s')}Start another tenant</button></div>`;
  }
  // A signed-in person who belongs to no tenant yet (declined or was removed).
  function noTenant() {
    return `<div class="page-h"><div><h1>You are not in a tenant yet</h1><p>Join one you were invited to, or start your own.</p></div></div><div class="stack" style="max-width:640px">${banner()}<section class="card card-b"><button class="btn btn-primary" data-act="tenant-new">Start your own tenant</button></section></div>`;
  }

  // Shown after sign-in when a person belongs to several tenants and has not used one lately.
  function chooser() {
    const ts = MTN.tenantsOf(sess()), u = MTN.state().users[sess()];
    return `<div class="page-h"><div><h1>Where do you want to work?</h1><p>You belong to ${ts.length} tenants. Pick one now. We remember it, and you can switch any time from the top bar.</p></div></div><div class="stack" style="max-width:720px">${banner()}${ts.map((t) => { const r = MTN.roleOf(t); return `<button class="card card-b" style="text-align:left;display:flex;gap:14px;align-items:center;width:100%;cursor:pointer" data-act="tenant-pick" data-id="${t.id}"><span class="file-ic">${ic(t.type === 'business' ? 'building' : 'user')}</span><span style="flex:1;min-width:0"><b style="display:block;font-size:16px">${esc(MTN.tname(t))}</b><span class="small muted">${t.type === 'business' ? 'Business' : t.type === 'individual' ? 'Personal' : 'Not set up yet'}, ${esc(r ? r.name : '')}, ${MTN.hasConsole(r) ? 'with the cloud console' : 'portal only'}${u.lastTenant === t.id ? ', used last' : ''}</span></span><span class="btn btn-sm btn-primary">Open</span></button>`; }).join('')}<div><button class="btn btn-sm btn-ghost" data-act="tenant-new">${ic('plus', 'ic-s')}Start another tenant</button></div></div>`;
  }
  // A tenant can require company sign-in. Anyone but the Owner who signed in another way sees this instead of the tenant.
  function locked(a) {
    const how = { google: 'Google', github: 'GitHub', microsoft: 'Microsoft', password: 'an email and password', passkey: 'a passkey' }[MTN.state().method] || 'a personal sign-in';
    return `<div class="page-h"><div><h1>${esc(MTN.tname(a))} requires company sign-in</h1><p>You signed in with ${how}. This tenant only accepts the login your company already gives you${a.security.directory ? ' (' + esc(a.security.directory) + ')' : ''}.</p></div></div><div class="stack" style="max-width:640px"><section class="card card-b stack-s"><div><button class="btn btn-primary" data-act="company-login">${ic('building', 'ic-s')}Sign in with company login</button></div><p class="small muted">If you belong to other tenants, switch to one from the top bar. Only the tenant's Owner can sign in another way.</p></section></div>`;
  }

  /* ---------- actions ---------- */
  function newTenant() {
    const a = MTN.me();
    MTN.modal('Start another tenant', `<div class="stack-s"><p>A new tenant gets its own budget, billing, people and cloud console${a ? `. It never shares anything with ${esc(MTN.tname(a))}` : ''}.</p><p class="muted small">You become its Owner, and you choose whether it is personal or for a business once it opens.</p></div>`,
      { submitLabel: 'Start tenant', onSubmit: () => { A.startTenant(); location.hash = '#/home'; MTN.toast('New tenant started', 'Switch between your tenants from the top bar', 'building'); } });
  }
  function act(name, el, a) {
    switch (name) {
      case 'tenant-toggle': { const m = $('#tenant-menu'); if (m) m.hidden = !m.hidden; return true; }
      case 'tenant-switch': { const m = $('#tenant-menu'); if (m) m.hidden = true; if (el.dataset.id === a.id) return true; A.switchTenant(el.dataset.id); location.hash = '#/home'; MTN.toast('Switched tenant', MTN.tname(MTN.me()), 'building'); return true; }
      case 'tenant-new': { const m = $('#tenant-menu'); if (m) m.hidden = true; newTenant(); return true; }
      case 'tenant-pick': { A.switchTenant(el.dataset.id); location.hash = '#/home'; MTN.toast('Opened ' + MTN.tname(MTN.me()), 'We will remember this next time', 'building'); return true; }
      case 'company-login': MTN.modal('Sign in with company login', `<div class="stack-s"><div class="note note-in small">${ic('info')}<span>Simulated for the demo. A real one opens your company login page, such as ${esc(a.security.directory || 'your directory')}.</span></div><div class="field"><label class="label" for="clmail">Work email</label><input class="inp" id="clmail" name="email" value="${esc(sess())}" readonly><div class="err" id="cl-err"></div></div></div>`, { submitLabel: 'Continue', onSubmit: () => { const r = A.verifyCompany(MTN.me()); if (!r.ok) { $('#cl-err').textContent = r.error; return false; } MTN.toast('Signed in with company login', '', 'check'); } }); return true;
      case 'invite': inviteModal(a); return true;
      case 'owner-make': MTN.modal('Make ' + MTN.nameOf(el.dataset.email) + ' an Owner', `<p>An Owner has every right, including security settings, and can make or remove other Owners. A tenant can have up to ${MTN.LIMITS.ownerMax}.</p><div class="err" id="om-e"></div>`, { submitLabel: 'Make Owner', onSubmit: () => { const r = A.makeOwner(a, el.dataset.email); if (!r.ok) { $('#om-e').textContent = r.error; return false; } MTN.toast('New Owner added'); MTN.render(); } }); return true;
      case 'owner-step-down': MTN.modal('Step down as Owner', '<p>You become an Administrator. The other Owner keeps the tenant.</p><div class="err" id="os-e"></div>', { submitLabel: 'Step down', onSubmit: () => { const r = A.stepDown(a); if (!r.ok) { $('#os-e').textContent = r.error; return false; } MTN.toast('You are now an Administrator'); MTN.render(); } }); return true;
      case 'link-provider': { const r = A.linkProvider(el.dataset.v); MTN.toast(r.ok ? 'Linked' : 'Not linked', r.ok ? 'You can now sign in with ' + el.dataset.v : r.error, r.ok ? 'check' : 'info'); MTN.render(); return true; }
      case 'resend-confirm': { A.sendConfirm(sess()); MTN.save(); MTN.toast('We sent the link again', 'Check your email', 'mail'); return true; }
      case 'fill-invite': { const n = ['Kemi Balogun', 'Ngozi Akin', 'Bayo Lawal'][Math.floor(Math.random() * 3)]; $('#iemail').value = n.toLowerCase().replace(' ', '.') + '@' + el.dataset.domain; $('#iname').value = n; return true; }
      case 'invite-accept': { const r = A.acceptInvite(el.dataset.id); MTN.toast(r.ok ? 'You joined the tenant' : 'Not joined', r.ok ? MTN.tname(MTN.me()) : r.error, r.ok ? 'check' : 'info'); if (r.ok) location.hash = '#/home'; return true; }
      case 'invite-decline': A.declineInvite(el.dataset.id); MTN.toast('Invitation declined'); return true;
      case 'demo-join': { const r = A.demoJoin(a.id, el.dataset.email); if (r.ok) { location.hash = '#/home'; MTN.toast('Signed in as the invited person', 'Use the Demo menu to go back', 'users'); } else MTN.toast('Not joined', r.error, 'info'); return true; }
      case 'member-remove': { const m = a.members.find((x) => x.email === el.dataset.email); if (!m) return true; const inv = m.status === 'invited';
        MTN.modal(inv ? 'Cancel this invitation?' : 'Remove this user?', `<p>${inv ? `${esc(MTN.nameOf(m.email, m))} will not be able to join with the invitation we sent.` : `${esc(MTN.nameOf(m.email, m))} loses access to ${esc(MTN.tname(a))} straight away, and their cloud console user in this tenant is disabled. Their sign-in and other tenants are not affected.`}</p>`,
          { submitLabel: inv ? 'Cancel invitation' : 'Remove', danger: true, onSubmit: () => { const r = A.removeMember(MTN.me(), el.dataset.email); if (!r.ok) { MTN.toast('Not removed', r.error, 'info'); return; } MTN.toast(inv ? 'Invitation cancelled' : 'Person removed', r.console ? 'Their Morpheus user is disabled' : '', 'trash'); } }); return true; }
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
    const fd = new FormData(e.target), r = A.saveSecurity(MTN.me(), { mfa: !!fd.get('mfa'), requireCompany: !!fd.get('requireCompany'), externalWatchers: !!fd.get('externalWatchers'), domain: fd.get('domain'), session: fd.get('session') });
    if (!r.ok) { $$('#f-sec .err').forEach((x) => { x.textContent = ''; }); const el = $(r.field === 'requireCompany' ? '#e-requireCompany' : '#e-sdomain'); if (el) el.textContent = r.error; return; } MTN.toast('Security settings saved', '', 'shield');
  });
  document.addEventListener('click', (e) => { const m = $('#tenant-menu'); if (m && !m.hidden && !e.target.closest('.menu-wrap')) m.hidden = true; });

  window.Acc = { render, act, banner, switcher, noTenant, chooser, locked, tabs: TABS };
})();
