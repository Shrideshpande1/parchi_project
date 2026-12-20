import { Router } from 'express';
import mongoose from 'mongoose';
import authRoutes from './auth.routes.js';
import shopRoutes from './shop.routes.js';
import categoryRoutes from './category.routes.js';
import itemRoutes from './item.routes.js';
import packRoutes from './pack.routes.js';
import billRoutes from './bill.routes.js';
import reportRoutes from './report.routes.js';
import uploadRoutes from './upload.routes.js';
import adminRoutes from './admin.routes.js';
import { config } from '../controllers/public.controller.js';
import { serve as serveImage } from '../controllers/upload.controller.js';

const r = Router();

r.get('/health', (_req, res) =>
  res.json({
    ok: true,
    db: mongoose.connection.readyState === 1 ? 'up' : 'down',
    time: new Date().toISOString(),
  })
);
r.get('/config', config);
// no auth: an <img> cannot send a bearer token. The 32-hex key is the secret
r.get('/images/:key', serveImage);

r.use('/auth', authRoutes);
r.use('/shops', shopRoutes);
r.use('/categories', categoryRoutes);
r.use('/items', itemRoutes);
r.use('/packs', packRoutes);
r.use('/bills', billRoutes);
r.use('/reports', reportRoutes);
r.use('/uploads', uploadRoutes);
r.use('/admin', adminRoutes);

export default r;
