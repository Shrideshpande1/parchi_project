import { AppConfig } from '../models/index.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { UNITS } from '../models/Item.js';
import { PAYMENT_MODES } from '../models/Bill.js';
import { env, uploadMode } from '../config/env.js';

/** GET /api/config -- what the client needs before anyone signs in. */
export const config = asyncHandler(async (_req, res) => {
  const cfg = await AppConfig.load();
  const live =
    cfg.announcement?.message &&
    (!cfg.announcement.activeUntil || cfg.announcement.activeUntil > new Date());

  res.json({
    googleClientId: env.googleClientId,
    units: cfg.units?.length ? cfg.units : UNITS,
    defaultUnit: cfg.defaultUnit,
    paymentModes: PAYMENT_MODES,
    locales: ['en', 'hi', 'mr'],
    currency: { code: 'INR', symbol: '\u20B9', minorUnits: 100 },
    starterCategories: cfg.starterCategories || [],
    // 'cloudinary' -> the phone uploads straight to Cloudinary with a signature
    // 'db'         -> the phone POSTs the bytes to /api/uploads
    uploads: { mode: uploadMode(), maxBytes: env.maxImageBytes },
    signupsOpen: cfg.signupsOpen,
    announcement: live ? cfg.announcement : null,
  });
});
