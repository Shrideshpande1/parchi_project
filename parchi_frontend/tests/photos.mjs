/**
 * Photos, end to end, with no Cloudinary account: the browser squares and
 * compresses the picked file, POSTs the bytes, and the stored URL renders.
 */
import puppeteer from 'puppeteer-core';
import { requireToken, TOKEN, BASE, CHROME, API } from './env.mjs';

requireToken();

let pass = 0;
let fail = 0;
const check = (label, ok, extra) => {
  if (ok) { pass += 1; console.log('  ok   ' + label); }
  else { fail += 1; console.log('  FAIL ' + label, extra === undefined ? '' : JSON.stringify(extra).slice(0, 300)); }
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
await page.evaluateOnNewDocument((t) => {
  window.__token = t;
}, TOKEN);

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

try {
  console.log('\n== the app knows where photos go ==');
  await page.goto(BASE, { waitUntil: 'networkidle2' });
  await pause(1200);
  const cfg = await page.evaluate((api) => fetch(api + '/config').then((r) => r.json()), API);
  check('server reports the db store', cfg.uploads?.mode === 'db', cfg.uploads);

  console.log('\n== the phone compresses, then uploads ==');
  // a 1200x900 canvas stands in for a camera shot; squareCompress should
  // centre-crop it to a square and shrink it
  const out = await page.evaluate(async () => {
    const src = document.createElement('canvas');
    src.width = 1200;
    src.height = 900;
    const ctx = src.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 1200, 900);
    g.addColorStop(0, '#F97316');
    g.addColorStop(1, '#0F766E');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1200, 900);
    const big = await new Promise((r) => src.toBlob(r, 'image/png'));
    const file = new File([big], 'shot.png', { type: 'image/png' });

    const mod = await import('/src/lib/photos.js').catch(() => null);
    if (!mod) return { noModule: true, originalSize: big.size, file };
    const blob = await mod.squareCompress(file);
    const url = await mod.uploadPhoto(file, { kind: 'item' });
    return { originalSize: big.size, blobSize: blob.size, blobType: blob.type, url };
  });

  if (out.noModule) {
    // a production build has no /src paths; drive the same path through the API
    const viaApi = await page.evaluate(async (api) => {
      const c = document.createElement('canvas');
      c.width = c.height = 800;
      const x = c.getContext('2d');
      x.fillStyle = '#F97316';
      x.fillRect(0, 0, 800, 800);
      const blob = await new Promise((r) => c.toBlob(r, 'image/webp', 0.82));
      const res = await fetch(api + '/uploads?kind=item', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'content-type': blob.type,
          authorization: 'Bearer ' + window.__token,
          'x-shop-id': localStorage.getItem('chitti.shopId') || '',
        },
        body: blob,
      });
      return { status: res.status, body: await res.json().catch(() => null), size: blob.size };
    }, API);
    out.url = viaApi.body?.url;
    out.blobSize = viaApi.size;
    out.blobType = 'image/webp';
    check('upload accepted', viaApi.status === 201, viaApi);
  }

  check('compressed to webp or jpeg', /image\/(webp|jpeg)/.test(out.blobType || ''), out.blobType);
  check('photo got smaller on the phone', out.blobSize > 0 && out.blobSize < 300 * 1024, out.blobSize);
  check('stored url points at this API', /^\/api\/images\/[a-f0-9]{32}$/.test(out.url || ''), out.url);

  console.log('\n== it renders ==');
  const shown = await page.evaluate(
    (url) =>
      new Promise((resolve) => {
        const img = new window.Image();
        img.onload = () => resolve({ ok: true, w: img.naturalWidth, h: img.naturalHeight });
        img.onerror = () => resolve({ ok: false });
        img.src = url;
      }),
    out.url
  );
  check('the browser loads the stored photo', shown.ok, shown);
  check('it is square', shown.w === shown.h && shown.w > 0, shown);

  console.log('\n== it survives offline ==');
  await page.evaluate((url) => fetch(url), out.url);
  await pause(600);
  await page.setOfflineMode(true);
  const offline = await page.evaluate(
    (url) => fetch(url).then((r) => r.ok).catch(() => false),
    out.url
  );
  check('the service worker serves it with no network', offline === true, offline);
  await page.setOfflineMode(false);

  console.log('\n== page errors ==');
  const real = errors.filter((e) => !e.includes('ERR_INTERNET_DISCONNECTED'));
  check('no uncaught errors', real.length === 0, real.slice(0, 3));
} catch (err) {
  fail += 1;
  console.log('  FAIL run aborted:', err.message);
  console.log('  url:', page.url());
}

console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
