/** Seeds a disposable database and prints the owner's id for the UI test. */
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/chitti_e2e';
process.env.JWT_ACCESS_SECRET = 'e2e-access';
process.env.JWT_REFRESH_SECRET = 'e2e-refresh';

const B = '../src/';
const { connectDb, disconnectDb } = await import(B + 'config/db.js');
const { User, Shop, Category, Item, AppConfig } = await import(B + 'models/index.js');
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
]);

console.log(JSON.stringify({ ownerId: String(owner._id), shopId: String(shop._id) }));
await disconnectDb();
