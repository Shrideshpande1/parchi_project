import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Screen, AppBar, PageBody } from '../../components/layout/Shell.jsx';
import { SearchInput } from '../../components/ui/Field.jsx';
import { Badge } from '../../components/ui/Money.jsx';
import { Chip } from '../../components/ui/Button.jsx';
import { ConfirmDialog } from '../../components/ui/Sheet.jsx';
import { EmptyState, ErrorState, RowSkeleton } from '../../components/ui/Feedback.jsx';
import { api } from '../../lib/api.js';
import { useDebounced } from '../../hooks/useDebounced.js';
import { formatInr } from '../../lib/money.js';
import { dateOf } from '../../lib/format.js';
import { useT } from '../../i18n/index.jsx';
import { useAuthStore } from '../../store/authStore.js';
import { toastError, toastSuccess } from '../../store/uiStore.js';

export default function AdminShops() {
  const t = useT();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const impersonate = useAuthStore((s) => s.impersonate);

  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [confirm, setConfirm] = useState(null);
  const search = useDebounced(query.trim(), 300);

  const shops = useQuery({
    queryKey: ['admin-shops', search, status],
    queryFn: () => api.admin.shops({ q: search || undefined, status, limit: 50 }),
  });

  async function setShopStatus(shop, next) {
    try {
      await api.admin.updateShop(shop.id, {
        status: next,
        reason: next === 'blocked' ? 'Blocked by admin' : '',
      });
      qc.invalidateQueries({ queryKey: ['admin-shops'] });
      qc.invalidateQueries({ queryKey: ['admin-stats'] });
      toastSuccess(next === 'blocked' ? 'Shop blocked' : 'Shop reopened');
    } catch (err) {
      toastError(err);
    } finally {
      setConfirm(null);
    }
  }

  return (
    <Screen admin>
      <AppBar
        title={`${t('admin.shops')}${shops.data ? ` (${shops.data.total})` : ''}`}
        subtitle={t('admin.shopsHint')}
        actions={<Badge tone="saffron">{t('admin.badge')}</Badge>}
      />

      <PageBody className="gap-gutter-md">
        <SearchInput
          placeholder={t('admin.searchShops')}
          aria-label={t('admin.searchShops')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />

        <div className="flex items-center gap-gutter-sm">
          <Chip active={status === 'all'} onClick={() => setStatus('all')}>
            {t('common.all')}
          </Chip>
          <Chip active={status === 'active'} onClick={() => setStatus('active')}>
            {t('admin.open')}
          </Chip>
          <Chip active={status === 'blocked'} onClick={() => setStatus('blocked')}>
            {t('admin.blocked')}
          </Chip>
        </div>

        {shops.isError ? (
          <ErrorState error={shops.error} onRetry={shops.refetch} />
        ) : shops.isLoading ? (
          <RowSkeleton count={4} />
        ) : shops.data?.shops?.length ? (
          <div className="flex flex-col gap-gutter-md">
            {shops.data.shops.map((shop) => (
              <article key={shop.id} className="card p-gutter-lg flex flex-col gap-gutter-md">
                <div className="flex items-start justify-between gap-gutter-sm">
                  <div className="min-w-0">
                    <h2 className="font-body text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
                      {shop.name}
                    </h2>
                    <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                      {[shop.address, shop.phone].filter(Boolean).join(' · ') || shop.owner?.email}
                    </p>
                    <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                      {shop.bills} {t('common.bills')} · {formatInr(shop.revenue)}
                      {shop.lastBillAt ? ` · last ${dateOf(shop.lastBillAt)}` : ''}
                    </p>
                  </div>
                  <Badge tone={shop.status === 'blocked' ? 'danger' : 'teal'}>
                    {shop.status === 'blocked' ? t('admin.blocked') : t('admin.open')}
                  </Badge>
                </div>

                <div className="grid grid-cols-2 gap-gutter-sm">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await impersonate(shop.id);
                        navigate('/');
                      } catch (err) {
                        toastError(err);
                      }
                    }}
                    className="min-h-11 rounded-md bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-body text-label-md"
                  >
                    {t('admin.impersonate')}
                  </button>

                  {shop.status === 'blocked' ? (
                    <button
                      type="button"
                      onClick={() => setShopStatus(shop, 'active')}
                      className="min-h-11 rounded-md bg-teal-soft text-teal-total font-body text-label-md"
                    >
                      {t('admin.reopen')}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirm(shop)}
                      className="min-h-11 rounded-md bg-light-error-container text-light-on-error-container font-body text-label-md"
                    >
                      {t('admin.block')}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <EmptyState icon="storefront" title="No shops match that" />
        )}
      </PageBody>

      <ConfirmDialog
        open={Boolean(confirm)}
        danger
        title={`${t('admin.block')}?`}
        body={`${confirm?.name} will not be able to bill until you reopen it. No data is deleted.`}
        confirmLabel={t('admin.block')}
        onConfirm={() => setShopStatus(confirm, 'blocked')}
        onClose={() => setConfirm(null)}
      />
    </Screen>
  );
}
