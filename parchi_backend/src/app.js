import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';

import { env } from './config/env.js';
import routes from './routes/index.js';
import { notFound, errorHandler } from './middleware/error.js';
import { apiLimiter } from './middleware/rateLimit.js';

export function createApp() {
  const app = express();

  // Render / Railway sit behind a proxy; needed for secure cookies and rate limits
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(
    cors({
      origin(origin, cb) {
        // same-origin / curl / native app shells send no Origin header
        if (!origin) return cb(null, true);
        if (env.corsOrigins.includes(origin.toLowerCase())) return cb(null, true);
        // Deny quietly: no CORS headers, so the browser blocks a genuine
        // cross-origin read itself. Throwing here would turn every request
        // that merely carries a stray Origin (a reverse proxy forwards it
        // even when the page is same-origin) into a 500.
        return cb(null, false);
      },
      credentials: true,
      exposedHeaders: ['x-shop-id'],
    })
  );
  app.use(compression());
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  if (!env.isProd) app.use(morgan('dev'));

  app.use('/api', apiLimiter, routes);
  app.get('/', (_req, res) => res.json({ name: 'Chitti API', version: 1 }));

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
