import { useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api.js';
import { rankItems } from '../lib/search.js';
import { useAuthStore } from '../store/authStore.js';

/** Every shop-scoped cache key starts with the shop, so switching shops never
 *  shows the previous shop's tiles. */
export const useShopKey = () => useAuthStore((s) => s.shopId);

export function useCategories(params = { withCounts: true }) {
  const shopId = useShopKey();
  return useQuery({
    queryKey: ['categories', shopId, params],
    queryFn: () => api.categories.list(params),
    enabled: Boolean(shopId),
    select: (d) => d.categories,
    staleTime: 60_000,
  });
}

/**
 * How much the shop sells that fits none of its shelves.
 *
 * Same query key as useCategories({ withCounts: true }), so this reads the
 * answer already in the cache rather than asking again -- the count rides
 * along on a request the home screen makes anyway.
 */
export function useUncategorised() {
  const shopId = useShopKey();
  return useQuery({
    queryKey: ['categories', shopId, { withCounts: true }],
    queryFn: () => api.categories.list({ withCounts: true }),
    enabled: Boolean(shopId),
    select: (d) => d.uncategorised || { itemCount: 0, lowStockCount: 0 },
    staleTime: 60_000,
  });
}

export function useItems(params = {}, { enabled = true } = {}) {
  const shopId = useShopKey();
  return useQuery({
    queryKey: ['items', shopId, params],
    queryFn: () => api.items.list(params),
    enabled: Boolean(shopId) && enabled,
    staleTime: 30_000,
    // searching changes the key on every keystroke; without this the grid
    // blanks to skeletons between letters, which looks broken on a phone
    placeholderData: (prev) => prev,
  });
}

/** How many items are held in the browser for searching before we give up and
 *  ask the server instead. A shop this size is well inside one page. */
export const LOCAL_SEARCH_CAP = 200;

/**
 * Searching the catalogue, forgivingly.
 *
 * The shop's items are fetched once and the matching happens here, so a
 * misspelling, a different script or a different size still finds the tile --
 * none of which a database `LIKE` can do. It also answers instantly and works
 * offline. If a shop ever outgrows one page, the query goes back to the server
 * and only the ranking stays local; `degraded` says when that has happened.
 */
export function useItemSearch(query, { categoryId, sort, limit = LOCAL_SEARCH_CAP } = {}) {
  const scope = {
    ...(categoryId ? { categoryId } : {}),
    ...(sort ? { sort } : {}),
    limit,
  };

  const local = useItems(scope);
  const total = local.data?.total ?? 0;
  const loaded = local.data?.items?.length ?? 0;
  const degraded = total > loaded;
  const q = String(query || '').trim();

  const remote = useItems({ ...scope, q }, { enabled: degraded && q.length > 0 });
  const source = degraded && q ? remote : local;
  const list = source.data?.items;

  const all = useMemo(() => list || [], [list]);
  const items = useMemo(() => (q ? rankItems(q, all) : all), [all, q]);

  return {
    items,
    // the whole loaded page, search or no search: the spoken-order matcher and
    // the cart's stock figures want the catalogue, not what is on screen
    all,
    total,
    degraded,
    isLoading: source.isLoading,
    isError: source.isError,
    error: source.error,
    refetch: source.refetch,
  };
}

export function useItem(id) {
  const shopId = useShopKey();
  return useQuery({
    queryKey: ['item', shopId, id],
    queryFn: () => api.items.get(id),
    enabled: Boolean(id && shopId),
    select: (d) => d.item,
  });
}

export function useBills(params = {}) {
  const shopId = useShopKey();
  return useQuery({
    queryKey: ['bills', shopId, params],
    queryFn: () => api.bills.list(params),
    enabled: Boolean(shopId),
    staleTime: 10_000,
  });
}

export function useBill(id) {
  const shopId = useShopKey();
  return useQuery({
    queryKey: ['bill', shopId, id],
    queryFn: () => api.bills.get(id),
    enabled: Boolean(id && shopId),
  });
}

export function useSummary(range = 'today') {
  const shopId = useShopKey();
  return useQuery({
    queryKey: ['summary', shopId, range],
    queryFn: () => api.reports.summary({ range }),
    enabled: Boolean(shopId),
    staleTime: 30_000,
  });
}

export function useTopItems(range = 'month', limit = 8, by = 'qty') {
  const shopId = useShopKey();
  return useQuery({
    queryKey: ['top-items', shopId, range, limit, by],
    queryFn: () => api.reports.topItems({ range, limit, by }),
    enabled: Boolean(shopId),
    select: (d) => d.items,
    staleTime: 60_000,
  });
}

export function useLowStock() {
  const shopId = useShopKey();
  return useQuery({
    queryKey: ['low-stock', shopId],
    queryFn: () => api.reports.lowStock(),
    enabled: Boolean(shopId),
    select: (d) => d.items,
    staleTime: 60_000,
  });
}

export function useStaff() {
  const shopId = useShopKey();
  return useQuery({
    queryKey: ['staff', shopId],
    queryFn: () => api.shops.staff(),
    enabled: Boolean(shopId),
    select: (d) => d.staff,
  });
}

/** Invalidates everything a catalogue or stock change can affect. */
export function useCatalogueInvalidator() {
  const qc = useQueryClient();
  const shopId = useShopKey();
  return () => {
    qc.invalidateQueries({ queryKey: ['items', shopId] });
    qc.invalidateQueries({ queryKey: ['categories', shopId] });
    qc.invalidateQueries({ queryKey: ['low-stock', shopId] });
    qc.invalidateQueries({ queryKey: ['item', shopId] });
  };
}

export function useBillsInvalidator() {
  const qc = useQueryClient();
  const shopId = useShopKey();
  return () => {
    qc.invalidateQueries({ queryKey: ['bills', shopId] });
    qc.invalidateQueries({ queryKey: ['summary', shopId] });
    qc.invalidateQueries({ queryKey: ['top-items', shopId] });
    qc.invalidateQueries({ queryKey: ['items', shopId] });
    qc.invalidateQueries({ queryKey: ['low-stock', shopId] });
  };
}

export { useMutation, useQueryClient, useQuery };
