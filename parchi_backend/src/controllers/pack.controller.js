import { Item, Category, Shop } from '../models/index.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiError } from '../utils/ApiError.js';
import { PACKS, packSummaries, findPack, packItems, itemKey } from '../data/packs.js';

/** GET /api/packs -- the chooser's list. */
export const listPacks = asyncHandler(async (_req, res) => {
  res.json({ packs: packSummaries() });
});

/**
 * GET /api/packs/:slug
 *
 * The whole pack, with each item marked `have: true` when this shop already
 * carries something by that name. The chooser uses it to tick everything on
 * by default and leave what is already there alone.
 */
export const getPack = asyncHandler(async (req, res) => {
  const p = findPack(req.valid.params.slug);
  if (!p) throw ApiError.notFound('No such starter pack');

  const existing = new Set(
    (await Item.find({ shopId: req.shopId }).select('name').lean()).map((i) =>
      String(i.name).toLowerCase().trim()
    )
  );

  res.json({
    pack: {
      slug: p.slug,
      name: p.name,
      localName: p.localName,
      tagline: p.tagline,
      icon: p.icon,
      categories: p.categories.map((c) => ({
        name: c.name,
        localName: c.localName,
        icon: c.icon,
        items: c.items.map((i) => ({
          key: itemKey(c.name, i.name),
          name: i.name,
          localName: i.localName || '',
          price: i.price,
          unit: i.unit || 'piece',
          packSize: i.packSize ?? null,
          icon: i.icon || '',
          have: existing.has(i.name.toLowerCase().trim()),
        })),
      })),
    },
  });
});

/**
 * POST /api/packs/:slug/install -- fill the shelves.
 *
 * Installing twice is harmless: an item whose name the shop already carries is
 * skipped, never duplicated and never overwritten. A shopkeeper who has edited
 * a rate keeps their rate.
 *
 * Nothing arrives in stock. The quantities are the shopkeeper's to count, and
 * inventing them would put numbers on the Stock screen that nobody has seen.
 *
 * Body: { only?: [key], stock?: number }
 */
export const installPack = asyncHandler(async (req, res) => {
  const p = findPack(req.valid.params.slug);
  if (!p) throw ApiError.notFound('No such starter pack');

  const only = req.valid.body?.only;
  const wanted = only?.length ? new Set(only) : null;
  const chosen = packItems(p).filter((i) => !wanted || wanted.has(i.key));
  if (!chosen.length) throw ApiError.badRequest('Pick at least one item to add');

  // Match on the names already there, so a second install is a no-op and a
  // shop that happens to sell "Sugar" already keeps the one it set up.
  const [haveItems, haveCats] = await Promise.all([
    Item.find({ shopId: req.shopId }).select('name').lean(),
    Category.find({ shopId: req.shopId }).select('name sortOrder').lean(),
  ]);
  const itemNames = new Set(haveItems.map((i) => String(i.name).toLowerCase().trim()));
  const catByName = new Map(haveCats.map((c) => [String(c.name).toLowerCase().trim(), c]));
  let nextCatOrder = haveCats.reduce((n, c) => Math.max(n, (c.sortOrder ?? 0) + 1), 0);

  const needed = [...new Set(chosen.map((i) => i.categoryName))];
  const made = [];
  for (const name of needed) {
    const key = name.toLowerCase().trim();
    if (catByName.has(key)) continue;
    const def = p.categories.find((c) => c.name === name);
    const cat = await Category.create({
      shopId: req.shopId,
      name,
      localName: def?.localName || '',
      icon: def?.icon || '',
      sortOrder: nextCatOrder,
    });
    nextCatOrder += 1;
    catByName.set(key, cat);
    made.push(cat);
  }

  const docs = [];
  let skipped = 0;
  const orderIn = new Map();
  for (const i of chosen) {
    const key = i.name.toLowerCase().trim();
    if (itemNames.has(key)) {
      skipped += 1;
      continue;
    }
    itemNames.add(key); // a pack with the same name twice must not insert twice
    const cat = catByName.get(i.categoryName.toLowerCase().trim());
    const n = orderIn.get(String(cat._id)) ?? 0;
    orderIn.set(String(cat._id), n + 1);
    docs.push({
      shopId: req.shopId,
      categoryId: cat._id,
      name: i.name,
      localName: i.localName || '',
      icon: i.icon || '',
      price: i.price,
      unit: i.unit || 'piece',
      packSize: i.packSize ?? null,
      stock: 0,
      lowStockAt: i.lowStockAt ?? 5,
      sortOrder: n,
    });
  }

  const inserted = docs.length ? await Item.insertMany(docs, { ordered: false }) : [];

  // Remember which pack this shop was set up from, but never overwrite an
  // earlier answer: the first one is what the shop calls itself.
  await Shop.updateOne(
    { _id: req.shopId, $or: [{ shopType: '' }, { shopType: { $exists: false } }] },
    { $set: { shopType: p.slug } }
  );

  res.status(201).json({
    installed: inserted.length,
    skipped,
    categoriesAdded: made.length,
    pack: { slug: p.slug, name: p.name },
  });
});

/** Every pack, whole -- used by tests and by the admin surface. */
export const allPacks = () => PACKS;
