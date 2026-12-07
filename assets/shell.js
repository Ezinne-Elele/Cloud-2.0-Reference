/* Shared shell behaviour for both portals: a search box in the top bar that jumps to any page or app (press / or Ctrl+K),
   and a breadcrumb above each page title. It reads the navigation that is already on the screen, so every app gets it without changes. */
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const label = (a) => { const l = $('.lbl', a), c = (l || a).cloneNode(true); c.querySelectorAll('.pill, .badge, .lockmark, svg').forEach((x) => x.remove()); return (c.textContent || '').replace(/\s+/g, ' ').trim().replace(/\s\d+$/, ''); };
  const staff = () => !!$('#top.ink');

  /* ---- search button in the top bar ---- */
  function mountSearch() {
    const top = $('#top'); if (!top || $('.tsearch', top)) return; const r = $('.top-r', top); if (!r) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'tsearch'; b.setAttribute('aria-label', 'Search pages and apps');
    b.innerHTML = '<svg class="ic ic-s" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></svg><span>Search pages' + (staff() ? ' and apps' : '') + '</span><kbd>/</kbd>';
    b.addEventListener('click', open); top.insertBefore(b, r);
  }
  /* ---- phone menu: the side navigation becomes a "Menu" button that opens a full-screen list ---- */
  function mountMenu() {
    const top = $('#top'), side = $('.side'); if (!top || !side || $('.menu-btn', top)) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'menu-btn'; b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-controls', 'nav'); b.textContent = 'Menu';
    const shut = (back) => { document.body.classList.remove('nav-open'); b.setAttribute('aria-expanded', 'false'); if (back) b.focus(); };
    b.addEventListener('click', () => { const on = !document.body.classList.contains('nav-open'); document.body.classList.toggle('nav-open', on); b.setAttribute('aria-expanded', String(on)); if (on) { const a = $('#nav a, #nav button'); if (a) a.focus(); } });
    top.insertBefore(b, top.firstChild);
    if (!side.dataset.menu) { side.dataset.menu = '1'; side.addEventListener('click', (e) => { if (e.target.closest('a, button')) shut(false); }); document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.body.classList.contains('nav-open')) shut(true); }); window.matchMedia('(min-width: 861px)').addEventListener('change', (m) => { if (m.matches) shut(false); }); }
  }
  /* ---- collapsible side menu (wider screens): the menu shrinks to a rail of icons, remembered across apps ---- */
  const MIN = 'mtn-nav-min';
  const isMin = () => { try { return localStorage.getItem(MIN) === '1'; } catch (e) { return false; } };
  function rail() {
    const side = $('.side'); if (!side) return;
    let b = $('.side-toggle', side);
    if (!b) {
      b = document.createElement('button'); b.type = 'button'; b.className = 'side-toggle';
      b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 6-6 6 6 6"/></svg><span>Collapse menu</span>';
      b.addEventListener('click', () => { try { localStorage.setItem(MIN, isMin() ? '0' : '1'); } catch (e) { /* storage blocked */ } rail(); });
      side.insertBefore(b, side.firstChild);
    }
    const on = isMin(); document.body.classList.toggle('nav-min', on);
    b.setAttribute('aria-expanded', String(!on)); b.title = on ? 'Expand menu' : 'Collapse menu'; $('span', b).textContent = b.title;
    $$('#nav a').forEach((a) => { if (on) a.title = label(a); else if (!a.querySelector('.lbl')) a.removeAttribute('title'); });
    if (on) $$('#nav details.ns:not([open])').forEach((d) => { d.open = true; }); // a folded group would hide its icons
  }
  /* ---- small semantics fixes applied to whatever a page renders: heading order, empty table headers, unlabeled landmarks ---- */
  function tidy() {
    const pg = $('#page'); if (pg && $('h1', pg) && !$('h2', pg)) $$('h3', pg).forEach((h) => { if (!h.hasAttribute('aria-level')) h.setAttribute('aria-level', '2'); });
    $$('th').forEach((th) => { if (!th.textContent.trim() && !th.querySelector('.sr')) { const s = document.createElement('span'); s.className = 'sr'; s.textContent = 'Actions'; th.appendChild(s); } });
    $$('aside.side:not([aria-label])').forEach((a) => a.setAttribute('aria-label', 'Menu'));
  }
  /* ---- command palette ---- */
  let pal = null;
  function items() {
    const out = [], seen = new Set();
    $$('#nav a').forEach((a) => { const t = label(a); if (t && !seen.has('n' + t)) { seen.add('n' + t); out.push({ t, k: 'Page', go: () => (a.getAttribute('href') && a.getAttribute('href') !== '#' ? (location.hash = a.getAttribute('href').replace(/^.*#/, '#'), a.click()) : a.click()) }); } });
    $$('#apps-menu a').forEach((a) => { const t = label(a); if (t && a.getAttribute('href') && !/staff-home/.test(a.getAttribute('href'))) out.push({ t, k: 'App', go: () => (location.href = a.getAttribute('href')) }); });
    return out;
  }
  function open() {
    if (pal) return; const list = items(); let sel = 0, shown = list;
    pal = document.createElement('div'); pal.className = 'pal-bg'; pal.innerHTML = '<div class="pal" role="dialog" aria-label="Search"><input id="pal-q" type="text" placeholder="Go to a page' + (staff() ? ' or an app' : '') + '" autocomplete="off"><ul role="listbox"></ul><div class="pal-h">Enter to open, Esc to close</div></div>';
    document.body.appendChild(pal); const q = $('#pal-q', pal), ul = $('ul', pal);
    const draw = () => { ul.innerHTML = shown.length ? shown.map((x, i) => `<li><button type="button" data-i="${i}" role="option" aria-selected="${i === sel}">${esc(x.t)}<small>${x.k}</small></button></li>`).join('') : '<li style="padding:12px;color:#667085">Nothing matches.</li>'; };
    const close = () => { pal.remove(); pal = null; document.removeEventListener('keydown', key, true); };
    const run = (i) => { const x = shown[i]; if (!x) return; close(); x.go(); };
    const key = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } else if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(shown.length - 1, sel + 1); draw(); } else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); draw(); } else if (e.key === 'Enter') { e.preventDefault(); run(sel); } };
    q.addEventListener('input', () => { const v = q.value.toLowerCase().trim(); shown = list.filter((x) => x.t.toLowerCase().includes(v)); sel = 0; draw(); });
    ul.addEventListener('click', (e) => { const b = e.target.closest('button[data-i]'); if (b) run(+b.dataset.i); });
    pal.addEventListener('mousedown', (e) => { if (e.target === pal) close(); });
    document.addEventListener('keydown', key, true); draw(); q.focus();
  }
  document.addEventListener('keydown', (e) => { const t = e.target, typing = t && t.matches && t.matches('input,textarea,select,[contenteditable]'); if (((e.key === 'k' || e.key === 'K') && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !typing && !pal)) { e.preventDefault(); open(); } });

  /* ---- breadcrumbs ---- */
  let busy = false;
  function crumbs() {
    const page = $('#page'); if (!page || busy) return; const h = $('.page-h', page); if (!h) return;
    const prev = h.previousElementSibling; if (prev && prev.classList.contains('crumb')) return; if ($('.crumb', page)) return;
    const cur = $('#nav a[aria-current="page"]'); if (!cur) return; const parts = [];
    if (staff()) { const app = $('.appsw .tn, .tenant-chip .tn'); parts.push(['Staff', 'staff-home.html']); if (app) parts.push([app.textContent.trim(), '']); } else { const t = $('.tenant-chip .tn, .tenant-chip b'); if (t) parts.push([t.textContent.trim(), '#/home']); }
    parts.push([label(cur), '']);
    if (parts.length < 2) return; busy = true;
    const c = document.createElement('nav'); c.className = 'crumb'; c.setAttribute('aria-label', 'Breadcrumb'); c.innerHTML = parts.map(([t, href], i) => (i ? '<span class="sep">/</span>' : '') + (href && i < parts.length - 1 ? `<a href="${href}">${esc(t)}</a>` : `<span${i === parts.length - 1 ? ' aria-current="page"' : ''}>${esc(t)}</span>`)).join('');
    h.parentNode.insertBefore(c, h); busy = false;
  }
  function boot() { mountSearch(); mountMenu(); rail(); crumbs(); tidy(); const t = $('#top'), p = $('#page'); const mo = new MutationObserver(() => { mountSearch(); mountMenu(); rail(); crumbs(); tidy(); }); if (t) mo.observe(t, { childList: true }); if (p) mo.observe(p, { childList: true }); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
