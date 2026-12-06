const puppeteer = require('puppeteer-core'); const path = require('path'), fs = require('fs'), os = require('os');
(async () => {
  const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'mtn-dbg-')), args: ['--allow-file-access-from-files'] });
  const p = await b.newPage(); p.on('pageerror', (e) => console.log('ERR', e.stack));
  const base = 'file://' + (process.env.PB || path.join(__dirname, '..')) + '/';
  await p.goto(base + 'staff-signin.html'); await p.evaluate(() => { localStorage.clear(); }); await p.goto(base + 'staff-signin.html');
  await p.evaluate(() => Staff.demoAs('demo.admin@mtncloud.ng')); await p.goto(base + 'onboarding.html'); await new Promise((r) => setTimeout(r, 800));
  console.log((await p.evaluate(() => document.body.innerText)).slice(0, 200));
  await b.close(); process.exit(0);
})();
