import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from './ui/Icon.jsx';
import { api } from '../lib/api.js';
import { useT } from '../i18n/index.jsx';
import { toastError } from '../store/uiStore.js';
import { useCatalogueInvalidator } from '../hooks/useQueries.js';
import { formatInr, toPaise, toRupees } from '../lib/money.js';
import { rankItems, soundsLike } from '../lib/search.js';
import { tapSuccess } from '../lib/haptics.js';

/**
 * One editable row for something going on the bill that the catalogue has not
 * matched: typed at the counter, or misheard from a spoken order.
 *
 * The recogniser hears "Pace" for "Pens", so the name is a field, not a
 * verdict: it is editable, and whatever is in it is searched against the shop
 * as it is typed. Picking a suggestion bills the real item at its real rate
 * instead of inventing a second one with the same name.
 */
export function InlineAddRow({
  defaultName = '',
  defaultQty = 1,
  catalogue = [],
  onAdded,
  onCancel,
  autoFocus = true,
}) {
  const t = useT();
  const invalidate = useCatalogueInvalidator();
  const nameRef = useRef(null);

  const [name, setName] = useState(defaultName);
  const [rate, setRate] = useState('');
  const [qty, setQty] = useState(String(defaultQty));
  const [picked, setPicked] = useState(null); // an existing item, once chosen
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setName(defaultName);
    setQty(String(defaultQty));
    setPicked(null);
    setRate('');
    if (autoFocus) nameRef.current?.focus();
  }, [defaultName, defaultQty, autoFocus]);

  // what the shop already has that looks -- or only sounds -- like this
  const suggestions = useMemo(() => {
    const q = name.trim();
    if (q.length < 2 || picked) return [];
    const spelt = rankItems(q, catalogue).slice(0, 3);
    if (spelt.length) return spelt;
    // nothing is spelt like it. The recogniser hears "Pace" for "Pens", which
    // is three edits away on paper but one sound away out loud, so fall back
    // to the sounds before giving up on the shop having it at all.
    return soundsLike(q, catalogue, { limit: 3 });
  }, [name, catalogue, picked]);

  const ratePaise = toPaise(rate);
  const count = Math.max(0, Number(qty) || 0);
  const ready = Boolean(name.trim()) && ratePaise > 0 && count > 0;

  /** Bills the shop's own item, at the shop's own rate. */
  function choose(item) {
    setPicked(item);
    setName(item.name);
    setRate(String(toRupees(item.price)));
    nameRef.current?.blur();
  }

  async function save() {
    if (!ready || saving) return;
    setSaving(true);
    try {
      // the corrected name is one the shop already sells: bill that, rather
      // than making a duplicate item beside it
      if (picked && picked.name === name.trim()) {
        tapSuccess();
        onAdded?.({ ...picked, price: ratePaise }, count);
        return;
      }
      const { item } = await api.items.create({
        categoryId: null,
        name: name.trim(),
        price: ratePaise,
        unit: 'piece',
        stock: 0,
      });
      invalidate();
      tapSuccess();
      onAdded?.(item, count);
    } catch (err) {
      toastError(err);
    } finally {
      setSaving(false);
    }
  }

  const onKey = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (suggestions.length && !rate) choose(suggestions[0].item ?? suggestions[0]);
      else save();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onCancel?.();
    }
  };

  const labelText =
    'font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant';
  // One line per item. The labels that used to sit above each field cost a
  // whole row each and said what the placeholder already says, so four rows
  // filled the drawer. Names stay readable by taking every pixel the three
  // number fields do not need.
  const cell =
    'h-8 px-1.5 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container ' +
    'border border-light-outline-variant dark:border-dark-outline-variant ' +
    'text-light-on-surface dark:text-dark-on-surface font-body text-body-md ' +
    'focus:outline-none focus:ring-2 focus:ring-saffron focus:border-saffron';
  const iconBtn =
    'h-8 w-7 shrink-0 rounded-md flex items-center justify-center ' +
    'active:scale-95 transition-transform duration-tile-press';

  return (
    <div className="py-1 bg-saffron-soft/40 dark:bg-dark-surface-container/40 -mx-gutter-lg px-gutter-lg">
      <div className="flex items-center gap-1">
        <input
          ref={nameRef}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setPicked(null);
          }}
          onKeyDown={onKey}
          aria-label={t('bill.newItemName')}
          placeholder={t('bill.newItemName')}
          className={`${cell} flex-1 min-w-0`}
        />

        <input
          value={rate}
          onChange={(e) => setRate(e.target.value)}
          onKeyDown={onKey}
          type="number"
          inputMode="decimal"
          min="0"
          step="0.01"
          aria-label={t('bill.ratePerUnit')}
          placeholder="₹"
          className={`${cell} w-12 shrink-0 text-right font-mono tabular-nums`}
        />

        <input
          value={qty}
          onChange={(e) => setQty(e.target.value)}
          onKeyDown={onKey}
          type="number"
          inputMode="numeric"
          min="1"
          aria-label={t('bill.howMany')}
          placeholder="1"
          className={`${cell} w-10 shrink-0 text-center font-mono tabular-nums`}
        />

        <button
          type="button"
          onClick={save}
          disabled={!ready || saving}
          aria-label={t('common.add')}
          className={`${iconBtn} bg-saffron text-on-saffron disabled:opacity-40`}
        >
          <Icon
            name={saving ? 'progress_activity' : 'check'}
            size={16}
            className={saving ? 'animate-spin' : ''}
          />
        </button>

        <button
          type="button"
          onClick={onCancel}
          aria-label={t('common.cancel')}
          className={`${iconBtn} text-light-on-surface-variant dark:text-dark-on-surface-variant`}
        >
          <Icon name="close" size={16} />
        </button>
      </div>

      {/* "Did you mean Pen?" -- one tap bills the real item at its real rate */}
      {suggestions.length > 0 && (
        <div className="flex items-center gap-1 overflow-x-auto pt-0.5">
          <span className={`${labelText} shrink-0`}>{t('bill.didYouMean')}</span>
          {suggestions.map((s) => {
            const item = s.item ?? s;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => choose(item)}
                className="shrink-0 inline-flex items-center gap-1 min-h-6 px-1.5 rounded-full
                  bg-light-surface dark:bg-dark-surface
                  border border-saffron/40 text-light-primary dark:text-dark-primary
                  font-body text-label-sm active:scale-95 transition-transform duration-tile-press"
              >
                {item.name}
                <span className="tabular-nums opacity-70">{formatInr(item.price)}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
