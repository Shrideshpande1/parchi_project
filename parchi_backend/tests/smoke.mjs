/**
 * npm run test:smoke
 *
 * End-to-end smoke test against a real MongoDB. It drops and rebuilds the
 * database named in MONGODB_URI_TEST (default chitti_test), so never point it
 * at a database that holds real shops.
 *
 * Google sign-in is skipped: the test mints access tokens directly, the same
 * way /api/auth/google does once the ID token checks out.
 */
process.env.MONGODB_URI =
  process.env.MONGODB_URI_TEST || 'mongodb://127.0.0.1:27017/chitti_test';
process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'test-access';
process.env.JWT_REFRESH_SECRET = 'test-refresh';
process.env.SUPER_ADMIN_EMAILS = 'admin@test.com';
process.env.MONGO_TRANSACTIONS = process.env.MONGO_TRANSACTIONS || 'false';

const B = '../src/';
const { connectDb, disconnectDb } = await import(B + 'config/db.js');
const { createApp } = await import(B + 'app.js');
const { User, Shop, Category, Item, Bill, StockMove, AppConfig } = await import(B + 'models/index.js');
const { signAccessToken } = await import(B + 'utils/jwt.js');
const mongoose = (await import('mongoose')).default;

await connectDb();
await mongoose.connection.dropDatabase();
await AppConfig.load();

const owner = await User.create({ email: 'owner@test.com', name: 'Owner', googleId: 'g1' });
const shop = await Shop.create({ name: 'Test Store', ownerId: owner._id, upiId: 'store@okaxis' });
owner.memberships.push({ shopId: shop._id, role: 'owner' });
await owner.save();
const staff = await User.create({ email: 'staff@test.com', name: 'Staff', googleId: 'g2',
  memberships: [{ shopId: shop._id, role: 'staff' }] });
const admin = await User.create({ email: 'admin@test.com', name: 'Admin', googleId: 'g3', role: 'superadmin' });

const tok = (u) => signAccessToken({ sub: String(u._id), role: u.role, tv: u.tokenVersion, shopId: String(shop._id) });
const OWNER = tok(owner), STAFF = tok(staff), ADMIN = signAccessToken({ sub: String(admin._id), role: 'superadmin', tv: 0 });

const srv = createApp().listen(0);
await new Promise(r => srv.once('listening', r));
const base = 'http://127.0.0.1:' + srv.address().port + '/api';

let pass = 0, fail = 0;
async function call(method, path, { token, body } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json().catch(() => null) };
}
function check(label, cond, extra) {
  if (cond) { pass++; console.log('  ok   ' + label); }
  else { fail++; console.log('  FAIL ' + label, JSON.stringify(extra)?.slice(0, 400)); }
}

console.log('\n== catalogue ==');
let r = await call('POST', '/categories', { token: OWNER, body: { name: 'Glass', imageUrl: 'https://x.test/g.webp' } });
check('owner creates category', r.status === 201, r.body);
const catId = r.body?.category?.id;

r = await call('POST', '/categories', { token: STAFF, body: { name: 'Plate' } });
check('staff cannot create category (403)', r.status === 403, r.body);

r = await call('POST', '/items', { token: OWNER, body: { categoryId: catId, price: 7000, unit: 'pack', packSize: 50, stock: 40, imageUrl: 'https://x.test/p.webp' } });
check('item created, name auto-filled', r.status === 201 && r.body.item.name === 'Glass 1', r.body);
check('opening stock = 40', r.body?.item?.stock === 40, r.body?.item);
const itemA = r.body?.item?.id;

r = await call('POST', '/items', { token: OWNER, body: { categoryId: catId, name: 'Steel glass', price: 6000, stock: 3, lowStockAt: 5 } });
const itemB = r.body?.item?.id;
check('second item created', r.status === 201, r.body);

r = await call('GET', '/items?lowStock=true', { token: STAFF });
check('staff reads items; low-stock filter works', r.status === 200 && r.body.items.length === 1 && r.body.items[0].id === itemB, r.body);
check('stockState = low', r.body?.items?.[0]?.stockState === 'low', r.body?.items?.[0]);

r = await call('PATCH', `/items/${itemA}`, { token: STAFF, body: { price: 1 } });
check('staff cannot edit price (403)', r.status === 403, r.body);

console.log('\n== billing ==');
r = await call('POST', '/bills/preview', { token: STAFF, body: { lines: [{ itemId: itemA, qty: 2 }, { itemId: itemA, qty: 1 }], charges: 500, discount: 200 } });
check('preview merges repeat taps into one line', r.body?.lines?.length === 1 && r.body.lines[0].qty === 3, r.body);
check('preview total = 3*7000+500-200', r.body?.total === 21300, r.body);

r = await call('POST', '/bills', { token: STAFF, body: { lines: [{ itemId: itemA, qty: 2 }], paymentMode: 'upi' } });
check('staff can create a bill', r.status === 201, r.body);
const monthLabel = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'Asia/Kolkata' }).format(new Date());
check('bill no format Dec\'26/001', r.body?.bill?.billNo === `${monthLabel}'26/001`, r.body?.bill?.billNo);
check('server priced the bill', r.body?.bill?.total === 14000, r.body?.bill);
check('upi payload present', String(r.body?.upi).startsWith('upi://pay?pa=store@okaxis&pn=Test%20Store'), r.body?.upi);
check('upi amount in rupees', String(r.body?.upi).includes('am=140.00'), r.body?.upi);
const bill1 = r.body?.bill?.id;

r = await call('GET', `/items/${itemA}`, { token: OWNER });
check('stock dropped 40 -> 38', r.body?.item?.stock === 38, r.body?.item);

r = await call('POST', '/bills', { token: STAFF, body: { lines: [{ itemId: itemB, qty: 10 }] } });
check('oversell allowed with a warning', r.status === 201 && r.body.warnings.length === 1 && r.body.warnings[0].code === 'stock_short', r.body);
check('second bill no is /002', r.body?.bill?.billNo?.endsWith('/002'), r.body?.bill?.billNo);
check('stock went negative (-7)', (await call('GET', `/items/${itemB}`, { token: OWNER })).body.item.stock === -7, null);

r = await call('POST', '/bills', { token: STAFF, body: { lines: [{ itemId: itemA, qty: 1 }], discount: 999999 } });
check('discount larger than bill rejected', r.status === 400, r.body);

console.log('\n== ignoring client-sent totals ==');
r = await call('POST', '/bills', { token: STAFF, body: { lines: [{ itemId: itemA, qty: 1, amount: 1 }], itemsTotal: 1, total: 1 } });
check('client totals ignored, server recomputes 7000', r.body?.bill?.total === 7000, r.body?.bill);



console.log('\n== void ==');
r = await call('POST', `/bills/${bill1}/void`, { token: STAFF, body: {} });
check('staff cannot void (403)', r.status === 403, r.body);
r = await call('POST', `/bills/${bill1}/void`, { token: OWNER, body: { reason: 'wrong item' } });
check('owner voids', r.status === 200 && r.body.bill.status === 'void', r.body);
r = await call('GET', `/items/${itemA}`, { token: OWNER });
check('void restored stock (38-1+2=39)', r.body?.item?.stock === 39, r.body?.item);
r = await call('POST', `/bills/${bill1}/void`, { token: OWNER, body: {} });
check('double void rejected', r.status === 409, r.body);

console.log('\n== offline sync idempotency ==');
const batch = { bills: [{ clientId: 'local-abc-1', lines: [{ itemId: itemA, qty: 1 }], createdAt: new Date().toISOString() }] };
r = await call('POST', '/bills/sync', { token: STAFF, body: batch });
check('sync creates the bill', r.body?.synced === 1 && r.body.results[0].duplicate === false, r.body);
const syncedNo = r.body.results[0].billNo;
r = await call('POST', '/bills/sync', { token: STAFF, body: batch });
check('replay is a no-op duplicate', r.body?.results?.[0]?.duplicate === true && r.body.results[0].billNo === syncedNo, r.body);
check('no duplicate bill in db', (await Bill.countDocuments({ clientId: 'local-abc-1' })) === 1);

console.log('\n== stock moves ==');
r = await call('POST', `/items/${itemB}/stock`, { token: OWNER, body: { change: 20, reason: 'restock' } });
check('restock +20', r.body?.item?.stock === 13, r.body?.item);
r = await call('POST', `/items/${itemB}/stock`, { token: OWNER, body: { setTo: 5 } });
check('setTo corrects to 5', r.body?.item?.stock === 5 && r.body.move.reason === 'correction', r.body);
r = await call('POST', `/items/${itemB}/stock`, { token: OWNER, body: { change: -999 } });
check('manual change below zero rejected', r.status === 400, r.body);
r = await call('GET', `/items/${itemB}/moves`, { token: OWNER });
check('move history recorded', r.body?.moves?.length >= 4, r.body?.total);

console.log('\n== reports ==');
r = await call('GET', '/reports/summary?range=today', { token: OWNER });
check('summary excludes void bills', r.status === 200 && r.body.bills === 3, r.body);
check('summary has a day series', Array.isArray(r.body?.series) && r.body.series.length === 1, r.body?.series);
r = await call('GET', '/reports/summary?range=today', { token: STAFF });
check('staff blocked from reports by default', r.status === 403, r.body);
await Shop.updateOne({ _id: shop._id }, { $set: { 'settings.staffCanViewReports': true } });
r = await call('GET', '/reports/summary', { token: STAFF });
check('owner can switch reports on for staff', r.status === 200, r.body);
r = await call('GET', '/reports/top-items?range=month', { token: OWNER });
check('top items ranked by qty', r.body?.items?.[0]?.name === 'Steel glass' && r.body.items[0].qty === 10, r.body?.items);
r = await call('GET', '/reports/low-stock', { token: STAFF });
check('low-stock list open to staff', r.status === 200 && r.body.items.length >= 1, r.body);

console.log('\n== shop isolation ==');
const other = await User.create({ email: 'other@test.com', googleId: 'g4' });
const otherShop = await Shop.create({ name: 'Other', ownerId: other._id });
other.memberships.push({ shopId: otherShop._id, role: 'owner' });
await other.save();
const OTHER = signAccessToken({ sub: String(other._id), role: 'user', tv: 0, shopId: String(otherShop._id) });
r = await call('GET', `/items/${itemA}`, { token: OTHER });
check('another shop cannot read this item (404)', r.status === 404, r.body);
r = await call('GET', '/bills', { token: OTHER });
check('another shop sees no bills', r.body?.bills?.length === 0, r.body);
r = await call('GET', '/items', { token: OWNER, });
const spoof = await fetch(base + '/items', { headers: { authorization: 'Bearer ' + OTHER, 'x-shop-id': String(shop._id) } });
check('x-shop-id spoofing blocked (403)', spoof.status === 403, await spoof.json());

console.log('\n== staff invite ==');
r = await call('POST', '/shops/current/staff', { token: OWNER, body: { email: 'new.staff@test.com' } });
check('invite creates a pending account', r.status === 201 && r.body.staff.status === 'invited', r.body);
r = await call('POST', '/shops/current/staff', { token: OWNER, body: { email: 'new.staff@test.com' } });
check('duplicate invite rejected', r.status === 409, r.body);
r = await call('DELETE', `/shops/current/staff/${owner._id}`, { token: OWNER });
check('owner cannot be removed', r.status === 400, r.body);

console.log('\n== admin ==');
r = await call('GET', '/admin/stats', { token: OWNER });
check('non-admin blocked from /admin', r.status === 403, r.body);
r = await call('GET', '/admin/stats', { token: ADMIN });
check('admin stats', r.status === 200 && r.body.shops.total === 2, r.body);
r = await call('PATCH', `/admin/shops/${shop._id}`, { token: ADMIN, body: { status: 'blocked', reason: 'spam' } });
check('admin blocks a shop', r.body?.shop?.status === 'blocked', r.body);
r = await call('GET', '/items', { token: OWNER });
check('blocked shop locked out', r.status === 403, r.body);
r = await call('GET', '/items', { token: ADMIN + '' });
r = await call('POST', `/admin/impersonate/${shop._id}`, { token: ADMIN });
check('admin impersonates', r.status === 200 && r.body.impersonating === true, r.body);
const IMP = r.body?.accessToken;
r = await call('GET', '/items', { token: IMP });
check('impersonation reaches a blocked shop', r.status === 200, r.body);
r = await call('PATCH', `/admin/shops/${shop._id}`, { token: ADMIN, body: { status: 'active' } });
check('admin unblocks', r.body?.shop?.status === 'active', r.body);
r = await call('PATCH', `/admin/users/${admin._id}`, { token: ADMIN, body: { role: 'user' } });
check('admin cannot demote self', r.status === 400, r.body);
r = await call('PATCH', '/admin/settings', { token: ADMIN, body: { starterCategories: [{ name: 'Glass' }], announcement: { message: 'hi' } } });
check('admin settings saved', r.status === 200 && r.body.settings.starterCategories.length === 1, r.body);
r = await call('GET', '/config');
check('public config exposes starter categories', r.body?.starterCategories?.length === 1 && r.body.announcement?.message === 'hi', r.body);

console.log('\n== new shop setup ==');
const fresh = await User.create({ email: 'fresh@test.com', googleId: 'g5' });
const FRESH = signAccessToken({ sub: String(fresh._id), role: 'user', tv: 0 });
r = await call('GET', '/items', { token: FRESH });
check('no shop yet -> 400 no_shop', r.status === 400 && r.body.error.details?.code === 'no_shop', r.body);
r = await call('POST', '/shops', { token: FRESH, body: { name: 'Fresh Store', upiId: 'fresh@okicici' } });
check('shop created', r.status === 201, r.body);
check('starter categories seeded', (await Category.countDocuments({ shopId: r.body.shop.id })) === 1);
r = await call('POST', '/shops', { token: FRESH, body: { name: 'X', upiId: 'bad-upi' } });
check('bad UPI id rejected', r.status === 400, r.body);

console.log('\n== today\'s rate, for this bill only ==');
r = await call('POST', '/bills', { token: STAFF, body: { lines: [{ itemId: itemA, qty: 1, price: 6000 }] } });
check('staff cannot price by hand by default', r.status === 403, [r.status, r.body]);

r = await call('PATCH', '/shops/current', { token: OWNER, body: { settings: { staffCanChangePrice: true } } });
check('owner can allow it', r.body?.shop?.settings?.staffCanChangePrice === true, r.body?.shop?.settings);

r = await call('POST', '/bills', { token: STAFF, body: { lines: [{ itemId: itemA, qty: 1, price: 6000 }] } });
let L = r.body?.bill?.lines?.[0];
check('the typed rate is charged', r.status === 201 && L?.price === 6000 && L?.amount === 6000, L);
check('the catalogue rate is kept beside it', L?.listPrice === 7000 && L?.priceChanged === true, L);
check('the bill total uses the typed rate', r.body?.bill?.total === 6000, r.body?.bill?.total);

r = await call('GET', `/items/${itemA}`, { token: OWNER });
check('the item price is untouched', r.body?.item?.price === 7000, r.body?.item?.price);

r = await call('POST', '/bills/preview', { token: OWNER, body: { lines: [
  { itemId: itemA, qty: 1, price: 6000 },
  { itemId: itemA, qty: 2, price: 6000 },
  { itemId: itemA, qty: 1 },
] } });
check('same rate merges, a different rate is its own line', r.body?.lines?.length === 2, r.body?.lines);
check('merged line has qty 3', r.body?.lines?.find((l) => l.price === 6000)?.qty === 3, r.body?.lines);
check('preview total is 3x6000 + 7000', r.body?.total === 25000, r.body?.total);

r = await call('PATCH', '/shops/current', { token: OWNER, body: { settings: { staffCanChangePrice: false } } });
check('owner can turn it back off', r.body?.shop?.settings?.staffCanChangePrice === false, r.body?.shop?.settings);

console.log('\n== finding an item ==');
r = await call('POST', '/items', { token: OWNER, body: { categoryId: catId, name: 'Paper Glass', localName: 'पेपर ग्लास', price: 2500, unit: 'pack', packSize: 100, stock: 20, barcode: '8901234567890' } });
const itemLocal = r.body?.item?.id;
check('an item with a local name is created', r.status === 201, r.body);

r = await call('GET', '/items?q=paper', { token: STAFF });
check('search by English name', r.body?.items?.some((i) => i.id === itemLocal), r.body?.items?.map((i) => i.name));

r = await call('GET', `/items?q=${encodeURIComponent('पेपर')}`, { token: STAFF });
check('search by Hindi name', r.body?.items?.some((i) => i.id === itemLocal), r.body?.items?.map((i) => i.name));

r = await call('GET', `/items?q=${encodeURIComponent('ग्लास')}`, { token: STAFF });
check('search by a word inside the local name', r.body?.items?.some((i) => i.id === itemLocal), r.body?.items?.map((i) => i.localName));

r = await call('GET', '/items?q=8901234567890', { token: STAFF });
check('search by barcode', r.body?.items?.some((i) => i.id === itemLocal), r.body?.items?.length);

r = await call('GET', '/items?q=zzzznothing', { token: STAFF });
check('a search with no match is empty, not an error', r.status === 200 && r.body.items.length === 0, r.body?.items?.length);

console.log('\n== goods sold by weight ==');
r = await call('POST', '/items', { token: OWNER, body: { categoryId: catId, name: 'Tomato', price: 4000, unit: 'kg', stock: 10 } });
const itemKg = r.body?.item?.id;
check('a kg item can be created', r.status === 201 && r.body.item.unit === 'kg', r.body?.item);

r = await call('POST', '/bills', { token: OWNER, body: { lines: [{ itemId: itemKg, qty: 1.5 }] } });
let K = r.body?.bill?.lines?.[0];
check('half kilos are allowed', r.status === 201 && K?.qty === 1.5, K);
check('1.5 kg at 40/kg is 60', K?.amount === 6000 && r.body?.bill?.total === 6000, [K?.amount, r.body?.bill?.total]);

r = await call('GET', `/items/${itemKg}`, { token: OWNER });
check('stock keeps the fraction (10 - 1.5)', r.body?.item?.stock === 8.5, r.body?.item?.stock);

r = await call('POST', '/bills', { token: OWNER, body: { lines: [{ itemId: itemKg, qty: 0.25, price: 4500 }] } });
check('a part kilo at a typed rate rounds to whole paise', r.body?.bill?.lines?.[0]?.amount === 1125, r.body?.bill?.lines?.[0]);

r = await call('POST', '/bills', { token: OWNER, body: { lines: [{ itemId: itemA, qty: 1.5 }] } });
check('a counted item refuses half a unit', r.status === 400 && /whole number/.test(r.body?.error?.message || ''), [r.status, r.body?.error?.message]);

r = await call('POST', '/bills', { token: OWNER, body: { lines: [{ itemId: itemKg, qty: 1.2345 }] } });
check('more than 3 decimals is refused', r.status === 400, [r.status, r.body?.error?.message]);

console.log('\n== month rollover ==');
const { allocateBillNo } = await import(B + 'services/bill.service.js');
const jan = new Date('2027-01-15T06:00:00Z');
const a = await allocateBillNo(shop._id, jan);
const b = await allocateBillNo(shop._id, jan);
check("counter resets to 001 in Jan'27", a.billNo === "Jan'27/001" && b.billNo === "Jan'27/002", [a, b]);

srv.close();
console.log(`\n${pass} passed, ${fail} failed`);
await mongoose.connection.dropDatabase();
await disconnectDb();
process.exit(fail ? 1 : 0);
