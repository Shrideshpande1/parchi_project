import { Router } from 'express';
import express from 'express';
import { validate } from '../middleware/validate.js';
import { requireAuth, requireShop, requireShopRole } from '../middleware/auth.js';
import { signUploadSchema } from '../schemas/upload.schema.js';
import { env } from '../config/env.js';
import { IMAGE_MIMES } from '../models/index.js';
import * as c from '../controllers/upload.controller.js';

const r = Router();

r.post(
  '/sign',
  requireAuth, requireShop, requireShopRole('owner'),
  validate({ body: signUploadSchema }),
  c.sign
);

// raw bytes, not JSON: express.json() earlier in the stack ignores image
// content types, so this parser is the one that runs
r.post(
  '/',
  requireAuth, requireShop, requireShopRole('owner'),
  express.raw({ type: IMAGE_MIMES, limit: env.maxImageBytes }),
  c.upload
);

export default r;
