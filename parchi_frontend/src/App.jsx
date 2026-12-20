import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AnimatePresence } from 'framer-motion';

import { I18nProvider } from './i18n/index.jsx';
import { useAuthStore } from './store/authStore.js';
import { useUiStore, toastSuccess } from './store/uiStore.js';
import { startQueueWatcher } from './lib/offlineQueue.js';
import { ApiError } from './lib/api.js';
import { Toaster, FullPageLoader } from './components/ui/Feedback.jsx';

import Login from './pages/Login.jsx';
import Home from './pages/Home.jsx';

/**
 * A route chunk can fail to load: the phone dropped off the network, or a
 * deploy changed the file's hash while the tab was open. Retry once after a
 * beat, then reload the app rather than leaving a blank screen.
 */
function lazyRoute(load) {
  return lazy(() =>
    load().catch(
      () =>
        new Promise((resolve, reject) => {
          setTimeout(() => {
            load().then(resolve, (err) => {
              if (navigator.onLine) window.location.reload();
              else reject(err);
            });
          }, 600);
        })
    )
  );
}

const ShopSetup = lazyRoute(() => import('./pages/ShopSetup.jsx'));
const CategoryPage = lazyRoute(() => import('./pages/CategoryPage.jsx'));
const ItemDetail = lazyRoute(() => import('./pages/ItemDetail.jsx'));
const MakeBill = lazyRoute(() => import('./pages/MakeBill.jsx'));
const BillReceipt = lazyRoute(() => import('./pages/BillReceipt.jsx'));
const Bills = lazyRoute(() => import('./pages/Bills.jsx'));
const Stock = lazyRoute(() => import('./pages/Stock.jsx'));
const Reports = lazyRoute(() => import('./pages/Reports.jsx'));
const Settings = lazyRoute(() => import('./pages/Settings.jsx'));
const AdminDashboard = lazyRoute(() => import('./pages/admin/AdminDashboard.jsx'));
const AdminShops = lazyRoute(() => import('./pages/admin/AdminShops.jsx'));
const AdminUsers = lazyRoute(() => import('./pages/admin/AdminUsers.jsx'));
const AdminSettings = lazyRoute(() => import('./pages/admin/AdminSettings.jsx'));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (count, error) => {
        // a 4xx will not get better by asking again
        if (error instanceof ApiError && error.status < 500) return false;
        return count < 2;
      },
      refetchOnWindowFocus: false,
      staleTime: 15_000,
    },
  },
});

/** Signed in, with a shop. Sends a brand-new user to /setup. */
function RequireShop({ children }) {
  const status = useAuthStore((s) => s.status);
  const shops = useAuthStore((s) => s.shops);
  const isAdmin = useAuthStore((s) => s.user?.role === 'superadmin');
  const location = useLocation();

  if (status === 'loading') return <FullPageLoader />;
  if (status === 'out') return <Navigate to="/login" replace state={{ from: location }} />;
  if (!shops.length) return <Navigate to={isAdmin ? '/admin' : '/setup'} replace />;
  return children;
}

function RequireAuth({ children }) {
  const status = useAuthStore((s) => s.status);
  if (status === 'loading') return <FullPageLoader />;
  if (status === 'out') return <Navigate to="/login" replace />;
  return children;
}

function RequireAdmin({ children }) {
  const status = useAuthStore((s) => s.status);
  const isAdmin = useAuthStore((s) => s.user?.role === 'superadmin');
  if (status === 'loading') return <FullPageLoader />;
  if (status === 'out') return <Navigate to="/login" replace />;
  if (!isAdmin) return <Navigate to="/" replace />;
  return children;
}

function RedirectIfSignedIn({ children }) {
  const status = useAuthStore((s) => s.status);
  const shops = useAuthStore((s) => s.shops);
  const isAdmin = useAuthStore((s) => s.user?.role === 'superadmin');
  if (status === 'loading') return <FullPageLoader />;
  if (status === 'in') return <Navigate to={shops.length ? '/' : isAdmin ? '/admin' : '/setup'} replace />;
  return children;
}

function AppRoutes() {
  const location = useLocation();
  return (
    <Suspense fallback={<FullPageLoader />}>
      <AnimatePresence mode="wait">
        <Routes location={location} key={location.pathname}>
          <Route path="/login" element={<RedirectIfSignedIn><Login /></RedirectIfSignedIn>} />
          <Route path="/setup" element={<RequireAuth><ShopSetup /></RequireAuth>} />

          <Route path="/" element={<RequireShop><Home /></RequireShop>} />
          <Route path="/c/:id" element={<RequireShop><CategoryPage /></RequireShop>} />
          <Route path="/v/:id" element={<RequireShop><ItemDetail /></RequireShop>} />
          <Route path="/bill/new" element={<RequireShop><MakeBill /></RequireShop>} />
          <Route path="/bill/offline/:clientId" element={<RequireShop><BillReceipt /></RequireShop>} />
          <Route path="/bill/:id" element={<RequireShop><BillReceipt /></RequireShop>} />
          <Route path="/bills" element={<RequireShop><Bills /></RequireShop>} />
          <Route path="/stock" element={<RequireShop><Stock /></RequireShop>} />
          <Route path="/reports" element={<RequireShop><Reports /></RequireShop>} />
          <Route path="/settings" element={<RequireShop><Settings /></RequireShop>} />

          <Route path="/admin" element={<RequireAdmin><AdminDashboard /></RequireAdmin>} />
          <Route path="/admin/shops" element={<RequireAdmin><AdminShops /></RequireAdmin>} />
          <Route path="/admin/users" element={<RequireAdmin><AdminUsers /></RequireAdmin>} />
          <Route path="/admin/settings" element={<RequireAdmin><AdminSettings /></RequireAdmin>} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AnimatePresence>
    </Suspense>
  );
}

export default function App() {
  const bootstrap = useAuthStore((s) => s.bootstrap);
  const status = useAuthStore((s) => s.status);
  const locale = useAuthStore((s) => s.locale);
  const online = useUiStore((s) => s.online);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  // push queued bills as soon as the network returns
  useEffect(() => {
    if (status !== 'in') return undefined;
    return startQueueWatcher((res) => {
      queryClient.invalidateQueries({ queryKey: ['bills'] });
      queryClient.invalidateQueries({ queryKey: ['summary'] });
      toastSuccess(`${res.synced} offline ${res.synced === 1 ? 'bill' : 'bills'} synced`);
    });
  }, [status, online]);

  return (
    <QueryClientProvider client={queryClient}>
      <I18nProvider locale={locale}>
        <BrowserRouter>
          <AppRoutes />
          <Toaster />
        </BrowserRouter>
      </I18nProvider>
    </QueryClientProvider>
  );
}
