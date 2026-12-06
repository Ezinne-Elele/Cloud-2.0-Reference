// Test harness: runs the real portal scripts in a jsdom window (no network, no browser),
// and carries localStorage between "page loads" the way a browser would.
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs');
const path = require('path');

const ASSETS = process.env.PORTAL_ASSETS || path.join(__dirname, '..', 'assets'); // PORTAL_ASSETS lets the suite run against an older copy
const KEY = 'mtn-portal-demo-v7';
let store = {};
const errors = [];

// The scripts each page loads, in page order.
const STAFF = ['core.js', 'support.js', 'staff.js', 'bofeat.js', 'comms.js', 'm365.js', 'onboarding.js'];

function win(files = STAFF, dir = ASSETS) {
  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => errors.push(String(e.message || e)));
  const dom = new JSDOM('<!doctype html><body><header id="top"></header><nav id="nav"></nav><div id="page"></div></body>', { url: 'http://localhost/x.html', runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: vc });
  const w = dom.window;
  Object.entries(store).forEach(([k, v]) => w.localStorage.setItem(k, v));
  w.scrollTo = () => {};
  w.matchMedia = () => ({ matches: false, addListener() {}, addEventListener() {} });
  // w.eval runs the portal's own script files (from this project folder) inside the test window, as a browser would. Nothing from outside is evaluated.
  files.forEach((f) => { const p = path.join(dir, f); if (!fs.existsSync(p)) return; try { w.eval(fs.readFileSync(p, 'utf8')); } catch (e) { errors.push(f + ': ' + e.message); } });
  return w;
}
// Save what the page wrote, as a browser would on unload.
function persist(w) { const ls = w.localStorage; store = {}; for (let i = 0; i < ls.length; i++) { const k = ls.key(i); store[k] = ls.getItem(k); } return store; }
function load(json) { store = { [KEY]: typeof json === 'string' ? json : JSON.stringify(json) }; }
function reset() { store = {}; }

module.exports = { win, persist, load, reset, errors, KEY, STAFF, ASSETS };
