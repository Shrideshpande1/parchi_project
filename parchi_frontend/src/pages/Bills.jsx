import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Screen, AppBar, PageBody } from '../components/layout/Shell.jsx';
import { SearchInput } from '../components/ui/Field.jsx';
import { Chip } from '../components/ui/Button.jsx';
import { Icon } from '../components/ui/Icon.jsx';
import { Badge } from '../components/ui/Money.jsx';
import { EmptyState, ErrorState, RowSkeleton } from '../components/ui/Feedback.jsx';
import { useBills } from '../hooks/useQueries.js';
import { useDebounced } from '../hooks/useDebounced.js';
import { formatInr } from '../lib/money.js';
import { dayLabel, timeOf } from '../lib/format.js';
import { groupByDay } from '../lib/format.js';
import { useT } from '../i18n/index.jsx';
import { OfflineQueueCard } from '../components/OfflineQueueCard.jsx';

export default function Bills() {
  const t = useT();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all'); // all | unpaid | void
  const search = useDebounced(query.trim(), 300);

  const { data, isLoading, isError, error, refetch } = useBills({
    q: search || undefined,
    unpaid: filter === 'unpaid' ? 'true' : undefined,
    status: filter === 'void' ? 'void' : undefined,
    limit: 60,
  });

  const groups = groupByDay(data?.bills || []);

  return (
    <Screen>
      <AppBar title={t('bills.title')} subtitle={t('bills.hint')} />

      <PageBody>
        <section className="card p-gutter-lg flex items-center justify-between">
          <div>
            <p className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {t('bills.todayTotal')}
            </p>
            <p className="font-headline text-display-lg-mobile text-teal-total dark:text-dark-secondary tabular-nums">
              {formatInr(data?.today?.total || 0)}
            </p>
          </div>
          <span className="px-3 py-1.5 rounded-full bg-teal-soft dark:bg-dark-secondary-container text-teal-total dark:text-dark-on-secondary-container font-body text-label-md tabular-nums">
            {data?.today?.bills || 0} {t('common.bills')}
          </span>
        </section>

        <OfflineQueueCard />

        <SearchInput
          placeholder={t('bills.searchPlaceholder')}
          aria-label={t('bills.searchPlaceholder')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />

        <div className="flex items-center gap-gutter-sm overflow-x-auto pb-1">
          <Chip active={filter === 'all'} onClick={() => setFilter('all')}>
            {t('common.all')}
          </Chip>
          <Chip active={filter === 'unpaid'} icon="schedule" onClick={() => setFilter('unpaid')}>
            {t('bills.unpaid')}
          </Chip>
          <Chip active={filter === 'void'} icon="block" onClick={() => setFilter('void')}>
            {t('receipt.voided')}
          </Chip>
        </div>

        {isError ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : isLoading ? (
          <RowSkeleton count={5} />
        ) : groups.length ? (
          groups.map((group) => (
            <section key={group.key} className="flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between px-1">
                <h2 className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {dayLabel(group.date, t)}
                </h2>
                <span className="font-body text-label-sm text-teal-total dark:text-dark-secondary tabular-nums">
                  {formatInr(group.total)}
                </span>
              </div>

              <div className="list-card">
                {group.bills.map((bill) => (
                  <button
                    key={bill.id}
                    type="button"
                    onClick={() => navigate(`/bill/${bill.id}`)}
                    className="w-full p-gutter-lg flex items-center justify-between gap-gutter-md text-left active:bg-light-surface-container dark:active:bg-dark-surface-container"
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface">
                        {bill.billNo} · {timeOf(bill.createdAt)}
                      </p>
                      <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                        {bill.itemCount} {t('common.items')} · {t(`bill.${bill.paymentMode}`)}
                        {bill.customer?.name ? ` · ${bill.customer.name}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-gutter-sm shrink-0">
                      {bill.status === 'void' && (
                        <Badge tone="danger">
                          <Icon name="block" size={14} /> {t('receipt.voided')}
                        </Badge>
                      )}
                      {!bill.paid && bill.status !== 'void' && (
                        <Badge tone="saffron">{t('bills.unpaid')}</Badge>
                      )}
                      <span
                        className={`font-headline text-headline-md tabular-nums ${
                          bill.status === 'void'
                            ? 'line-through text-light-on-surface-variant'
                            : 'text-teal-total dark:text-dark-secondary'
                        }`}
                      >
                        {formatInr(bill.total)}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          ))
        ) : (
          <EmptyState icon="receipt_long" title={t('bills.empty')} />
        )}
      </PageBody>
    </Screen>
  );
}
