import { z } from 'zod';
import { boolish, iconName, imageUrl, objectId, pageQuery, paise } from './common.js';
import { UNITS } from '../models/Item.js';

export const createItemSchema = z.object({
  // left out or null => an item that belongs to no category
  categoryId: objectId.nullable().optional(),
  name: z.string().trim().min(1).max(80).optional(), // defaults to "Category N"
  localName: z.string().trim().max(80).optional(),
  imageUrl: imageUrl.optional().default(''),
  icon: iconName.optional().default(''),
  price: paise,
  costPrice: paise.nullable().optional(),
  unit: z.enum(UNITS).default('piece'),
  packSize: z.coerce.number().int().min(1).max(100000).nullable().optional(),
  stock: z.coerce.number().int().min(0).default(0),
  lowStockAt: z.coerce.number().int().min(0).max(99999).optional(),
  barcode: z.string().trim().min(3).max(64).nullable().optional(),
  sortOrder: z.coerce.number().int().optional(),
});

export const updateItemSchema = z
  .object({
    categoryId: objectId.nullable().optional(),
    name: z.string().trim().min(1).max(80).optional(),
    localName: z.string().trim().max(80).optional(),
    imageUrl: imageUrl.optional(),
    icon: iconName.optional(),
    price: paise.optional(),
    costPrice: paise.nullable().optional(),
    unit: z.enum(UNITS).optional(),
    packSize: z.coerce.number().int().min(1).max(100000).nullable().optional(),
    lowStockAt: z.coerce.number().int().min(0).max(99999).optional(),
    barcode: z.string().trim().min(3).max(64).nullable().optional(),
    sortOrder: z.coerce.number().int().optional(),
    isActive: z.boolean().optional(),
    // stock is not editable here -- use POST /items/:id/stock so every change
    // leaves a stockMoves trail
  })
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update');

export const listItemsQuery = pageQuery.extend({
  // "none" lists the items that belong to no category
  categoryId: z.union([objectId, z.literal('none')]).optional(),
  q: z.string().trim().max(60).optional(),
  lowStock: boolish.optional(),
  barcode: z.string().trim().max(64).optional(),
  includeInactive: boolish.optional(),
  sort: z.enum(['sortOrder', 'name', 'price', 'stock', 'recent']).optional(),
});

export const stockChangeSchema = z
  .object({
    change: z.coerce.number().int().optional(),
    setTo: z.coerce.number().int().min(0).optional(),
    reason: z.enum(['restock', 'correction']).default('restock'),
    note: z.string().trim().max(120).optional(),
  })
  .refine(
    (v) => (v.change !== undefined) !== (v.setTo !== undefined),
    'Send either change or setTo'
  )
  .refine((v) => v.change !== 0, 'Change cannot be zero');

export const movesQuery = pageQuery;
