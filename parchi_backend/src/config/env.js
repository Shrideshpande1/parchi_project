import 'dotenv/config';

function req(name, fallback) {
  const v = process.env[name] ?? fallback;
  if (v === undefined || v === '') {
    throw new Error(`Missing required env var: ${name}`);
  }
  return v;
}

function list(name, fallback = '') {
  return (process.env[name] ?? fallback)
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: (process.env.NODE_ENV || 'development') === 'production',
  port: Number(process.env.PORT || 4000),
  timezone: process.env.APP_TIMEZONE || 'Asia/Kolkata',
  corsOrigins: list('CORS_ORIGINS', 'http://localhost:5173'),

  mongoUri: req('MONGODB_URI', 'mongodb://127.0.0.1:27017/chitti'),
  useTransactions: (process.env.MONGO_TRANSACTIONS ?? 'true') !== 'false',
  // Vercel and the like set this; a long-running server does not
  isServerless: Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME),
  // build indexes on connect. Off by default: on a serverless deployment that
  // is a per-cold-start cost, and indexes change far less often than requests
  syncIndexes: process.env.SYNC_INDEXES === '1',

  googleClientId: process.env.GOOGLE_CLIENT_ID || '',
  accessSecret: req('JWT_ACCESS_SECRET', 'dev-access-secret-change-me'),
  refreshSecret: req('JWT_REFRESH_SECRET', 'dev-refresh-secret-change-me'),
  accessTtl: process.env.ACCESS_TOKEN_TTL || '15m',
  refreshTtl: process.env.REFRESH_TOKEN_TTL || '30d',
  cookieDomain: process.env.COOKIE_DOMAIN || undefined,
  superAdminEmails: list('SUPER_ADMIN_EMAILS'),

  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || '',
    folder: process.env.CLOUDINARY_FOLDER || 'chitti',
  },

  // auto | cloudinary | db
  uploadDriver: (process.env.UPLOAD_DRIVER || 'auto').toLowerCase(),
  // the most the API will accept for one photo; the browser compresses to
  // roughly 100 KB first, so this is headroom, not a target
  maxImageBytes: Number(process.env.MAX_IMAGE_BYTES || 2 * 1024 * 1024),
};

/** Where photos go. Cloudinary when it is configured, MongoDB otherwise. */
export function uploadMode() {
  const { cloudName, apiKey, apiSecret } = env.cloudinary;
  const hasCloudinary = Boolean(cloudName && apiKey && apiSecret);
  if (env.uploadDriver === 'cloudinary') return 'cloudinary';
  if (env.uploadDriver === 'db') return 'db';
  return hasCloudinary ? 'cloudinary' : 'db';
}

export const REFRESH_COOKIE = 'chitti_rt';
