/**
 * Shared test credentials.
 *
 * Reads the tokens that `npm run test:e2e:prep` (in Backend/) wrote, unless
 * E2E_TOKEN / E2E_ADMIN_TOKEN are set in the environment. Access tokens live
 * for 15 minutes, so run the suites right after the prep step.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
let file = {};
try {
  file = JSON.parse(readFileSync(join(here, '..', '..', 'Backend', 'tests', '.e2e.json'), 'utf8'));
} catch {
  /* fall back to the environment */
}

export const TOKEN = process.env.E2E_TOKEN || file.token || '';
export const ADMIN_TOKEN = process.env.E2E_ADMIN_TOKEN || file.adminToken || '';
export const SHOP_ID = process.env.E2E_SHOP_ID || file.shopId || '';
export const BASE = process.env.E2E_BASE || 'http://localhost:4173';
export const API = process.env.E2E_API || 'http://localhost:4100/api';
export const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';

/** Suites that sign in through the UI do not need a minted token; the rest do. */
export function requireToken() {
  if (!TOKEN) {
    throw new Error('no owner token: run `npm run test:e2e:prep` in Backend/, or set E2E_TOKEN');
  }
}
