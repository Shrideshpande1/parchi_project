export function pageParams(query, { limit = 25, maxLimit = 100 } = {}) {
  const page = Math.max(1, Number(query.page) || 1);
  const perPage = Math.min(maxLimit, Math.max(1, Number(query.limit) || limit));
  return { page, limit: perPage, skip: (page - 1) * perPage };
}

export function pageMeta(total, { page, limit }) {
  return { total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) };
}

/** Escapes a user string so it can sit inside a RegExp safely. */
export const escapeRe = (s = '') => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
