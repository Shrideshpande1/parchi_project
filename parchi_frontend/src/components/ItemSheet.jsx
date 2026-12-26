import { useEffect, useState } from 'react';
import { Sheet } from './ui/Sheet.jsx';
import { Button } from './ui/Button.jsx';
import { TextInput, Select, MoneyInput, Field } from './ui/Field.jsx';
import { Icon } from './ui/Icon.jsx';
import { PhotoPicker } from './PhotoPicker.jsx';
import { api } from '../lib/api.js';
import { useT } from '../i18n/index.jsx';
import { toastError, toastSuccess } from '../store/uiStore.js';
import { useCatalogueInvalidator, useCategories } from '../hooks/useQueries.js';
import { tapSuccess } from '../lib/haptics.js';

const UNITS = ['piece', 'pack', 'dozen', 'kg', 'gram', 'litre', 'ml', 'box', 'bundle'];

/**
 * `defaultName` prefills the name, and `onCreated` hands the new item back, so
 * the billing counter can add something to the bill the moment it is created.
 */
export function ItemSheet({ open, onClose, item, categoryId, defaultName = '', onCreated }) {
  const t = useT();
  const invalidate = useCatalogueInvalidator();
  const { data: categories = [] } = useCategories({ withCounts: false });
  const editing = Boolean(item?.id);

  const blank = {
    name: defaultName, localName: '', imageUrl: '', price: 0, stock: 0,
    unit: 'piece', packSize: '', lowStockAt: 5, costPrice: 0, barcode: '',
    categoryId: categoryId || '',
  };

  const [form, setForm] = useState(blank);
  const [showMore, setShowMore] = useState(false);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(
      item
        ? {
            name: item.name || '',
            localName: item.localName || '',
            imageUrl: item.imageUrl || '',
            price: item.price || 0,
            stock: item.stock ?? 0,
            unit: item.unit || 'piece',
            packSize: item.packSize ?? '',
            lowStockAt: item.lowStockAt ?? 5,
            costPrice: item.costPrice ?? 0,
            barcode: item.barcode || '',
            categoryId: item.categoryId || categoryId || '',
          }
        : // No category is a real answer, not a missing one: the counter sells
          // plenty that fits none of the shelves. Defaulting to whatever
          // category happened to be first filed those under a lie.
          { ...blank, categoryId: categoryId || '' }
    );
    setErrors({});
    setShowMore(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, item, categoryId, defaultName]);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  async function save() {
    setSaving(true);
    setErrors({});
    try {
      const body = {
        categoryId: form.categoryId || null,
        name: form.name.trim() || undefined, // blank -> server names it "Category N"
        localName: form.localName.trim(),
        imageUrl: form.imageUrl || '',
        price: form.price,
        unit: form.unit,
        packSize: form.packSize === '' ? null : Number(form.packSize),
        lowStockAt: Number(form.lowStockAt),
        costPrice: form.costPrice ? form.costPrice : null,
        barcode: form.barcode.trim() || null,
      };

      if (editing) {
        // stock is not part of an edit: it moves through /items/:id/stock so
        // every change leaves a trail
        await api.items.update(item.id, body);
        const delta = Number(form.stock) - item.stock;
        if (delta !== 0) {
          await api.items.stock(item.id, { setTo: Number(form.stock), reason: 'correction' });
        }
      } else {
        const { item: created } = await api.items.create({
          ...body,
          stock: Number(form.stock) || 0,
        });
        onCreated?.(created);
      }

      invalidate();
      tapSuccess();
      toastSuccess(t('common.saved'));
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
      title={editing ? t('sheet.editItem') : t('sheet.addItem')}
      footer={
        <Button full loading={saving} disabled={!form.price} onClick={save}>
          {t('sheet.saveItem')}
        </Button>
      }
    >
      <div className="flex items-start gap-gutter-md">
        <PhotoPicker
          kind="item"
          size="sm"
          value={form.imageUrl}
          onChange={(imageUrl) => set({ imageUrl })}
          label={t('sheet.takePhoto')}
        />
      </div>

      <TextInput
        label={t('sheet.itemName')}
        value={form.name}
        error={errors.name}
        onChange={(e) => set({ name: e.target.value })}
        placeholder="Paper glass 150 ml"
        hint={editing ? undefined : 'Leave blank to name it after the category'}
      />

      {!categoryId && (
        <Select
          label={t('home.categories')}
          value={form.categoryId}
          error={errors.categoryId}
          onChange={(e) => set({ categoryId: e.target.value })}
          options={[
            { value: '', label: t('home.other') },
            ...categories.map((c) => ({ value: c.id, label: c.name })),
          ]}
        />
      )}

      <div className="grid grid-cols-3 gap-gutter-sm">
        <MoneyInput
          label={t('sheet.price')}
          valuePaise={form.price}
          onChangePaise={(price) => set({ price })}
          error={errors.price}
        />
        <TextInput
          label={t('sheet.stock')}
          type="number"
          inputMode="numeric"
          mono
          value={form.stock}
          error={errors.stock}
          onChange={(e) => set({ stock: e.target.value })}
        />
        <Select
          label={t('sheet.unit')}
          value={form.unit}
          onChange={(e) => set({ unit: e.target.value })}
          options={UNITS}
        />
      </div>

      {(form.unit === 'pack' || form.unit === 'box' || form.unit === 'bundle') && (
        <TextInput
          label={t('sheet.packSize')}
          type="number"
          inputMode="numeric"
          mono
          value={form.packSize}
          placeholder="50"
          hint='Prints as "pack of 50" on the bill'
          onChange={(e) => set({ packSize: e.target.value })}
        />
      )}

      <div>
        <button
          type="button"
          onClick={() => setShowMore((v) => !v)}
          className="inline-flex items-center gap-1 min-h-10 text-light-primary dark:text-dark-primary font-body text-label-md"
        >
          <Icon name={showMore ? 'expand_less' : 'expand_more'} size={18} />
          <span>{t('sheet.moreFields')}</span>
        </button>

        {showMore && (
          <div className="pt-gutter-sm grid grid-cols-2 gap-gutter-sm">
            <TextInput
              label={t('sheet.lowStockAt')}
              type="number"
              inputMode="numeric"
              mono
              value={form.lowStockAt}
              onChange={(e) => set({ lowStockAt: e.target.value })}
            />
            <TextInput
              label={t('sheet.localName')}
              value={form.localName}
              onChange={(e) => set({ localName: e.target.value })}
              placeholder="स्टील ग्लास"
            />
            <MoneyInput
              label={t('sheet.costPrice')}
              valuePaise={form.costPrice}
              onChangePaise={(costPrice) => set({ costPrice })}
            />
            <TextInput
              label={t('sheet.barcode')}
              value={form.barcode}
              mono
              onChange={(e) => set({ barcode: e.target.value })}
            />
          </div>
        )}
      </div>

      {editing && (
        <Field>
          <button
            type="button"
            onClick={async () => {
              try {
                await api.items.remove(item.id);
                invalidate();
                toastSuccess('Item hidden');
                onClose();
              } catch (err) {
                toastError(err);
              }
            }}
            className="min-h-12 rounded-md bg-light-error-container dark:bg-dark-error-container
              text-light-on-error-container dark:text-dark-on-error-container font-body text-label-md"
          >
            Remove this item
          </button>
          <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Old bills keep it; it just stops showing on the tiles.
          </p>
        </Field>
      )}
    </Sheet>
  );
}
