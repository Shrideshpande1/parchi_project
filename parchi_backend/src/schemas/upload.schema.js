import { z } from 'zod';

export const signUploadSchema = z.object({
  kind: z.enum(['item', 'category', 'logo']).default('item'),
  publicId: z.string().trim().max(120).optional(),
});
