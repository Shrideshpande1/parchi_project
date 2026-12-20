import { useEffect, useRef, useState } from 'react';
import { formatInr } from '../../lib/money.js';

/**
 * Money, with the odometer roll the plan asks for: when the total changes the
 * new figure slides up over the old one. Respects prefers-reduced-motion
 * through the global CSS rule, which zeroes the transition.
 */
export function MoneyText({ paise, className = '', animate = true, decimals = 'auto' }) {
  const text = formatInr(paise, { decimals });
  const [shown, setShown] = useState(text);
  const [rolling, setRolling] = useState(false);
  const prev = useRef(text);

  useEffect(() => {
    if (!animate || text === prev.current) {
      setShown(text);
      prev.current = text;
      return undefined;
    }
    setRolling(true);
    const id = setTimeout(() => {
      setShown(text);
      prev.current = text;
      setRolling(false);
    }, 110);
    return () => clearTimeout(id);
  }, [text, animate]);

  return (
    <span className={`tabular-nums inline-block ${className}`}>
      <span
        className="inline-block transition-transform duration-tile-press ease-tile-press"
        style={{ transform: rolling ? 'translateY(-16%)' : 'none', opacity: rolling ? 0.4 : 1 }}
      >
        {shown}
      </span>
    </span>
  );
}

export function StockBadge({ item, className = '' }) {
  const state = item.stockState || (item.stock <= 0 ? 'out' : item.stock <= item.lowStockAt ? 'low' : 'ok');
  const style = {
    ok: 'bg-teal-soft dark:bg-dark-secondary-container text-teal-total dark:text-dark-on-secondary-container',
    low: 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container',
    out: 'bg-light-error dark:bg-dark-error text-light-on-error dark:text-dark-on-error',
  }[state];

  return (
    <span className={`px-2 py-0.5 rounded-full font-body text-label-sm tabular-nums ${style} ${className}`}>
      {item.stock}
    </span>
  );
}

export function Badge({ tone = 'neutral', className = '', children }) {
  const style = {
    neutral: 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface',
    teal: 'bg-teal-soft dark:bg-dark-secondary-container text-teal-total dark:text-dark-on-secondary-container',
    saffron: 'bg-saffron-soft dark:bg-dark-surface-container text-light-primary dark:text-dark-primary',
    danger: 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container',
    success: 'bg-teal-soft text-success',
  }[tone];
  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-body text-label-sm ${style} ${className}`}>
      {children}
    </span>
  );
}
