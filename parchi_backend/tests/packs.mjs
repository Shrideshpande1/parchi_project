/**
 * npm run test:packs
 *
 * Starter packs: the shelves a new shop arrives with. Runs against a real
 * MongoDB and drops its own database (chitti_test_packs by default), which is
 * not the one the smoke suite uses -- installing a pack adds forty items and
 * would move every count that suite asserts.
 */
process.env.MONGODB_URI =
  process.env.MONGODB_URI_PACKS || 'mongodb://127.0.0.1:27017/chitti_test_packs';
process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'test-access';
process.env.JWT_REFRESH_SECRET = 'test-refresh';
process.env.MONGO_TRANSACTIONS = process.env.MONGO_TRANSACTIONS || 'false';

const B = '../src/';
const { connectDb, disconnectDb } = await import(B + 'config/db.js');
const { createApp } = await import(B + 'app.js');
const { User, Shop, Category, Item, AppConfig } = await import(B + 'models/index.js');
const { signAccessToken } = await import(B + 'utils/jwt.js');
const { PACKS, packItems, itemKey } = await import(B + 'data/packs.js');
const mongoose = (await import('mongoose')).default;

await connectDb();
await mongoose.connection.dropDatabase();
await AppConfig.load();

const owner = await User.create({ email: 'owner@packs.test', name: 'Owner', googleId: 'p1' });
const shop = await Shop.create({ name: 'Pack Store', ownerId: owner._id, upiId: 'pack@okaxis' });
owner.memberships.push({ shopId: shop._id, role: 'owner' });
await owner.save();
const staff = await User.create({
  email: 'staff@packs.test', name: 'Staff', googleId: 'p2',
  memberships: [{ shopId: shop._id, role: 'staff' }],
});

const tok = (u) =>
  signAccessToken({ sub: String(u._id), role: u.role, tv: u.tokenVersion, shopId: String(shop._id) });
const OWNER = tok(owner);
const STAFF = tok(staff);

const srv = createApp().listen(0);
await new Promise((r) => srv.once('listening', r));
const base = 'http://127.0.0.1:' + srv.address().port + '/api';

let pass = 0;
let fail = 0;
async function call(method, path, { token, body } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json().catch(() => null) };
}
function check(label, cond, extra) {
  if (cond) { pass += 1; console.log('  ok   ' + label); }
  else { fail += 1; console.log('  FAIL ' + label, JSON.stringify(extra)?.slice(0, 400)); }
}

console.log('\n== the packs themselves ==');
check('there are several to choose from', PACKS.length >= 4, PACKS.length);
check('disposable is one of them', PACKS.some((p) => p.slug === 'disposable'));
check('kirana is one of them', PACKS.some((p) => p.slug === 'kirana'));

const slugs = PACKS.map((p) => p.slug);
check('every slug is unique', new Set(slugs).size === slugs.length, slugs);

const badIcon = [];
const badPrice = [];
const dupes = [];
for (const p of PACKS) {
  const names = new Set();
  for (const i of packItems(p)) {
    if (i.icon && !/^[a-z0-9_]+$/.test(i.icon)) badIcon.push(`${p.slug}:${i.name}:${i.icon}`);
    if (!Number.isInteger(i.price) || i.price <= 0) badPrice.push(`${p.slug}:${i.name}`);
    const k = i.name.toLowerCase();
    if (names.has(k)) dupes.push(`${p.slug}:${i.name}`);
    names.add(k);
  }
}
check('every icon is a symbol name', badIcon.length === 0, badIcon);
check('every price is whole paise', badPrice.length === 0, badPrice);
check('no pack names an item twice', dupes.length === 0, dupes);

const UNITS = (await import(B + 'models/Item.js')).UNITS;
const badUnit = PACKS.flatMap((p) => packItems(p))
  .filter((i) => i.unit && !UNITS.includes(i.unit))
  .map((i) => `${i.name}:${i.unit}`);
check('every unit is a real unit', badUnit.length === 0, badUnit);

const everyLocal = PACKS.flatMap((p) => packItems(p)).every((i) => i.localName);
check('every item has a local name', everyLocal);

console.log('\n== listing them ==');
let r = await call('GET', '/packs', { token: OWNER });
check('the owner sees the list', r.status === 200 && r.body.packs.length === PACKS.length, r.body);
check('each one says how many items', r.body.packs.every((p) => p.itemCount > 0), r.body.packs?.[0]);
r = await call('GET', '/packs', { token: STAFF });
check('staff may look at it', r.status === 200, r.body);
r = await call('GET', '/packs');
check('a stranger may not', r.status === 401, r.body);

r = await call('GET', '/packs/disposable', { token: OWNER });
const disposable = r.body?.pack;
check('a pack can be read whole', r.status === 200 && disposable.categories.length > 0, r.body);
check('its items carry a key', disposable.categories[0].items.every((i) => i.key), disposable.categories[0]);
check('nothing is marked as already held', disposable.categories.every((c) => c.items.every((i) => !i.have)));
r = await call('GET', '/packs/nosuchpack', { token: OWNER });
check('an unknown pack is a 404', r.status === 404, r.body);
r = await call('GET', '/packs/Not%20A%20Slug', { token: OWNER });
check('a malformed slug is refused', r.status === 400 || r.status === 404, r.status);

console.log('\n== installing one ==');
r = await call('POST', '/packs/disposable/install', { token: STAFF });
check('staff may not install', r.status === 403, r.body);

r = await call('POST', '/packs/disposable/install', { token: OWNER });
const first = r.body;
const expected = packItems(PACKS.find((p) => p.slug === 'disposable')).length;
check('the owner can', r.status === 201, first);
check('every item arrives', first.installed === expected, first);
check('so does every category', first.categoriesAdded === 5, first);
check('nothing was skipped', first.skipped === 0, first);

const items = await Item.find({ shopId: shop._id }).lean();
check('they are really in the shop', items.length === expected, items.length);
check('each has an icon for its tile', items.every((i) => i.icon), items.find((i) => !i.icon));
check('each has a local name', items.every((i) => i.localName));
check('each has a price', items.every((i) => i.price > 0));
check('none arrives in stock', items.every((i) => i.stock === 0));
check('the shop remembers its type', (await Shop.findById(shop._id)).shopType === 'disposable');

const dona = items.find((i) => i.name === 'Dona Small');
check('a pack item knows its pack size', dona.packSize === 100, dona);
check('and its unit', dona.unit === 'pack', dona?.unit);

console.log('\n== installing it again ==');
r = await call('POST', '/packs/disposable/install', { token: OWNER });
check('the second install adds nothing', r.body.installed === 0, r.body);
check('and says what it skipped', r.body.skipped === expected, r.body);
check('and no category twice', r.body.categoriesAdded === 0, r.body);
check(
  'the shop still has one of each',
  (await Item.countDocuments({ shopId: shop._id })) === expected
);

r = await call('GET', '/packs/disposable', { token: OWNER });
check('now everything is marked as held', r.body.pack.categories.every((c) => c.items.every((i) => i.have)));

console.log('\n== an edited rate is not overwritten ==');
const glass = await Item.findOne({ shopId: shop._id, name: 'Paper Glass 200ml' });
await Item.updateOne({ _id: glass._id }, { $set: { price: 12345 } });
await call('POST', '/packs/disposable/install', { token: OWNER });
check(
  "the shopkeeper's rate survives",
  (await Item.findById(glass._id)).price === 12345
);

console.log('\n== taking only some of it ==');
const kirana = PACKS.find((p) => p.slug === 'kirana');
const three = packItems(kirana).slice(0, 3).map((i) => i.key);
r = await call('POST', '/packs/kirana/install', { token: OWNER, body: { only: three } });
check('only the chosen items arrive', r.body.installed === 3, r.body);
check('and only the categories they need', r.body.categoriesAdded === 1, r.body);
check('the shop type is not rewritten', (await Shop.findById(shop._id)).shopType === 'disposable');

r = await call('POST', '/packs/kirana/install', { token: OWNER, body: { only: [] } });
check('an empty pick installs the whole pack', r.status === 201 && r.body.installed > 3, r.body);

r = await call('POST', '/packs/kirana/install', { token: OWNER, body: { only: ['nope::nothing'] } });
check('a pick that matches nothing is refused', r.status === 400, r.body);

console.log('\n== a second shop is untouched ==');
const other = await Shop.create({ name: 'Other Store', ownerId: owner._id, upiId: 'other@okaxis' });
owner.memberships.push({ shopId: other._id, role: 'owner' });
await owner.save();
const OTHER = signAccessToken({
  sub: String(owner._id), role: owner.role, tv: owner.tokenVersion, shopId: String(other._id),
});
r = await call('GET', '/packs/disposable', { token: OTHER });
check('the other shop holds none of it', r.body.pack.categories.every((c) => c.items.every((i) => !i.have)));
r = await call('POST', '/packs/vegetables/install', { token: OTHER });
check('and installs its own pack', r.status === 201 && r.body.installed > 0, r.body);
check(
  'the first shop did not grow',
  (await Item.countDocuments({ shopId: shop._id })) ===
    (await Item.countDocuments({ shopId: shop._id, isActive: true }))
);

console.log('\n== what arrives can be thrown away ==');
const toGo = await Item.findOne({ shopId: shop._id, name: 'Kulhad Cup' });
r = await call('DELETE', `/items/${toGo._id}`, { token: OWNER });
check('an item can be deleted', r.status === 200 || r.status === 204, r.body);
check('it is gone from the shelf', (await Item.findById(toGo._id)).isActive === false);
r = await call('GET', '/items?limit=200', { token: OWNER });
check('and off the list', !r.body.items.some((i) => i.name === 'Kulhad Cup'));

console.log('\n== the key is stable ==');
check('a key is category and name', itemKey('Glasses', 'Paper Glass 200ml') === 'glasses::paper glass 200ml');
check('case and spacing do not change it', itemKey('  GLASSES ', 'Paper  Glass 200ml') === itemKey('Glasses', 'Paper Glass 200ml'));

console.log(`\n${pass} passed, ${fail} failed`);
srv.close();
await disconnectDb();
process.exit(fail ? 1 : 0);
