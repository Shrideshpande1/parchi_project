import { Item, Category, StockMove } from '../models/index.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiError } from '../utils/ApiError.js';
import { pageParams, pageMeta, escapeRe } from '../utils/paginate.js';
import { applyStock } from '../services/bill.service.js';

/** GET /api/items */
export const listItems = asyncHandler(async (req, res) => {
  const q = req.valid.query;
  const { page, limit, skip } = pageParams(q, { limit: 50, maxLimit: 200 });

  const filter = { shopId: req.shopId, ...(q.includeInactive ? {} : { isActive: true }) };
  if (q.categoryId) filter.categoryId = q.categoryId === 'none' ? null : q.categoryId;
  if (q.barcode) filter.barcode = q.barcode;
  if (q.q) {
    // Search the Hindi / Marathi name too. A shopkeeper typing "टमाटर" or
    // speaking it is searching the name they gave the item, not the English
    // one, and matching only `name` left those items unfindable.
    const rx = new RegExp(escapeRe(q.q), 'i');
    filter.$or = [{ name: rx }, { localName: rx }, { barcode: q.q }];
  }
  if (q.lowStock) filter.$expr = { $lte: ['$stock', '$lowStockAt'] };

  const sort = {
    name: { name: 1 },
    price: { price: 1 },
    stock: { stock: 1 },
    recent: { createdAt: -1 },
    sortOrder: { sortOrder: 1, createdAt: 1 },
  }[q.sort || 'sortOrder'];

  const [items, total] = await Promise.all([
    Item.find(filter).sort(sort).skip(skip).limit(limit),
    Item.countDocuments(filter),
  ]);

  res.json({ items: items.map((i) => i.toPublic()), ...pageMeta(total, { page, limit }) });
});

/** GET /api/items/:id */
export const getItem = asyncHandler(async (req, res) => {
  const item = await Item.findOne({ _id: req.valid.params.id, shopId: req.shopId });
  if (!item) throw ApiError.notFound('Item not found');
  res.json({ item: item.toPublic() });
});

/** POST /api/items */
export const createItem = asyncHandler(async (req, res) => {
  const body = req.valid.body;
  // No category is allowed: the counter often sells something that fits none
  // of them, and a forced category is worse than an honest blank.
  const categoryId = body.categoryId || null;
  let category = null;
  if (categoryId) {
    category = await Category.findOne({ _id: categoryId, shopId: req.shopId });
    if (!category) throw ApiError.badRequest('Pick a category that exists');
  }

  // Both the default name and the default sort order are "how many are
  // already here", and each used to ask the database separately -- the same
  // count, twice, in series. One answer serves both.
  let count = null;
  const countOnce = async () => {
    if (count === null) count = await Item.countDocuments({ shopId: req.shopId, categoryId });
    return count;
  };

  // "name is optional -- defaults to Category + number"
  let name = body.name;
  if (!name) {
    name = `${category ? category.name : 'Item'} ${(await countOnce()) + 1}`;
  }

  const sortOrder = body.sortOrder ?? (await countOnce());

  // created empty, then stocked through applyStock so the opening count
  // shows up in the item's stock history like every other change
  const openingStock = body.stock || 0;
  const item = await Item.create({
    ...body,
    categoryId,
    name,
    sortOrder,
    stock: 0,
    shopId: req.shopId,
    lowStockAt: body.lowStockAt ?? req.shop.settings.defaultLowStockAt,
  });

  if (openingStock > 0) {
    await applyStock({
      shopId: req.shopId,
      moves: [{ itemId: item._id, change: openingStock }],
      reason: 'initial',
      userId: req.user._id,
      note: 'opening stock',
    });
    item.stock = openingStock;
  }

  res.status(201).json({ item: item.toPublic() });
});

/** PATCH /api/items/:id */
export const updateItem = asyncHandler(async (req, res) => {
  const body = req.valid.body;
  if (body.categoryId) {
    const ok = await Category.exists({ _id: body.categoryId, shopId: req.shopId });
    if (!ok) throw ApiError.badRequest('Pick a category that exists');
  }
  const item = await Item.findOneAndUpdate(
    { _id: req.valid.params.id, shopId: req.shopId },
    { $set: body },
    { new: true, runValidators: true }
  );
  if (!item) throw ApiError.notFound('Item not found');
  res.json({ item: item.toPublic() });
});

/** DELETE /api/items/:id -- soft delete so old bills keep their reference. */
export const deleteItem = asyncHandler(async (req, res) => {
  const item = await Item.findOneAndUpdate(
    { _id: req.valid.params.id, shopId: req.shopId },
    { $set: { isActive: false } },
    { new: true }
  );
  if (!item) throw ApiError.notFound('Item not found');
  res.json({ ok: true });
});

/** POST /api/items/:id/stock -- quick +/- from the Stock screen. */
export const changeStock = asyncHandler(async (req, res) => {
  const { change, setTo, reason, note } = req.valid.body;
  const item = await Item.findOne({ _id: req.valid.params.id, shopId: req.shopId });
  if (!item) throw ApiError.notFound('Item not found');

  const delta = setTo !== undefined ? setTo - item.stock : change;
  if (delta === 0) return res.json({ item: item.toPublic(), move: null });

  if (item.stock + delta < 0) {
    throw ApiError.badRequest('Stock cannot go below zero here', {
      stock: item.stock,
      change: delta,
    });
  }

  const [move] = await applyStock({
    shopId: req.shopId,
    moves: [{ itemId: item._id, change: delta }],
    reason: setTo !== undefined ? 'correction' : reason,
    note: note || '',
    userId: req.user._id,
  });

  const fresh = await Item.findById(item._id);
  res.json({ item: fresh.toPublic(), move });
});

/** GET /api/items/:id/moves */
export const listMoves = asyncHandler(async (req, res) => {
  const { page, limit, skip } = pageParams(req.valid.query, { limit: 30 });
  const filter = { shopId: req.shopId, itemId: req.valid.params.id };

  const [moves, total] = await Promise.all([
    StockMove.find(filter).sort({ at: -1 }).skip(skip).limit(limit)
      .populate('by', 'name email').lean(),
    StockMove.countDocuments(filter),
  ]);

  res.json({ moves, ...pageMeta(total, { page, limit }) });
});
