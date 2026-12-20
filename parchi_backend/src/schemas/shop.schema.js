import { z } from 'zod';
import { imageUrl, locale, objectId } from './common.js';

const upi = z
  .string()
  .trim()
  .regex(/^[\w.\-]{2,256}@[a-zA-Z]{2,64}$/, 'UPI ID looks like name@bank');

export const createShopSchema = z.object({
  name: z.string().trim().min(2, 'Shop name is too short').max(80),
  address: z.string().trim().max(240).optional().default(''),
  phone: z.string().trim().regex(/^[0-9+\-\s]{6,16}$/, 'Check the phone number').optional(),
  upiId: upi.optional(),
  logoUrl: imageUrl.optional(),
  locale: locale.optional(),
});

export const updateShopSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    address: z.string().trim().max(240).optional(),
    phone: z.string().trim().regex(/^[0-9+\-\s]{6,16}$/, 'Check the phone number').optional(),
    upiId: z.union([upi, z.literal('')]).optional(),
    logoUrl: imageUrl.optional(),
    billFooter: z.string().trim().max(160).optional(),
    billPrefix: z.string().trim().max(12).optional(),
    locale: locale.optional(),
    settings: z
      .object({
        staffCanViewReports: z.boolean().optional(),
        staffCanChangePrice: z.boolean().optional(),
        defaultLowStockAt: z.coerce.number().int().min(0).max(9999).optional(),
      })
      .optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update');

export const inviteStaffSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a Gmail address'),
  name: z.string().trim().max(80).optional(),
  role: z.enum(['staff', 'owner']).default('staff'),
});

export const staffParam = z.object({ userId: objectId });
