import mongoose from 'mongoose';
import { Category, Item } from '../models/index.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiError } from '../utils/ApiError.js';

/** GET /api/categories */
export const listCategories = asyncHandler(async (req, res) => {
  const { includeInactive, withCounts } = req.valid.query;
  const filter = { shopId: req.shopId, ...(includeInactive ? {} : { isActive: true }) };
  const cats = await Category.find(filter).sort({ sortOrder: 1, createdAt: 1 });

  let counts = new Map();
  if (withCounts) {
    const rows = await Item.aggregate([
      { $match: { shopId: new mongoose.Types.ObjectId(String(req.shopId)), isActive: true } },
      {
        $group: {
          _id: '$categoryId',
          items: { $sum: 1 },
          low: { $sum: { $cond: [{ $lte: ['$stock', '$lowStockAt'] }, 1, 0] } },
        },
      },
    ]);
    counts = new Map(rows.map((r) => [String(r._id), r]));
  }

  // The $group above already has a row keyed null: everything the shop sells
  // that fits none of its shelves. It was computed and thrown away, so the app
  // had no way to know those items existed. Reported as its own bucket, which
  // the client shows as "Other" -- no extra query to find out.
  const loose = counts.get('null');

  res.json({
    categories: cats.map((c) => {
      const base = c.toPublic();
      const n = counts.get(String(c._id));
      return withCounts ? { ...base, itemCount: n?.items || 0, lowStockCount: n?.low || 0 } : base;
    }),
    ...(withCounts
      ? { uncategorised: { itemCount: loose?.items || 0, lowStockCount: loose?.low || 0 } }
      : {}),
  });
});

/** POST /api/categories */
export const createCategory = asyncHandler(async (req, res) => {
  const body = req.valid.body;
  const dup = await Category.findOne({
    shopId: req.shopId,
    name: new RegExp(`^${body.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
    isActive: true,
  });
  if (dup) throw ApiError.conflict('A category with that name already exists');

  const sortOrder =
    body.sortOrder ?? (await Category.countDocuments({ shopId: req.shopId }));
  const cat = await Category.create({ ...body, sortOrder, shopId: req.shopId });
  res.status(201).json({ category: cat.toPublic() });
});

/** GET /api/categories/:id */
export const getCategory = asyncHandler(async (req, res) => {
  const cat = await Category.findOne({ _id: req.valid.params.id, shopId: req.shopId });
  if (!cat) throw ApiError.notFound('Category not found');
  res.json({ category: cat.toPublic() });
});

/** PATCH /api/categories/:id */
export const updateCategory = asyncHandler(async (req, res) => {
  const cat = await Category.findOneAndUpdate(
    { _id: req.valid.params.id, shopId: req.shopId },
    { $set: req.valid.body },
    { new: true, runValidators: true }
  );
  if (!cat) throw ApiError.notFound('Category not found');
  res.json({ category: cat.toPublic() });
});

/** DELETE /api/categories/:id -- soft delete, with its items. */
export const deleteCategory = asyncHandler(async (req, res) => {
  const cat = await Category.findOne({ _id: req.valid.params.id, shopId: req.shopId });
  if (!cat) throw ApiError.notFound('Category not found');

  cat.isActive = false;
  await cat.save();
  const { modifiedCount } = await Item.updateMany(
    { shopId: req.shopId, categoryId: cat._id, isActive: true },
    { $set: { isActive: false } }
  );

  res.json({ ok: true, itemsHidden: modifiedCount });
});

/** PATCH /api/categories/reorder */
export const reorderCategories = asyncHandler(async (req, res) => {
  const { order } = req.valid.body;
  await Category.bulkWrite(
    order.map((id, i) => ({
      updateOne: { filter: { _id: id, shopId: req.shopId }, update: { $set: { sortOrder: i } } },
    }))
  );
  res.json({ ok: true });
});
