import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { requireAuth, requireShop, requireShopRole } from '../middleware/auth.js';
import {
  createShopSchema, updateShopSchema, inviteStaffSchema, staffParam,
} from '../schemas/shop.schema.js';
import * as c from '../controllers/shop.controller.js';

const r = Router();
r.use(requireAuth);

r.post('/', validate({ body: createShopSchema }), c.createShop);

r.get('/current', requireShop, c.getCurrentShop);
r.patch(
  '/current',
  requireShop, requireShopRole('owner'),
  validate({ body: updateShopSchema }),
  c.updateCurrentShop
);

r.get('/current/staff', requireShop, requireShopRole('owner'), c.listStaff);
r.post(
  '/current/staff',
  requireShop, requireShopRole('owner'),
  validate({ body: inviteStaffSchema }),
  c.inviteStaff
);
r.delete(
  '/current/staff/:userId',
  requireShop, requireShopRole('owner'),
  validate({ params: staffParam }),
  c.removeStaff
);

export default r;
