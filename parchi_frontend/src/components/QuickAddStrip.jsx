import { useMemo } from 'react';
import { Tile } from './ui/Tile.jsx';
import { useTopItems } from '../hooks/useQueries.js';
import { formatInr } from '../lib/money.js';
import { useT } from '../i18n/index.jsx';
import { tapSuccess } from '../lib/haptics.js';

/**
 * The handful of things this shop actually sells, one tap from the bill.
 *
 * Scrolls sideways so it costs one row rather than a grid, and comes from the
 * top-sellers report, so it fills itself in: nobody has to curate a list of
 * favourites that would then go stale.
 */
export function QuickAddStrip({ onPick, limit = 12, className = '' }) {
  const t = useT();
  // 'recent', not 'qty': the thing just billed belongs at the left edge where
  // the thumb already is, not pushed off the right by a month's best seller
  const recent = useTopItems('month', limit, 'recent');

  // still on sale, and still has a price to bill at
  const items = useMemo(
    () => (recent.data || []).filter((r) => r.isActive && r.price != null),
    [recent.data]
  );

  // nothing to show yet and nothing on the way: take up no room at all
  if (!items.length && !recent.isLoading) return null;

  return (
    <section className={`flex flex-col gap-gutter-sm ${className}`}>
      <h2 className="font-body text-title-lg text-light-on-surface dark:text-dark-on-surface">
        {t('home.quickAdd')}
      </h2>
      <div className="-mx-gutter-lg px-gutter-lg overflow-x-auto">
        <div className="flex gap-gutter-sm w-max pb-1">
          {recent.isLoading &&
            Array.from({ length: 6 }).map((_, i) => (
              <div
                key={`s${i}`}
                className="w-20 aspect-square shrink-0 rounded-lg shimmer
                  bg-light-surface-container dark:bg-dark-surface-container"
              />
            ))}
          {items.map((r, i) => (
            <button
              key={String(r.itemId)}
              type="button"
              onClick={() => {
                tapSuccess();
                onPick({
                  id: r.itemId,
                  name: r.name,
                  price: r.price,
                  unit: r.unit,
                  imageUrl: r.imageUrl,
                  stock: r.stock,
                });
              }}
              className="w-20 shrink-0 text-left"
            >
              <Tile imageUrl={r.imageUrl} name={r.name} right={formatInr(r.price)} index={i} />
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
