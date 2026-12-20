import { useEffect, useState } from 'react';
import { Sheet } from './ui/Sheet.jsx';
import { Button } from './ui/Button.jsx';
import { TextInput } from './ui/Field.jsx';
import { PhotoPicker } from './PhotoPicker.jsx';
import { api } from '../lib/api.js';
import { useT } from '../i18n/index.jsx';
import { toastError, toastSuccess } from '../store/uiStore.js';
import { useCatalogueInvalidator } from '../hooks/useQueries.js';
import { tapSuccess } from '../lib/haptics.js';

export function CategorySheet({ open, onClose, category }) {
  const t = useT();
  const invalidate = useCatalogueInvalidator();
  const editing = Boolean(category?.id);

  const [form, setForm] = useState({ name: '', localName: '', imageUrl: '' });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm({
      name: category?.name || '',
      localName: category?.localName || '',
      imageUrl: category?.imageUrl || '',
    });
    setErrors({});
  }, [open, category]);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  async function save() {
    setSaving(true);
    setErrors({});
    try {
      const body = {
        name: form.name.trim(),
        localName: form.localName.trim(),
        imageUrl: form.imageUrl || '',
      };
      if (editing) await api.categories.update(category.id, body);
      else await api.categories.create(body);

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
      title={editing ? t('sheet.editCategory') : t('sheet.addCategory')}
      footer={
        <Button full loading={saving} disabled={!form.name.trim()} onClick={save}>
          {t('sheet.saveCategory')}
        </Button>
      }
    >
      <PhotoPicker
        kind="category"
        value={form.imageUrl}
        onChange={(imageUrl) => set({ imageUrl })}
        label={t('sheet.takePhoto')}
        hint={t('sheet.photoHint')}
      />

      <TextInput
        label={t('sheet.categoryName')}
        value={form.name}
        error={errors.name}
        autoFocus
        onChange={(e) => set({ name: e.target.value })}
        placeholder="Glass"
      />

      <TextInput
        label={t('sheet.localName')}
        value={form.localName}
        error={errors.localName}
        onChange={(e) => set({ localName: e.target.value })}
        placeholder="ग्लास"
      />
    </Sheet>
  );
}
