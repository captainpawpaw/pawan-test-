import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const DIST = process.argv[2];
const srv = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
  const f = path.join(DIST, p);
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.json') ? 'application/json' : 'text/html' });
  fs.createReadStream(f).pipe(res);
}).listen(4190);
const check = (cond, msg) => { console.log((cond ? 'PASS ' : 'FAIL ') + msg); if (!cond) process.exitCode = 1; };
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' }).catch(() => chromium.launch());
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
await ctx.route('https://accounts.google.com/**', r => r.fulfill({ contentType: 'text/javascript', body: '' }));
await ctx.route('https://fonts.googleapis.com/**', r => r.fulfill({ contentType: 'text/css', body: '' }));
await ctx.route('https://*.openfoodfacts.org/**', r => r.fulfill({ status: 404, body: '{}' }));
const p = await ctx.newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message));
const strength = p.locator('.ft-section').first();
const reps = () => p.getByRole('status', { name: 'Rep count' }).innerText();
const logSet = async (name, sets, n, kg) => {
  await strength.getByRole('button', { name: '+ Add' }).click();
  await p.getByLabel('Exercise').fill(name); await p.getByLabel('Sets').fill(sets); await p.getByLabel('Reps').fill(n);
  await p.getByLabel('Set 1 weight (kg)').fill(kg);
  await p.getByRole('button', { name: 'Log a set' }).click();
};
await p.goto('http://localhost:4190/?tab=log'); await p.getByText('STRENGTH', { exact: true }).waitFor();
await logSet('Back Squat', '4', '10', '60');
check((await reps()).trim() === 'Reps: 40', 'reps counted under volume, no target yet: ' + await reps());
// set a target in the menu
await p.getByRole('button', { name: 'Menu' }).click();
check((await p.getByRole('menuitem', { name: /^Daily rep target/ }).innerText()).includes('Off'), 'menu shows the target as Off');
await p.getByRole('menuitem', { name: /^Daily rep target/ }).click();
await p.getByLabel('Reps per day').fill('10');
await p.getByLabel('Reps per day').press('ArrowLeft'); await p.getByLabel('Reps per day').press('End'); await p.keyboard.type('0');
check(await p.getByLabel('Reps per day').inputValue() === '100' && await p.getByRole('menu').count() === 1, 'arrow keys move within the box; the menu stays open');
await p.screenshot({ path: 'rep-target-menu.png' });
await p.getByRole('button', { name: 'Save target' }).click();
check((await reps()).trim() === 'Reps: 40 of 100 · 60% left', 'target and share left: ' + await reps());
check((await p.evaluate(() => JSON.parse(localStorage.getItem('fitness-tracker:profile')))).repTarget.reps === 100, 'target stored in the profile (syncs)');
await logSet('Leg Press', '3', '12', '120');
check((await reps()).trim() === 'Reps: 76 of 100 · 24% left', 'updates as sets are logged: ' + await reps());
await p.evaluate(() => document.activeElement?.blur()); await p.waitForTimeout(200);
await strength.locator('.ft-section, div').last().scrollIntoViewIfNeeded().catch(() => {});
await p.getByRole('status', { name: 'Rep count' }).scrollIntoViewIfNeeded();
await p.screenshot({ path: 'rep-target.png' });
await logSet('Walking Lunges', '3', '10', '10');
check((await reps()).trim() === 'Reps: 106 of 100 · target met', 'past the target: ' + await reps());
// change and turn off
await p.getByRole('button', { name: 'Menu' }).click();
check((await p.getByRole('menuitem', { name: /^Daily rep target/ }).innerText()).includes('100 reps'), 'menu shows the target');
await p.getByRole('menuitem', { name: /^Daily rep target/ }).click();
check(await p.getByLabel('Reps per day').inputValue() === '100', 'menu opens with the current target');
await p.getByRole('button', { name: 'Turn off' }).click();
check((await reps()).trim() === 'Reps: 106', 'turned off: just the count');
check(errs.length === 0, 'no page errors ' + JSON.stringify(errs));
await b.close(); srv.close();
