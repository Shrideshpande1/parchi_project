import { asyncHandler } from '../utils/asyncHandler.js';
import { summary, topItems, lowStock, resolveRange } from '../services/report.service.js';

/** GET /api/reports/summary?range=today|week|month */
export const getSummary = asyncHandler(async (req, res) => {
  const { from, to, range } = resolveRange(req.valid.query);
  const data = await summary({ shopId: req.shopId, from, to });
  res.json({ range, ...data });
});

/** GET /api/reports/top-items */
export const getTopItems = asyncHandler(async (req, res) => {
  const { from, to, range } = resolveRange(req.valid.query);
  const { limit, by } = req.valid.query;
  res.json({ range, from, to, items: await topItems({ shopId: req.shopId, from, to, limit, by }) });
});

/** GET /api/reports/low-stock -- feeds the "Running low" list on Home. */
export const getLowStock = asyncHandler(async (req, res) => {
  res.json({ items: await lowStock({ shopId: req.shopId }) });
});
