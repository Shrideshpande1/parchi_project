/**
 * One fetch wrapper for the whole app.
 *  - attaches the access token and the active shop id
 *  - refreshes the access token once on a 401, then replays the request
 *  - turns an API error body into a thrown ApiError the UI can show
 */
// Vite replaces import.meta.env at build time. The guard is so this module can
// also be imported by the Node test suites, where it does not exist at all.
const ENV = (typeof import.meta !== 'undefined' && import.meta.env) || {};
const BASE = (ENV.VITE_API_URL || '').replace(/\/$/, '') + '/api';

export class ApiError extends Error {
  constructor(status, body) {
    super(body?.error?.message || `Request failed (${status})`);
    this.status = status;
    this.code = body?.error?.code || 'request_failed';
    this.details = body?.error?.details;
  }
  /** { price: 'Enter a price' } for inline field errors */
  get fieldErrors() {
    const issues = this.details?.issues || [];
    return Object.fromEntries(issues.map((i) => [i.path, i.message]));
  }
}

let accessToken = null;
let activeShopId = null;
let onAuthLost = () => {};
let refreshing = null;

export const setAccessToken = (t) => {
  accessToken = t || null;
};
export const getAccessToken = () => accessToken;
export const setActiveShopId = (id) => {
  activeShopId = id || null;
};
export const getActiveShopId = () => activeShopId;
export const setAuthLostHandler = (fn) => {
  onAuthLost = fn;
};

async function parse(res) {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
}

async function refreshAccessToken() {
  // one refresh at a time, however many requests hit 401 together
  refreshing =
    refreshing ||
    (async () => {
      const res = await fetch(`${BASE}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: activeShopId ? { 'x-shop-id': activeShopId } : {},
      });
      if (!res.ok) throw new ApiError(res.status, await parse(res));
      const body = await parse(res);
      accessToken = body.accessToken;
      return body;
    })().finally(() => {
      refreshing = null;
    });
  return refreshing;
}

export async function request(path, { method = 'GET', body, signal, retry = true, headers = {} } = {}) {
  const res = await fetch(BASE + path, {
    method,
    credentials: 'include',
    signal,
    headers: {
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(accessToken ? { authorization: `Bearer ${accessToken}` } : {}),
      ...(activeShopId ? { 'x-shop-id': activeShopId } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (res.status === 401 && retry && !path.startsWith('/auth/')) {
    try {
      await refreshAccessToken();
      return request(path, { method, body, signal, retry: false, headers });
    } catch {
      accessToken = null;
      onAuthLost();
      throw new ApiError(401, { error: { code: 'unauthorized', message: 'Please sign in again' } });
    }
  }

  const parsed = await parse(res);
  if (!res.ok) throw new ApiError(res.status, parsed);
  return parsed;
}

/** Absolute URL for an API path, for <img> tags and raw uploads. */
export const apiUrl = (path) => BASE + path;

/**
 * POSTs raw bytes (a photo) rather than JSON, with upload progress.
 * Used when the server stores images itself instead of using Cloudinary.
 */
export function uploadBytes(path, blob, { onProgress, retry = true } = {}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', BASE + path);
    xhr.withCredentials = true;
    xhr.setRequestHeader('content-type', blob.type || 'application/octet-stream');
    if (accessToken) xhr.setRequestHeader('authorization', `Bearer ${accessToken}`);
    if (activeShopId) xhr.setRequestHeader('x-shop-id', activeShopId);

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onerror = () => reject(new ApiError(0, { error: { message: 'Upload failed' } }));
    xhr.onload = async () => {
      let parsed = null;
      try {
        parsed = JSON.parse(xhr.responseText);
      } catch {
        /* non-JSON body */
      }
      if (xhr.status >= 200 && xhr.status < 300) return resolve(parsed);
      if (xhr.status === 401 && retry) {
        try {
          await refreshAccessToken();
          return resolve(await uploadBytes(path, blob, { onProgress, retry: false }));
        } catch {
          accessToken = null;
          onAuthLost();
        }
      }
      reject(new ApiError(xhr.status, parsed));
    };
    xhr.send(blob);
  });
}

const get = (p, o) => request(p, o);
const post = (p, body, o) => request(p, { method: 'POST', body, ...o });
const patch = (p, body, o) => request(p, { method: 'PATCH', body, ...o });
const del = (p, o) => request(p, { method: 'DELETE', ...o });

const qs = (params = {}) => {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') s.set(k, v);
  }
  const out = s.toString();
  return out ? `?${out}` : '';
};

export const api = {
  config: () => get('/config'),
  health: () => get('/health'),

  auth: {
    register: (body) => post('/auth/register', body),
    login: (body) => post('/auth/login', body),
    setPassword: (body) => post('/auth/password', body),
    google: (idToken, locale) => post('/auth/google', { idToken, locale }),
    refresh: () => refreshAccessToken(),
    logout: () => post('/auth/logout'),
    me: () => get('/auth/me'),
    updateMe: (body) => patch('/auth/me', body),
    selectShop: (shopId) => post(`/auth/select-shop/${shopId}`),
  },

  shops: {
    create: (body) => post('/shops', body),
    current: () => get('/shops/current'),
    update: (body) => patch('/shops/current', body),
    staff: () => get('/shops/current/staff'),
    invite: (body) => post('/shops/current/staff', body),
    removeStaff: (userId) => del(`/shops/current/staff/${userId}`),
  },

  categories: {
    list: (params) => get(`/categories${qs(params)}`),
    get: (id) => get(`/categories/${id}`),
    create: (body) => post('/categories', body),
    update: (id, body) => patch(`/categories/${id}`, body),
    remove: (id) => del(`/categories/${id}`),
    reorder: (order) => patch('/categories/reorder', { order }),
  },

  items: {
    list: (params) => get(`/items${qs(params)}`),
    get: (id) => get(`/items/${id}`),
    create: (body) => post('/items', body),
    update: (id, body) => patch(`/items/${id}`, body),
    remove: (id) => del(`/items/${id}`),
    stock: (id, body) => post(`/items/${id}/stock`, body),
    moves: (id, params) => get(`/items/${id}/moves${qs(params)}`),
  },

  /** Starter packs: the shelves a new shop can arrive with. */
  packs: {
    list: () => get('/packs'),
    get: (slug) => get(`/packs/${slug}`),
    install: (slug, body) => post(`/packs/${slug}/install`, body || {}),
  },

  bills: {
    preview: (body) => post('/bills/preview', body),
    create: (body) => post('/bills', body),
    sync: (bills) => post('/bills/sync', { bills }),
    list: (params) => get(`/bills${qs(params)}`),
    get: (id) => get(`/bills/${id}`),
    void: (id, reason) => post(`/bills/${id}/void`, { reason }),
    markPaid: (id, body) => post(`/bills/${id}/paid`, body),
    repeat: (id) => get(`/bills/${id}/repeat`),
  },

  reports: {
    summary: (params) => get(`/reports/summary${qs(params)}`),
    topItems: (params) => get(`/reports/top-items${qs(params)}`),
    lowStock: () => get('/reports/low-stock'),
  },

  uploads: {
    sign: (body) => post('/uploads/sign', body),
    raw: (blob, { kind = 'item', onProgress } = {}) =>
      uploadBytes(`/uploads?kind=${encodeURIComponent(kind)}`, blob, { onProgress }),
  },

  admin: {
    stats: () => get('/admin/stats'),
    shops: (params) => get(`/admin/shops${qs(params)}`),
    shop: (id) => get(`/admin/shops/${id}`),
    updateShop: (id, body) => patch(`/admin/shops/${id}`, body),
    users: (params) => get(`/admin/users${qs(params)}`),
    updateUser: (id, body) => patch(`/admin/users/${id}`, body),
    impersonate: (shopId) => post(`/admin/impersonate/${shopId}`),
    settings: () => get('/admin/settings'),
    updateSettings: (body) => patch('/admin/settings', body),
  },
};
