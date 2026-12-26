import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Screen, AppBar, PageBody } from '../components/layout/Shell.jsx';
import { Button } from '../components/ui/Button.jsx';
import { SearchInput } from '../components/ui/Field.jsx';
import { Tile, ItemTile } from '../components/ui/Tile.jsx';
import { Icon } from '../components/ui/Icon.jsx';
import { EmptyState, ErrorState, TileSkeleton } from '../components/ui/Feedback.jsx';
import { CategorySheet } from '../components/CategorySheet.jsx';
import { ItemSheet } from '../components/ItemSheet.jsx';
import { useCategories, useItemSearch, useSummary, useLowStock, useUncategorised } from '../hooks/useQueries.js';
import { useDebounced } from '../hooks/useDebounced.js';
import { useT } from '../i18n/index.jsx';
import { useAuthStore, useShop, useIsOwner } from '../store/authStore.js';
import { formatInr } from '../lib/money.js';
import { rankItems } from '../lib/search.js';
import { PackSheet } from '../components/PackPicker.jsx';
import { QuickAddStrip } from '../components/QuickAddStrip.jsx';
import { useBillStore } from '../store/billStore.js';

export default function Home() {
  const t = useT();
  const navigate = useNavigate();
  const shop = useShop();
  const isOwner = useIsOwner();
  const impersonating = useAuthStore((s) => s.impersonating);

  const [query, setQuery] = useState('');
  const search = useDebounced(query.trim(), 300);
  const [catSheet, setCatSheet] = useState(false);
  const [packSheet, setPackSheet] = useState(false);
  const [itemSheet, setItemSheet] = useState(false);

  const categories = useCategories({ withCounts: true });
  // whatever has no shelf of its own still has to be reachable
  const loose = useUncategorised();
  const summary = useSummary('today');
  const lowStock = useLowStock();
  const results = useItemSearch(search);
  const addToBill = useBillStore((s) => s.addItem);

  const searching = search.length > 0;
  const lowCount = lowStock.data?.length || 0;


  // the same forgiving matcher the item search uses: a category is found by a
  // misspelling or by its Hindi name too
  const matchingCategories = useMemo(
    () => (searching ? rankItems(search, categories.data || []) : categories.data || []),
    [categories.data, search, searching]
  );

  return (
    <Screen>
      <AppBar
        title={shop?.name || 'Chitti'}
        subtitle={
          summary.data
            ? t('home.todaySummary', {
                total: formatInr(summary.data.total),
                count: summary.data.bills,
              })
            : ' '
        }
        subtitleTone="teal"
      />

      <PageBody>
        {/* one row across the top: search, what is running low, and the bill
            button. Three stacked blocks were half the screen before a single
            category was visible. */}
        <section className="flex items-center gap-gutter-sm">
          <div className="flex-1 min-w-0">
            <SearchInput
              placeholder={t('home.searchPlaceholder')}
              aria-label={t('home.searchPlaceholder')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          {lowCount > 0 && (
            <button
              type="button"
              onClick={() => navigate('/stock?low=1')}
              aria-label={`${t('home.runningLow')}: ${lowCount}`}
              title={`${t('home.runningLow')}: ${lowStock.data
                .slice(0, 3)
                .map((i) => i.name)
                .join(' · ')}`}
              className="relative shrink-0 h-10 w-10 rounded-md flex items-center justify-center
                bg-light-surface dark:bg-dark-surface
                border border-light-outline-variant dark:border-dark-outline-variant
                active:scale-95 transition-transform duration-tile-press"
            >
              <Icon name="warning" size={18} className="text-warning" />
              <span
                className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full
                  bg-light-error-container text-light-on-error-container
                  font-body text-label-sm tabular-nums flex items-center justify-center"
              >
                {lowCount}
              </span>
            </button>
          )}

          <Button
            icon="add_shopping_cart"
            className="shrink-0"
            onClick={() => navigate('/bill/new')}
          >
            {t('home.makeBill')}
          </Button>
        </section>

        {searching && (
          <section className="flex flex-col gap-gutter-md">
            <h2 className="font-body text-title-lg text-light-on-surface dark:text-dark-on-surface">
              {t('category.items')}
            </h2>
            {results.isLoading ? (
              <div className="grid grid-cols-4 gap-gutter-sm">
                <TileSkeleton count={4} />
              </div>
            ) : results.items.length ? (
              <div className="grid grid-cols-4 sm:grid-cols-5 lg:grid-cols-7 gap-gutter-sm">
                {results.items.map((item, i) => (
                  <ItemTile
                    key={item.id}
                    item={item}
                    index={i}
                    onClick={() => navigate(`/v/${item.id}`)}
                  />
                ))}
              </div>
            ) : (
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {t('category.noResults', { q: search })}
              </p>
            )}
          </section>
        )}

        {!searching && (
          <QuickAddStrip
            onPick={(item) => {
              addToBill(item);
              navigate('/bill/new');
            }}
          />
        )}

        <section className="flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between">
            <h2 className="font-body text-title-lg text-light-on-surface dark:text-dark-on-surface">
              {t('home.categories')}
            </h2>
            {isOwner && (
              <Button variant="soft" size="sm" icon="add" className="rounded-full" onClick={() => setCatSheet(true)}>
                {t('home.addCategory')}
              </Button>
            )}
          </div>

          {categories.isError ? (
            <ErrorState error={categories.error} onRetry={categories.refetch} />
          ) : categories.isLoading ? (
            <div className="grid grid-cols-4 gap-gutter-sm">
              <TileSkeleton count={4} />
            </div>
          ) : matchingCategories.length ? (
            <div className="grid grid-cols-4 sm:grid-cols-5 lg:grid-cols-7 gap-gutter-sm">
              {matchingCategories.map((c, i) => (
                <Tile
                  key={c.id}
                  index={i}
                  imageUrl={c.imageUrl}
                  icon={c.icon}
                  name={c.name}
                  localName={c.localName}
                  right={c.itemCount ?? undefined}
                  onClick={() => navigate(`/c/${c.id}`)}
                />
              ))}
              {/* Items with no category used to be unreachable from here: the
                  grid only knew about shelves. This is the shelf for the rest. */}
              {!searching && (loose.data?.itemCount ?? 0) > 0 && (
                <Tile
                  key="none"
                  index={matchingCategories.length}
                  icon="inbox"
                  name={t('home.other')}
                  right={loose.data.itemCount}
                  onClick={() => navigate('/c/none')}
                />
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-gutter-md">
              <EmptyState
                icon="category"
                title={t('home.empty')}
                body={isOwner ? 'Snap a photo and the tile appears here.' : undefined}
                actionLabel={isOwner ? t('home.emptyCta') : undefined}
                onAction={() => setCatSheet(true)}
              />
              {/* an empty shop is exactly where typing forty items looks like
                  too much work, so the ready-made shelves are offered here */}
              {isOwner && (
                <Button variant="outline" full icon="shelves" onClick={() => setPackSheet(true)}>
                  {t('packs.title')}
                </Button>
              )}
            </div>
          )}
        </section>

        {isOwner && (categories.data?.length ?? 0) > 0 && (
          <Button variant="outline" full icon="add_a_photo" onClick={() => setItemSheet(true)}>
            {t('category.addItem')}
          </Button>
        )}

        {impersonating && (
          <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant text-center">
            You are inside this shop as an admin. Everything you do is recorded against your account.
          </p>
        )}
      </PageBody>

      <CategorySheet open={catSheet} onClose={() => setCatSheet(false)} />
      <ItemSheet open={itemSheet} onClose={() => setItemSheet(false)} />
      <PackSheet open={packSheet} onClose={() => setPackSheet(false)} />
    </Screen>
  );
}
