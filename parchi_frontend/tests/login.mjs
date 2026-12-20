/**
 * Email + password sign-in, driven in real Chrome against the real API.
 * Nothing is stubbed here -- this is the whole flow, cookie and all.
 */
import puppeteer from 'puppeteer-core';
import { BASE, CHROME, API } from './env.mjs';

let pass = 0;
let fail = 0;
const check = (label, ok, extra) => {
  if (ok) { pass += 1; console.log('  ok   ' + label); }
  else { fail += 1; console.log('  FAIL ' + label, extra === undefined ? '' : JSON.stringify(extra).slice(0, 400)); }
};
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

const EMAIL = `shop.${Date.now()}@test.com`;
const PASSWORD = 'chitti-pass-123';

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox'],
  defaultViewport: { width: 390, height: 844, isMobile: true, hasTouch: true },
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));

const text = () => page.evaluate(() => document.body.innerText);
const type = async (selector, value) => {
  await page.click(selector, { clickCount: 3 });
  await page.type(selector, value);
};
const clickText = async (needle) => {
  const hit = await page.evaluate((n) => {
    const el = [...document.querySelectorAll('button')].find(
      (x) => x.innerText && x.innerText.trim().includes(n)
    );
    if (!el) return false;
    el.click();
    return true;
  }, needle);
  if (!hit) throw new Error('no button containing "' + needle + '"');
  await pause(400);
};
const waitUrl = async (part, ms = 10000) => {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    if (page.url().includes(part)) return true;
    await pause(150);
  }
  return false;
};

try {
  console.log('\n== the login screen stands on its own ==');
  await page.goto(BASE + '/login', { waitUntil: 'networkidle2' });
  await pause(800);
  const first = await text();
  check('email and password fields offered', first.includes('Email') && first.includes('Password'), first.slice(0, 300));
  check('no "Google is not configured" error', !first.includes('not configured'), first.slice(0, 300));

  console.log('\n== create an account ==');
  await clickText('Create an account');
  await pause(300);
  check('register mode asks for a name', (await text()).includes('Your Name'));

  await type('input[autocomplete="name"]', 'Test Owner');
  await type('input[type="email"]', EMAIL);
  await type('#chitti-password', PASSWORD);
  await clickText('Create Account');
  check('a new account lands on shop setup', await waitUrl('/setup', 15000), page.url());

  console.log('\n== the session survives a reload ==');
  await page.goto(BASE + '/', { waitUntil: 'networkidle2' });
  await pause(1200);
  check('refresh cookie keeps us signed in', !page.url().includes('/login'), page.url());

  console.log('\n== sign out, sign back in ==');
  await page.evaluate(() => localStorage.clear());
  await page.goto(BASE + '/login', { waitUntil: 'networkidle2' });
  await pause(600);
  // a live session would bounce us away from /login; force a clean slate
  await page.evaluate(() => fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }));
  await page.goto(BASE + '/login', { waitUntil: 'networkidle2' });
  await pause(800);

  await type('input[type="email"]', EMAIL);
  await type('#chitti-password', 'wrong-password');
  await clickText('Sign In');
  await pause(1500);
  const bad = await text();
  check('a wrong password is refused', /wrong/i.test(bad), bad.slice(0, 300));
  check('a wrong password keeps us on the login screen', page.url().includes('/login'), page.url());

  await type('#chitti-password', PASSWORD);
  await clickText('Sign In');
  check('the right password signs in', await waitUrl('/setup', 15000), page.url());

  console.log('\n== the password never leaves the browser in the clear ==');
  const stored = await page.evaluate(() => JSON.stringify(localStorage));
  check('no password in localStorage', !stored.includes(PASSWORD), stored.slice(0, 200));

  const meStatus = await page.evaluate(
    (api) => fetch(api + '/auth/me').then((r) => r.status),
    API
  );
  check('the API still refuses an unauthenticated call', meStatus === 401, meStatus);

  console.log('\n== page errors ==');
  check('no uncaught errors', errors.length === 0, errors.slice(0, 3));
} catch (err) {
  fail += 1;
  console.log('  FAIL run aborted:', err.message);
  console.log('  url:', page.url());
  console.log('  page text:\n' + (await text().catch(() => '')).slice(0, 700));
}

console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
