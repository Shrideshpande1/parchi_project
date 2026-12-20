import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { requireAuth, requireShop, requireShopRole } from '../middleware/auth.js';
import { idParam } from '../schemas/common.js';
import {
  createCategorySchema, updateCategorySchema, reorderCategoriesSchema, listCategoriesQuery,
} from '../schemas/category.schema.js';
import * as c from '../controllers/category.controller.js';

const r = Router();
r.use(requireAuth, requireShop);

// staff read, owner writes
r.get('/', validate({ query: listCategoriesQuery }), c.listCategories);
r.get('/:id', validate({ params: idParam }), c.getCategory);

r.post('/', requireShopRole('owner'), validate({ body: createCategorySchema }), c.createCategory);
r.patch(
  '/reorder',
  requireShopRole('owner'),
  validate({ body: reorderCategoriesSchema }),
  c.reorderCategories
);
r.patch(
  '/:id',
  requireShopRole('owner'),
  validate({ params: idParam, body: updateCategorySchema }),
  c.updateCategory
);
r.delete('/:id', requireShopRole('owner'), validate({ params: idParam }), c.deleteCategory);

export default r;
