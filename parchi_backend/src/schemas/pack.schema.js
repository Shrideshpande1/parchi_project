import { z } from 'zod';

export const packParam = z.object({
  slug: z.string().trim().regex(/^[a-z][a-z0-9-]{1,30}$/, 'Not a pack'),
});

export const installPackSchema = z
  .object({
    // which items to take. Left out, the whole pack is installed -- which is
    // what the "add everything" button sends
    only: z.array(z.string().trim().min(1).max(160)).max(500).optional(),
  })
  .default({});
