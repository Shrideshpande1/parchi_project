import { create } from 'zustand';

const THEME_KEY = 'chitti.theme';

function readTheme() {
  try {
    const stored = localStorage.getItem(THEME_KEY);
    if (stored) return stored;
  } catch {
    /* storage blocked */
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function applyTheme(theme) {
  document.documentElement.classList.toggle('dark', theme === 'dark');
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* storage blocked */
  }
}

let toastId = 0;

export const useUiStore = create((set, get) => ({
  theme: readTheme(),
  online: navigator.onLine,
  toasts: [],

  setTheme: (theme) => {
    applyTheme(theme);
    set({ theme });
  },
  toggleTheme: () => get().setTheme(get().theme === 'dark' ? 'light' : 'dark'),
  setOnline: (online) => set({ online }),

  toast: (message, { type = 'info', ms = 2600 } = {}) => {
    const id = ++toastId;
    set((s) => ({ toasts: [...s.toasts, { id, message, type }] }));
    if (ms) setTimeout(() => get().dismiss(id), ms);
    return id;
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));

export const toast = (msg, opts) => useUiStore.getState().toast(msg, opts);
export const toastError = (err) =>
  useUiStore.getState().toast(err?.message || 'Something went wrong', { type: 'error' });
export const toastSuccess = (msg) => useUiStore.getState().toast(msg, { type: 'success' });

// keep the <html> class in step with the stored choice on first load
applyTheme(useUiStore.getState().theme);

window.addEventListener('online', () => useUiStore.getState().setOnline(true));
window.addEventListener('offline', () => useUiStore.getState().setOnline(false));
