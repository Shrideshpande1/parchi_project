import 'dotenv/config';
import { connectDb, disconnectDb } from '../config/db.js';
import { User, Shop, Category, Item } from '../models/index.js';
import { applyStock } from '../services/bill.service.js';

/**
 * Fills a shop with a starter catalogue.
 *
 *   node src/scripts/seedCatalogue.js <email> [--dry]
 *
 * Adds only what is missing: an item whose name already exists in that shop is
 * left alone, so running it twice changes nothing. Opening stock goes in as a
 * stock move, the same as adding an item through the app, so the history is
 * not a lie.
 *
 * Prices are paise. Units are mixed on purpose -- kg and litre lines exercise
 * the weight keypad, packs and pieces the stepper.
 */
const CATALOGUE = [
  ['Water', 'पानी', [
    ['Jar 20 Litre', '२० लिटर जार', 4000, 'piece', null, 60, 10],
    ['Bottle 1 Litre', '१ लिटर बाटली', 2000, 'piece', null, 120, 20],
    ['Bottle 500 ml', '५०० मिली बाटली', 1000, 'piece', null, 200, 30],
    ['Bottle 250 ml', '२५० मिली बाटली', 500, 'piece', null, 240, 30],
    ['Water Pouch', 'पाणी पाऊच', 100, 'pack', 50, 40, 10],
    ['Jar Cap', 'जार झाकण', 300, 'pack', 100, 25, 5],
    ['Dispenser Stand', 'डिस्पेंसर स्टँड', 85000, 'piece', null, 6, 2],
  ]],
  ['Cold Drinks', 'थंड पेय', [
    ['Soda 600 ml', 'सोडा', 2000, 'piece', null, 72, 12],
    ['Lemon Soda', 'लिंबू सोडा', 2500, 'piece', null, 60, 12],
    ['Buttermilk 200 ml', 'ताक', 1500, 'piece', null, 48, 10],
    ['Lassi 200 ml', 'लस्सी', 2500, 'piece', null, 36, 8],
    ['Mango Drink', 'आंबा ज्यूस', 2000, 'piece', null, 60, 12],
    ['Energy Drink', 'एनर्जी ड्रिंक', 5000, 'piece', null, 24, 6],
  ]],
  ['Glass & Plate', 'ग्लास व ताट', [
    ['Paper Glass 100ml', 'पेपर ग्लास छोटा', 1800, 'pack', 100, 40, 8],
    ['Paper Glass 150ml', 'पेपर ग्लास मध्यम', 2200, 'pack', 100, 35, 8],
    ['Plastic Glass 200ml', 'प्लास्टिक ग्लास', 3000, 'pack', 100, 30, 6],
    ['Steel Glass', 'स्टील ग्लास', 9500, 'piece', null, 24, 6],
    ['Paper Plate Small', 'पेपर ताट छोटे', 4500, 'pack', 25, 30, 6],
    ['Paper Plate Large', 'पेपर ताट मोठे', 7000, 'pack', 25, 25, 5],
    ['Steel Plate', 'स्टील ताट', 14000, 'piece', null, 18, 5],
    ['Dona Small', 'द्रोण छोटे', 3000, 'pack', 50, 30, 6],
    ['Dona Large', 'द्रोण मोठे', 4500, 'pack', 50, 24, 6],
    ['Spoon Plastic', 'चमचा', 2000, 'pack', 100, 40, 8],
  ]],
  ['Grocery', 'किराणा', [
    ['Sugar', 'साखर', 4800, 'kg', null, 60, 10],
    ['Tea Powder', 'चहा पावडर', 32000, 'kg', null, 15, 3],
    ['Rice', 'तांदूळ', 6500, 'kg', null, 80, 15],
    ['Wheat Flour', 'गव्हाचे पीठ', 4200, 'kg', null, 70, 15],
    ['Tur Dal', 'तूर डाळ', 14000, 'kg', null, 40, 8],
    ['Moong Dal', 'मूग डाळ', 12500, 'kg', null, 30, 6],
    ['Salt', 'मीठ', 2500, 'kg', null, 50, 10],
    ['Groundnut Oil', 'शेंगदाणा तेल', 18000, 'litre', null, 45, 8],
    ['Poha', 'पोहे', 5500, 'kg', null, 35, 8],
    ['Rava', 'रवा', 5000, 'kg', null, 30, 6],
  ]],
  ['Snacks', 'खाऊ', [
    ['Biscuit Parle-G', 'बिस्किट', 1000, 'pack', 12, 60, 12],
    ['Khari', 'खारी', 6000, 'kg', null, 20, 4],
    ['Farsan', 'फरसाण', 24000, 'kg', null, 18, 4],
    ['Chivda', 'चिवडा', 20000, 'kg', null, 16, 4],
    ['Chips Packet', 'चिप्स', 2000, 'piece', null, 80, 15],
    ['Peanut Chikki', 'शेंगदाणा चिक्की', 15000, 'kg', null, 12, 3],
    ['Namkeen Mix', 'नमकीन', 18000, 'kg', null, 15, 3],
  ]],
  ['Household', 'घरगुती', [
    ['Detergent Powder', 'डिटर्जंट पावडर', 11000, 'kg', null, 25, 5],
    ['Bathing Soap', 'अंघोळीचा साबण', 3500, 'piece', null, 60, 12],
    ['Washing Soap', 'कपड्याचा साबण', 3000, 'piece', null, 50, 10],
    ['Phenyl', 'फिनेल', 8000, 'litre', null, 20, 4],
    ['Garbage Bag', 'कचरा पिशवी', 5000, 'pack', 30, 24, 5],
    ['Matchbox', 'काडेपेटी', 200, 'pack', 10, 40, 8],
    ['Candle', 'मेणबत्ती', 1000, 'pack', 6, 30, 6],
    ['Agarbatti', 'अगरबत्ती', 2500, 'pack', 20, 35, 7],
    ['Broom', 'झाडू', 9000, 'piece', null, 12, 3],
    ['Bucket 15 Litre', 'बादली', 18000, 'piece', null, 10, 3],
  ]],
];

async function run() {
  const [email, ...flags] = process.argv.slice(2);
  const dry = flags.includes('--dry');
  if (!email) {
    console.error('usage: node src/scripts/seedCatalogue.js <owner email> [--dry]');
    process.exit(1);
  }

  await connectDb();

  const user = await User.findOne({ email: email.toLowerCase().trim() });
  if (!user) {
    console.error(`No user with ${email}`);
    await disconnectDb();
    process.exit(1);
  }
  const membership = user.memberships.find((m) => m.role === 'owner') || user.memberships[0];
  if (!membership) {
    console.error(`${email} does not own a shop yet`);
    await disconnectDb();
    process.exit(1);
  }
  const shop = await Shop.findById(membership.shopId);
  console.log(`${dry ? '[dry run] ' : ''}shop: ${shop.name} (${shop._id})`);

  // names already in the shop, so a second run adds nothing
  const existing = new Set(
    (await Item.find({ shopId: shop._id }).select('name')).map((i) => i.name.trim().toLowerCase())
  );

  let order = await Category.countDocuments({ shopId: shop._id });
  let madeCats = 0;
  let madeItems = 0;
  let skipped = 0;

  for (const [catName, catLocal, items] of CATALOGUE) {
    let category = await Category.findOne({
      shopId: shop._id,
      name: new RegExp(`^${catName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
    });
    if (!category) {
      if (dry) console.log(`  + category ${catName}`);
      else {
        category = await Category.create({
          shopId: shop._id,
          name: catName,
          localName: catLocal,
          sortOrder: order,
        });
      }
      order += 1;
      madeCats += 1;
    }

    for (const [name, localName, price, unit, packSize, stock, lowStockAt] of items) {
      if (existing.has(name.trim().toLowerCase())) {
        skipped += 1;
        continue;
      }
      if (dry) {
        console.log(`  + ${catName} / ${name}  ${price / 100} per ${unit}  stock ${stock}`);
        madeItems += 1;
        continue;
      }
      const item = await Item.create({
        shopId: shop._id,
        categoryId: category._id,
        name,
        localName,
        price,
        unit,
        packSize,
        stock: 0,
        lowStockAt,
      });
      // opening stock is a stock move, exactly as the app does it
      await applyStock({
        shopId: shop._id,
        userId: user._id,
        reason: 'initial',
        note: 'Opening stock',
        moves: [{ itemId: item._id, change: stock }],
      });
      madeItems += 1;
      existing.add(name.trim().toLowerCase());
    }
  }

  const total = await Item.countDocuments({ shopId: shop._id, isActive: true });
  console.log(
    `${dry ? '[dry run] would add' : 'added'} ${madeItems} items in ${madeCats} new categories` +
      (skipped ? `, skipped ${skipped} already there` : '')
  );
  if (!dry) console.log(`shop now has ${total} active items`);

  await disconnectDb();
}

run().catch(async (err) => {
  console.error(err);
  await disconnectDb().catch(() => {});
  process.exit(1);
});
