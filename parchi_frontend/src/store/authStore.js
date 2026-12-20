import { create } from 'zustand';
import { api, setAccessToken, setActiveShopId, setAuthLostHandler } from '../lib/api.js';

const SHOP_KEY = 'chitti.shopId';
const LOCALE_KEY = 'chitti.locale';

const read = (k) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const write = (k, v) => {
  try {
    v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v);
  } catch {
    /* storage blocked */
  }
};

export const useAuthStore = create((set, get) => ({
  status: 'loading', // loading | out | in
  user: null,
  shops: [],
  shopId: read(SHOP_KEY),
  locale: read(LOCALE_KEY) || 'en',
  announcement: null,
  impersonating: false,

  // derived values live in the selectors at the bottom of this file, not as
  // getters: zustand's set() copies state with Object.assign, which would
  // freeze a getter into a stale value

  /** Called once at boot: a valid refresh cookie signs the user back in. */
  bootstrap: async () => {
    setActiveShopId(get().shopId);
    try {
      await api.auth.refresh();
      const me = await api.auth.me();
      get().applySession(me);
      set({ status: 'in' });
    } catch {
      set({ status: 'out', user: null, shops: [] });
    }
  },

  applySession: ({ user, shops = [], announcement = null, activeShopId: active }) => {
    const current = get().shopId || active;
    // drop a stored shop the user no longer belongs to
    const valid =
      shops.some((s) => String(s.id) === String(current)) || user?.role === 'superadmin'
        ? current
        : shops[0]?.id || null;

    setActiveShopId(valid);
    write(SHOP_KEY, valid);
    set({ user, shops, announcement, shopId: valid, locale: user?.locale || get().locale });
  },

  signInWithGoogle: async (idToken) => {
    const res = await api.auth.google(idToken, get().locale);
    return get().applyLogin(res);
  },

  signInWithPassword: async (email, password) => {
    const res = await api.auth.login({ email, password, locale: get().locale });
    return get().applyLogin(res);
  },

  registerWithPassword: async ({ email, password, name }) => {
    const res = await api.auth.register({ email, password, name, locale: get().locale });
    return get().applyLogin(res);
  },

  applyLogin: (res) => {
    setAccessToken(res.accessToken);
    get().applySession(res);
    set({ status: 'in' });
    return res;
  },

  selectShop: async (shopId) => {
    const res = await api.auth.selectShop(shopId);
    setAccessToken(res.accessToken);
    setActiveShopId(shopId);
    write(SHOP_KEY, shopId);
    set({ shopId, impersonating: false });
    return res;
  },

  /** Admin support mode: act inside a shop the admin does not belong to. */
  impersonate: async (shopId) => {
    const res = await api.admin.impersonate(shopId);
    setAccessToken(res.accessToken);
    setActiveShopId(shopId);
    write(SHOP_KEY, shopId);
    set({
      shopId,
      impersonating: true,
      shops: [
        ...get().shops.filter((s) => String(s.id) !== String(shopId)),
        { ...res.shop, myRole: 'owner' },
      ],
    });
    return res;
  },

  refreshSession: async () => {
    const me = await api.auth.me();
    get().applySession(me);
    return me;
  },

  addShop: (shop) => {
    const shops = [...get().shops, { ...shop, myRole: 'owner' }];
    setActiveShopId(shop.id);
    write(SHOP_KEY, shop.id);
    set({ shops, shopId: shop.id });
  },

  setLocale: async (locale) => {
    write(LOCALE_KEY, locale);
    set({ locale });
    if (get().status === 'in') {
      try {
        await api.auth.updateMe({ locale });
      } catch {
        /* keep the local choice even if the save fails */
      }
    }
  },

  signOut: async () => {
    try {
      await api.auth.logout();
    } catch {
      /* already gone */
    }
    setAccessToken(null);
    setActiveShopId(null);
    write(SHOP_KEY, null);
    set({ status: 'out', user: null, shops: [], shopId: null, impersonating: false });
  },

  /** The api client calls this when a refresh fails mid-session. */
  handleAuthLost: () => {
    setAccessToken(null);
    set({ status: 'out', user: null, shops: [] });
  },
}));

setAuthLostHandler(() => useAuthStore.getState().handleAuthLost());

/* ---- selectors ---- */

export const selectShop = (s) =>
  s.shops.find((x) => String(x.id) === String(s.shopId)) || null;

export const selectShopRole = (s) => {
  if (s.user?.role === 'superadmin') return 'owner';
  return selectShop(s)?.myRole || null;
};

export const selectIsOwner = (s) => selectShopRole(s) === 'owner';
export const selectIsSuperAdmin = (s) => s.user?.role === 'superadmin';
export const selectCanSeeReports = (s) =>
  selectIsOwner(s) || Boolean(selectShop(s)?.settings?.staffCanViewReports);

export const useShop = () => useAuthStore(selectShop);
export const useShopRole = () => useAuthStore(selectShopRole);
export const useIsOwner = () => useAuthStore(selectIsOwner);
export const useIsSuperAdmin = () => useAuthStore(selectIsSuperAdmin);
export const useCanSeeReports = () => useAuthStore(selectCanSeeReports);
