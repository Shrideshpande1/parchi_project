/**
 * Prepares a clean slate for the browser tests.
 *
 * Drops and reseeds the chitti_e2e database, then mints an owner token and a
 * superadmin token and writes them to tests/.e2e.json, which the front-end
 * suites read. The UI tests assert absolute figures (bill Dec'26/001, stock
 * 42 -> 40, today's total), so they only hold on a freshly seeded database --
 * run this before every browser run.
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/chitti_e2e';
process.env.JWT_ACCESS_SECRET = 'e2e-access';
process.env.JWT_REFRESH_SECRET = 'e2e-refresh';

const B = '../src/';
const { connectDb, disconnectDb } = await import(B + 'config/db.js');
const { User, Shop, Category, Item, AppConfig } = await import(B + 'models/index.js');
const { signAccessToken } = await import(B + 'utils/jwt.js');
const mongoose = (await import('mongoose')).default;

await connectDb();
await mongoose.connection.dropDatabase();
await AppConfig.load();

const owner = await User.create({ email: 'e2e.owner@test.com', name: 'E2E Owner', googleId: 'e2e-1' });
const shop = await Shop.create({
  name: 'Shree Ganesh Traders',
  ownerId: owner._id,
  address: 'Shop 4, Market Yard, Pune',
  phone: '9823011223',
  upiId: 'shreeganesh@okaxis',
});
owner.memberships.push({ shopId: shop._id, role: 'owner' });
await owner.save();

const glass = await Category.create({ shopId: shop._id, name: 'Glass', localName: 'ग्लास', sortOrder: 0 });
const plate = await Category.create({ shopId: shop._id, name: 'Plate', localName: 'ताट', sortOrder: 1 });

await Item.insertMany([
  { shopId: shop._id, categoryId: glass._id, name: 'Paper Glass 200ml', price: 6000, unit: 'pack', packSize: 50, stock: 42 },
  { shopId: shop._id, categoryId: glass._id, name: 'Steel Glass', price: 9500, unit: 'piece', stock: 4, lowStockAt: 5 },
  { shopId: shop._id, categoryId: plate._id, name: 'Paper Plate', price: 4500, unit: 'pack', packSize: 25, stock: 30 },
  { shopId: shop._id, categoryId: plate._id, name: 'Steel Plate', price: 14000, unit: 'piece', stock: 19 },
  // sold by weight, so the quantity pad and the daily rate can be exercised
  { shopId: shop._id, categoryId: glass._id, name: 'Tomato', localName: 'टमाटर', price: 4000, unit: 'kg', stock: 25 },
]);

const admin = await User.create({
  email: 'e2e.admin@test.com',
  name: 'E2E Admin',
  googleId: 'e2e-admin',
  role: 'superadmin',
});

const out = {
  ownerId: String(owner._id),
  shopId: String(shop._id),
  token: signAccessToken({ sub: String(owner._id), shopId: String(shop._id), role: 'user', tv: 0 }),
  adminToken: signAccessToken({ sub: String(admin._id), role: 'superadmin', tv: admin.tokenVersion }),
  mintedAt: new Date().toISOString(),
};

const here = dirname(fileURLToPath(import.meta.url));
writeFileSync(join(here, '.e2e.json'), JSON.stringify(out, null, 2));
console.log(JSON.stringify({ ownerId: out.ownerId, shopId: out.shopId, wrote: 'tests/.e2e.json' }));
await disconnectDb();
