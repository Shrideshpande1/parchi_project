import { Screen, AppBar, PageBody } from '../components/layout/Shell.jsx';
import { Icon } from '../components/ui/Icon.jsx';
import { EmptyState, ErrorState, RowSkeleton } from '../components/ui/Feedback.jsx';
import { useSummary, useTopItems, useLowStock } from '../hooks/useQueries.js';
import { formatInr, unitLabel } from '../lib/money.js';
import { thumb } from '../lib/photos.js';
import { useT } from '../i18n/index.jsx';
import { useNavigate } from 'react-router-dom';

function SummaryBar({ series }) {
  if (!series?.length) return null;
  const max = Math.max(...series.map((d) => d.total), 1);
  return (
    <div className="flex items-end gap-1 h-16 pt-gutter-sm" aria-hidden="true">
      {series.map((d) => (
        <div
          key={d.day}
          title={`${d.day}: ${formatInr(d.total)}`}
          style={{ height: `${Math.max(6, (d.total / max) * 100)}%` }}
          className="flex-1 min-w-[6px] rounded-sm bg-teal-total/70 dark:bg-dark-secondary/70"
        />
      ))}
    </div>
  );
}

export default function Reports() {
  const t = useT();
  const navigate = useNavigate();

  const today = useSummary('today');
  const week = useSummary('week');
  const month = useSummary('month');
  const top = useTopItems('month', 8);
  const low = useLowStock();

  if (today.isError) {
    return (
      <Screen>
        <AppBar title={t('reports.title')} subtitle={t('reports.hint')} />
        <ErrorState error={today.error} onRetry={today.refetch} />
      </Screen>
    );
  }

  return (
    <Screen>
      <AppBar title={t('reports.title')} subtitle={t('reports.hint')} />

      <PageBody>
        <section className="grid grid-cols-1 gap-gutter-md">
          <article className="card p-gutter-lg flex flex-col gap-gutter-xs">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {t('common.today')}
                </p>
                <p className="font-headline text-display-lg-mobile text-teal-total dark:text-dark-secondary tabular-nums">
                  {formatInr(today.data?.total || 0)}
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-teal-soft dark:bg-dark-secondary-container text-teal-total dark:text-dark-on-secondary-container font-body text-label-sm tabular-nums">
                {today.data?.bills || 0} {t('common.bills')}
              </span>
            </div>
            {today.data?.averageBill > 0 && (
              <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                {t('reports.avgBill')}: {formatInr(today.data.averageBill)}
              </p>
            )}
          </article>

          <div className="grid grid-cols-2 gap-gutter-md">
            <article className="card p-gutter-lg flex flex-col gap-1">
              <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {t('common.week')}
              </p>
              <p className="font-headline text-headline-lg text-teal-total dark:text-dark-secondary tabular-nums">
                {formatInr(week.data?.total || 0)}
              </p>
              <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                {week.data?.bills || 0} {t('common.bills')}
              </p>
              <SummaryBar series={week.data?.series} />
            </article>

            <article className="card p-gutter-lg flex flex-col gap-1">
              <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {t('common.month')}
              </p>
              <p className="font-headline text-headline-lg text-teal-total dark:text-dark-secondary tabular-nums">
                {formatInr(month.data?.total || 0)}
              </p>
              <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                {month.data?.bills || 0} {t('common.bills')}
              </p>
              <SummaryBar series={month.data?.series} />
            </article>
          </div>

          {month.data?.udhaar?.bills > 0 && (
            <article className="card p-gutter-lg flex items-center justify-between">
              <div className="flex items-center gap-gutter-md">
                <Icon name="schedule" size={22} className="text-warning" />
                <div>
                  <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                    {t('reports.udhaar')}
                  </p>
                  <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {month.data.udhaar.bills} {t('common.bills')}
                  </p>
                </div>
              </div>
              <span className="font-headline text-headline-md text-warning tabular-nums">
                {formatInr(month.data.udhaar.total)}
              </span>
            </article>
          )}
        </section>

        <section className="flex flex-col gap-gutter-sm">
          <h2 className="font-body text-title-lg text-light-on-surface dark:text-dark-on-surface">
            {t('reports.topItems')}
          </h2>
          {top.isLoading ? (
            <RowSkeleton count={3} />
          ) : top.data?.length ? (
            <div className="list-card">
              {top.data.map((item) => (
                <button
                  key={item.itemId}
                  type="button"
                  onClick={() => navigate(`/v/${item.itemId}`)}
                  className="w-full p-gutter-md flex items-center justify-between gap-gutter-md text-left"
                >
                  <div className="flex items-center gap-gutter-md min-w-0">
                    {item.imageUrl ? (
                      <img src={thumb(item.imageUrl, 120)} alt="" className="w-11 h-11 rounded-md object-cover" />
                    ) : (
                      <span className="w-11 h-11 rounded-md bg-light-surface-container dark:bg-dark-surface-container" />
                    )}
                    <div className="min-w-0">
                      <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">
                        {item.name}
                      </p>
                      <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                        {t('reports.sold', { qty: item.qty, unit: unitLabel(item, { short: true }) })}
                      </p>
                    </div>
                  </div>
                  <span className="font-headline text-title-lg text-teal-total dark:text-dark-secondary tabular-nums shrink-0">
                    {formatInr(item.amount)}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <EmptyState icon="bar_chart" title={t('reports.noSales')} />
          )}
        </section>

        {low.data?.length > 0 && (
          <section className="flex flex-col gap-gutter-sm">
            <h2 className="font-body text-title-lg text-light-on-surface dark:text-dark-on-surface">
              {t('home.runningLow')}
            </h2>
            <div className="list-card">
              {low.data.slice(0, 8).map((item) => (
                <button
                  key={item.itemId}
                  type="button"
                  onClick={() => navigate(`/v/${item.itemId}`)}
                  className="w-full p-gutter-md flex items-center justify-between gap-gutter-md text-left"
                >
                  <span className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">
                    {item.name}
                  </span>
                  <span className="font-body text-label-md text-light-error dark:text-dark-error tabular-nums shrink-0">
                    {item.stock} {unitLabel(item, { short: true })}
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}
      </PageBody>
    </Screen>
  );
}
