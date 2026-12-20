import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { requireAuth, requireShop, requireShopRole } from '../middleware/auth.js';
import { idParam } from '../schemas/common.js';
import { writeLimiter } from '../middleware/rateLimit.js';
import {
  createBillSchema, syncBillsSchema, listBillsQuery, voidBillSchema,
  markPaidSchema, previewBillSchema,
} from '../schemas/bill.schema.js';
import * as c from '../controllers/bill.controller.js';

const r = Router();
r.use(requireAuth, requireShop);

// owner and staff both bill
r.post('/preview', validate({ body: previewBillSchema }), c.previewBill);
r.post('/', writeLimiter, validate({ body: createBillSchema }), c.create);
r.post('/sync', writeLimiter, validate({ body: syncBillsSchema }), c.sync);
r.get('/', validate({ query: listBillsQuery }), c.list);
r.get('/:id', validate({ params: idParam }), c.getOne);
r.get('/:id/repeat', validate({ params: idParam }), c.repeat);
r.post('/:id/paid', validate({ params: idParam, body: markPaidSchema }), c.markPaid);

// voiding is owner-only -- it moves stock back
r.post(
  '/:id/void',
  requireShopRole('owner'),
  validate({ params: idParam, body: voidBillSchema }),
  c.voidOne
);

export default r;
