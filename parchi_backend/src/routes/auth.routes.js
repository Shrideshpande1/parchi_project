import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimit.js';
import {
  googleLoginSchema,
  loginSchema,
  registerSchema,
  setPasswordSchema,
  updateMeSchema,
} from '../schemas/auth.schema.js';
import { objectId } from '../schemas/common.js';
import * as c from '../controllers/auth.controller.js';

const r = Router();

r.post('/register', authLimiter, validate({ body: registerSchema }), c.register);
r.post('/login', authLimiter, validate({ body: loginSchema }), c.login);
r.post('/password', requireAuth, validate({ body: setPasswordSchema }), c.setPassword);
r.post('/google', authLimiter, validate({ body: googleLoginSchema }), c.googleLogin);
r.post('/refresh', authLimiter, c.refresh);
r.post('/logout', c.logout);
r.get('/me', requireAuth, c.me);
r.patch('/me', requireAuth, validate({ body: updateMeSchema }), c.updateMe);
r.post(
  '/select-shop/:shopId',
  requireAuth,
  validate({ params: z.object({ shopId: objectId }) }),
  c.selectShop
);

export default r;
