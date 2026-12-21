import { useEffect, useMemo, useState } from 'react';
import { Sheet } from './ui/Sheet.jsx';
import { Button } from './ui/Button.jsx';
import { TextInput, Select, MoneyInput } from './ui/Field.jsx';
import { api } from '../lib/api.js';
import { useT } from '../i18n/index.jsx';
import { toastError } from '../store/uiStore.js';
import { useCatalogueInvalidator, useCategories } from '../hooks/useQueries.js';
import { formatInr, isLooseUnit } from '../lib/money.js';
import { tapSuccess } from '../lib/haptics.js';

const UNITS = ['piece', 'pack', 'dozen', 'kg', 'gram', 'litre', 'ml', 'box', 'bundle'];

/**
 * Put a missing item on the bill without leaving the counter.
 *
 * A shop carries more than anyone will ever type into a catalogue, so the
 * thing being sold is often not in it. This asks for the two numbers the
 * shopkeeper actually knows mid-sale -- how many, and what the customer pays
 * for that many -- and derives the per-unit rate from them. The rate is what
 * gets saved, so the next sale of the same thing already has a price.
 */
export function QuickAddSheet({ open, onClose, defaultName = '', categoryId, onAdded }) {
  const t = useT();
  const invalidate = useCatalogueInvalidator();
  const { data: categories = [] } = useCategories({ withCounts: false });

  const [form, setForm] = useState({ name: '', qty: '1', total: 0, unit: 'piece', categoryId: '' });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  // '' means no category, which is a real answer here, not a missing one.
  const fixedCategory = categoryId === 'none' ? '' : categoryId;

  useEffect(() => {
    if (!open) return;
    setForm({
      name: defaultName,
      qty: '1',
      total: 0,
      unit: 'piece',
      categoryId: categoryId === 'none' ? '' : categoryId || '',
    });
    setErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultName, categoryId]);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  const qty = Number(form.qty) || 0;
  // What one of them costs, which is the only price the catalogue stores.
  // Paise are whole numbers, so ₹100 over 3 pieces keeps ₹33.33 each and the
  // line comes to ₹99.99 -- the shopkeeper sees the rate before saving.
  const unitPrice = useMemo(
    () => (qty > 0 && form.total > 0 ? Math.round(form.total / qty) : 0),
    [qty, form.total]
  );

  const ready = Boolean(form.name.trim()) && qty > 0 && unitPrice > 0;

  async function save() {
    setSaving(true);
    setErrors({});
    try {
      const { item } = await api.items.create({
        categoryId: form.categoryId || null,
        name: form.name.trim(),
        price: unitPrice,
        unit: form.unit,
        stock: 0,
      });
      invalidate();
      tapSuccess();
      onAdded?.(item, isLooseUnit(form.unit) ? qty : Math.round(qty));
      onClose();
    } catch (err) {
      setErrors(err.fieldErrors || {});
      toastError(err);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('bill.quickAddTitle')}
      footer={
        <Button full loading={saving} disabled={!ready} onClick={save}>
          {t('bill.quickAddCta')}
        </Button>
      }
    >
      <TextInput
        label={t('sheet.itemName')}
        value={form.name}
        error={errors.name}
        onChange={(e) => set({ name: e.target.value })}
        placeholder="Paper glass 150 ml"
      />

      {fixedCategory === undefined && (
        <Select
          label={t('home.categories')}
          value={form.categoryId}
          error={errors.categoryId}
          onChange={(e) => set({ categoryId: e.target.value })}
          options={[
            { value: '', label: t('bill.noCategory') },
            ...categories.map((c) => ({ value: c.id, label: c.name })),
          ]}
        />
      )}

      <div className="grid grid-cols-3 gap-gutter-sm">
        <TextInput
          label={t('bill.howMany')}
          type="number"
          inputMode="decimal"
          min="0"
          mono
          value={form.qty}
          onChange={(e) => set({ qty: e.target.value })}
        />
        <Select
          label={t('sheet.unit')}
          value={form.unit}
          onChange={(e) => set({ unit: e.target.value })}
          options={UNITS}
        />
        <MoneyInput
          label={t('bill.totalPaid')}
          valuePaise={form.total}
          onChangePaise={(total) => set({ total })}
          error={errors.price}
        />
      </div>

      <p
        aria-live="polite"
        className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant"
      >
        {unitPrice > 0
          ? t('bill.derivedRate', { price: formatInr(unitPrice), unit: form.unit })
          : t('bill.derivedHint')}
      </p>
    </Sheet>
  );
}
