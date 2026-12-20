import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Screen, AppBar, PageBody } from '../../components/layout/Shell.jsx';
import { Badge } from '../../components/ui/Money.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Icon } from '../../components/ui/Icon.jsx';
import { ErrorState, RowSkeleton } from '../../components/ui/Feedback.jsx';
import { api } from '../../lib/api.js';
import { formatInr } from '../../lib/money.js';
import { useT } from '../../i18n/index.jsx';
import { useAuthStore } from '../../store/authStore.js';

function StatCard({ icon, label, value, sub, tone = 'teal' }) {
  const colour = {
    teal: 'text-teal-total dark:text-dark-secondary',
    saffron: 'text-saffron',
    error: 'text-light-error dark:text-dark-error',
  }[tone];
  return (
    <article className="card p-gutter-lg flex flex-col gap-1">
      <div className="flex items-center gap-gutter-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
        <Icon name={icon} size={18} />
        <p className="font-body text-label-sm">{label}</p>
      </div>
      <p className={`font-headline text-headline-lg tabular-nums ${colour}`}>{value}</p>
      {sub && (
        <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
          {sub}
        </p>
      )}
    </article>
  );
}

export default function AdminDashboard() {
  const t = useT();
  const navigate = useNavigate();
  const shops = useAuthStore((s) => s.shops);

  const stats = useQuery({ queryKey: ['admin-stats'], queryFn: api.admin.stats, staleTime: 30_000 });

  return (
    <Screen admin>
      <AppBar
        title={t('admin.dashboard')}
        subtitle="Every shop on Chitti"
        actions={<Badge tone="saffron">{t('admin.badge')}</Badge>}
      />

      <PageBody>
        {stats.isError ? (
          <ErrorState error={stats.error} onRetry={stats.refetch} />
        ) : stats.isLoading ? (
          <RowSkeleton count={4} />
        ) : (
          <>
            <article className="card p-gutter-lg flex items-center justify-between">
              <div>
                <p className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {t('admin.revenueToday')}
                </p>
                <p className="font-headline text-display-lg-mobile text-teal-total dark:text-dark-secondary tabular-nums">
                  {formatInr(stats.data.today.total)}
                </p>
              </div>
              <span className="px-3 py-1.5 rounded-full bg-teal-soft dark:bg-dark-secondary-container text-teal-total dark:text-dark-on-secondary-container font-body text-label-md tabular-nums">
                {stats.data.today.bills} {t('common.bills')}
              </span>
            </article>

            <div className="grid grid-cols-2 gap-gutter-md">
              <StatCard
                icon="storefront"
                label={t('admin.totalShops')}
                value={stats.data.shops.total}
                sub={`${stats.data.shops.active} open · ${stats.data.shops.blocked} blocked`}
              />
              <StatCard
                icon="group"
                label={t('admin.totalUsers')}
                value={stats.data.users.total}
                sub={`+${stats.data.users.newThisWeek} this week`}
                tone="saffron"
              />
              <StatCard
                icon="trending_up"
                label={t('admin.activeWeek')}
                value={stats.data.activeShopsThisWeek}
                sub="shops billed in 7 days"
              />
              <StatCard icon="inventory_2" label="Items" value={stats.data.items} sub="live across all shops" />
            </div>

            <div className="grid grid-cols-2 gap-gutter-sm">
              <Button variant="outline" icon="storefront" onClick={() => navigate('/admin/shops')}>
                {t('admin.shops')}
              </Button>
              <Button variant="outline" icon="group" onClick={() => navigate('/admin/users')}>
                {t('admin.users')}
              </Button>
            </div>

            {shops.length > 0 && (
              <Button variant="secondary" full icon="arrow_back" onClick={() => navigate('/')}>
                Back to my shop
              </Button>
            )}
          </>
        )}
      </PageBody>
    </Screen>
  );
}
