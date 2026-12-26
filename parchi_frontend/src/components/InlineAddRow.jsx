import { useEffect, useRef, useState } from 'react';
import { Icon } from './ui/Icon.jsx';
import { api } from '../lib/api.js';
import { useT } from '../i18n/index.jsx';
import { toastError } from '../store/uiStore.js';
import { useCatalogueInvalidator } from '../hooks/useQueries.js';
import { formatInr, toPaise } from '../lib/money.js';
import { tapSuccess } from '../lib/haptics.js';

/**
 * One row at the top of the bill for something the shop sells but the
 * catalogue has never heard of.
 *
 * Name, rate, how many, done. No sheet, no category, no photo: at the counter
 * with a customer waiting, every field that is not one of those three is a
 * field in the way. The item is saved to stock with no category, which is a
 * perfectly good answer for a scrubber, and can be filed properly later.
 */
export function InlineAddRow({ defaultName = '', onAdded, onCancel }) {
  const t = useT();
  const invalidate = useCatalogueInvalidator();
  const nameRef = useRef(null);

  const [name, setName] = useState(defaultName);
  const [rate, setRate] = useState('');
  const [qty, setQty] = useState('1');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setName(defaultName);
    nameRef.current?.focus();
  }, [defaultName]);

  const ratePaise = toPaise(rate);
  const count = Math.max(0, Math.round(Number(qty) || 0));
  const ready = Boolean(name.trim()) && ratePaise > 0 && count > 0;

  async function save() {
    if (!ready || saving) return;
    setSaving(true);
    try {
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
      setName('');
      setRate('');
      setQty('1');
      nameRef.current?.focus();
    } catch (err) {
      toastError(err);
    } finally {
      setSaving(false);
    }
  }

  const onKey = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      save();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onCancel?.();
    }
  };

  const labelText =
    'font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant';

  const cell =
    'h-9 px-2 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container ' +
    'border border-light-outline-variant dark:border-dark-outline-variant ' +
    'text-light-on-surface dark:text-dark-on-surface font-body text-body-md ' +
    'focus:outline-none focus:ring-2 focus:ring-saffron focus:border-saffron';

  return (
    <div className="py-gutter-sm flex flex-wrap items-center gap-gutter-sm bg-saffron-soft/40 dark:bg-dark-surface-container/40 -mx-gutter-lg px-gutter-lg">
      <label className="w-full sm:flex-1 min-w-0 flex flex-col gap-0.5">
        <span className={labelText}>{t('bill.newItemName')}</span>
        <input
          ref={nameRef}
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={onKey}
          placeholder={t('bill.newItemExample')}
          className={`${cell} w-full`}
        />
      </label>

      {/* labelled, because three bare boxes in a row tell you nothing about
          which number goes where */}
      <label className="shrink-0 flex flex-col gap-0.5">
        <span className={labelText}>{t('bill.ratePerUnit')}</span>
        <input
          value={rate}
          onChange={(e) => setRate(e.target.value)}
          onKeyDown={onKey}
          type="number"
          inputMode="decimal"
          min="0"
          step="0.01"
          placeholder="0"
          className={`${cell} w-20 text-right font-mono tabular-nums`}
        />
      </label>

      <label className="shrink-0 flex flex-col gap-0.5">
        <span className={labelText}>{t('bill.howMany')}</span>
        <input
          value={qty}
          onChange={(e) => setQty(e.target.value)}
          onKeyDown={onKey}
          type="number"
          inputMode="numeric"
          min="1"
          placeholder="1"
          className={`${cell} w-16 text-center font-mono tabular-nums`}
        />
      </label>

      <button
        type="button"
        onClick={save}
        disabled={!ready || saving}
        aria-label={t('common.add')}
        className="h-9 w-9 shrink-0 self-end rounded-md bg-saffron text-on-saffron
          flex items-center justify-center disabled:opacity-40
          active:scale-95 transition-transform duration-tile-press"
      >
        <Icon name={saving ? 'progress_activity' : 'check'} size={18} className={saving ? 'animate-spin' : ''} />
      </button>

      <button
        type="button"
        onClick={onCancel}
        aria-label={t('common.cancel')}
        className="h-9 w-9 shrink-0 self-end rounded-md text-light-on-surface-variant dark:text-dark-on-surface-variant
          flex items-center justify-center active:scale-95 transition-transform duration-tile-press"
      >
        <Icon name="close" size={18} />
      </button>

      {/* what this line will add to the bill, so the rate is unambiguous */}
      <span className="ml-auto shrink-0 self-end h-9 flex items-center justify-end w-20 text-right
        font-body text-label-lg tabular-nums text-teal-total dark:text-dark-secondary">
        {ready ? formatInr(ratePaise * count) : ''}
      </span>
    </div>
  );
}
