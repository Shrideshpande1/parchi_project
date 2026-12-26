import { z } from 'zod';

export const summaryQuery = z.object({
  range: z.enum(['today', 'week', 'month', 'custom']).default('today'),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});

export const topItemsQuery = summaryQuery.extend({
  limit: z.coerce.number().int().min(1).max(50).default(8),
  by: z.enum(['qty', 'amount', 'recent']).default('qty'),
});
