/**
 * Today's rate and goods sold by weight, driven in Chrome against the real API.
 *   npm run test:bill
 */
import puppeteer from 'puppeteer-core';
import { requireToken, TOKEN, BASE, CHROME, API } from './env.mjs';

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
const clickText = async (needle, tag = 'button, a, [role="button"]') => {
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
    tag
  );
  if (!hit) throw new Error(`no element containing "${needle}"`);
  await pause(450);
};
const padType = async (keys) => {
  for (const k of keys) {
    await page.evaluate((key) => {
      const el = [...document.querySelectorAll('button')].find(
        (b) => b.getAttribute('aria-label') === key
      );
      el?.click();
    }, k);
    await pause(120);
  }
};
/** Types into the search box the way a person does, and waits out the debounce. */
const searchFor = async (q) => {
  await page.evaluate(() => {
    const el = document.querySelector('input[type="search"]');
    if (el) {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(el, '');
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.focus();
    }
  });
  if (q) await page.type('input[type="search"]', q, { delay: 20 });
  await pause(700);
};
const gridText = () =>
  page.evaluate(() => {
    const tiles = [...document.querySelectorAll('[role="button"]')];
    return tiles.map((t) => t.innerText || '').join(' | ');
  });

const waitFor = async (needle, ms = 10000) => {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    if ((await text()).includes(needle)) return true;
    await pause(180);
  }
  return false;
};

try {
  console.log('\n== a shop that sells by weight ==');
  await page.goto(BASE + '/bill/new', { waitUntil: 'networkidle2' });
  await waitFor('Current Bill', 15000);
  await pause(600);
  check('the kg item is on the grid', (await text()).includes('Tomato'), (await text()).slice(0, 300));

  // tapping a kg tile must ask for the weight, not add one kilo
  await clickText('Tomato', '[role="button"]');
  await pause(500);
  const asked = await text();
  check('tapping it asks how much', /How much/i.test(asked), asked.slice(0, 260));

  await padType(['1', '.', '5']);
  check('the pad shows 1.5', (await text()).includes('1.5'), (await text()).slice(0, 220));
  await clickText('Add');
  await pause(600);

  const cart = await text();
  check('1.5 kg is in the bill', /1\.5\s*kg/.test(cart), cart.slice(0, 400));
  check('1.5 kg at \u20b940 is \u20b960', cart.includes('\u20B960'), cart.slice(0, 400));

  console.log("\n== today's rate ==");
  // the price on the line is the control: tap it, type the new rate
  await page.evaluate(() => {
    const el = [...document.querySelectorAll('button')].find((b) => b.innerText.trim().startsWith('\u20B940'));
    el?.click();
  });
  await pause(500);
  const rate = await text();
  check("the rate pad opens on today's rate", /Today's rate/i.test(rate), rate.slice(0, 260));
  check('it shows the shop rate for reference', /Shop rate/i.test(rate), rate.slice(0, 260));
  check('it says the shop price is untouched', /shop rate stays|stays as it is/i.test(rate), rate.slice(0, 400));

  await padType(['5', '0']);
  await clickText('Done');
  await pause(700);

  const repriced = await text();
  check('the new rate is on the line', repriced.includes('\u20B950'), repriced.slice(0, 400));
  check('1.5 kg at \u20b950 is \u20b975', repriced.includes('\u20B975'), repriced.slice(0, 400));
  check('a way back to the shop rate is offered', /reset to/i.test(repriced), repriced.slice(0, 400));

  console.log('\n== it reaches the server, the catalogue does not move ==');
  await clickText('Save Bill');
  const onReceipt = await waitFor('SHREE GANESH TRADERS', 15000);
  check('the receipt opens', onReceipt, page.url());

  const receipt = await text();
  check('the receipt charges the typed rate', receipt.includes('\u20B950'), receipt.slice(0, 500));
  check('the receipt shows the quantity as 1.5', /1\.5/.test(receipt), receipt.slice(0, 500));
  check('the receipt total is \u20b975', receipt.includes('\u20B975'), receipt.slice(0, 500));
  check('the shop rate is struck through beside it', receipt.includes('\u20B940'), receipt.slice(0, 500));

  const item = await page.evaluate(
    (api, tok) =>
      fetch(api + '/items?q=Tomato', {
        headers: { authorization: 'Bearer ' + tok, 'x-shop-id': localStorage.getItem('chitti.shopId') || '' },
      })
        .then((r) => r.json())
        .then((d) => d.items?.[0]),
    API,
    TOKEN
  );
  check('the shop price is still \u20b940', item?.price === 4000, item);
  check('stock dropped by exactly 1.5 (25 -> 23.5)', item?.stock === 23.5, item?.stock);

  console.log('\n== counted goods are unchanged ==');
  await page.goto(BASE + '/bill/new', { waitUntil: 'networkidle2' });
  await waitFor('Current Bill', 15000);
  await pause(500);
  await clickText('Steel Glass', '[role="button"]');
  await pause(500);
  const counted = await text();
  check('tapping a piece item adds one straight away', counted.includes('Steel Glass'), counted.slice(0, 300));
  check('no quantity pad for a counted item', !/How much/i.test(counted), counted.slice(0, 260));

  console.log('\n== billing past the stock on hand ==');
// This is what crashed the page: a line over its stock made the stock-warning
// selector return fresh objects on every read, so React never settled.
await page.goto(BASE + '/bill/new', { waitUntil: 'networkidle2' });
await waitFor('Current Bill', 15000);
await pause(500);
// Steel Glass has 4 in stock; tap it well past that
for (let i = 0; i < 7; i += 1) {
  await clickText('Steel Glass', '[role="button"]');
}
await pause(1200);
const over = await text();
check('the over-stock line is still on screen', over.includes('Steel Glass'), over.slice(0, 300));
check('it warns how many are left', /only\s*4\s*left/i.test(over), over.slice(0, 400));
check('the page did not fall over', !/Maximum update depth/i.test(over), over.slice(0, 300));
check(
  'no render loop',
  !errors.some((e) => /Maximum update depth/i.test(e)),
  errors.slice(0, 3)
);
check('and it can still be saved', await page.evaluate(() =>
  Boolean([...document.querySelectorAll('button')].find((b) => b.innerText.includes('Save Bill')))
));

console.log('\n== searching the way people type ==');
try {
  await page.goto(BASE + '/bill/new', { waitUntil: 'networkidle2' });
  await waitFor('Current Bill', 15000);
  await pause(600);

  await searchFor('galss');
  const typo = await gridText();
  check('a typo still finds the glasses', /Glass/.test(typo), typo.slice(0, 300));

  await searchFor('gilas');
  const spelt = await gridText();
  check('the hindi spelling finds them too', /Glass/.test(spelt), spelt.slice(0, 300));

  await searchFor('\u091F\u092E\u093E\u091F\u0930');
  const deva = await gridText();
  check('typing the hindi name finds the item', /Tomato/.test(deva), deva.slice(0, 300));

  await searchFor('tamatar');
  const roman = await gridText();
  check('and so does that name typed in latin', /Tomato/.test(roman), roman.slice(0, 300));

  await searchFor('200');
  const size = await gridText();
  check('a size finds the pack', /200ml/.test(size), size.slice(0, 300));

  await searchFor('zzzqqq');
  const none = await gridText();
  check('nothing like it finds nothing', !/Glass|Plate|Tomato/.test(none), none.slice(0, 300));

  await searchFor('');
  await pause(400);
  const back = await gridText();
  check('clearing it brings the shelf back', /Glass/.test(back) && /Plate/.test(back), back.slice(0, 300));
} catch (e) {
  check('search section ran', false, String(e));
}

console.log('\n== page errors ==');
  check('no uncaught errors', errors.length === 0, errors.slice(0, 3));
} catch (err) {
  fail += 1;
  console.log('  FAIL run aborted:', err.message);
  console.log('  url:', page.url());
  console.log('  page text:\n' + (await text().catch(() => '')).slice(0, 800));
}

console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
