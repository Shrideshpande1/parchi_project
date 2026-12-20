import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { requireAuth, requireShop, requireReportAccess } from '../middleware/auth.js';
import { summaryQuery, topItemsQuery } from '../schemas/report.schema.js';
import * as c from '../controllers/report.controller.js';

const r = Router();
r.use(requireAuth, requireShop);

// low stock drives a badge on Home, so staff get it too
r.get('/low-stock', c.getLowStock);

r.use(requireReportAccess);
r.get('/summary', validate({ query: summaryQuery }), c.getSummary);
r.get('/top-items', validate({ query: topItemsQuery }), c.getTopItems);

export default r;
