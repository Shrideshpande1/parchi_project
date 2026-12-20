import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { requireAuth, requireShop, requireShopRole } from '../middleware/auth.js';
import { idParam } from '../schemas/common.js';
import {
  createItemSchema, updateItemSchema, listItemsQuery, stockChangeSchema, movesQuery,
} from '../schemas/item.schema.js';
import * as c from '../controllers/item.controller.js';

const r = Router();
r.use(requireAuth, requireShop);

// staff see every price and stock level; only the owner changes them
r.get('/', validate({ query: listItemsQuery }), c.listItems);
r.get('/:id', validate({ params: idParam }), c.getItem);
r.get(
  '/:id/moves',
  requireShopRole('owner'),
  validate({ params: idParam, query: movesQuery }),
  c.listMoves
);

r.post('/', requireShopRole('owner'), validate({ body: createItemSchema }), c.createItem);
r.patch(
  '/:id',
  requireShopRole('owner'),
  validate({ params: idParam, body: updateItemSchema }),
  c.updateItem
);
r.delete('/:id', requireShopRole('owner'), validate({ params: idParam }), c.deleteItem);
r.post(
  '/:id/stock',
  requireShopRole('owner'),
  validate({ params: idParam, body: stockChangeSchema }),
  c.changeStock
);

export default r;
