import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { requireAuth, requireSuperAdmin } from '../middleware/auth.js';
import { idParam } from '../schemas/common.js';
import {
  adminListQuery, blockShopSchema, updateUserSchema, shopIdParam, adminSettingsSchema,
} from '../schemas/admin.schema.js';
import * as c from '../controllers/admin.controller.js';

const r = Router();
r.use(requireAuth, requireSuperAdmin);

r.get('/stats', c.stats);

r.get('/shops', validate({ query: adminListQuery }), c.listShops);
r.get('/shops/:id', validate({ params: idParam }), c.getShop);
r.patch('/shops/:id', validate({ params: idParam, body: blockShopSchema }), c.updateShop);

r.get('/users', validate({ query: adminListQuery }), c.listUsers);
r.patch('/users/:id', validate({ params: idParam, body: updateUserSchema }), c.updateUser);

r.post('/impersonate/:shopId', validate({ params: shopIdParam }), c.impersonate);

r.get('/settings', c.getSettings);
r.patch('/settings', validate({ body: adminSettingsSchema }), c.updateSettings);

export default r;
