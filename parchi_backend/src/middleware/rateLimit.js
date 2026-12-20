import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

const common = {
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => !env.isProd && process.env.RATE_LIMIT_IN_DEV !== 'true',
  message: { error: { code: 'too_many_requests', message: 'Too many attempts, wait a minute' } },
};

export const authLimiter = rateLimit({ ...common, windowMs: 15 * 60 * 1000, max: 30 });
export const writeLimiter = rateLimit({ ...common, windowMs: 60 * 1000, max: 120 });
export const apiLimiter = rateLimit({ ...common, windowMs: 60 * 1000, max: 600 });
