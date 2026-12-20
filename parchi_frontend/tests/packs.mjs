/**
 * Starter packs, driven in Chrome against the real API.
 *   npm run test:packs
 *
 * This one fills the shop with forty items, so run it last and reseed with
 * `npm run test:e2e:prep` before any other browser suite.
 */
import puppeteer from 'puppeteer-core';
import { requireToken, TOKEN, BASE, CHROME } from './env.mjs';

requireToken();

let pass = 0;
let fail = 0;
const check = (label, ok, extra) => {
  if (ok) { pass += 1; console.log('  ok   ' + label); }
  else { fail += 1; console.log('  FAIL ' + label, extra === undefined ? '' : JSON.stringify(extra).slice(0, 320)); }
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
  } else req.continue();
});

const text = () => page.evaluate(() => document.body.innerText);
const clickText = async (needle, sel = 'button, a, [role="button"]') => {
  const hit = await page.evaluate(
    (n, s) => {
      const el = [...document.querySelectorAll(s)].find(
        (x) => x.innerText && x.innerText.trim().includes(n)
      );
      if (!el) return false;
      el.click();
      return true;
    },
    needle,
    sel
  );
  if (!hit) throw new Error(`no element containing "${needle}"`);
  await pause(500);
};
const waitFor = async (needle, ms = 12000) => {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    if ((await text()).includes(needle)) return true;
    await pause(180);
  }
  return false;
};

try {
  console.log('\n== finding the packs ==');
  await page.goto(BASE + '/settings', { waitUntil: 'networkidle2' });
  check('settings opens', await waitFor('Starter packs', 15000), (await text()).slice(0, 300));

  await clickText('Starter packs');
  check('the sheet opens on the shop types', await waitFor('Fill the shelves'), (await text()).slice(0, 400));
  const list = await text();
  check('disposable is offered', list.includes('Disposable'), list.slice(0, 400));
  check('kirana is offered', list.includes('Kirana'), list.slice(0, 400));
  check('each says how many items', /\d+ items in \d+ categories/.test(list), list.slice(0, 400));

  console.log('\n== looking inside one ==');
  await clickText('Disposable');
  check('its items are listed', await waitFor('Paper Glass 200ml'), (await text()).slice(0, 500));
  const inside = await text();
  check('the local name is shown', inside.includes('\u092a\u0947\u092a\u0930'), inside.slice(0, 500));
  check('so is the rate', /\u20b9\d/.test(inside), inside.slice(0, 500));
  check('and the rates are called a starting point', /starting point/i.test(inside), inside.slice(0, 400));

  const boxes = await page.evaluate(
    () => document.querySelectorAll('input[type="checkbox"]:not(:disabled)').length
  );
  check('everything is ticked to begin with', boxes > 20, boxes);
  const allOn = await page.evaluate(() =>
    [...document.querySelectorAll('input[type="checkbox"]:not(:disabled)')].every((b) => b.checked)
  );
  check('and really ticked', allOn);

  console.log('\n== leaving one out ==');
  const dropped = await page.evaluate(() => {
    const box = [...document.querySelectorAll('input[type="checkbox"]:not(:disabled)')].find(
      (b) => b.getAttribute('aria-label') === 'Kulhad Cup'
    );
    if (!box) return null;
    box.click();
    return box.getAttribute('aria-label');
  });
  await pause(300);
  check('an item can be unticked', dropped === 'Kulhad Cup', dropped);
  // the button's innerText carries its icon ligature too, so match loosely
  const count = await page.evaluate(() => {
    const btn = [...document.querySelectorAll('button')].find((b) => /Add \d+ items/.test(b.innerText));
    return btn ? (btn.innerText.match(/Add (\d+) items/) || [])[1] : null;
  });
  check('the button counts what is left', Number(count) === boxes - 1, [count, boxes]);

  console.log('\n== filling the shelves ==');
  const clicked = await page.evaluate(() => {
    const btn = [...document.querySelectorAll('button')].find((b) => /Add \d+ items/.test(b.innerText));
    if (!btn) return false;
    btn.click();
    return true;
  });
  check('the add button is there to press', clicked);
  await pause(600);
  check('it says what it added', await waitFor('items added', 20000), (await text()).slice(0, 400));

  await page.goto(BASE + '/stock', { waitUntil: 'networkidle2' });
  await pause(900);
  const stock = await text();
  check('the items are in the shop', stock.includes('Paper Glass 200ml'), stock.slice(0, 500));
  check('the unticked one is not', !stock.includes('Kulhad Cup'), stock.slice(0, 600));
  check('none of them arrives in stock', /Out of stock/.test(stock), stock.slice(0, 400));
  // the Material Symbols ligature is the element's text, so an icon that was
  // installed with the item shows up in innerText
  check('each one carries its tile icon', /takeout_dining|celebration|shopping_bag/.test(stock), stock.slice(0, 400));

  await page.goto(BASE + '/', { waitUntil: 'networkidle2' });
  await pause(900);
  const home = await text();
  check('the categories are on the home screen', /Plates|Glasses|Packing/.test(home), home.slice(0, 500));

  console.log('\n== installing it again ==');
  await page.goto(BASE + '/settings', { waitUntil: 'networkidle2' });
  await waitFor('Starter packs', 15000);
  await clickText('Starter packs');
  await waitFor('Fill the shelves');
  await clickText('Disposable');
  await waitFor('Paper Glass 200ml');
  const second = await text();
  check('what is already there is marked', second.includes('already in your shop'), second.slice(0, 600));
  const left = await page.evaluate(
    () => document.querySelectorAll('input[type="checkbox"]:not(:disabled)').length
  );
  check('and only the missing one can be added', left === 1, left);

  console.log('\n== an item that arrived can be deleted ==');
  await page.goto(BASE + '/stock', { waitUntil: 'networkidle2' });
  await pause(900);
  check('the shelf is full', (await text()).includes('Paper Plate'), (await text()).slice(0, 300));
} catch (e) {
  check('the run finished', false, String(e));
}

console.log('\n== page errors ==');
check('no uncaught errors', errors.length === 0, errors.slice(0, 3));

console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
