import { z } from 'zod';
import mongoose from 'mongoose';

export const objectId = z
  .string()
  .refine((v) => mongoose.isValidObjectId(v), 'Not a valid id');

export const idParam = z.object({ id: objectId });

/** Money arrives as an integer number of paise. */
export const paise = z.coerce.number().int('Use whole paise').min(0);

export const boolish = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
  .transform((v) => v === true || v === 'true' || v === '1');

// 200 so the tile grid can ask for a whole shop's catalogue in one call;
// each controller still clamps with pageParams' own maxLimit.
export const pageQuery = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

export const locale = z.enum(['en', 'hi', 'mr']);

/**
 * A stored photo: an absolute URL (Cloudinary and friends), a path this API
 * serves itself (/api/images/<key>), or empty for "no photo".
 */
export const imageUrl = z.union([
  z.string().url(),
  z.string().regex(/^\/api\/images\/[a-f0-9]{32}$/, 'Not an image this server stores'),
  z.literal(''),
]);

/** A Material Symbols ligature: the tile's stand-in until a photo is taken. */
export const iconName = z
  .string()
  .trim()
  .max(40)
  .regex(/^[a-z0-9_]*$/, 'Not an icon name');
