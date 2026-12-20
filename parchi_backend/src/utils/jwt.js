import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { ApiError } from './ApiError.js';

export function signAccessToken(payload) {
  return jwt.sign(payload, env.accessSecret, { expiresIn: env.accessTtl, issuer: 'chitti' });
}

export function signRefreshToken(payload) {
  return jwt.sign(payload, env.refreshSecret, { expiresIn: env.refreshTtl, issuer: 'chitti' });
}

export function verifyAccessToken(token) {
  try {
    return jwt.verify(token, env.accessSecret, { issuer: 'chitti' });
  } catch {
    throw ApiError.unauthorized('Session expired, sign in again');
  }
}

export function verifyRefreshToken(token) {
  try {
    return jwt.verify(token, env.refreshSecret, { issuer: 'chitti' });
  } catch {
    throw ApiError.unauthorized('Session expired, sign in again');
  }
}

/** ms until a jwt ttl string like "30d" / "15m" elapses. */
export function ttlMs(ttl) {
  const m = /^(\d+)([smhd])$/.exec(String(ttl));
  if (!m) return Number(ttl) * 1000 || 0;
  const n = Number(m[1]);
  return n * { s: 1000, m: 60000, h: 3600000, d: 86400000 }[m[2]];
}
