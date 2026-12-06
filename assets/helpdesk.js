/* The customer side of support, inside Console 2: overview, raise a request, your requests, one request,
   engineer access approvals, and the virtual agent. Rules live in support.js. */
(function () {
  'use strict';
  const { $, $$, esc, ic, A, fmtDT, fmtRel } = MTN;
  const Sp = window.Sup;
  const ui = { filter: 'open', prefill: null, files: [] };
  const sess = () => MTN.state().session;
  const canManage = (a) => MTN.can('support.manage', a);
  const canApprove = (a) => MTN.can('support.access', a);
  const head = (t, p, right = '') => `<div class="page-h"><div><h1>${t}</h1>${p ? `<p>${p}</p>` : ''}</div>${right}</div>`;
  const priPill = (p) => `<span class="pill ${Sp.PRI[p].cls || ''}">${p}</span>`;
  const stPill = (t) => { const [k, l] = Sp.custStatus(t); return `<span class="pill ${{ received: 'p-in', progress: 'p-y', waiting: 'p-wa', solution: 'p-ok', closed: '' }[k]}">${l}</span>`; };
  const pendingFor = (a) => (canApprove(a) ? Sp.mine(a).filter((t) => t.access.some((x) => x.state === 'pending')) : []);
  const waitingOn = (a) => Sp.mine(a).filter((t) => t.status === 'waiting' && (t.requester === sess() || MTN.can('support.manage', a)));
  const respWords = (m) => (m < 60 ? m + ' minutes' : m < 1440 ? m / 60 + (m === 60 ? ' hour' : ' hours') : Math.round(m / 144) / 10 + ' days');

  /* ---------- shared ---------- */
  function navExtra(a) { const n = waitingOn(a).length + pendingFor(a).length; return n ? `<span class="pill p-wa" style="margin-left:auto">${n}</span>` : ''; }
  function show(a) { return MTN.can('support.view', a) || MTN.can('support.manage', a) || Sp.mine(a).length > 0; }
  function sla(t) {
    const r = Sp.slaInfo(t, 'resp'), x = Sp.slaInfo(t, 'res'), cal = t.pol.cal !== 'always';
    const first1 = t.respondedAt ? `Replied in ${Sp.dur(t.respondedAt - t.createdAt)}` : r.state === 'breach' ? 'We are late with a first reply and have raised it' : `First reply due by ${fmtDT(r.dueAt)}`;
    const fix = t.status === 'closed' || t.resolvedAt ? 'Solution offered' : x.state === 'paused' ? 'Paused while we wait for you' : x.state === 'breach' ? 'Later than we aimed. A senior engineer is on it' : `Aiming to solve by ${fmtDT(x.dueAt)}`;
    return `<div class="stack-s small"><div><b>First reply</b><div class="muted">${first1}</div></div><div><b>Solution</b><div class="muted">${fix}</div></div><div class="faint">Target for ${t.priority}: ${respWords(t.pol.resp)} to reply, ${respWords(t.pol.res)} to solve${cal ? ', counted in business hours (Monday to Friday, Lagos time)' : ', around the clock'}.</div></div>`;
  }

  /* ---------- overview ---------- */
  function overview(a) {
    const mine = Sp.mine(a), opn = mine.filter(Sp.open), wait = waitingOn(a), sol = mine.filter((t) => t.status === 'resolved'), pend = pendingFor(a);
    const row = (t) => `<tr class="click" data-act="sr-open" data-id="${t.id}" tabindex="0"><td><b>${esc(t.subject)}</b><div class="small muted">${t.id}</div></td><td>${priPill(t.priority)}</td><td>${stPill(t)}</td><td class="small muted">${fmtRel(t.updatedAt)}</td></tr>`;
    return head('Support', 'Raise a request, follow it, and answer when we need you. We keep you posted at every step.', canManage(a) ? `<button class="btn btn-primary" data-act="sr-new">${ic('plus', 'ic-s')}Raise a request</button>` : '') +
      tabs('home') + `<div class="stack"><div class="hero2"><div class="stack">${pend.map((t) => `<div class="note note-y">${ic('lock')}<div style="flex:1"><b>MTN Cloud support asks to look inside your tenant</b>On ${esc(t.id)}: ${esc(t.access.find((x) => x.state === 'pending').scope)}. Nothing is granted unless you approve.</div><button class="btn btn-sm btn-primary" data-act="sr-open" data-id="${t.id}">Review</button></div>`).join('')}
      ${wait.length ? `<div class="note note-wa">${ic('clock')}<div style="flex:1"><b>${wait.length} ${wait.length === 1 ? 'request needs' : 'requests need'} your reply</b>The clock is paused until you answer.</div><button class="btn btn-sm" data-act="sr-open" data-id="${wait[0].id}">Reply</button></div>` : ''}
      ${sol.length ? `<div class="note note-ok">${ic('check')}<div style="flex:1"><b>${sol.length} ${sol.length === 1 ? 'request has' : 'requests have'} a solution</b>Confirm it worked, or reopen it within 14 days.</div><button class="btn btn-sm" data-act="sr-open" data-id="${sol[0].id}">Review</button></div>` : ''}
      <div class="grid2"><section class="card card-b"><div class="stat-l">Open</div><div class="big">${opn.length}</div><div class="small muted">raised in ${esc(MTN.tname(a))}</div></section>
        <section class="card card-b"><div class="stat-l">Ask the virtual agent</div><div class="small muted" style="margin:6px 0 12px">Instant answers from the docs, or a person.</div><button class="btn btn-sm" data-act="chat-open">${ic('chat', 'ic-s')}Open chat</button></section></div></div>
      <div class="idcard"><div class="hd"><span>How fast we reply</span><span class="brand-mark">MTN</span></div><div class="rows">${Sp.allowedPriorities(a).map((p) => { const q = Sp.policyFor(a, p); return `<div><span><span class="p">${p}</span>${q.cal === 'always' ? '' : ' business hours'}</span><b>${respWords(q.resp)}</b></div>`; }).join('')}</div></div></div>
      <section class="card"><div class="card-h"><h3>Open requests</h3><a class="btn btn-sm btn-ghost" href="#/support/list">All requests</a></div>${opn.length ? `<div class="tbl-wrap"><table class="tbl"><tbody>${opn.slice(0, 6).map(row).join('')}</tbody></table></div>` : `<div class="empty">${ic('check')}<b>Nothing open</b>Raise a request when you need us.</div>`}</section>
      <section class="card card-b stack-s"><h3>Start from a topic</h3><div class="row wrap"><button class="btn btn-sm" data-act="help-ctx" data-kind="business" data-cat="Billing and invoicing" data-subject="A question about billing">Billing</button><button class="btn btn-sm" data-act="help-ctx" data-kind="business" data-cat="Account and access" data-subject="Help with users and roles">Users and roles</button><button class="btn btn-sm" data-act="help-ctx" data-kind="onboarding" data-cat="Onboarding portal access" data-subject="Help with onboarding">Onboarding</button><button class="btn btn-sm" data-act="help-ctx" data-kind="technical" data-cat="Compute and VMs" data-subject="A problem in the cloud console">Cloud console</button></div></section>
      <section class="card card-b stack-s"><h3>How we tell you</h3><p class="small muted">Email is on for the person who raised a request. Text messages are for P1 and P2.</p><div class="row wrap"><label class="chk"><input type="checkbox" data-sup-pref="email" ${Sp.prefs(sess()).email ? 'checked' : ''}>Email me about my requests</label><label class="chk"><input type="checkbox" data-sup-pref="sms" ${Sp.prefs(sess()).sms ? 'checked' : ''}>Text me for P1 and P2</label></div></section></div>`;
  }

  /* ---------- raise a request ---------- */
  function newForm(a) {
    if (!canManage(a)) return head('Raise a request', '') + `<section class="card"><div class="empty">${ic('lock')}<b>Your role cannot raise requests</b>Ask an Owner or Administrator.</div></section>`;
    const pre = ui.prefill || {}, kinds = Sp.allowedKinds(a), kind = kinds.includes(pre.kind) ? pre.kind : kinds.includes('technical') ? 'technical' : kinds[0], pris = Sp.allowedPriorities(a);
    return head('Raise a request', 'Tell us what happened. We will tell you who is on it.') +
      `<form id="f-sreq" class="stack" novalidate>
        <section class="card"><div class="card-b stack"><div><h3>What kind of request is it?</h3><p class="small muted">This decides which team picks it up.</p></div>
          <div class="stack-s">${kinds.map((k) => `<label class="optcard"><input type="radio" name="kind" value="${k}" ${k === kind ? 'checked' : ''}><div><b>${Sp.KINDS[k].t}</b><span class="muted small">${Sp.KINDS[k].d}</span></div></label>`).join('')}</div>
          ${kinds.length === 1 ? `<div class="note note-in small">${ic('info')}<span>Your role can raise account, billing and contract requests.</span></div>` : ''}</div></section>
        <section class="card"><div class="card-b stack"><div class="grid2">
          <div class="field"><label class="label" for="sr-cat">Category</label><select class="sel" id="sr-cat" name="category">${Sp.KINDS[kind].cats.map((c) => `<option ${c === pre.category ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
          <div class="field"><span class="label">Tenant</span><div class="inp" style="display:flex;align-items:center;background:var(--sunk)">${esc(MTN.tname(a))}</div></div>
          <div class="field wide"><label class="label" for="sr-subject">Subject</label><input class="inp" id="sr-subject" name="subject" value="${esc(pre.subject || '')}" placeholder="One line that sums it up" autocomplete="off"><div class="err" id="e-subject"></div><div id="sr-sugg" class="stack-s" style="margin-top:8px"></div></div>
          <div class="field wide"><label class="label" for="sr-desc">What happened</label><textarea class="ta" id="sr-desc" name="desc" placeholder="What you saw, when it started, what you have tried, and who is affected">${esc(pre.desc || '')}</textarea><div class="err" id="e-desc"></div></div></div>
          <div class="field"><span class="label">Priority</span><div class="grid2" style="gap:10px">${Object.entries(Sp.PRI).map(([p, P]) => { const ok = pris.includes(p); return `<label class="optcard" style="padding:12px;${ok ? '' : 'opacity:.5'}"><input type="radio" name="priority" value="${p}" ${p === 'P3' ? 'checked' : ''} ${ok ? '' : 'disabled'}><div><b>${P.t}</b><span class="small muted">${P.d}</span><span class="small faint" style="display:block">First reply in ${respWords(Sp.policyFor(a, p).resp)}${Sp.policyFor(a, p).cal === 'always' ? '' : ' of business time'}${ok ? '' : '. Business plans only'}</span></div></label>`; }).join('')}</div>
            <div class="err" id="e-priority"></div><div id="p1-note" class="note note-er" hidden style="margin-top:10px">${ic('alert')}<div style="flex:1"><b>For a critical outage, speak to a person now</b>Open the chat and we pick up at once. The duty engineer is paged when you submit.<div style="margin-top:8px"><button type="button" class="btn btn-sm" data-act="chat-open">${ic('chat', 'ic-s')}Open chat</button></div></div></div>
            <p class="hint">Choose the highest priority only when there is no workaround. We may change it, and we will tell you why.</p></div>
          <div class="grid2"><div class="field"><label class="label" for="sr-files">Files <span class="opt">optional</span></label><input class="inp" id="sr-files" name="files" type="file" multiple style="padding-top:7px"><div class="hint">Logs, screenshots or configs. Never attach passwords or keys.</div></div>
            <div class="field"><label class="label" for="sr-watch">Add watchers <span class="opt">optional</span></label><input class="inp" id="sr-watch" name="watchers" placeholder="${a.security.externalWatchers ? 'Any email addresses, separated by commas' : 'People in this tenant, separated by commas'}"><div class="err" id="e-watchers"></div></div></div></div>
          <div class="card-f"><button type="button" class="btn btn-ghost" data-act="sr-fill">Fill a sample</button><button class="btn btn-primary">Submit request</button></div></section></form>`;
  }

  /* ---------- list ---------- */
  function list(a) {
    const f = ui.filter, me = sess();
    const fn = { open: Sp.open, waiting: (t) => t.status === 'waiting', solved: (t) => t.status === 'resolved', closed: (t) => t.status === 'closed', mine: (t) => t.requester === me, all: () => true }[f];
    const rows = Sp.mine(a).filter(fn);
    return head('Your requests', `Everything raised in ${esc(MTN.tname(a))}.`, canManage(a) ? `<button class="btn btn-primary" data-act="sr-new">${ic('plus', 'ic-s')}Raise a request</button>` : '') + tabs('list') +
      `<section class="card"><div class="card-h"><select class="sel" id="sr-filter" style="width:auto" aria-label="Filter">${[['open', 'Open'], ['waiting', 'Waiting on you'], ['solved', 'Solution offered'], ['closed', 'Closed'], ['mine', 'Raised by me'], ['all', 'All']].map(([k, l]) => `<option value="${k}" ${f === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      ${rows.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Request</th><th>Priority</th><th>Status</th><th>Raised by</th><th>Updated</th></tr></thead><tbody>${rows.map((t) => `<tr class="click" data-act="sr-open" data-id="${t.id}" tabindex="0"><td><b>${esc(t.subject)}</b><div class="small muted">${t.id}</div></td><td>${priPill(t.priority)}</td><td>${stPill(t)}</td><td class="small">${esc(t.requesterName)}</td><td class="small muted">${fmtRel(t.updatedAt)}</td></tr>`).join('')}</tbody></table></div>` : `<div class="empty">${ic('check')}<b>Nothing here</b>Try another filter.</div>`}</section>`;
  }

  /* ---------- one request ---------- */
  function ticket(a, id) {
    const t = Sp.T(id); if (!t || t.acct !== a.id) return head('Request not found', '') + `<section class="card"><div class="empty">${ic('info')}<b>We cannot find this request in ${esc(MTN.tname(a))}</b>If you belong to other tenants, switch tenant from the top bar.</div></section>`;
    const me = sess(), mineT = t.requester === me, mayAct = canManage(a) || mineT, [ck] = Sp.custStatus(t), steps = [['received', 'Received'], ['progress', 'In progress'], ['solution', 'Solution offered'], ['closed', 'Closed']], cur = ck === 'waiting' ? 1 : steps.findIndex((s) => s[0] === ck);
    const within = Sp.now() - (t.closedAt || t.resolvedAt || 0) <= 14 * 86400000;
    const visibleC = t.comments.filter((c) => !c.internal);
    const acts = !mayAct ? '' : t.status === 'resolved' ? `<button class="btn btn-primary btn-sm" data-act="sr-confirm" data-id="${t.id}">${ic('check', 'ic-s')}Confirm and rate</button><button class="btn btn-sm" data-act="sr-reopen" data-id="${t.id}">Reopen</button>`
      : t.status === 'closed' ? (within ? `<button class="btn btn-sm" data-act="sr-reopen" data-id="${t.id}">Reopen</button>` : `<button class="btn btn-sm" data-act="sr-followup" data-id="${t.id}">Start a follow-up request</button>`)
        : `<button class="btn btn-sm" data-act="sr-prio" data-id="${t.id}">Change priority</button><button class="btn btn-sm" data-act="sr-watch" data-id="${t.id}">Add a watcher</button><button class="btn btn-sm btn-ghost" data-act="sr-escalate" data-id="${t.id}">Ask for an escalation</button><button class="btn btn-sm btn-ghost" data-act="sr-close" data-id="${t.id}">Close request</button>`;
    const acc = t.access.length ? `<section class="card"><div class="card-h"><h3>Engineer access to your tenant</h3></div><div class="card-b stack-s">${t.access.map((x) => `<div class="note ${x.state === 'pending' ? 'note-y' : x.state === 'approved' ? 'note-ok' : ''}">${ic(x.state === 'approved' ? 'unlock' : 'lock')}<div style="flex:1"><b>${esc(x.by)} asks for ${x.hours} hours</b><div class="small">What: ${esc(x.scope)}</div><div class="small muted">Why: ${esc(x.reason)}</div>${x.state === 'pending' ? (canApprove(a) ? `<div class="row" style="margin-top:10px"><button class="btn btn-sm btn-primary" data-act="ac-approve" data-id="${t.id}" data-x="${x.id}">Approve</button><button class="btn btn-sm" data-act="ac-deny" data-id="${t.id}" data-x="${x.id}">Deny</button></div>` : '<div class="small muted" style="margin-top:6px">Waiting for an Owner or Administrator to decide.</div>') : x.state === 'approved' ? `<div class="small" style="margin-top:6px">Approved by ${esc(x.decidedBy)}. Ends ${fmtDT(x.until)}.${canApprove(a) ? ` <button class="btn btn-sm" data-act="ac-end" data-id="${t.id}" data-x="${x.id}">End now</button>` : ''}</div>` : `<div class="small muted" style="margin-top:6px">${{ denied: 'Denied by ' + esc(x.decidedBy), expired: 'Expired without access', ended: 'Ended' }[x.state]}.</div>`}</div></div>`).join('')}</div></section>` : '';
    return `<div class="page-h"><div><div class="small muted"><a href="#/support/list">Your requests</a> / ${t.id}</div><h1 style="margin-top:4px">${esc(t.subject)}</h1><div class="row wrap" style="margin-top:8px;gap:8px">${priPill(t.priority)}${stPill(t)}<span class="small muted">${esc(Sp.KINDS[t.kind].t)}, ${esc(t.category)}</span></div></div></div>
      <div class="stack">
      <section class="card card-b"><ol class="stepper" style="display:flex;gap:0">${steps.map((s, i) => `<li class="step ${i < cur ? 'done' : i === cur ? 'now' : ''}" style="flex:1;padding:0"><span class="dot">${i < cur ? ic('check', 'ic-s') : i + 1}</span><div><div class="step-t">${s[1]}</div></div></li>`).join('')}</ol></section>
      ${ck === 'waiting' ? `<div class="note note-wa">${ic('clock')}<div><b>We need your reply</b>The team asked you a question below. The clock is paused until you answer.</div></div>` : ''}
      ${t.status === 'resolved' ? `<div class="note note-ok">${ic('check')}<div><b>${esc(t.resolution.by)} offered a solution</b>${esc(t.resolution.note)}</div></div>` : ''}
      ${t.incident && Sp.incOf(t.incident) ? (() => { const x = Sp.incOf(t.incident), u = x.updates[0]; return `<div class="note note-y">${ic('alert')}<div><b>Part of a larger problem: ${esc(x.title)}</b>${x.status === 'open' ? `Latest update: ${esc(u.text)}${u.next ? ` Next update by ${fmtDT(u.next)}.` : ''}` : 'Service has been restored.'}</div></div>`; })() : ''}
      ${t.mergedInto ? `<div class="note note-in">${ic('info')}<div><b>Merged</b>This is the same problem as ${esc(t.mergedInto)}, so we are working on it there.</div></div>` : ''}
      ${t.priority !== t.priority0 ? `<div class="note note-in small">${ic('info')}<span>Priority changed from ${t.priority0} to ${t.priority}. The reason is in the activity list.</span></div>` : ''}
      ${acts ? `<div class="row wrap">${acts}</div>` : ''}
      <div class="grid2" style="grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);align-items:start">
        <div class="stack">${acc}<section class="card"><div class="card-h"><h3>Conversation</h3></div><div class="card-b stack-s">${visibleC.length ? visibleC.map((c) => `<div style="${c.role === 'customer' ? 'margin-left:40px' : 'margin-right:40px'};padding:10px 12px;border-radius:12px;background:${c.role === 'customer' ? 'var(--yellow-soft)' : 'var(--sunk)'}"><div class="small faint">${esc(c.by)}, ${fmtRel(c.at)}${c.chat ? ', live chat' : ''}</div><div style="white-space:pre-wrap">${esc(c.text)}</div></div>`).join('') : '<p class="muted small">No messages yet.</p>'}
          ${t.status !== 'closed' && mayAct ? `<form id="f-sreply" data-id="${t.id}" class="row" style="margin-top:6px"><label class="sr" for="sr-reply">Reply</label><input class="inp" id="sr-reply" name="text" placeholder="Add a reply" autocomplete="off" required><button class="btn btn-primary" aria-label="Send">${ic('send', 'ic-s')}</button></form>` : ''}</div></section>
          <section class="card"><div class="card-h"><h3>What you told us</h3></div><div class="card-b"><p>${esc(t.desc)}</p>${t.attachments.length ? `<div class="row wrap" style="margin-top:10px">${t.attachments.map((f) => `<span class="pill">${ic('paperclip', 'ic-s')}${esc(f)}</span>`).join('')}</div>` : ''}</div></section></div>
        <div class="stack"><section class="card card-b"><h3 style="margin-bottom:10px">Service level</h3>${sla(t)}</section>
          <section class="card card-b"><h3 style="margin-bottom:10px">Who is on it</h3><dl class="kv"><dt>Team</dt><dd>${t.group ? esc(Sp.GROUPS[t.group].t) : 'Our helpdesk'}</dd><dt>Engineer</dt><dd>${esc(t.assignee || 'Not yet assigned')}</dd><dt>Reference</dt><dd>${t.id}<br><span class="small muted">${t.snow}</span></dd><dt>Raised by</dt><dd>${esc(t.requesterName)}</dd><dt>Plan</dt><dd>${t.plan}</dd>${t.watchers.length ? `<dt>Watchers</dt><dd class="small">${t.watchers.map(esc).join('<br>')}</dd>` : ''}</dl></section>
          <section class="card card-b"><h3 style="margin-bottom:10px">Activity</h3><ul class="feed">${t.history.filter((h) => h.pub).slice(0, 10).map((h) => `<li>${esc(h.text)}<div class="t">${fmtRel(h.at)}, ${esc(h.who)}</div></li>`).join('')}</ul></section></div></div></div>`;
  }

  // A link such as #/support/new?kind=onboarding&subject=... opens the form pre-filled, so other pages and demos can send people here.
  const tabs = (v) => `<div class="tabs" role="tablist">${[['home', 'Overview', '#/support'], ['list', 'Your requests', '#/support/list'], ['notes', 'Notifications', '#/support/notes']].map(([k, l, h]) => `<a role="tab" href="${h}" aria-selected="${v === k}">${l}</a>`).join('')}</div>`;
  function notes(a) {
    const me = sess(), list1 = MTN.state().outbox.filter((m) => m.cta && /#\/support\/t\//.test(m.cta.href) && (m.to === me || MTN.visible(m)));
    return head('Support', 'Everything we sent you about your requests.') + tabs('notes') + `<section class="card">${list1.length ? list1.slice(0, 40).map((m) => `<div class="msgcard card-b" style="border-bottom:1px solid var(--line)"><div class="row small faint">${ic(m.ch === 'sms' ? 'phone' : 'mail', 'ic-s')}<span>${m.ch === 'sms' ? 'Text message' : 'Email'} to ${esc(m.to)}</span><span class="sp"></span><span>${fmtRel(m.at)}</span></div><b>${esc(m.subject)}</b><div class="small muted" style="white-space:pre-wrap">${esc(m.body)}</div>${m.cta ? `<a class="small" href="${esc(m.cta.href)}">${esc(m.cta.label)}</a>` : ''}</div>`).join('') : `<div class="empty">${ic('mail')}<b>Nothing yet</b>Emails and texts about your requests appear here.</div>`}</section>`;
  }
  function render(a, parts) {
    Sp.ensure(); const raw = String(parts[1] || 'home').split('?'), v = raw[0];
    if (raw[1]) { const p = new URLSearchParams(raw[1]); ui.prefill = { kind: p.get('kind') || '', category: p.get('category') || '', subject: p.get('subject') || '', desc: p.get('desc') || '' }; history.replaceState(null, '', '#/support/new'); }
    if (v === 'new') return newForm(a);
    if (v === 'list') return list(a);
    if (v === 'notes') return notes(a);
    if (v === 't') return ticket(a, parts[2]);
    return overview(a);
  }

  /* ---------- virtual agent ---------- */
  function chatMount(a) {
    let root = $('#hd-chat'); if (!root) { root = document.createElement('div'); root.id = 'hd-chat'; document.body.appendChild(root); }
    if (!a || !show(a) && !MTN.can('support.manage', a)) { root.innerHTML = ''; return; }
    const c = Sp.chatOf(sess());
    if (!c.open) { root.innerHTML = `<button class="chat-fab" data-act="chat-open" aria-label="Help, ask the virtual agent">${ic('chat')}<span>Help</span></button>`; return; }
    const t = c.tid && Sp.T(c.tid), agent = t ? t.comments.filter((m) => m.chat && m.role === 'agent').map((m) => ({ from: 'agent', by: m.by, text: m.text, at: m.at })) : [];
    const all = [...c.msgs, ...agent].sort((x, y) => x.at - y.at), last = c.msgs[c.msgs.length - 1], prev = ($('#hd-chat-in') || {}).value || '', had = document.activeElement && document.activeElement.id === 'hd-chat-in';
    root.innerHTML = `<section class="chat" role="dialog" aria-label="Virtual agent"><div class="chat-h"><span class="avatar">${ic(c.mode === 'agent' ? 'user' : 'bot', 'ic-s')}</span><div style="flex:1"><b>${c.mode === 'agent' ? esc((t && t.assignee) || 'Grace Akpan') : 'Virtual agent'}</b><div class="small" style="opacity:.7">${c.mode === 'agent' ? 'Live person, ' + (t ? t.id : '') : 'Answers from the MTN Cloud docs'}</div></div><button class="iconbtn" style="color:#fff" data-act="chat-close" aria-label="Close chat">${ic('x')}</button></div>
      <div class="chat-b" id="hd-chat-b">${all.map((m) => `<div class="cm ${m.from === 'me' ? 'cm-me' : ''}">${m.from === 'agent' ? `<div class="small faint">${esc(m.by)}</div>` : ''}<div class="cm-b">${esc(m.text)}${m.src ? `<div class="cm-src">${ic('file', 'ic-s')}${esc(m.src)}</div>` : ''}</div></div>`).join('')}${last && last.from === 'bot' && last.quick && last.quick.length ? `<div class="cm-q">${last.quick.map((q) => `<button data-act="chat-q" data-v="${esc(q)}">${esc(q)}</button>`).join('')}</div>` : ''}</div>
      <form class="chat-f" id="hd-chat-f"><label class="sr" for="hd-chat-in">Message</label><input id="hd-chat-in" class="inp" placeholder="${c.mode === 'agent' ? 'Message the agent' : 'Ask a question'}" autocomplete="off" value="${esc(prev)}"><button class="btn btn-primary" aria-label="Send">${ic('send', 'ic-s')}</button></form></section>`;
    const b = $('#hd-chat-b'); if (b) b.scrollTop = b.scrollHeight; if (had) $('#hd-chat-in').focus();
  }

  /* ---------- actions ---------- */
  const fieldErr = (f, r) => { $$('.err', f).forEach((e) => { e.textContent = ''; }); const e = $('#e-' + (r.field || 'subject'), f) || $('.err', f); if (e) e.textContent = r.error; };
  function act(name, el, a) {
    const t = el.dataset.id ? Sp.T(el.dataset.id) : null;
    switch (name) {
      case 'sr-new': ui.prefill = null; location.hash = '#/support/new'; return true;
      case 'sr-open': location.hash = '#/support/t/' + el.dataset.id; return true;
      case 'sr-fill': { $('#sr-subject').value = 'Object storage uploads fail with 403 since this morning'; $('#sr-desc').value = 'Our nightly export to the exports bucket fails with AccessDenied. Nothing changed on our side, but the access key was rotated last week.'; const r = $('input[name=priority][value=P2]'); if (r && !r.disabled) r.checked = true; return true; }
      case 'help-ctx': { const m = $('.scrim'); if (m) m.remove(); } ui.prefill = { kind: el.dataset.kind || 'business', category: el.dataset.cat || '', subject: el.dataset.subject || '', desc: el.dataset.desc || '' }; location.hash = '#/support/new'; return true;
      case 'chat-open': { const c = Sp.chatInit(a); c.open = true; MTN.save(); chatMount(a); return true; }
      case 'chat-close': Sp.chatOf(sess()).open = false; MTN.save(); chatMount(a); return true;
      case 'chat-q': Sp.chatSay(a, el.dataset.v); return true;
      case 'sr-prio': MTN.modal('Change priority', `<div class="stack-s"><div class="field"><label class="label" for="cp-p">New priority</label><select class="sel" id="cp-p" name="p">${Sp.allowedPriorities(a).filter((p) => p !== t.priority).map((p) => `<option value="${p}">${Sp.PRI[p].t}</option>`).join('')}</select></div><div class="field"><label class="label" for="cp-r">Why</label><textarea class="ta" id="cp-r" name="r"></textarea></div><label class="chk"><input type="checkbox" name="c">For P1, I have already called or chatted with the duty desk</label><div class="err" id="cp-err"></div></div>`, { submitLabel: 'Change priority', onSubmit: (fd) => { const r = Sp.A.changePriority(Sp.T(t.id), fd.get('p'), fd.get('r'), 'customer', !!fd.get('c')); if (!r.ok) { $('#cp-err').textContent = r.error; return false; } MTN.toast('Priority changed', 'The clocks count from when you raised it', 'check'); } }); return true;
      case 'sr-watch': MTN.modal('Add a watcher', `<div class="field"><label class="label" for="aw">Email address</label><input class="inp" id="aw" name="e" type="email"><div class="hint">${a.security.externalWatchers ? 'Anyone can follow this request.' : 'Only people in this tenant can follow a request.'}</div><div class="err" id="aw-err"></div></div>`, { submitLabel: 'Add', onSubmit: (fd) => { const r = Sp.A.addWatcher(Sp.T(t.id), fd.get('e')); if (!r.ok) { $('#aw-err').textContent = r.error; return false; } MTN.toast('Watcher added'); } }); return true;
      case 'sr-escalate': MTN.modal('Ask for an escalation', `<div class="field"><label class="label" for="es-r">Why do you want it escalated?</label><textarea class="ta" id="es-r" name="r" placeholder="For example: no reply yet, or the fix did not work"></textarea><div class="hint">A manager replies within an hour. If the impact is higher, change the priority instead.</div><div class="err" id="es-err"></div></div>`, { submitLabel: 'Ask for escalation', onSubmit: (fd) => { const r = Sp.A.customerEscalate(Sp.T(t.id), fd.get('r')); if (!r.ok) { $('#es-err').textContent = r.error; return false; } MTN.toast('Escalation requested', 'A manager will reply within an hour', 'up'); } }); return true;
      case 'sr-close': MTN.modal('Close this request?', '<p>We will mark it closed. You can reopen it within 14 days.</p>', { submitLabel: 'Close request', onSubmit: () => { Sp.A.customerClose(Sp.T(t.id)); MTN.toast('Request closed'); } }); return true;
      case 'sr-confirm': MTN.modal('Confirm the solution', `<div class="stack-s"><p class="small muted">Glad it worked. How did we do?</p><div class="row" style="gap:6px">${[1, 2, 3, 4, 5].map((n) => `<label class="optcard" style="padding:8px 14px"><input type="radio" name="n" value="${n}" ${n === 5 ? 'checked' : ''}>${n}</label>`).join('')}</div><div class="field"><label class="label" for="cf-c">A comment <span class="opt">optional</span></label><input class="inp" id="cf-c" name="c"></div></div>`, { submitLabel: 'Confirm and close', onSubmit: (fd) => { Sp.A.confirm(Sp.T(t.id), +fd.get('n'), fd.get('c')); MTN.toast('Thank you', 'The request is closed', 'check'); } }); return true;
      case 'sr-reopen': MTN.modal('Reopen this request', `<div class="field"><label class="label" for="ro-r">What is still wrong?</label><textarea class="ta" id="ro-r" name="r"></textarea><div class="hint">It goes back to the same engineer.</div><div class="err" id="ro-err"></div></div>`, { submitLabel: 'Reopen', onSubmit: (fd) => { const r = Sp.A.reopen(Sp.T(t.id), fd.get('r')); if (!r.ok) { $('#ro-err').textContent = r.error; return false; } MTN.toast('Request reopened', 'Back with the same engineer', 'check'); } }); return true;
      case 'sr-followup': ui.prefill = { kind: t.kind, category: t.category, subject: 'Follow-up to ' + t.id + ': ' + t.subject, desc: 'Follow-up to ' + t.id + '.\n' }; location.hash = '#/support/new'; return true;
      case 'ac-approve': case 'ac-deny': { const r = Sp.A.decideAccess(Sp.T(el.dataset.id), el.dataset.x, name === 'ac-approve'); MTN.toast(r.ok ? (name === 'ac-approve' ? 'Access approved' : 'Access denied') : 'Not changed', r.ok ? (name === 'ac-approve' ? 'It ends on its own' : '') : r.error, r.ok ? 'check' : 'info'); return true; }
      case 'ac-end': Sp.A.endAccess(Sp.T(el.dataset.id), el.dataset.x); MTN.toast('Access ended'); return true;
      default: return false;
    }
  }

  document.addEventListener('submit', (e) => {
    const f = e.target;
    if (f.id === 'hd-chat-f') { e.preventDefault(); const i = $('#hd-chat-in'), v = i.value.trim(); if (!v) return; i.value = ''; const a = MTN.me(); if (a) Sp.chatSay(a, v); setTimeout(() => { const n = $('#hd-chat-in'); if (n) n.focus(); }, 0); return; }
    if (f.id === 'f-sreply') { e.preventDefault(); const t = Sp.T(f.dataset.id), text = new FormData(f).get('text'); if (t && String(text).trim()) { Sp.A.reply(t, MTN.nameOf(sess()), 'customer', String(text).trim()); MTN.commit(); } return; }
    if (f.id === 'f-sreq') {
      e.preventDefault(); const a = MTN.me(), fd = new FormData(f), files = [...(f.elements.files.files || [])].map((x) => x.name);
      const r = Sp.A.create(a, { kind: fd.get('kind'), category: fd.get('category'), subject: fd.get('subject'), desc: fd.get('desc'), priority: fd.get('priority'), attachments: files, watchers: String(fd.get('watchers') || '').split(',') });
      if (!r.ok) { fieldErr(f, r); return; } ui.prefill = null; location.hash = '#/support/t/' + r.t.id; MTN.toast('Request raised', `${r.t.id}. We will tell you who is on it.`, 'check');
    }
  });
  document.addEventListener('change', (e) => {
    const el = e.target;
    if (el.matches('input[name=kind]') && el.closest('#f-sreq')) { const k = el.value; $('#sr-cat').innerHTML = Sp.KINDS[k].cats.map((c) => `<option>${c}</option>`).join(''); }
    else if (el.matches('input[name=priority]') && el.closest('#f-sreq')) { $('#p1-note').hidden = el.value !== 'P1'; }
    else if (el.id === 'sr-filter') { ui.filter = el.value; MTN.render(); }
    else if (el.matches('[data-sup-pref]')) { Sp.prefs(sess())[el.dataset.supPref] = el.checked; MTN.save(); MTN.toast('Saved', '', 'bell'); }
  });
  document.addEventListener('input', (e) => {
    if (e.target.id !== 'sr-subject') return; const box = $('#sr-sugg'); if (!box) return;
    box.innerHTML = Sp.suggest(e.target.value).map((f) => `<div class="note note-in small">${ic('file')}<div><b>${esc(f.q)}</b>${esc(f.a)}<div class="faint">${esc(f.src)}</div></div></div>`).join('');
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('tr[data-act="sr-open"]')) e.target.click(); });

  window.Hd = { render, act, navExtra, show, chatMount, pendingFor, waitingOn };
})();
