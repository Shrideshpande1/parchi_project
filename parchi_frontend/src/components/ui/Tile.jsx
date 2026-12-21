import { motion } from 'framer-motion';
import { Icon } from './Icon.jsx';
import { thumb } from '../../lib/photos.js';
import { formatInr } from '../../lib/money.js';

/** Square photo tile with the name on a strip along the bottom. */
export function Tile({
  imageUrl,
  icon,
  name,
  localName,
  right,
  badge,
  selected = false,
  alt,
  onClick,
  index = 0,
  className = '',
}) {
  return (
    <motion.div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick?.();
        }
      }}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, delay: Math.min(index, 11) * 0.02 }}
      whileTap={{ scale: 0.96 }}
      className={[
        'relative aspect-square rounded-lg overflow-hidden cursor-pointer shadow-sm',
        'bg-light-surface dark:bg-dark-surface',
        selected
          ? 'border-2 border-saffron'
          : 'border border-light-outline-variant dark:border-dark-outline-variant',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-saffron',
        className,
      ].join(' ')}
    >
      {imageUrl ? (
        <img
          src={thumb(imageUrl, 400)}
          alt={alt || name}
          loading="lazy"
          className="w-full h-full object-cover"
        />
      ) : (
        // A starter-pack item has no photo yet, so it shows the icon it came
        // with. A grid of identical grey squares is unreadable, and a wrong
        // stock photo is worse than an honest glyph.
        <div
          className={`w-full h-full flex items-center justify-center ${
            icon
              ? 'bg-saffron-soft dark:bg-dark-surface-container'
              : 'bg-light-surface-container dark:bg-dark-surface-container'
          }`}
        >
          <Icon
            name={icon || 'image'}
            size={icon ? 26 : 20}
            className={
              icon
                ? 'text-light-primary dark:text-dark-primary'
                : 'text-light-outline dark:text-dark-outline'
            }
          />
        </div>
      )}

      {badge != null && (
        <span
          role="status"
          className="absolute top-1 right-1 min-w-4 h-4 px-1 rounded-full bg-saffron text-on-saffron
            font-body text-label-sm flex items-center justify-center shadow-sm tabular-nums"
        >
          {badge}
        </span>
      )}

      <div
        className="absolute inset-x-0 bottom-0 bg-light-surface/95 dark:bg-dark-surface/95
          px-1.5 py-1 border-t border-light-outline-variant dark:border-dark-outline-variant
          flex flex-col items-start gap-0"
      >
        {/* four tiles to a phone row leaves ~78px: name and price cannot sit
            side by side, so they stack */}
        <span className="w-full font-body text-label-sm text-light-on-surface dark:text-dark-on-surface leading-tight truncate">
          {name}
          {localName && (
            <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant"> · {localName}</span>
          )}
        </span>
        {right != null && (
          <span className="font-body text-label-sm text-teal-total dark:text-dark-secondary tabular-nums leading-tight">
            {right}
          </span>
        )}
      </div>
    </motion.div>
  );
}

/** A tile for one sellable item, showing its price and a stock dot. */
export function ItemTile({ item, qty = 0, onClick, index }) {
  const state = item.stockState || (item.stock <= 0 ? 'out' : item.stock <= item.lowStockAt ? 'low' : 'ok');
  return (
    <div className="relative">
      <Tile
        imageUrl={item.imageUrl}
        icon={item.icon}
        name={item.name}
        right={formatInr(item.price)}
        badge={qty > 0 ? qty : undefined}
        selected={qty > 0}
        onClick={onClick}
        index={index}
      />
      {state !== 'ok' && (
        <span
          title={state === 'out' ? 'Out of stock' : 'Running low'}
          className={`absolute top-1 left-1 w-2 h-2 rounded-full ring-2 ring-white dark:ring-dark-surface ${
            state === 'out' ? 'bg-light-error' : 'bg-warning'
          }`}
        />
      )}
    </div>
  );
}
