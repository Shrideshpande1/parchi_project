/**
 * Offline billing, against the PRODUCTION build served by `vite preview`.
 *
 * It has to be the build, not the dev server: offline only works because the
 * service worker has precached every route chunk, and the dev server has no
 * service worker.
 */
import puppeteer from 'puppeteer-core';

import { requireToken, TOKEN, BASE, CHROME, API } from './env.mjs';

requireToken();

let pass = 0;
let fail = 0;
const check = (label, ok, extra) => {
  if (ok) { pass += 1; console.log('  ok   ' + label); }
  else { fail += 1; console.log('  FAIL ' + label, extra === undefined ? '' : JSON.stringify(extra).slice(0, 400)); }
};
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox'],
  defaultViewport: { width: 390, height: 844, isMobile: true, hasTouch: true },
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));

await page.setRequestInterception(true);
page.on('request', (req) => {
  if (req.method() === 'POST' && req.url().endsWith('/api/auth/refresh')) {
    req.respond({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ accessToken: TOKEN, expiresIn: 900 }),
    });
    return;
  }
  req.continue();
});

const text = () => page.evaluate(() => document.body.innerText);
const waitFor = (needle, ms = 15000) =>
  page.waitForFunction((n) => document.body.innerText.includes(n), { timeout: ms }, needle);
const waitUrl = async (part, ms = 10000) => {
  await page.waitForFunction((p) => location.pathname.includes(p), { timeout: ms }, part);
  await pause(500);
};
const clickText = async (needle) => {
  const hit = await page.evaluate((n) => {
    const el = [...document.querySelectorAll('button, a, [role="button"]')].find(
      (x) => x.innerText && x.innerText.trim().includes(n)
    );
    if (!el) return false;
    el.click();
    return true;
  }, needle);
  if (!hit) throw new Error('no clickable element containing "' + needle + '"');
  await pause(500);
};

try {
  console.log('\n== warm the service worker ==');
  await page.goto(BASE, { waitUntil: 'networkidle2' });
  await waitFor('Shree Ganesh Traders');
  const swReady = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready.catch(() => null);
    return Boolean(reg);
  });
  check('service worker registered', swReady);

  // visit the two routes so their chunks are definitely in the cache
  await page.goto(BASE + '/bill/new', { waitUntil: 'networkidle2' });
  await waitFor('Current Bill');
  await page.goto(BASE + '/bills', { waitUntil: 'networkidle2' });
  await waitFor('Today');
  await pause(1500); // let workbox finish precaching

  console.log('\n== build a bill, then pull the plug ==');
  await page.goto(BASE + '/bill/new', { waitUntil: 'networkidle2' });
  await waitFor('Current Bill');
  await page.evaluate(() => {
    const t = [...document.querySelectorAll('[role="button"]')].find((el) =>
      el.innerText.includes('Steel Plate')
    );
    if (t) t.click();
  });
  await pause(400);
  check('item added while online', (await text()).includes('Steel Plate'));

  await page.setOfflineMode(true);
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  await pause(500);
  check('offline strip appears on Make Bill', (await text()).includes('Offline'), (await text()).slice(0, 220));

  await clickText('Save Bill');
  await waitUrl('/bill/offline/', 12000);
  const receipt = await text();
  check('queued receipt opened with no network', receipt.includes('Queued'), receipt.slice(0, 250));
  check('queued receipt names the item', receipt.includes('Steel Plate'));
  check('queued receipt priced on the phone', receipt.includes('\u20B9140'), receipt.slice(0, 350));
  check('queued receipt shows the shop header', receipt.includes('SHREE GANESH TRADERS'));
  check('bill number marked pending', receipt.includes('PENDING'), receipt.slice(0, 200));

  // keep the queued record so we can replay it at the API later
  const queued = await page.evaluate(() => JSON.parse(localStorage.getItem('chitti.queue') || '[]')[0] || null);
  const shopId = await page.evaluate(() => localStorage.getItem('chitti.shopId') || '');
  check('bill is in the local queue', Boolean(queued && queued.clientId), queued);

  console.log('\n== reconnect and sync ==');
  await page.setOfflineMode(false);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await pause(3000);

  await page.goto(BASE + '/bills', { waitUntil: 'networkidle2' });
  await waitFor('Today', 12000);
  await pause(1500);
  const bills = await text();
  check('the offline bill reached the server', bills.includes('\u20B9140'), bills.slice(0, 500));
  check('nothing left in the queue', !bills.includes('waiting to sync'), bills.slice(0, 300));

  const queueLeft = await page.evaluate(() => JSON.parse(localStorage.getItem('chitti.queue') || '[]').length);
  check('local queue emptied', queueLeft === 0, queueLeft);

  console.log('\n== sync is idempotent ==');
  const hdrs = { 'content-type': 'application/json', authorization: 'Bearer ' + TOKEN, 'x-shop-id': shopId };
  const countBills = async () => {
    const r = await fetch(API + '/bills?limit=1', { headers: hdrs });
    if (!r.ok) return null;
    const d = await r.json();
    return d.total ?? d.meta?.total ?? null;
  };
  const before = await countBills();
  check('bill list reachable', typeof before === 'number', before);

  if (typeof before === 'number' && queued) {
    const { shopId: _s, snapshot: _n, ...body } = queued;
    const res = await fetch(API + '/bills/sync', {
      method: 'POST',
      headers: hdrs,
      body: JSON.stringify({ bills: [body] }),
    });
    const out = await res.json().catch(() => null);
    check('replaying the same clientId is accepted', res.ok, res.status);
    const dup = out?.results?.[0]?.status ?? out?.results?.[0]?.duplicate;
    check('server calls the replay a duplicate', dup === 'duplicate' || dup === true, out);
    const after = await countBills();
    check('no second bill was written', after === before, { before, after });
  }

  console.log('\n== page errors ==');
  const real = errors.filter((e) => !e.includes('ERR_INTERNET_DISCONNECTED'));
  check('no uncaught errors', real.length === 0, real.slice(0, 4));
} catch (err) {
  fail += 1;
  console.log('  FAIL run aborted:', err.message);
  console.log('  url:', page.url());
  if (errors.length) console.log('  page errors:\n' + errors.slice(0, 6).join('\n'));
  try {
    console.log('  page text:\n' + (await text()).slice(0, 700));
  } catch {
    /* page gone */
  }
} finally {
  await browser.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
}
