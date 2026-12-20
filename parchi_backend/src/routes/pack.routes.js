import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { requireAuth, requireShop, requireShopRole } from '../middleware/auth.js';
import { packParam, installPackSchema } from '../schemas/pack.schema.js';
import * as c from '../controllers/pack.controller.js';

const r = Router();
r.use(requireAuth);

// The list is the same for everybody and needs no shop, so the setup wizard
// can show the chooser before the shop exists.
r.get('/', c.listPacks);

// staff may look; only the owner adds forty items to the shop
r.get('/:slug', requireShop, validate({ params: packParam }), c.getPack);
r.post(
  '/:slug/install',
  requireShop,
  requireShopRole('owner'),
  validate({ params: packParam, body: installPackSchema }),
  c.installPack
);

export default r;
