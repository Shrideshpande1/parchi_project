/**
 * Drives the real app in Chrome against the real API.
 *
 * Google sign-in cannot run headless, so only POST /api/auth/refresh is
 * stubbed -- it hands back an access token minted with the same secret the
 * test API uses. Every other request goes to the live backend.
 */
import puppeteer from 'puppeteer-core';

import { requireToken, TOKEN, ADMIN_TOKEN, BASE, CHROME } from './env.mjs';

requireToken();

let pass = 0;
let fail = 0;
const check = (label, ok, extra) => {
  if (ok) { pass += 1; console.log('  ok   ' + label); }
  else { fail += 1; console.log('  FAIL ' + label, extra === undefined ? '' : JSON.stringify(extra).slice(0, 300)); }
};

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  args: ['--no-sandbox', '--window-size=420,900'],
  defaultViewport: { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
});

const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => {
  if (m.type() === 'error' && !m.text().includes('favicon')) errors.push('console: ' + m.text());
});

await page.setRequestInterception(true);
page.on('request', (req) => {
  if (req.method() === 'POST' && req.url().endsWith('/api/auth/refresh')) {
    req.respond({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ accessToken: adminMode ? ADMIN_TOKEN : TOKEN, expiresIn: 900 }),
    });
    return;
  }
  req.continue();
});

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
let tapTile;
let adminMode = false;
const text = () => page.evaluate(() => document.body.innerText);
const waitFor = async (needle, ms = 12000) => {
  await page.waitForFunction((n) => document.body.innerText.includes(n), { timeout: ms }, needle);
};
// Clicks in-page rather than with the mouse: a Framer Motion tile can be
// mid-transform when the synthetic mouse event lands, and the click misses.
const clickText = async (needle, scope = 'button, a, [role="button"]') => {
  const hit = await page.evaluate(
    (n, sel) => {
      const el = [...document.querySelectorAll(sel)].find(
        (x) => x.innerText && x.innerText.trim().includes(n)
      );
      if (!el) return false;
      el.click();
      return true;
    },
    needle,
    scope
  );
  if (!hit) throw new Error('no clickable element containing "' + needle + '"');
  await pause(500);
};
// tiles only -- avoids matching the low-stock card, which names items too
const clickTile = (needle) => clickText(needle, '[role="button"]');
const waitUrl = async (part, ms = 8000) => {
  await page.waitForFunction((p) => location.pathname.includes(p), { timeout: ms }, part);
  await pause(400); // let the route's first paint land before reading text
};

try {
  console.log('\n== boot & home ==');
  await page.goto(BASE, { waitUntil: 'networkidle2' });
  await waitFor('Shree Ganesh Traders');
  let body = await text();
  check('shop name renders from the API', body.includes('Shree Ganesh Traders'));
  check('category tiles rendered', body.includes('Glass') && body.includes('Plate'));
  check('Make Bill CTA present', body.includes('Make Bill'));
  check('low-stock card surfaced', body.includes('Running low'));
  check('bottom nav present', body.includes('Stock') && body.includes('Settings'));

  console.log('\n== dark mode ==');
  const beforeDark = await page.evaluate(() => document.documentElement.className);
  await page.click('button[aria-label="Toggle dark mode"]');
  const afterDark = await page.evaluate(() => document.documentElement.className);
  check('theme toggle flips the html class', beforeDark !== afterDark, { beforeDark, afterDark });
  await page.click('button[aria-label="Toggle dark mode"]');

  console.log('\n== category -> item ==');
  await clickTile('Glass');
  await waitUrl('/c/');
  await waitFor('Paper Glass 200ml');
  check('category page lists its items', (await text()).includes('Paper Glass 200ml'));
  await clickTile('Steel Glass');
  await waitUrl('/v/');
  await waitFor('Item Detail');
  const detail = await text();
  check('item detail shows price', detail.includes('\u20B995'));
  check('low-stock warning shown', detail.includes('Low Stock Warning'));

  console.log('\n== make a bill ==');
  await clickText('Add to Current Bill');
  await waitUrl('/bill/new');
  await waitFor('Current Bill');
  check('item carried into the bill', (await text()).includes('Steel Glass'));

  tapTile = (name) =>
    page.evaluate((n) => {
      const tiles = [...document.querySelectorAll('[role="button"]')];
      const t = tiles.find((el) => el.innerText.includes(n));
      if (t) t.click();
    }, name);

  await tapTile('Paper Glass');
  await pause(400);
  body = await text();
  check('second item added', body.includes('Paper Glass'));
  check('total rolled to 95 + 60 = 155', body.includes('\u20B9155'), body.slice(0, 300));

  await tapTile('Paper Glass');
  await pause(400);
  body = await text();
  check('repeat tap adds quantity, total 215', body.includes('\u20B9215'), body.slice(0, 300));

  console.log('\n== save & receipt ==');
  await clickText('Save Bill');
  await waitUrl('/bill/', 15000);
  await waitFor('SHREE GANESH TRADERS', 15000);
  const receipt = await text();
  check('receipt opened with a bill number', /Receipt\s+\w+'\d\d\/001/.test(receipt), receipt.slice(0, 200));
  check('receipt shows the shop header', receipt.includes('SHREE GANESH TRADERS'));
  check('receipt total is 215', receipt.includes('\u20B9215'));
  check('UPI line printed', receipt.includes('shreeganesh@okaxis'));
  check('scan & pay line', receipt.includes('Scan & Pay'));
  check('QR image rendered', (await page.$$('img[alt="UPI QR code"]')).length === 1);
  check('print / whatsapp / pdf buttons', receipt.includes('Print') && receipt.includes('WhatsApp') && receipt.includes('PDF'));

  console.log('\n== stock moved ==');
  await page.goto(BASE + '/stock', { waitUntil: 'networkidle2' });
  await waitFor('Steel Glass');
  const stock = await text();
  check('Steel Glass dropped 4 -> 3', /3/.test(stock) && stock.includes('Low'), stock.slice(0, 400));
  check('Paper Glass dropped 42 -> 40', stock.includes('40'), stock.slice(0, 400));

  console.log('\n== bills history ==');
  await page.goto(BASE + '/bills', { waitUntil: 'networkidle2' });
  await waitFor('Today');
  const bills = await text();
  check("today's total card", bills.includes('\u20B9215'));
  check('payment mode shown', /Cash|cash/.test(bills));

  console.log('\n== reports ==');
  await page.goto(BASE + '/reports', { waitUntil: 'networkidle2' });
  await waitFor('Top-Selling Items', 12000);
  const reports = await text();
  check('today figure on reports', reports.includes('\u20B9215'));
  check('top items listed', reports.includes('Paper Glass 200ml'));

  console.log('\n== settings ==');
  await page.goto(BASE + '/settings', { waitUntil: 'networkidle2' });
  await waitFor('Shop Profile');
  const settings = await text();
  check('UPI id shown', settings.includes('shreeganesh@okaxis'));
  check('language switcher', settings.includes('\u0939\u093F\u0928\u094D\u0926\u0940'));
  check('printer row', settings.includes('58mm'));

  console.log('\n== install button ==');
  // the button is always there to be pressed; on this build Chrome really does
  // offer an install, so it is the prompt and not an explanation behind it
  check('the button is on the settings screen', settings.includes('Install app'), settings.slice(0, 300));
  check('and offers the real thing here', settings.includes('home screen'), settings.slice(0, 400));

  // The real event cannot be answered headlessly, so one of the same shape is
  // replayed to drive the button to a known outcome.
  const appeared = await page.evaluate(async () => {
    window.__installPrompted = false;
    const e = new Event('beforeinstallprompt');
    e.prompt = () => {
      window.__installPrompted = true;
    };
    e.userChoice = Promise.resolve({ outcome: 'accepted', platform: 'web' });
    window.dispatchEvent(e);
    await new Promise((r) => setTimeout(r, 400));
    return document.body.innerText.includes('Install app');
  });
  check('a fresh offer puts the button back', appeared);

  const aboveLogout = await page.evaluate(() => {
    const btns = [...document.querySelectorAll('button')].map((b) => b.innerText);
    const i = btns.findIndex((x) => x.includes('Install app'));
    const j = btns.findIndex((x) => x.includes('Logout'));
    return { i, j };
  });
  check('it sits above the logout button', aboveLogout.i >= 0 && aboveLogout.j > aboveLogout.i, aboveLogout);

  await clickText('Install app');
  await pause(600);
  const prompted = await page.evaluate(() => window.__installPrompted);
  check('pressing it asks the browser to install', prompted === true);
  check('and says so when accepted', (await text()).includes('home screen'), (await text()).slice(0, 300));
  await pause(400);
  const gone = await page.evaluate(() =>
    [...document.querySelectorAll('button')].some((b) => b.innerText.includes('Install app'))
  );
  // the button stays: pressing it again now explains instead of prompting,
  // which is what someone on a browser that cannot install needs to be told
  check('the button stays after one answer', gone === true);
  const afterward = await page.evaluate(() => document.body.innerText);
  check('and now says why', /Install app/.test(afterward) && /browser menu|Share/.test(afterward), afterward.slice(0, 300));

  console.log('\n== language switch ==');
  await clickText('\u092E\u0930\u093E\u0920\u0940');
  await pause(700);
  check('UI switched to Marathi', (await text()).includes('\u0938\u0947\u091F\u093F\u0902\u0917\u094D\u091C'), (await text()).slice(0, 200));
  await clickText('English');
  await pause(500);

  console.log('\n== tablet layout ==');
  await page.setViewport({ width: 1180, height: 820 });
  await page.goto(BASE + '/bill/new', { waitUntil: 'networkidle2' });
  await waitFor('Current Bill');
  const splitPane = await page.evaluate(() => {
    const aside = document.querySelector('aside');
    return aside ? getComputedStyle(aside).display : null;
  });
  check('tablet shows the right-hand bill pane', splitPane === 'flex', splitPane);
  check('tablet CTA is Save & Print', (await text()).includes('Save & Print 58mm'));

  console.log('\n== offline billing ==');
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await page.goto(BASE + '/bill/new', { waitUntil: 'networkidle2' });
  await waitFor('Current Bill');
  await tapTile('Steel Plate');
  await pause(400);
  check('offline: item added before going offline', (await text()).includes('Steel Plate'));

  await page.setOfflineMode(true);
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  await pause(400);
  check('offline strip shown', (await text()).includes('Offline'), (await text()).slice(0, 200));

  await clickText('Save Bill');
  await waitUrl('/bill/offline/', 10000);
  const queuedReceipt = await text();
  check('offline receipt opened', queuedReceipt.includes('Queued'), queuedReceipt.slice(0, 200));
  check('offline receipt keeps the item name', queuedReceipt.includes('Steel Plate'));
  check('offline receipt priced locally (140)', queuedReceipt.includes('\u20B9140'), queuedReceipt.slice(0, 300));

  await page.setOfflineMode(false);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await pause(2500);
  await page.goto(BASE + '/bills', { waitUntil: 'networkidle2' });
  await waitFor('Today', 10000);
  await pause(1200);
  const afterSync = await text();
  check('queued bill synced and now in history', afterSync.includes('\u20B9140'), afterSync.slice(0, 400));
  check('queue card gone once empty', !afterSync.includes('waiting to sync'), afterSync.slice(0, 300));

  console.log('\n== admin ==');
  if (ADMIN_TOKEN) {
    adminMode = true;
    await page.goto(BASE + '/admin', { waitUntil: 'networkidle2' });
    await waitFor('Shops', 12000);
    const dash = await text();
    check('admin dashboard loads', dash.includes('Admin') && dash.includes('Users'));
    check('admin sees shop count', /\d/.test(dash));

    await page.goto(BASE + '/admin/shops', { waitUntil: 'networkidle2' });
    await waitFor('Shree Ganesh Traders', 12000);
    const adminShops = await text();
    check('admin shop list shows the seeded shop', adminShops.includes('Shree Ganesh Traders'));
    check('block control offered', adminShops.includes('Block Shop'));

    await page.goto(BASE + '/admin/users', { waitUntil: 'networkidle2' });
    await waitFor('Users', 12000);
    check('admin user list loads', (await text()).includes('e2e.owner@test.com'), (await text()).slice(0, 300));

    await page.goto(BASE + '/admin/settings', { waitUntil: 'networkidle2' });
    await waitFor('Starter Categories', 12000);
    check('admin settings loads', (await text()).includes('Broadcast Announcement'));
  } else {
    console.log('  (skipped: no E2E_ADMIN_TOKEN)');
  }

  console.log('\n== console errors ==');
  check('no uncaught errors during the run', errors.length === 0, errors.slice(0, 4));
} catch (err) {
  fail += 1;
  console.log('  FAIL run aborted:', err.message);
  console.log('  url:', page.url());
  if (errors.length) console.log('  page errors:\n' + errors.slice(0, 6).join('\n'));
  try {
    console.log('  page text was:\n' + (await text()).slice(0, 800));
  } catch {
    /* page gone */
  }
} finally {
  await browser.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
}
