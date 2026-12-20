import { z } from 'zod';
import { imageUrl, objectId, pageQuery } from './common.js';

export const adminListQuery = pageQuery.extend({
  q: z.string().trim().max(80).optional(),
  status: z.enum(['active', 'blocked', 'invited', 'all']).optional(),
  role: z.enum(['superadmin', 'user', 'all']).optional(),
  sort: z.enum(['recent', 'name', 'bills']).optional(),
});

export const blockShopSchema = z
  .object({
    status: z.enum(['active', 'blocked']),
    reason: z.string().trim().max(160).optional().default(''),
  });

export const updateUserSchema = z
  .object({
    role: z.enum(['superadmin', 'user']).optional(),
    status: z.enum(['active', 'blocked']).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update');

export const shopIdParam = z.object({ shopId: objectId });

export const adminSettingsSchema = z
  .object({
    units: z.array(z.string().trim().min(1).max(20)).min(1).optional(),
    defaultUnit: z.string().trim().min(1).max(20).optional(),
    starterCategories: z
      .array(
        z.object({
          name: z.string().trim().min(1).max(60),
          imageUrl: imageUrl.optional().default(''),
          sortOrder: z.coerce.number().int().optional(),
        })
      )
      .optional(),
    announcement: z
      .object({
        message: z.string().trim().max(240).optional(),
        level: z.enum(['info', 'warn']).optional(),
        activeUntil: z.coerce.date().nullable().optional(),
      })
      .optional(),
    signupsOpen: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update');
