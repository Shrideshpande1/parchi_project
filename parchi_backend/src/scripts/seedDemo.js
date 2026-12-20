import { connectDb, disconnectDb } from '../config/db.js';
import { User, Shop, Category, Item, AppConfig } from '../models/index.js';

/**
 * npm run seed:demo
 * One demo shop with the catalogue from the product plan, so the UI has
 * tiles to render before any real shop signs up.
 */
const CATALOGUE = [
  ['Glass', [
    ['Paper glass 150 ml', 7000, 'pack', 50, 40],
    ['Steel glass', 6000, 'piece', null, 25],
    ['Foam glass', 9000, 'pack', 50, 12],
    ['Biodegradable glass', 11000, 'pack', 50, 8],
  ]],
  ['Plate', [
    ['Paper plate 10 inch', 4500, 'pack', 25, 30],
    ['Paper plate 7 inch', 3000, 'pack', 25, 18],
    ['Foam plate', 7500, 'pack', 25, 4],
  ]],
  ['Spoon', [
    ['Plastic spoon', 2500, 'pack', 100, 22],
    ['Wooden spoon', 6000, 'pack', 100, 6],
  ]],
  ['Tissue', [['Tissue roll', 3500, 'piece', null, 15]]],
];

async function run() {
  await connectDb();
  await AppConfig.load();

  const email = process.env.DEMO_OWNER_EMAIL || 'demo.shop@example.com';
  let owner = await User.findOne({ email });
  if (!owner) owner = await User.create({ email, name: 'Demo Owner', status: 'invited' });

  let shop = await Shop.findOne({ ownerId: owner._id });
  if (!shop) {
    shop = await Shop.create({
      name: 'Sai Disposables',
      ownerId: owner._id,
      address: 'Shop 3, Market Road, Pune',
      phone: '9876543210',
      upiId: 'saidisposables@okaxis',
      billFooter: 'Kripya bill sambhal kar rakhein',
    });
  }
  if (!owner.membershipFor(shop._id)) {
    owner.memberships.push({ shopId: shop._id, role: 'owner' });
    await owner.save();
  }

  let made = 0;
  for (const [catName, varieties] of CATALOGUE) {
    let cat = await Category.findOne({ shopId: shop._id, name: catName });
    if (!cat) {
      cat = await Category.create({
        shopId: shop._id,
        name: catName,
        sortOrder: CATALOGUE.findIndex(([n]) => n === catName),
      });
    }
    for (const [name, price, unit, packSize, stock] of varieties) {
      const exists = await Item.findOne({ shopId: shop._id, name });
      if (exists) continue;
      await Item.create({
        shopId: shop._id, categoryId: cat._id, name, price, unit, packSize, stock,
      });
      made += 1;
    }
  }

  console.log(`shop:  ${shop.name} (${shop._id})`);
  console.log(`owner: ${owner.email} -- sign in with this Google account`);
  console.log(`items added: ${made}`);
  await disconnectDb();
}

run().catch(async (err) => {
  console.error(err);
  await disconnectDb().catch(() => {});
  process.exit(1);
});
