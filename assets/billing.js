/* Billing and cost: overview, costs, invoices, payments, wallet, budget and settings.
   Based on what AWS, Azure, Google Cloud and DigitalOcean show in their billing areas:
   month-to-date and forecast, spend by service, invoices with payment status and downloads,
   payment history and receipts, credits, budget alerts, billing contacts and tax details. */
(function () {
  'use strict';
  const { $, esc, ic, naira, fmtDate, fmtDT, fmtRel, CLASS_LABEL, FEATURES, SERVICES, A, first } = MTN;
  const COLORS = ['#0B0F19', '#FFCB05', '#5F6A7D', '#0E7C86', '#B7791F'];
  const MONS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const ui = { month: null, pay: 'all' };
  const TABS = [['overview', 'Overview'], ['costs', 'Costs'], ['invoices', 'Invoices'], ['payments', 'Payments'], ...(FEATURES.wallet ? [['wallet', 'Wallet']] : []), ['budget', 'Budget'], ['limit', 'Spend limit'], ['settings', 'Settings']];

  const compact = (n) => { if (n >= 1e6) { const v = n / 1e6; return '₦' + (v >= 10 || Number.isInteger(v) ? Math.round(v) : v.toFixed(1)) + 'm'; } if (n >= 1e3) return '₦' + Math.round(n / 1e3) + 'k'; return '₦' + Math.round(n); };
  const niceTop = (v) => { const pow = Math.pow(10, Math.floor(Math.log10(v))), f = v / pow; return ([1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((x) => x >= f) || 10) * pow; };
  const mshort = (ym) => MONS[+ym.slice(5) - 1];
  const dayFrac = () => { const d = new Date(), n = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); return d.getDate() / n; };
  const lastDay = () => { const d = new Date(); return fmtDate(new Date(d.getFullYear(), d.getMonth() + 1, 0).getTime()); };
  const head = () => `<div class="page-h"><div><h1>Billing and cost</h1><p>What you spend, what you have been billed, and how you pay. We bill once a month, at the end of the month.</p></div></div>`;
  const empty = (icon, t, s, extra = '') => `<div class="empty">${ic(icon)}<b>${t}</b>${s}${extra}</div>`;
  const stat = (l, v, s = '', extra = '') => `<section class="card card-b"><div class="stat-l">${l}</div><div class="big">${v}</div>${s ? `<div class="small muted" style="margin-top:4px">${s}</div>` : ''}${extra}</section>`;

  /* ---------- data ---------- */
  function monthsData(a) {
    const b = a.billing, cur = MTN.ymOf(Date.now());
    const d = b.months.slice().sort((x, y) => (x.ym < y.ym ? -1 : 1)).map((m) => ({ ym: m.ym, lines: m.lines, total: m.subtotal, kind: 'billed' }));
    if (a.tenant && !d.some((m) => m.ym === cur)) { const lines = MTN.currentLines(a); d.push({ ym: cur, lines, total: lines.reduce((n, l) => n + l.amt, 0), kind: 'estimate' }); }
    return d.slice(-7);
  }
  const overdue = (i) => i.status === 'due' && i.due < Date.now();
  const dueList = (a) => a.billing.invoices.filter((i) => i.status === 'due');
  function invPill(i) { if (i.status === 'paid') return '<span class="pill p-ok">Paid</span>'; return overdue(i) ? '<span class="pill p-er">Overdue</span>' : `<span class="pill p-wa">Due ${fmtDate(i.due)}</span>`; }
  const payPill = (s) => ({ Succeeded: '<span class="pill p-ok">Succeeded</span>', Failed: '<span class="pill p-er">Failed</span>', Reversed: '<span class="pill">Reversed</span>' }[s] || `<span class="pill">${esc(s)}</span>`);
  const KIND = { invoice_payment: 'Invoice payment', topup: 'Wallet top-up', card_check: 'Card check', credit: 'Service credit', refund: 'Refund' };
  const payDesc = (p) => (p.kind === 'invoice_payment' ? `Payment for ${esc(p.invoice)}` : p.kind === 'credit' ? esc(p.note || 'Service credit') : KIND[p.kind] || esc(p.kind));

  /* ---------- chart ---------- */
  function chart(data, budget) {
    if (!data.length || !data.some((d) => d.total > 0)) return empty('gauge', 'No usage yet', 'Your costs appear here once you deploy something in the cloud console.');
    const W = 720, H = 250, L = 58, R = 14, T = 18, B = 34, iw = W - L - R, ih = H - T - B, max = Math.max(...data.map((d) => d.total));
    const showBudget = budget && budget <= max * 1.7, top = niceTop(Math.max(max, showBudget ? budget : 0) * 1.08), y = (v) => T + ih - (v / top) * ih;
    const slot = iw / data.length, bw = Math.min(56, slot * 0.58);
    const grid = [0, 1, 2, 3, 4].map((i) => { const v = (top / 4) * i; return `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="var(--tx-3)">${compact(v)}</text>`; }).join('');
    const bars = data.map((d, i) => {
      const x = L + slot * i + (slot - bw) / 2; let yy = T + ih;
      const segs = d.lines.map((l, j) => { if (!l.amt) return ''; const h = (l.amt / top) * ih; yy -= h; return `<rect x="${x}" y="${yy}" width="${bw}" height="${Math.max(h, 0.5)}" fill="${COLORS[j]}" fill-opacity="${d.kind === 'estimate' ? '.45' : '1'}"><title>${MTN.monthLabel(d.ym)}, ${esc(l.name)}: ${naira(l.amt)}</title></rect>`; }).join('');
      return `${segs}<text x="${x + bw / 2}" y="${yy - 6}" text-anchor="middle" font-size="11" font-weight="700" fill="var(--tx)">${compact(d.total)}</text><text x="${x + bw / 2}" y="${H - 12}" text-anchor="middle" font-size="12" fill="var(--tx-2)">${mshort(d.ym)}${d.kind === 'estimate' ? ' (est.)' : ''}</text>`;
    }).join('');
    const bl = showBudget ? `<line x1="${L}" x2="${W - R}" y1="${y(budget)}" y2="${y(budget)}" stroke="#B42318" stroke-width="1.5" stroke-dasharray="5 4"/><text x="${W - R}" y="${y(budget) - 6}" text-anchor="end" font-size="11" font-weight="700" fill="#B42318">Budget ${compact(budget)}</text>` : '';
    return `<div style="overflow-x:auto" tabindex="0" role="region" aria-label="Chart"><svg viewBox="0 0 ${W} ${H}" style="width:100%;min-width:520px;height:auto" role="img" aria-label="Monthly spend by service for the last ${data.length} months">${grid}${bl}${bars}</svg></div>
      <div class="row wrap small" style="gap:6px 16px;margin-top:6px">${SERVICES.map((s, j) => `<span class="row" style="gap:6px"><i style="width:10px;height:10px;border-radius:2px;background:${COLORS[j]};display:inline-block"></i>${esc(s.n)}</span>`).join('')}</div>`;
  }

  /* ---------- downloads ---------- */
  function csv(name, rows) {
    const text = rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv' })); link.download = name; document.body.appendChild(link); link.click(); link.remove();
    MTN.toast('Download started', name, 'file');
  }
  function openDoc(title, body) {
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title><style>
      body{font:14px/1.5 'Figtree',system-ui,sans-serif;color:#141A26;margin:0;padding:40px;max-width:780px;margin:0 auto}
      .top{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #FFCB05;padding-bottom:16px;margin-bottom:24px}
      .mark{background:#FFCB05;font-weight:800;padding:3px 10px;border-radius:99px;margin-right:8px} h1{margin:0;font-size:24px} h2{font-size:13px;color:#5F6A7D;margin:0 0 4px;font-weight:700}
      table{width:100%;border-collapse:collapse;margin:20px 0} th{text-align:left;font-size:12px;color:#5F6A7D;border-bottom:1px solid #CBD1DB;padding:8px 6px} td{padding:9px 6px;border-bottom:1px solid #E3E6EC} .r{text-align:right}
      .tot td{border:0;padding:4px 6px} .tot .g td{font-weight:800;font-size:16px;border-top:2px solid #141A26;padding-top:10px} .grid{display:grid;grid-template-columns:1fr 1fr;gap:24px} .muted{color:#5F6A7D} .badge{display:inline-block;padding:3px 10px;border-radius:99px;font-weight:700;font-size:12px;background:#E7F5EC;color:#14703A}.badge.due{background:#FFF3D6;color:#8A5A00}
      @media print{body{padding:0}}</style></head><body>${body}<script>window.addEventListener('load',function(){setTimeout(function(){window.print()},400)})<\/script></body></html>`;
    const w = window.open(URL.createObjectURL(new Blob([html], { type: 'text/html' })), '_blank');
    if (!w) MTN.toast('Allow pop-ups to download', 'Your browser blocked the document', 'alert');
  }
  function invoiceDoc(a, inv) {
    const d = a.billing.details || {}, rows = inv.lines.filter((l) => l.amt).map((l) => `<tr><td>${esc(l.name)}<div class="muted">${MTN.monthLabel(inv.ym)}</div></td><td class="r">${naira(l.amt)}</td></tr>`).join('');
    openDoc(inv.id, `<div class="top"><div><span class="mark">MTN</span><b style="font-size:18px">Cloud</b><div class="muted" style="margin-top:4px">Lagos, Nigeria</div></div><div style="text-align:right"><h1>Tax invoice</h1><div class="muted">${esc(inv.id)}</div></div></div>
      <div class="grid"><div><h2>Billed to</h2><b>${esc(d.name || a.name)}</b><br>${esc(d.address || '')}<br>${d.tin ? 'Tax ID: ' + esc(d.tin) : ''}</div><div><h2>Details</h2>Period: ${MTN.monthLabel(inv.ym)}<br>Issued: ${fmtDate(inv.issued)}<br>${inv.status === 'paid' ? `Paid: ${fmtDate(inv.paidAt)} (${esc(inv.method)})` : `Due: ${fmtDate(inv.due)}`}<br><span class="badge ${inv.status === 'paid' ? '' : 'due'}">${inv.status === 'paid' ? 'Paid' : overdue(inv) ? 'Overdue' : 'Due'}</span></div></div>
      <table><thead><tr><th>Service</th><th class="r">Amount</th></tr></thead><tbody>${rows}</tbody></table>
      <table class="tot"><tr><td class="r muted">Subtotal</td><td class="r" style="width:150px">${naira(inv.subtotal)}</td></tr><tr><td class="r muted">VAT (${(MTN.VAT * 100).toFixed(1)}%)</td><td class="r">${naira(inv.vat)}</td></tr>${inv.credits ? `<tr><td class="r muted">Credits</td><td class="r">-${naira(inv.credits)}</td></tr>` : ''}<tr class="g"><td class="r">Total</td><td class="r">${naira(inv.total)}</td></tr></table>
      ${inv.status === 'paid' ? `<p class="muted">${inv.wallet ? `${naira(inv.wallet)} paid from your wallet. ` : ''}${inv.card ? `${naira(inv.card)} charged to your card.` : ''}${inv.method === 'Bank transfer' ? 'Paid by bank transfer.' : ''}</p>` : `<p class="muted">Pay by bank transfer to account number <b>${MTN.walletAccount(a)}</b> at Wema Bank, quoting ${esc(inv.id)}.</p>`}`);
  }
  function receiptDoc(a, p) {
    openDoc(p.id, `<div class="top"><div><span class="mark">MTN</span><b style="font-size:18px">Cloud</b></div><div style="text-align:right"><h1>Payment receipt</h1><div class="muted">${esc(p.id)}</div></div></div>
      <div class="grid"><div><h2>Received from</h2><b>${esc((a.billing.details || {}).name || a.name)}</b></div><div><h2>Date</h2>${fmtDT(p.at)}</div></div>
      <table class="tot"><tr><td class="muted">For</td><td class="r">${p.kind === 'invoice_payment' ? esc(p.invoice) : KIND[p.kind]}</td></tr><tr><td class="muted">Method</td><td class="r">${esc(p.method)}</td></tr><tr><td class="muted">Status</td><td class="r">${esc(p.status)}</td></tr><tr class="g"><td>Amount</td><td class="r">${naira(p.amount)}</td></tr></table>`);
  }

  /* ---------- tabs ---------- */
  function overview(a) {
    const data = monthsData(a), cur = data.find((d) => d.ym === MTN.ymOf(Date.now())), prev = data.filter((d) => d !== cur).slice(-1)[0];
    const est = cur ? cur.total : 0, t = a.tenant, used = MTN.spend(a), pct = t ? Math.min(100, Math.round((used / t.budget) * 100)) : 0, due = dueList(a), dueSum = due.reduce((n, i) => n + i.total, 0);
    const chg = prev && prev.total && est ? Math.round(((est - prev.total) / prev.total) * 100) : null;
    const notes = [];
    if (due.some(overdue)) notes.push(`<div class="note note-er">${ic('alert')}<div><b>You have an overdue invoice</b>Pay ${naira(due.filter(overdue).reduce((n, i) => n + i.total, 0))} by bank transfer to keep deploying. <a href="#/billing/invoices"><b>Go to invoices</b></a></div></div>`);
    else if (due.length) notes.push(`<div class="note note-y">${ic('clock')}<div><b>${naira(dueSum)} is due ${fmtDate(Math.min(...due.map((i) => i.due)))}</b>Pay by bank transfer to your account number. <a href="#/billing/invoices"><b>View invoice</b></a></div></div>`);
    if (t && pct >= 80) notes.push(`<div class="note ${pct >= 100 ? 'note-er' : 'note-wa'}">${ic('alert')}<div><b>You have used ${pct}% of your monthly spend limit</b>New deployments that would go over ${naira(t.budget)} are blocked. <a href="#/billing/limit"><b>Ask for more</b></a></div></div>`);
    return `<div class="stack">${notes.join('')}
      <div class="hero2"><div class="grid2" style="align-content:start">
        ${stat('Estimated this month', naira(est), t ? `So far ${naira(est * dayFrac())}${chg !== null ? `. ${chg >= 0 ? 'Up' : 'Down'} ${Math.abs(chg)}% on ${MTN.monthLabel(prev.ym).split(' ')[0]}` : ''}` : 'Starts when you deploy')}
        ${stat('Amount due', due.length ? naira(dueSum) : '₦0', due.length ? `Due ${fmtDate(Math.min(...due.map((i) => i.due)))}` : `Next invoice on ${lastDay()}`)}
        ${FEATURES.wallet ? stat('Wallet', naira(a.billing.wallet.balance), 'Pays first, then your card', `<div style="margin-top:10px"><button class="btn btn-sm" data-act="add-funds">Add funds</button></div>`) : stat('Card', `${esc(a.billing.card.brand)} ${esc(a.billing.card.last4)}`, 'Charged at the end of the month')}
      </div>${t ? MTN.balCard(t, est, `<a class="btn btn-sm btn-primary" href="#/billing/budget">Budget and alerts</a>`) : stat('Monthly spend limit', 'Not set yet', 'Opens with your cloud console')}</div>
      <section class="card"><div class="card-h"><h3>Cost by month</h3><a class="btn btn-sm" href="#/billing/costs">See details</a></div><div class="card-b">${chart(data, t && t.budget)}</div></section>
      <div class="grid2"><section class="card"><div class="card-h"><h3>Recent invoices</h3><a class="btn btn-sm btn-ghost" href="#/billing/invoices">All invoices</a></div><div class="card-b">${a.billing.invoices.length ? `<ul class="feed">${a.billing.invoices.slice(0, 3).map((i) => `<li><div class="row wrap"><b>${esc(i.id)}</b>${invPill(i)}<span class="sp"></span><b>${naira(i.total)}</b></div><div class="t">${MTN.monthLabel(i.ym)}</div></li>`).join('')}</ul>` : empty('receipt', 'No invoices yet', `Your first invoice is issued on ${lastDay()}.`)}</div></section>
      <section class="card"><div class="card-h"><h3>Recent payments</h3><a class="btn btn-sm btn-ghost" href="#/billing/payments">All payments</a></div><div class="card-b">${a.billing.payments.length ? `<ul class="feed">${a.billing.payments.slice(0, 3).map((p) => `<li><div class="row wrap"><b>${payDesc(p)}</b>${payPill(p.status)}<span class="sp"></span><b>${naira(p.amount)}</b></div><div class="t">${fmtDate(p.at)} by ${esc(p.method)}</div></li>`).join('')}</ul>` : empty('card', 'No payments yet', 'Payments appear here after your first invoice.')}</div></section></div></div>`;
  }

  function costs(a) {
    const data = monthsData(a); if (!data.length) return `<section class="card">${empty('gauge', 'No usage yet', 'Your costs appear here once you deploy something in the cloud console.')}</section>`;
    const sel = data.find((d) => d.ym === ui.month) || data[data.length - 1], idx = data.indexOf(sel), prev = data[idx - 1];
    const billed = data.filter((d) => d.kind === 'billed'), sum = billed.reduce((n, d) => n + d.total, 0), avg = billed.length ? sum / billed.length : 0, high = billed.slice().sort((x, y) => y.total - x.total)[0];
    const svcTot = SERVICES.map((s, j) => ({ n: s.n, v: billed.reduce((n, d) => n + d.lines[j].amt, 0) })).sort((x, y) => y.v - x.v)[0];
    const vat = Math.round(sel.total * MTN.VAT);
    const chg = prev && prev.total ? Math.round(((sel.total - prev.total) / prev.total) * 100) : null;
    return `<div class="stack"><section class="card"><div class="card-h"><h3>Cost by month</h3><button class="btn btn-sm" data-act="csv-costs">${ic('download', 'ic-s')}Download CSV</button></div><div class="card-b">${chart(data, a.tenant && a.tenant.budget)}</div></section>
      <div class="hero2"><div class="stats">${stat('Average a month', naira(avg), `Over ${billed.length} billed month${billed.length === 1 ? '' : 's'}, before VAT`)}${stat('Highest month', high ? naira(high.total) : '₦0', high ? MTN.monthLabel(high.ym) : '')}${stat('Biggest service', svcTot ? svcTot.n : 'None', svcTot && sum ? `${Math.round((svcTot.v / sum) * 100)}% of everything billed` : '')}${stat('Change on last month', chg === null ? 'None yet' : (chg >= 0 ? '+' : '') + chg + '%', prev ? 'Compared with ' + MTN.monthLabel(prev.ym) : '')}</div>${MTN.gaugeCard({ title: MTN.monthLabel(sel.ym) + (sel.kind === 'estimate' ? ', estimate' : ', billed'), amt: naira(sel.total), pct: (a.tenant && a.tenant.budget) || 0 ? (sel.total / (a.tenant && a.tenant.budget) || 0) * 100 : 0, l: (a.tenant && a.tenant.budget) || 0 ? Math.round((sel.total / (a.tenant && a.tenant.budget) || 0) * 100) + '% of the monthly spend limit' : 'No spend limit set', r: (a.tenant && a.tenant.budget) || 0 ? 'of ' + naira((a.tenant && a.tenant.budget) || 0) : '', rows: [['VAT (' + (MTN.VAT * 100).toFixed(1) + '%)', naira(vat)], ['Total with VAT', naira(sel.total + vat)]] })}</div>
      <section class="card"><div class="card-h"><div><h3>${MTN.monthLabel(sel.ym)}</h3><p class="small muted">${sel.kind === 'estimate' ? 'An estimate from what is running now. The invoice is issued on ' + lastDay() + '.' : 'Billed. This matches your invoice.'}</p></div><select class="sel" id="costmonth" style="width:auto" aria-label="Month">${data.slice().reverse().map((d) => `<option value="${d.ym}" ${d === sel ? 'selected' : ''}>${MTN.monthLabel(d.ym)}${d.kind === 'estimate' ? ' (estimate)' : ''}</option>`).join('')}</select></div>
      <div class="tbl-wrap" tabindex="0" role="region" aria-label="Table"><table class="tbl"><thead><tr><th>Service</th><th>Share</th>${prev ? '<th style="text-align:right">Change</th>' : ''}<th style="text-align:right">Cost</th></tr></thead><tbody>${sel.lines.map((l, j) => { const pv = prev ? prev.lines[j].amt : 0, c = pv ? Math.round(((l.amt - pv) / pv) * 100) : null; return `<tr><td><span class="row" style="gap:8px"><i style="width:10px;height:10px;border-radius:2px;background:${COLORS[j]};display:inline-block"></i>${esc(l.name)}</span></td><td style="min-width:150px"><div class="row" style="gap:10px"><div class="meter" style="height:6px;flex:1"><i style="width:${Math.round((l.amt / (sel.total || 1)) * 100)}%;background:${COLORS[j]}"></i></div><span class="small muted" style="width:34px;text-align:right">${Math.round((l.amt / (sel.total || 1)) * 100)}%</span></div></td>${prev ? `<td style="text-align:right" class="small ${c === null ? 'faint' : ''}">${c === null ? 'New' : (c >= 0 ? '+' : '') + c + '%'}</td>` : ''}<td style="text-align:right">${naira(l.amt)}</td></tr>`; }).join('')}
        <tr><td colspan="${prev ? 3 : 2}" class="muted">Subtotal</td><td style="text-align:right">${naira(sel.total)}</td></tr><tr><td colspan="${prev ? 3 : 2}" class="muted">VAT (${(MTN.VAT * 100).toFixed(1)}%)</td><td style="text-align:right">${naira(vat)}</td></tr><tr><td colspan="${prev ? 3 : 2}"><b>Total with VAT</b>${chg !== null ? `<span class="small muted"> ${chg >= 0 ? 'Up' : 'Down'} ${Math.abs(chg)}% on ${MTN.monthLabel(prev.ym).split(' ')[0]}</span>` : ''}</td><td style="text-align:right"><b>${naira(sel.total + vat)}</b></td></tr></tbody></table></div></section></div>`;
  }

  function invoices(a) {
    const list = a.billing.invoices;
    return `<section class="card"><div class="card-h"><div><h3>Invoices</h3><p class="small muted">Tax invoices with VAT. Download a PDF for your records.</p></div>${list.length ? `<button class="btn btn-sm" data-act="csv-inv">${ic('download', 'ic-s')}Download all as CSV</button>` : ''}</div>
      ${list.length ? `<div class="tbl-wrap" tabindex="0" role="region" aria-label="Table"><table class="tbl"><thead><tr><th>Invoice</th><th>Period</th><th>Issued</th><th>Due</th><th style="text-align:right">Amount</th><th>Status</th><th></th></tr></thead><tbody>${list.map((i) => `<tr class="click" data-act="inv-view" data-id="${i.id}" tabindex="0"><td><b>${esc(i.id)}</b></td><td>${MTN.monthLabel(i.ym)}</td><td class="small">${fmtDate(i.issued)}</td><td class="small">${i.status === 'paid' ? `Paid ${fmtDate(i.paidAt)}` : fmtDate(i.due)}</td><td style="text-align:right"><b>${naira(i.total)}</b></td><td>${invPill(i)}</td><td style="text-align:right;white-space:nowrap">${i.status === 'due' ? `<button class="btn btn-sm btn-primary" data-act="pay-inv" data-id="${i.id}">Pay</button> ` : ''}<button class="btn btn-sm" data-act="inv-pdf" data-id="${i.id}">${ic('download', 'ic-s')}PDF</button></td></tr>`).join('')}</tbody></table></div>` : empty('receipt', 'No invoices yet', `Your first invoice is issued on ${lastDay()}, after your month closes.`)}</section>`;
  }

  function payments(a) {
    const all = a.billing.payments, list = ui.pay === 'all' ? all : all.filter((p) => p.kind === ui.pay), ok = all.filter((p) => p.status === 'Succeeded' && p.kind === 'invoice_payment');
    const paid = ok.reduce((n, p) => n + p.amount, 0), last = ok[0];
    return `<div class="stack"><div class="grid3" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr))">${stat('Paid in total', naira(paid), `${ok.length} payment${ok.length === 1 ? '' : 's'} on invoices`)}${stat('Last payment', last ? naira(last.amount) : 'None yet', last ? `${fmtDate(last.at)} by ${esc(last.method)}` : '')}${stat('Failed payments', String(all.filter((p) => p.status === 'Failed').length), 'Card payments that were declined')}</div>
      <section class="card"><div class="card-h"><h3>Payment history</h3><div class="row"><select class="sel" id="payfilter" style="width:auto" aria-label="Filter payments"><option value="all">All payments</option>${[['invoice_payment', 'Invoice payments'], ['topup', 'Wallet top-ups'], ['card_check', 'Card checks'], ['credit', 'Service credits']].map(([k, l]) => `<option value="${k}" ${ui.pay === k ? 'selected' : ''}>${l}</option>`).join('')}</select>${all.length ? `<button class="btn btn-sm" data-act="csv-pay">${ic('download', 'ic-s')}CSV</button>` : ''}</div></div>
      ${list.length ? `<div class="tbl-wrap" tabindex="0" role="region" aria-label="Table"><table class="tbl"><thead><tr><th>Date</th><th>Description</th><th>Method</th><th style="text-align:right">Amount</th><th>Status</th><th>Reference</th><th></th></tr></thead><tbody>${list.map((p) => `<tr><td class="small">${fmtDT(p.at)}</td><td>${payDesc(p)}${p.note && p.kind !== 'credit' && p.kind !== 'topup' ? `<div class="small muted">${esc(p.note)}</div>` : ''}</td><td class="small">${esc(p.method)}</td><td style="text-align:right;${p.status !== 'Succeeded' ? 'color:var(--tx-3)' : ''}"><b>${p.kind === 'credit' ? '+' : ''}${naira(p.amount)}</b></td><td>${payPill(p.status)}</td><td class="small muted">${esc(p.id)}</td><td style="text-align:right">${p.status === 'Succeeded' ? `<button class="btn btn-sm btn-ghost" data-act="rcpt" data-id="${p.id}">Receipt</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : empty('card', 'No payments to show', all.length ? 'Try another filter.' : 'Payments appear here after your first invoice.')}</section></div>`;
  }

  function wallet(a) {
    const w = a.billing.walletTx, bal = a.billing.wallet.balance;
    return `<div class="stack"><div class="grid2"><section class="card card-b"><div class="stat-l">Wallet balance</div><div class="big">${naira(bal)}</div><p class="small muted" style="margin:6px 0 12px">At the end of the month the wallet pays first, and your card pays the rest.</p><button class="btn btn-primary" data-act="add-funds">${ic('plus', 'ic-s')}Add funds</button></section>
      <section class="card card-b"><div class="stat-l">Add funds by bank transfer</div><dl class="kv"><dt>Bank</dt><dd>Wema Bank</dd><dt>Account number</dt><dd>${MTN.walletAccount(a)}</dd><dt>Account name</dt><dd>MTN Cloud, ${esc((a.billing.details || {}).name || a.name)}</dd></dl><p class="small muted" style="margin-top:10px">This number is yours alone. Transfers are credited automatically, usually within minutes.</p></section></div>
      <section class="card"><div class="card-h"><h3>Wallet history</h3>${w.length ? `<button class="btn btn-sm" data-act="csv-wallet">${ic('download', 'ic-s')}CSV</button>` : ''}</div>
      ${w.length ? `<div class="tbl-wrap" tabindex="0" role="region" aria-label="Table"><table class="tbl"><thead><tr><th>Date</th><th>Type</th><th>Channel</th><th style="text-align:right">Amount</th><th style="text-align:right">Balance after</th><th>Reference</th></tr></thead><tbody>${w.map((x) => `<tr><td class="small">${fmtDT(x.at)}</td><td>${x.kind === 'topup' ? 'Top-up' : x.kind === 'applied' ? `Applied to ${esc(x.invoice)}` : 'Refund'}</td><td class="small">${esc(x.channel || '')}</td><td style="text-align:right;color:${x.amount >= 0 ? 'var(--ok)' : 'var(--tx)'}"><b>${x.amount >= 0 ? '+' : '-'}${naira(Math.abs(x.amount))}</b></td><td style="text-align:right">${naira(x.balanceAfter)}</td><td class="small muted">${esc(x.ref || x.id)}</td></tr>`).join('')}</tbody></table></div>` : empty('wallet', 'No wallet activity yet', 'Funds you add and the invoices they pay appear here.')}</section></div>`;
  }

  const locked = (what) => `<section class="card">${empty('lock', what + ' appears here once the cloud console is open', 'Finish verification and billing on Home first.', '<div style="margin-top:14px"><a class="btn btn-primary" href="#/home">Go to Home</a></div>')}</section>`;
  // The customer's own budget: alerts and tracking only.
  function budget(a) {
    const t = a.tenant;
    if (!t) return locked('Your budget');
    const used = MTN.spend(a), own = a.billing.budget || 0, base = own || t.budget, pct = Math.round((used / base) * 100), rules = a.billing.alerts, phone = a.billing.alertPhone, may = MTN.can('billing.pay', a);
    const alertRows = rules.map((r) => `<tr><td><div class="row inrow" style="gap:6px"><input class="inp" style="width:84px" type="number" min="1" max="100" step="1" value="${r.pct}" id="alp-${r.id}" name="alp-${r.id}" data-alert-pct="${r.id}" aria-label="Alert percentage"><span class="muted">%</span></div></td><td>${naira((base * r.pct) / 100)}</td><td>${pct >= r.pct ? '<span class="pill p-wa">Reached</span>' : '<span class="pill">Not yet</span>'}</td><td><label class="chk"><input type="checkbox" name="ale-${r.id}" data-alert-ch="email" data-id="${r.id}" ${r.email ? 'checked' : ''}><span class="sr">Email at ${r.pct}%</span></label></td><td><label class="chk"><input type="checkbox" name="als-${r.id}" data-alert-ch="sms" data-id="${r.id}" ${r.sms ? 'checked' : ''} ${phone ? '' : 'disabled'}><span class="sr">Text at ${r.pct}%</span></label></td><td style="text-align:right"><button class="btn btn-sm btn-ghost" data-act="rm-alert" data-id="${r.id}">Remove</button></td></tr>`).join('');
    const card = own ? MTN.gaugeCard({ title: 'Spent against your budget', amt: pct + '%', pct, l: naira(used) + ' used', r: 'of ' + naira(own), rows: [[used > own ? 'Over by' : 'Left', naira(Math.abs(own - used))], ['Spend limit', naira(t.budget)]] }) : MTN.gaugeCard({ title: 'Spent this month', amt: naira(used), pct, l: 'No budget set', r: pct + '% of limit' });
    return `<div class="stack"><div class="hero2"><form class="card" id="f-own" novalidate><div class="card-b stack">
      <div><h2>Your monthly budget</h2><p class="muted small" style="margin-top:4px">Set the amount you plan to spend. We track it and alert you. It never blocks a deployment.</p></div>
      <div class="field" style="max-width:300px"><label class="label" for="own">Budget amount</label><div class="pre" data-pre="₦"><input class="inp" id="own" name="own" inputmode="numeric" value="${own || ''}" placeholder="500000" ${may ? '' : 'disabled'}></div><div class="err" id="e-own"></div></div>
      ${own > t.budget ? `<div class="note note-wa small">${ic('alert')}<span>This is higher than your ${naira(t.budget)} spend limit. Deployments stop at the limit first.</span></div>` : ''}
      ${may ? `<div class="row wrap"><button class="btn btn-primary">${own ? 'Update budget' : 'Set budget'}</button>${own ? '<button type="button" class="btn btn-ghost" data-act="rm-own">Remove budget</button>' : ''}</div>` : '<p class="small muted">Finance, Administrator and Owner can change the budget.</p>'}
    </div></form>${card}</div>
      <section class="card"><div class="card-h"><div><h3>Budget alerts</h3><p class="small muted" style="margin-top:2px">We tell you when your estimate reaches each point of your ${own ? 'budget' : 'spend limit'}. Emails go to your billing contacts.</p></div><button class="btn btn-sm" data-act="add-alert">${ic('plus', 'ic-s')}Add alert</button></div>
        <div class="card-b stack-s">${rules.length ? `<div class="tbl-wrap" tabindex="0" role="region" aria-label="Table"><table class="tbl"><thead><tr><th>Alert at</th><th>Amount</th><th>Status</th><th>Email</th><th>Text</th><th></th></tr></thead><tbody>${alertRows}</tbody></table></div>` : '<p class="muted small">You have no alerts, so nothing warns you in advance.</p>'}
          <form id="f-aphone" class="row wrap" style="align-items:flex-start;gap:12px" novalidate><div class="field" style="flex:1;min-width:240px;max-width:340px"><label class="label" for="aphone">Mobile number for text alerts <span class="opt">optional</span></label><input class="inp" id="aphone" name="aphone" inputmode="tel" value="${esc(phone ? '0' + phone.slice(4) : '')}" placeholder="0803 123 4567"><div class="err" id="e-aphone"></div></div><div class="row wrap" style="padding-top:28px"><button class="btn btn-sm">Save number</button><button type="button" class="btn btn-sm btn-ghost" data-act="test-alert">Send a test alert</button></div></form></div></section></div>`;
  }
  // The account spend limit: set by MTN, the only block, raised by a request that MTN reviews.
  function limit(a) {
    const t = a.tenant;
    if (!t) return locked('Your spend limit');
    const used = MTN.spend(a), pend = a.budgetRequests.find((r) => r.status === 'pending');
    const pill = (s) => `<span class="pill ${s === 'approved' ? 'p-ok' : s === 'pending' ? 'p-wa' : 'p-er'}">${s === 'approved' ? 'Approved' : s === 'pending' ? 'In review' : 'Not approved'}</span>`;
    const levels = MTN.BUDGET_LIST, higher = levels.filter((x) => x > t.budget);
    const request = !MTN.can('budget.request', a) ? `<div class="card-b"><div class="note note-in">${ic('lock')}<div><b>Asking for more needs another role</b>Finance, Administrator and Owner can ask for a higher spend limit. Speak to one of them.</div></div></div>` : pend ? `<div class="card-b"><div class="note note-y">${ic('clock')}<div><b>Your request is with our team</b>You asked for ${naira(pend.to)} ${fmtRel(pend.at)}. We will email you when it is decided. You can ask again after it is decided.</div></div></div>`
      : !higher.length ? `<div class="card-b"><div class="note note-in">${ic('info')}<div><b>You are at the highest spend limit level</b>Contact your account manager if you need more than ${naira(t.budget)} a month.</div></div></div>`
      : `<form id="f-budget" novalidate><div class="card-b stack"><div class="field"><span class="label">New monthly spend limit</span><div class="row wrap" style="gap:6px;margin-bottom:10px">${levels.map((x) => `<span class="pill ${x === t.budget ? 'p-y' : x < t.budget ? '' : 'p-in'}" ${x < t.budget ? 'style="opacity:.5"' : ''}>${compact(x)}${x === t.budget ? ' now' : ''}</span>`).join('')}</div>
        <div class="grid2" style="gap:10px">${higher.map((x) => `<label class="optcard" style="padding:12px"><input type="radio" name="bamount" value="${x}"><div><b>${naira(x)} a month</b><span class="small muted">${x % t.budget === 0 ? x / t.budget + ' times' : (x / t.budget).toFixed(1) + ' times'} your current spend limit</span></div></label>`).join('')}</div><div class="err" id="e-bamount"></div><p class="hint">Spend limits come in set levels. Need a different amount? Contact your account manager.</p></div>
        <div class="field"><label class="label" for="breason">Why do you need more?</label><textarea class="ta" id="breason" name="breason" placeholder="For example: we are moving a new application to the cloud this quarter."></textarea><div class="err" id="e-breason"></div></div></div><div class="card-f"><button type="button" class="btn btn-ghost" data-act="fill-bud">Fill sample request</button><button class="btn btn-primary">Send request</button></div></form>`;
    return `<div class="stack"><div class="hero2"><section class="card card-b"><p class="muted small" style="margin-bottom:var(--s3)">MTN sets this limit on your account. The cloud console blocks any new deployment that would take your monthly estimate above it. Services that already run are not affected.</p><div class="stat-l">Account spend limit</div><div class="big">${naira(t.budget)}</div><div class="small muted" style="margin-top:4px">Set for a ${CLASS_LABEL[a.cls].toLowerCase()} account</div></section>${MTN.balCard(t, used)}</div>
      <section class="card"><div class="card-h"><h3>Ask for a higher spend limit</h3></div>${request}</section>
      ${a.budgetRequests.length ? `<section class="card"><div class="card-h"><h3>Your requests</h3></div><div class="card-b"><ul class="feed">${a.budgetRequests.map((r) => `<li><div class="row wrap"><b>${naira(r.from)} to ${naira(r.to)}</b>${pill(r.status)}<span class="sp"></span><span class="t">${fmtDate(r.at)}</span></div><div class="small muted">${esc(r.reason)}</div>${r.note ? `<div class="small" style="margin-top:4px">Note from our team: ${esc(r.note)}</div>` : ''}</li>`).join('')}</ul></div></section>` : ''}</div>`;
  }

  function settings(a) {
    const d = a.billing.details, c = a.billing.card, inv = a.billing.invoicing, biz = a.type === 'business', contacts = a.billing.contacts.length ? a.billing.contacts : [a.ownerEmail];
    const invBody = inv.state === 'approved' ? `<div class="note note-ok">${ic('check')}<div><b>You are invoiced</b>Payment is due ${inv.terms} days after each invoice, by bank transfer. Your card stays on file as a backup.</div></div>`
      : inv.state === 'applied' ? `<div class="note note-y">${ic('clock')}<div><b>Your application is with our finance team</b>Applied ${fmtRel(inv.at)}. We will email you the decision. You keep paying by card${FEATURES.wallet ? ' and wallet' : ''} meanwhile.</div></div>`
      : `${inv.state === 'declined' ? `<div class="note note-wa" style="margin-bottom:12px">${ic('info')}<div><b>Not approved this time</b>${esc(inv.note)}</div></div>` : ''}<p class="muted small">Invoicing lets you pay by bank transfer on agreed terms instead of by card. Our finance team reviews each application.</p><div style="margin-top:12px"><button class="btn" data-act="apply-inv">Apply for invoicing</button></div>`;
    return `<div class="stack">
      <section class="card"><div class="card-h"><h3>Payment method</h3><button class="btn btn-sm" data-act="edit-card">Replace card</button></div><div class="card-b"><div class="cardrow"><span class="cardchip">${ic('card')}</span><div><b>${esc(c.brand)} ending ${esc(c.last4)}</b><div class="small muted">Expires ${esc(c.exp)}. Charged for what the wallet does not cover.</div></div></div></div></section>
      <section class="card"><div class="card-h"><h3>Billing details</h3><button class="btn btn-sm" data-act="edit-details">Edit</button></div><div class="card-b"><dl class="kv"><dt>Name on invoices</dt><dd>${esc(d.name)}</dd><dt>Address</dt><dd>${esc(d.address)}</dd>${biz ? `<dt>Tax ID</dt><dd>${esc(d.tin || 'Not added')}</dd>` : ''}<dt>Currency</dt><dd>Naira, with ${(MTN.VAT * 100).toFixed(1)}% VAT on every invoice</dd></dl></div></section>
      <section class="card"><div class="card-h"><h3>Billing contacts</h3><button class="btn btn-sm" data-act="add-contact">${ic('plus', 'ic-s')}Add contact</button></div><div class="card-b stack-s"><p class="small muted">These people receive invoices, payment receipts and budget alerts.</p><ul class="feed">${contacts.map((e, i) => `<li class="row"><span>${esc(e)}</span><span class="sp"></span>${contacts.length > 1 ? `<button class="btn btn-sm btn-ghost" data-act="rm-contact" data-i="${i}">Remove</button>` : ''}</li>`).join('')}</ul><label class="chk"><input type="checkbox" id="invmail" ${a.billing.invoiceEmail ? 'checked' : ''}>Email each invoice as soon as it is issued</label></div></section>
      ${biz ? `<section class="card"><div class="card-h"><h3>Invoicing</h3>${inv.state === 'approved' ? '<span class="pill p-ok">Approved</span>' : inv.state === 'applied' ? '<span class="pill p-wa">In review</span>' : ''}</div><div class="card-b">${invBody}</div></section>` : ''}</div>`;
  }

  /* ---------- entry points ---------- */
  function render(a, sub) {
    const t = TABS.some((x) => x[0] === sub) ? sub : 'overview';
    if (!a.billing.details || !a.billing.card) return head() + `<section class="card">${empty('card', 'Add your billing details first', 'Finish the billing step on Home and your invoices, payments and costs appear here.', '<div style="margin-top:14px"><a class="btn btn-primary" href="#/home" data-act="goto-billing">Go to the billing step</a></div>')}</section>`;
    const nDue = dueList(a).length, pend = a.budgetRequests.some((r) => r.status === 'pending');
    const tabs = `<div class="tabs" role="tablist">${TABS.map(([k, l]) => `<a role="tab" href="#/billing/${k}" aria-selected="${t === k}">${l}${k === 'invoices' && nDue ? `<span class="pill p-wa">${nDue}</span>` : ''}${k === 'limit' && pend ? '<span class="pill p-wa">1</span>' : ''}</a>`).join('')}</div>`;
    const ro = !MTN.can('billing.pay', a);
    const roNote = ro ? `<div class="note note-in" style="margin-bottom:16px">${ic('eye')}<div><b>You can look, but not change</b>Paying invoices, changing the card or wallet, and alerts need a role with billing rights, such as Finance or Administrator.</div></div>` : '';
    return `<div class="${ro ? 'ro' : ''}">${head()}${roNote}${tabs}${{ overview, costs, invoices, payments, wallet, budget, limit, settings }[t](a)}</div>`;
  }

  const MUTATING = ['rm-own', 'add-funds', 'edit-card', 'edit-details', 'apply-inv', 'pay-inv', 'add-contact', 'rm-contact', 'add-alert', 'rm-alert', 'test-alert'];
  const denied = () => { MTN.toast('Your role cannot do this', 'Ask an Owner, Administrator or Finance colleague.', 'lock'); };
  function act(name, el, a) {
    if (MUTATING.includes(name) && !MTN.can('billing.pay', a)) { denied(); return; }
    const b = a.billing, id = el.dataset.id;
    switch (name) {
      case 'inv-view': { const i = b.invoices.find((x) => x.id === id); if (!i) return;
        MTN.modal(`Invoice ${i.id}`, `<div class="stack-s"><div class="row wrap">${invPill(i)}<span class="muted small">${MTN.monthLabel(i.ym)}. Issued ${fmtDate(i.issued)}</span></div>
          <table class="tbl"><tbody>${i.lines.filter((l) => l.amt).map((l) => `<tr><td>${esc(l.name)}</td><td style="text-align:right">${naira(l.amt)}</td></tr>`).join('')}<tr><td class="muted">Subtotal</td><td style="text-align:right">${naira(i.subtotal)}</td></tr><tr><td class="muted">VAT (${(MTN.VAT * 100).toFixed(1)}%)</td><td style="text-align:right">${naira(i.vat)}</td></tr>${i.credits ? `<tr><td class="muted">Credits</td><td style="text-align:right">-${naira(i.credits)}</td></tr>` : ''}<tr><td><b>Total</b></td><td style="text-align:right"><b>${naira(i.total)}</b></td></tr></tbody></table>
          <p class="small muted">${i.status === 'paid' ? `Paid ${fmtDate(i.paidAt)}. ${i.wallet ? naira(i.wallet) + ' from your wallet. ' : ''}${i.card ? naira(i.card) + ' from your card.' : ''}${i.method === 'Bank transfer' ? 'By bank transfer.' : ''}` : `Due ${fmtDate(i.due)}, by bank transfer.`}</p>
          <div class="row wrap"><button type="button" class="btn btn-primary btn-sm" data-act="inv-pdf" data-id="${i.id}">${ic('download', 'ic-s')}Download PDF</button><button type="button" class="btn btn-sm" data-act="inv-csv" data-id="${i.id}">Download CSV</button><button type="button" class="btn btn-sm btn-ghost" data-act="help-ctx" data-kind="business" data-cat="Billing and invoicing" data-subject="Question about invoice ${i.id}" data-desc="About invoice ${i.id} for ${MTN.monthLabel(i.ym)}, ${naira(i.total)}.\n">Get help with this invoice</button>${i.status === 'due' ? `<button type="button" class="btn btn-sm" data-act="pay-inv" data-id="${i.id}">Pay now</button>` : ''}</div></div>`); return; }
      case 'inv-pdf': { const i = b.invoices.find((x) => x.id === id); if (i) invoiceDoc(a, i); return; }
      case 'inv-csv': { const i = b.invoices.find((x) => x.id === id); if (!i) return; csv(`${i.id}.csv`, [['Service', 'Amount (NGN)'], ...i.lines.map((l) => [l.name, l.amt]), ['Subtotal', i.subtotal], ['VAT', i.vat], ['Credits', -i.credits], ['Total', i.total]]); return; }
      case 'pay-inv': { const i = b.invoices.find((x) => x.id === id); if (!i) return;
        MTN.modal(`Pay ${i.id}`, `<div class="stack-s"><p class="muted small">Pay ${naira(i.total)} by bank transfer. Quote the invoice number so we match it to you.</p><dl class="kv"><dt>Bank</dt><dd>Wema Bank</dd><dt>Account number</dt><dd>${MTN.walletAccount(a)}</dd><dt>Reference</dt><dd>${esc(i.id)}</dd><dt>Amount</dt><dd>${naira(i.total)}</dd></dl><div class="note note-in small">${ic('info')}<span>Demo: use the button below to simulate the transfer arriving.</span></div></div>`, { submitLabel: 'I have paid (demo)', onSubmit: () => { A.payInvoice(MTN.me(), i.id); MTN.toast('Payment received', 'The invoice is marked as paid', 'check'); } }); return; }
      case 'rcpt': { const p = b.payments.find((x) => x.id === id); if (p) receiptDoc(a, p); return; }
      case 'csv-inv': csv('mtn-cloud-invoices.csv', [['Invoice', 'Period', 'Issued', 'Due', 'Subtotal', 'VAT', 'Credits', 'Total', 'Status'], ...b.invoices.map((i) => [i.id, MTN.monthLabel(i.ym), fmtDate(i.issued), fmtDate(i.due), i.subtotal, i.vat, i.credits, i.total, i.status])]); return;
      case 'csv-pay': csv('mtn-cloud-payments.csv', [['Date', 'Reference', 'Type', 'Invoice', 'Method', 'Amount (NGN)', 'Status', 'Note'], ...b.payments.map((p) => [fmtDT(p.at), p.id, KIND[p.kind], p.invoice || '', p.method, p.amount, p.status, p.note || ''])]); return;
      case 'csv-wallet': csv('mtn-cloud-wallet.csv', [['Date', 'Reference', 'Type', 'Channel', 'Amount (NGN)', 'Balance after (NGN)'], ...b.walletTx.map((w) => [fmtDT(w.at), w.ref || w.id, w.kind, w.channel || '', w.amount, w.balanceAfter])]); return;
      case 'csv-costs': { const d = monthsData(a); csv('mtn-cloud-costs.csv', [['Month', 'Status', ...SERVICES.map((s) => s.n + ' (NGN)'), 'Subtotal (NGN)'], ...d.map((m) => [MTN.monthLabel(m.ym), m.kind === 'estimate' ? 'Estimate' : 'Billed', ...m.lines.map((l) => l.amt), m.total])]); return; }
      case 'add-alert': MTN.modal('Add a budget alert', `<div class="stack-s"><div class="field"><label class="label" for="apct">Alert when my estimate reaches</label><div class="row" style="gap:8px"><input class="inp" style="width:110px" id="apct" name="pct" type="number" min="1" max="100" step="1" value="90"><span class="muted">% of the budget</span></div></div><label class="chk"><input type="checkbox" name="email" checked>Email my billing contacts</label><label class="chk"><input type="checkbox" name="sms" ${b.alertPhone ? 'checked' : 'disabled'}>Text me${b.alertPhone ? '' : ' (add a mobile number first)'}</label><div class="err" id="al-err"></div></div>`, { submitLabel: 'Add alert', onSubmit: (fd) => { const x = MTN.me(); const r = A.saveAlerts(x, [...x.billing.alerts, { pct: Math.round(+fd.get('pct')), email: !!fd.get('email'), sms: !!fd.get('sms') }]); if (!r.ok) { $('#al-err').textContent = r.error; return false; } MTN.toast('Alert added'); } }); return;
      case 'rm-own': A.setOwnBudget(a, 0); MTN.toast('Budget removed', 'Alerts now follow your spend limit', 'check'); return;
      case 'rm-alert': A.saveAlerts(a, b.alerts.filter((r) => r.id !== id)); return;
      case 'test-alert': { const r = A.testAlert(a); MTN.toast(r.ok ? 'Test alert sent' : 'Not sent', r.ok ? 'Check Messages for the email' : r.error, r.ok ? 'bell' : 'info'); return; }
      case 'add-contact': MTN.modal('Add a billing contact', `<div class="field"><label class="label" for="cmail">Email address</label><input class="inp" id="cmail" name="e" type="email"><div class="err" id="c-err"></div></div>`, { submitLabel: 'Add contact', onSubmit: (fd) => { const x = MTN.me(), cur = x.billing.contacts.length ? x.billing.contacts : [x.ownerEmail], e = String(fd.get('e')).trim().toLowerCase(); const r = A.saveContacts(x, [...new Set([...cur, e])], x.billing.invoiceEmail); if (!r.ok) { $('#c-err').textContent = r.error; return false; } MTN.toast('Contact added'); } }); return;
      case 'rm-contact': { const cur = b.contacts.length ? b.contacts : [a.ownerEmail]; A.saveContacts(a, cur.filter((_, i) => i !== +el.dataset.i), b.invoiceEmail); return; }
      default:
    }
  }

  document.addEventListener('change', (e) => {
    const a = MTN.me(); if (!a) return;
    if (e.target.matches('#invmail, input[data-alert-pct], input[data-alert-ch]') && !MTN.can('billing.pay', a)) { denied(); MTN.render(); return; }
    if (e.target.id === 'costmonth') { ui.month = e.target.value; MTN.render(); }
    else if (e.target.id === 'payfilter') { ui.pay = e.target.value; MTN.render(); }
    else if (e.target.id === 'invmail') A.saveContacts(a, a.billing.contacts.length ? a.billing.contacts : [a.ownerEmail], e.target.checked);
    else if (e.target.matches('input[data-alert-pct]')) { const id = e.target.dataset.alertPct, v = Math.round(+e.target.value); const r = A.saveAlerts(a, a.billing.alerts.map((x) => (x.id === id ? Object.assign({}, x, { pct: v, fired: undefined }) : x))); if (!r.ok) { MTN.toast('Alert not changed', r.error, 'alert'); MTN.render(); } }
    else if (e.target.matches('input[data-alert-ch]')) { const id = e.target.dataset.id, ch = e.target.dataset.alertCh, on = e.target.checked; const rules = a.billing.alerts.map((x) => (x.id === id ? Object.assign({}, x, { [ch]: on }) : x)); if (!rules.find((x) => x.id === id).email && !rules.find((x) => x.id === id).sms) MTN.toast('This alert will not tell you anything', 'Turn on email or text, or remove it.', 'info'); A.saveAlerts(a, rules); }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('tr[data-act="inv-view"]')) e.target.click(); });
  document.addEventListener('submit', (e) => {
    if (e.target.id === 'f-own') {
      e.preventDefault(); const a = MTN.me(); if (!a) return;
      const v = MTN.digits(new FormData(e.target).get('own')); const r = v ? A.setOwnBudget(a, v) : { ok: false, error: 'Enter the budget amount.' };
      if (!r.ok) { $('#e-own').textContent = r.error; return; } MTN.toast('Budget saved', 'We will alert you as you approach it', 'check'); return;
    }
    if (e.target.id !== 'f-aphone') return; e.preventDefault(); const a = MTN.me(); if (!a) return;
    if (!MTN.can('billing.pay', a)) { denied(); return; }
    const r = A.saveAlerts(a, a.billing.alerts, new FormData(e.target).get('aphone'));
    if (!r.ok) { $('#e-aphone').textContent = r.error; return; } MTN.toast(a.billing.alertPhone ? 'Number saved' : 'Number removed', a.billing.alertPhone ? 'You can now turn on text alerts' : '', 'phone');
  });

  window.Bill = { render, act, tabs: TABS };
})();
