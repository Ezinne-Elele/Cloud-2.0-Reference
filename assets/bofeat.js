/* Back-office domain actions added after the research pass: case and account notes, account managers, suspension,
   four-eyes approval for risky signups, claiming cases, credit notes and reminders, and platform deliveries with a
   dead-letter queue. Everything works on the shared demo state, and every action is checked against the staff member's rights. */
(function () {
  'use strict';
  const M = window.MTN, { naira, uid } = M;
  const me = () => window.Staff.me();
  const who = () => (me() ? me().name : 'Staff');
  const can = (p) => window.Staff.can(p);
  const no = (p, what) => (can(p) ? null : { ok: false, error: `Your role cannot ${what}.` });
  const D = 86400000;

  /* ---------- notes, owner, suspension (Customers) ---------- */
  // Notes are internal. A case note needs the reviewer right; a tenant note needs a Customers role that changes things.
  function addNote(a, text, kind) {
    const bad = kind === 'case' ? no('verify.review', 'add a case note') : no('tenants.budget', 'add a note'); if (bad) return bad;
    text = String(text || '').trim(); if (!text) return { ok: false, error: 'Write a note first.' };
    (a.notes = a.notes || []).unshift({ id: uid('n'), at: Date.now(), by: who(), kind: kind || 'note', text }); M.audit(who(), `Added a ${kind === 'case' ? 'case note' : 'note'}`, a); M.commit(); return { ok: true };
  }
  function setManager(a, name) {
    const bad = no('tenants.budget', 'change the account manager'); if (bad) return bad;
    name = String(name || '').trim(); if (name && !managers().includes(name)) return { ok: false, error: 'Choose someone from the list.' };
    const before = a.manager || ''; a.manager = name; M.audit(who(), a.manager ? `Account manager set to ${a.manager}` : 'Account manager cleared', a, Date.now(), { action: 'tenant.manager', before, after: a.manager }); M.commit(); return { ok: true };
  }
  function suspend(a, reason) {
    const bad = no('tenants.suspend', 'suspend an account'); if (bad) return bad;
    reason = String(reason || '').trim(); if (reason.length < 5) return { ok: false, error: 'Give a reason the customer can be told.' };
    if (a.suspension) return { ok: false, error: 'Already suspended.' };
    a.suspension = { at: Date.now(), by: who(), reason };
    M.send(a, { cat: 'billing', subject: 'Your MTN Cloud account is suspended', body: `Hi ${M.first(a.name)}, new deployments are blocked on your account. Reason: ${reason}. Contact MTN Cloud support to get it restored.` });
    M.ev('account.suspended', a, { by: who(), reason }); M.audit(who(), `Suspended the account: ${reason}`, a); M.commit(); return { ok: true };
  }
  function reactivate(a) {
    const bad = no('tenants.suspend', 'reactivate an account'); if (bad) return bad; if (!a.suspension) return { ok: false, error: 'Not suspended.' };
    a.suspension = null; M.send(a, { cat: 'billing', subject: 'Your MTN Cloud account is restored', body: `Hi ${M.first(a.name)}, your account is active again and you can deploy.` });
    M.ev('account.reactivated', a, { by: who() }); M.audit(who(), 'Reactivated the account', a); M.commit(); return { ok: true };
  }

  /* ---------- verification: claim, four-eyes, re-verify ---------- */
  const FOUR_EYES_BUDGET = M.LIMITS.fourEyesBudget; // placeholder in core.js LIMITS: the business decides the real limit
  const needsSecond = M.needsSecond;
  // Account managers come from the directory: active staff who can work in Customers. No hard-coded names.
  const managers = () => window.Staff.holders('customers', ['budget', 'account', 'lead']).map((u) => u.name);
  function claim(a) {
    const bad = no('verify.review', 'take a case'); if (bad) return bad;
    a.verification.assignee = who(); a.verification.claimedAt = Date.now(); M.audit(who(), 'Took the case', a); M.commit(); return { ok: true };
  }
  // Only the person who took the case, or the risk lead, can release it.
  function release(a) { const bad = no('verify.review', 'release a case'); if (bad) return bad; if (a.verification.assignee && a.verification.assignee !== who() && !can('access.verification')) return { ok: false, error: 'Only the person who took the case, or the risk lead, can release it.' }; a.verification.assignee = ''; M.audit(who(), 'Released the case', a); M.commit(); return { ok: true }; }
  // The first reviewer recommends. A different reviewer gives the final approval. The second reviewer cannot change what was recommended.
  function recommend(a, budget) {
    const bad = no('verify.review', 'recommend approval'); if (bad) return bad; budget = +M.digits(budget); if (!(budget > 0)) return { ok: false, error: 'Enter a starting spend limit.' };
    a.verification.proposal = { by: who(), email: me().email, budget, at: Date.now() }; M.audit(who(), `Recommended approval with a starting spend limit of ${naira(budget)}, waiting for a second reviewer`, a); M.commit(); return { ok: true };
  }
  function withdrawProposal(a) { const p = a.verification.proposal; if (!p) return { ok: false }; if (p.email !== me().email && !can('access.verification')) return { ok: false, error: 'Only the person who recommended it, or the risk lead, can withdraw it.' }; a.verification.proposal = null; M.audit(who(), 'Withdrew the recommendation', a); M.commit(); return { ok: true }; }

  /* ---------- billing: credit notes and reminders ---------- */
  const CREDIT_LIMIT = M.LIMITS.creditLimit; // placeholder in core.js LIMITS
  // Credits on one invoice can never add up to more than the invoice was. Above CREDIT_LIMIT a second, different
  // finance approver must agree before the credit is issued.
  const creditRoom = (inv) => Math.max(0, (inv.status === 'paid' ? inv.total : inv.total + (inv.credits || 0)) - (inv.credits || 0));
  function issueCredit(a, invId, amount, reason) {
    const bad = no('finance.decide', 'issue a credit note'); if (bad) return bad;
    const inv = a.billing.invoices.find((x) => x.id === invId); if (!inv) return { ok: false, error: 'Invoice not found.' };
    amount = Math.round(+M.digits(amount)); reason = String(reason || '').trim();
    if (!(amount > 0)) return { ok: false, error: 'Enter an amount above zero.' };
    const pendingAmt = (a.billing.creditRequests || []).filter((c) => c.invoice === inv.id && c.status === 'pending').reduce((n, c) => n + c.amount, 0);
    if (amount + pendingAmt > creditRoom(inv)) return { ok: false, error: `Credits on ${inv.id} cannot add up to more than the invoice. At most ${naira(Math.max(0, creditRoom(inv) - pendingAmt))} is left.` };
    if (reason.length < 5) return { ok: false, error: 'Give a reason.' };
    if (amount > CREDIT_LIMIT) {
      (a.billing.creditRequests = a.billing.creditRequests || []).unshift({ id: uid('cr'), invoice: inv.id, amount, reason, by: who(), byEmail: me().email, at: Date.now(), status: 'pending' });
      M.audit(who(), `Asked for a credit of ${naira(amount)} against ${inv.id}. A second finance approver must agree`, a, Date.now(), { action: 'credit.requested', target: inv.id, after: amount, reason }); M.commit(); return { ok: true, second: true };
    }
    return applyCredit(a, inv, amount, reason, who());
  }
  function approveCredit(a, id, ok) {
    const bad = no('finance.decide', 'approve a credit'); if (bad) return bad;
    const c = (a.billing.creditRequests || []).find((x) => x.id === id && x.status === 'pending'); if (!c) return { ok: false, error: 'Nothing is waiting.' };
    if (c.byEmail === me().email) return { ok: false, error: 'You asked for this credit, so a different finance approver must decide.' };
    c.status = ok ? 'approved' : 'declined'; c.decidedBy = who(); c.decidedAt = Date.now();
    if (!ok) { M.audit(who(), `Declined the credit of ${naira(c.amount)} against ${c.invoice}`, a, Date.now(), { action: 'credit.declined', target: c.invoice }); M.commit(); return { ok: true }; }
    const inv = a.billing.invoices.find((x) => x.id === c.invoice); if (!inv || c.amount > creditRoom(inv)) { c.status = 'declined'; M.commit(); return { ok: false, error: 'The invoice no longer has room for this credit.' }; }
    return applyCredit(a, inv, c.amount, c.reason, `${c.by} and ${who()}`);
  }
  function applyCredit(a, inv, amount, reason, by) {
    const b = a.billing, id = 'CN-' + Math.floor(10000 + Math.random() * 89999);
    if (inv.status === 'paid') { b.wallet.balance += amount; b.walletTx.unshift({ id: 'WTX-' + Math.floor(1000 + Math.random() * 8999), at: Date.now(), kind: 'credit', channel: 'Credit note ' + id, amount, balanceAfter: b.wallet.balance, invoice: inv.id }); }
    else { inv.total = Math.max(0, inv.total - amount); }
    inv.credits = (inv.credits || 0) + amount; (b.creditNotes = b.creditNotes || []).unshift({ id, at: Date.now(), invoice: inv.id, amount, reason, by, to: inv.status === 'paid' ? 'wallet' : 'invoice' });
    M.send(a, { cat: 'billing', subject: `Credit note ${id}`, body: `Hi ${M.first(a.name)}, we issued a credit of ${naira(amount)} against ${inv.id}. ${inv.status === 'paid' ? 'It has been added to your wallet.' : 'Your invoice total is now ' + naira(inv.total) + '.'} Reason: ${reason}.` });
    M.ev('credit_note.issued', a, { id, invoice: inv.id, amount }); M.audit(who(), `Issued credit note ${id} for ${naira(amount)} against ${inv.id}: ${reason}`, a, Date.now(), { action: 'credit.issued', target: inv.id, after: amount, reason }); M.commit(); return { ok: true, id };
  }
  function remind(a, invId) {
    const bad = no('finance.decide', 'send a reminder'); if (bad) return bad; const inv = a.billing.invoices.find((x) => x.id === invId); if (!inv || inv.status === 'paid') return { ok: false, error: 'Nothing to remind about.' };
    inv.reminders = (inv.reminders || 0) + 1; inv.lastReminder = Date.now();
    M.send(a, { cat: 'billing', subject: `Reminder: invoice ${inv.id} is due`, body: `Hi ${M.first(a.name)}, invoice ${inv.id} for ${naira(inv.total)} ${inv.due < Date.now() ? 'was due on ' + M.fmtDate(inv.due) : 'is due on ' + M.fmtDate(inv.due)}. Please pay by bank transfer to your account number.` });
    M.audit(who(), `Sent reminder ${inv.reminders} for ${inv.id}`, a); M.commit(); return { ok: true };
  }
  const isOverdue = (inv) => inv.status === 'due' && inv.due < Date.now();

  /* ---------- platform: deliveries, dead-letter queue, integration health ---------- */
  const SUBS = ['Billing system', 'CRM', 'ServiceNow', 'Analytics'];
  const INTEG = [['MTN Identity', 'People, memberships, sign-in with SAML and OIDC', 'key', 60], ['Staff directory', 'Microsoft Entra ID, staff sign-in and groups', 'users', 90], ['Morpheus API', 'Tenants, roles, users, spend limits, identity sources', 'server', 120], ['CAC registry', 'Company lookup by RC number', 'building', 420], ['SMS and email gateways', 'SMPP and SMTP codes and notices', 'mail', 180], ['Payment gateway', 'Card tokens, ₦100 check, virtual account numbers', 'card', 240], ['Billing system', 'Invoices, wallet, payments', 'receipt', 80], ['CRM', 'Customer records and account managers', 'users', 150], ['ServiceNow', 'Incidents, CMDB items, two-way sync', 'send', 200], ['Analytics', 'Counts for the Insights app', 'gauge', 70], ['Sanctions screening', 'Sanctions and PEP lists', 'eye', 310]];
  function plat() {
    const s = M.state();
    if (!s.plat) {
      s.plat = { integ: {}, dlq: [] };
      INTEG.forEach(([n, , , ms]) => { s.plat.integ[n] = { state: 'ok', latency: ms, checkedAt: Date.now() - 4 * 60000, paused: false }; });
      const e = s.events[Math.min(s.events.length - 1, 12)];
      if (e) s.plat.dlq.push({ id: uid('dl'), eventId: e.id, event: e.name, sub: 'CRM', at: e.at, attempts: 5, error: 'CRM returned 503 for every attempt over 6 hours', status: 'failed' });
    }
    return s.plat;
  }
  const down = (n) => { const i = plat().integ[n]; return !i || i.state === 'down' || i.paused; };
  // Called when events are published while a subscriber is down: those deliveries wait in the dead-letter queue.
  function simulateOutage(name) {
    const bad = no('platform.manage', 'change an integration'); if (bad) return bad; const p = plat(), i = p.integ[name]; if (!i) return { ok: false, error: 'Unknown integration.' };
    i.state = 'down'; i.checkedAt = Date.now();
    // From now on, every event published while it is down waits in Failed deliveries (core.js deliver()).
    M.audit(who(), `Marked ${name} as down (simulated outage)`); M.commit(); return { ok: true };
  }
  function restore(name) {
    const bad = no('platform.manage', 'change an integration'); if (bad) return bad; const i = plat().integ[name]; if (!i) return { ok: false };
    i.state = 'ok'; i.paused = false; i.checkedAt = Date.now(); M.audit(who(), `${name} is healthy again`); M.commit(); return { ok: true };
  }
  function setPaused(name, v) { const bad = no('platform.manage', 'pause an integration'); if (bad) return bad; plat().integ[name].paused = !!v; M.audit(who(), `${v ? 'Paused' : 'Resumed'} deliveries to ${name}`); M.commit(); return { ok: true }; }
  function testConn(name) {
    const bad = no('platform.manage', 'test an integration'); if (bad) return bad; const i = plat().integ[name]; i.checkedAt = Date.now();
    if (i.state === 'down') return M.commit(), { ok: false, error: `${name} did not answer.` };
    i.latency = Math.max(30, Math.round(i.latency * (0.85 + Math.random() * 0.3))); M.commit(); return { ok: true, ms: i.latency };
  }
  function replay(id) {
    const bad = no('platform.manage', 'replay a delivery'); if (bad) return bad; const d = plat().dlq.find((x) => x.id === id); if (!d || d.status !== 'failed') return { ok: false, error: 'Already delivered.' };
    d.attempts++; if (down(d.sub)) { M.commit(); return { ok: false, error: `${d.sub} is still unavailable, so it stays in the queue.` }; }
    // Each delivery carries an idempotency key (event id and subscriber), so a subscriber that already has it ignores a replay.
    d.key = d.eventId + '|' + d.sub; d.status = 'replayed'; d.replayedAt = Date.now(); d.replayedBy = who(); M.audit(who(), `Replayed ${d.event} to ${d.sub} (key ${d.key})`, null, Date.now(), { action: 'delivery.replayed', target: d.key }); M.commit(); return { ok: true };
  }
  function replayAll() { let n = 0, left = 0; plat().dlq.filter((d) => d.status === 'failed').forEach((d) => { if (replay(d.id).ok) n++; else left++; }); return { n, left }; }
  function discard(id) { const bad = no('platform.manage', 'discard a delivery'); if (bad) return bad; const d = plat().dlq.find((x) => x.id === id); if (!d) return { ok: false }; d.status = 'discarded'; M.audit(who(), `Discarded ${d.event} for ${d.sub}`); M.commit(); return { ok: true }; }
  const deliveryOf = (e, sub) => { const d = plat().dlq.find((x) => x.eventId === e.id && x.sub === sub); return d ? d.status : 'delivered'; };

  /* ---------- csv ---------- */
  // Every export is logged with what was exported and why.
  function exportCsv(perm, name, rows, why) {
    const bad = no(perm, 'export this'); if (bad) return bad; if (String(why || '').trim().length < 5) return { ok: false, error: 'Say why you need the export.' };
    M.audit(who(), `Exported ${name} (${rows.length - 1} rows): ${why}`, null, Date.now(), { action: 'export', target: name, reason: why }); M.save(); csv(name, rows); return { ok: true };
  }
  function csv(name, rows) {
    const q = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const blob = new Blob([rows.map((r) => r.map(q).join(',')).join('\n')], { type: 'text/csv' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  window.BOX = { exportCsv, approveCredit, creditRoom, managers, addNote, setManager, suspend, reactivate, FOUR_EYES_BUDGET, needsSecond, claim, release, recommend, withdrawProposal, CREDIT_LIMIT, issueCredit, remind, isOverdue, SUBS, INTEG, plat, simulateOutage, restore, setPaused, testConn, replay, replayAll, discard, deliveryOf, csv, D };
})();
