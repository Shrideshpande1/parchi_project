import { z } from 'zod';
import { boolish, iconName, imageUrl, objectId } from './common.js';

export const createCategorySchema = z.object({
  name: z.string().trim().min(1, 'Name the category').max(60),
  localName: z.string().trim().max(60).optional(),
  imageUrl: imageUrl.optional().default(''),
  icon: iconName.optional().default(''),
  sortOrder: z.coerce.number().int().optional(),
});

export const updateCategorySchema = z
  .object({
    name: z.string().trim().min(1).max(60).optional(),
    localName: z.string().trim().max(60).optional(),
    imageUrl: imageUrl.optional(),
    icon: iconName.optional(),
    sortOrder: z.coerce.number().int().optional(),
    isActive: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update');

export const reorderCategoriesSchema = z.object({
  order: z.array(objectId).min(1, 'Send the new order'),
});

export const listCategoriesQuery = z.object({
  includeInactive: boolish.optional(),
  withCounts: boolish.optional(),
});
