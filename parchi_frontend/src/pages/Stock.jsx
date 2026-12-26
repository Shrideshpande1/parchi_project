import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Screen, AppBar, PageBody } from '../components/layout/Shell.jsx';
import { Button, Chip } from '../components/ui/Button.jsx';
import { SearchInput } from '../components/ui/Field.jsx';
import { Stepper } from '../components/ui/Stepper.jsx';
import { NumPad } from '../components/ui/NumPad.jsx';
import { Icon } from '../components/ui/Icon.jsx';
import { EmptyState, ErrorState, RowSkeleton } from '../components/ui/Feedback.jsx';
import { ItemSheet } from '../components/ItemSheet.jsx';
import { useItems, useItemSearch, useCatalogueInvalidator } from '../hooks/useQueries.js';
import { useDebounced } from '../hooks/useDebounced.js';
import { api } from '../lib/api.js';
import { thumb } from '../lib/photos.js';
import { rankItems } from '../lib/search.js';
import { unitLabel } from '../lib/money.js';
import { useT } from '../i18n/index.jsx';
import { useIsOwner } from '../store/authStore.js';
import { toastError } from '../store/uiStore.js';

export default function Stock() {
  const t = useT();
  const isOwner = useIsOwner();
  const invalidate = useCatalogueInvalidator();
  const [params, setParams] = useSearchParams();

  const [lowOnly, setLowOnly] = useState(params.get('low') === '1');
  // Restocking a sack of a thousand is not a thousand taps on +, so the
  // number itself opens a keypad: { item, stock }
  const [pad, setPad] = useState(null);
  const [query, setQuery] = useState('');
  const search = useDebounced(query.trim(), 300);
  const [sheetItem, setSheetItem] = useState(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [pending, setPending] = useState({}); // itemId -> optimistic stock

  useEffect(() => {
    setParams(lowOnly ? { low: '1' } : {}, { replace: true });
  }, [lowOnly, setParams]);

  const all = useItemSearch(search, { sort: 'name' });
  const low = useItems({ lowStock: true, limit: 200, sort: 'stock' });

  // the running-low list is short, so it is searched here with the same
  // forgiving matcher rather than left unfiltered while the box has text in it
  const lowList = useMemo(
    () => (search ? rankItems(search, low.data?.items || []) : low.data?.items || []),
    [low.data, search]
  );
  const list = lowOnly ? lowList : all.items;
  const query_ = lowOnly ? low : all;
  const lowCount = low.data?.total ?? 0;

  async function changeStock(item, next) {
    const delta = next - (pending[item.id] ?? item.stock);
    if (delta === 0) return;
    setPending((p) => ({ ...p, [item.id]: next }));
    try {
      await api.items.stock(item.id, { change: delta, reason: delta > 0 ? 'restock' : 'correction' });
      invalidate();
    } catch (err) {
      setPending((p) => {
        const { [item.id]: _gone, ...rest } = p;
        return rest;
      });
      toastError(err);
    }
  }

  return (
    <Screen>
      <AppBar
        title={t('stock.title')}
        subtitle={lowCount ? t('stock.lowCount', { count: lowCount }) : ' '}
        subtitleTone={lowCount ? 'error' : 'muted'}
        actions={
          isOwner ? (
            <Button
              size="sm"
              icon="add"
              className="rounded-full"
              onClick={() => {
                setSheetItem(null);
                setSheetOpen(true);
              }}
            >
              {t('stock.addItem')}
            </Button>
          ) : null
        }
      />

      <PageBody className="gap-gutter-md">
        <SearchInput
          placeholder={t('home.searchPlaceholder')}
          aria-label={t('home.searchPlaceholder')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />

        <div className="flex items-center gap-gutter-sm">
          <Chip active={!lowOnly} onClick={() => setLowOnly(false)}>
            {t('stock.allItems', { count: all.total })}
          </Chip>
          <Chip active={lowOnly} icon="warning" onClick={() => setLowOnly(true)}>
            {t('stock.runningLow', { count: lowCount })}
          </Chip>
        </div>

        {query_.isError ? (
          <ErrorState error={query_.error} onRetry={query_.refetch} />
        ) : query_.isLoading ? (
          <RowSkeleton count={6} />
        ) : list?.length ? (
          <div className="list-card">
            {list.map((item) => {
              const stock = pending[item.id] ?? item.stock;
              const state = stock <= 0 ? 'out' : stock <= item.lowStockAt ? 'low' : 'ok';
              return (
                <div key={item.id} className="p-gutter-md flex items-center justify-between gap-gutter-sm">
                  <button
                    type="button"
                    onClick={() => {
                      if (!isOwner) return;
                      setSheetItem(item);
                      setSheetOpen(true);
                    }}
                    className="flex items-center gap-gutter-md min-w-0 text-left flex-1"
                  >
                    {item.imageUrl ? (
                      <img
                        src={thumb(item.imageUrl, 120)}
                        alt=""
                        loading="lazy"
                        className="w-12 h-12 rounded-md object-cover shrink-0"
                      />
                    ) : (
                      <span
                        className={`w-12 h-12 rounded-md shrink-0 flex items-center justify-center ${
                          item.icon
                            ? 'bg-saffron-soft dark:bg-dark-surface-container'
                            : 'bg-light-surface-container dark:bg-dark-surface-container'
                        }`}
                      >
                        <Icon
                          name={item.icon || 'image'}
                          size={22}
                          className={item.icon ? 'text-light-primary dark:text-dark-primary' : 'text-light-outline'}
                        />
                      </span>
                    )}
                    <span className="min-w-0">
                      <span className="block font-body text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">
                        {item.name}
                      </span>
                      <span
                        className={`block font-body text-label-sm ${
                          state === 'ok'
                            ? 'text-teal-total dark:text-dark-secondary'
                            : 'text-light-error dark:text-dark-error'
                        }`}
                      >
                        {state === 'out'
                          ? t('stock.out')
                          : state === 'low'
                            ? `${t('stock.low')} · ${stock} ${unitLabel(item, { short: true })}`
                            : `${stock} ${unitLabel(item, { short: true })}`}
                      </span>
                    </span>
                  </button>

                  {isOwner ? (
                    <Stepper
                      label={item.name}
                      value={stock}
                      min={0}
                      max={999999}
                      onChange={(next) => changeStock(item, next)}
                      onTapValue={() => setPad({ item, stock })}
                    />
                  ) : (
                    <span className="font-mono text-mono-lg tabular-nums px-2">{stock}</span>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <EmptyState
            icon="inventory_2"
            title={lowOnly ? 'Nothing is running low' : t('stock.empty')}
            actionLabel={isOwner && !lowOnly ? t('stock.addItem') : undefined}
            onAction={() => {
              setSheetItem(null);
              setSheetOpen(true);
            }}
          />
        )}
      </PageBody>

      <NumPad
        open={Boolean(pad)}
        onClose={() => setPad(null)}
        onSubmit={(value) => {
          if (pad) changeStock(pad.item, Math.max(0, Math.round(value)));
          setPad(null);
        }}
        title={pad ? t('stock.setStock', { name: pad.item.name }) : ''}
        subtitle={
          pad
            ? `${t('stock.nowHave')} ${pad.stock} ${unitLabel(pad.item, { short: true })}`
            : ''
        }
        initial={pad ? String(pad.stock) : ''}
        suffix={pad ? unitLabel(pad.item, { short: true }) : ''}
        allowDecimal={false}
        quick={[10, 25, 50, 100, 500, 1000].map((n) => ({ label: String(n), value: n }))}
      />

      <ItemSheet
        open={sheetOpen}
        onClose={() => {
          setSheetOpen(false);
          setPending({});
        }}
        item={sheetItem}
      />
    </Screen>
  );
}
