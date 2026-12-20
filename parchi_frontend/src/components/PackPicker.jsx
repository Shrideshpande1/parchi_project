import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api.js';
import { useT } from '../i18n/index.jsx';
import { formatInr, unitLabel } from '../lib/money.js';
import { Button } from './ui/Button.jsx';
import { Icon } from './ui/Icon.jsx';
import { Sheet } from './ui/Sheet.jsx';
import { ErrorState, RowSkeleton } from './ui/Feedback.jsx';
import { toastError, toastSuccess } from '../store/uiStore.js';
import { tapSuccess } from '../lib/haptics.js';

/**
 * "What kind of shop is this?" -- and then the shelves arrive filled.
 *
 * Forty items typed into a phone is where a new shopkeeper gives up, so the
 * packs exist to skip that. Everything that arrives is ordinary: wrong rate,
 * wrong name, something they do not sell -- edit it or delete it like any
 * other item. The sheet says so in as many words before anything is added.
 */

/** The row of shop types. Used on its own by the setup wizard. */
export function PackChooser({ value, onPick, className = '' }) {
  const t = useT();
  const packs = useQuery({
    queryKey: ['packs'],
    queryFn: () => api.packs.list(),
    select: (d) => d.packs,
    staleTime: 10 * 60_000,
  });

  if (packs.isError) return <ErrorState error={packs.error} onRetry={packs.refetch} />;
  if (packs.isLoading) return <RowSkeleton count={4} />;

  return (
    <div className={`flex flex-col gap-gutter-sm ${className}`}>
      {(packs.data || []).map((p) => {
        const active = value === p.slug;
        return (
          <button
            key={p.slug}
            type="button"
            onClick={() => onPick(active ? null : p.slug)}
            aria-pressed={active}
            className={[
              'w-full text-left rounded-lg p-gutter-md flex items-center gap-gutter-md',
              'border transition-colors',
              active
                ? 'border-saffron bg-saffron-soft dark:bg-dark-surface-container'
                : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface',
            ].join(' ')}
          >
            <span
              className="w-12 h-12 rounded-lg shrink-0 flex items-center justify-center
                bg-light-surface-container dark:bg-dark-surface-container"
            >
              <Icon name={p.icon || 'storefront'} size={26} className="text-light-primary dark:text-dark-primary" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-body text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">
                {p.name}
                {p.localName && (
                  <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {' '}· {p.localName}
                  </span>
                )}
              </span>
              <span className="block font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                {t('packs.count', { items: p.itemCount, categories: p.categoryCount })}
              </span>
            </span>
            {active && <Icon name="check_circle" size={24} className="text-light-primary dark:text-dark-primary shrink-0" />}
          </button>
        );
      })}
      <button
        type="button"
        onClick={() => onPick(null)}
        aria-pressed={value === null}
        className={[
          'w-full text-left rounded-lg p-gutter-md flex items-center gap-gutter-md border',
          value === null
            ? 'border-saffron bg-saffron-soft dark:bg-dark-surface-container'
            : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface',
        ].join(' ')}
      >
        <span className="w-12 h-12 rounded-lg shrink-0 flex items-center justify-center bg-light-surface-container dark:bg-dark-surface-container">
          <Icon name="add_a_photo" size={26} className="text-light-on-surface-variant" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
            {t('packs.ownItems')}
          </span>
          <span className="block font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {t('packs.ownItemsHint')}
          </span>
        </span>
      </button>
    </div>
  );
}

/**
 * The sheet: pick a pack, untick anything not sold here, add the rest.
 *
 * Items the shop already carries are shown ticked and disabled -- installing
 * never overwrites a rate somebody has already changed.
 */
export function PackSheet({ open, onClose, onInstalled }) {
  const t = useT();
  const qc = useQueryClient();
  const [slug, setSlug] = useState(null);
  const [off, setOff] = useState(() => new Set()); // keys explicitly unticked
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) {
      setSlug(null);
      setOff(new Set());
    }
  }, [open]);

  const detail = useQuery({
    queryKey: ['pack', slug],
    queryFn: () => api.packs.get(slug),
    enabled: Boolean(slug),
    select: (d) => d.pack,
    staleTime: 60_000,
  });

  const rows = useMemo(
    () =>
      (detail.data?.categories || []).flatMap((c) =>
        c.items.map((i) => ({ ...i, categoryName: c.name, categoryLocal: c.localName }))
      ),
    [detail.data]
  );
  const chosen = rows.filter((i) => !i.have && !off.has(i.key));
  const already = rows.filter((i) => i.have).length;

  const toggle = (key) =>
    setOff((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  async function install() {
    if (!slug || !chosen.length) return;
    setSaving(true);
    try {
      const body = off.size ? { only: chosen.map((i) => i.key) } : {};
      const res = await api.packs.install(slug, body);
      await qc.invalidateQueries({ queryKey: ['items'] });
      await qc.invalidateQueries({ queryKey: ['categories'] });
      await qc.invalidateQueries({ queryKey: ['pack'] });
      tapSuccess();
      toastSuccess(t('packs.added', { count: res.installed }));
      onInstalled?.(res);
      onClose?.();
    } catch (err) {
      toastError(err);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t('packs.title')}
      footer={
        slug ? (
          <div className="flex items-center gap-gutter-sm">
            <Button variant="secondary" onClick={() => setSlug(null)}>
              {t('common.back')}
            </Button>
            <Button full loading={saving} icon="download" disabled={!chosen.length} onClick={install}>
              {t('packs.add', { count: chosen.length })}
            </Button>
          </div>
        ) : null
      }
    >
      {!slug ? (
        <div className="flex flex-col gap-gutter-md">
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {t('packs.intro')}
          </p>
          <PackChooser value={slug} onPick={(s) => s && setSlug(s)} />
        </div>
      ) : detail.isError ? (
        <ErrorState error={detail.error} onRetry={detail.refetch} />
      ) : detail.isLoading ? (
        <RowSkeleton count={8} />
      ) : (
        <div className="flex flex-col gap-gutter-md">
          <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {t('packs.editable')}
            {already > 0 && ` ${t('packs.alreadyHave', { count: already })}`}
          </p>

          {(detail.data.categories || []).map((c) => (
            <section key={c.name} className="flex flex-col gap-gutter-sm">
              <h3 className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface flex items-center gap-2">
                <Icon name={c.icon || 'category'} size={20} className="text-light-primary dark:text-dark-primary" />
                {c.name}
                {c.localName && (
                  <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant font-normal">
                    · {c.localName}
                  </span>
                )}
              </h3>
              <div className="list-card">
                {c.items.map((i) => {
                  const on = !i.have && !off.has(i.key);
                  return (
                    <label
                      key={i.key}
                      className={`p-gutter-md flex items-center gap-gutter-md ${
                        i.have ? 'opacity-55' : 'cursor-pointer'
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="w-6 h-6 accent-saffron shrink-0"
                        checked={on || i.have}
                        disabled={i.have}
                        onChange={() => toggle(i.key)}
                        aria-label={i.name}
                      />
                      <Icon
                        name={i.icon || 'inventory_2'}
                        size={22}
                        className="text-light-primary dark:text-dark-primary shrink-0"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block font-body text-label-md text-light-on-surface dark:text-dark-on-surface truncate">
                          {i.name}
                          {i.localName && (
                            <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                              {' '}· {i.localName}
                            </span>
                          )}
                        </span>
                        <span className="block font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {formatInr(i.price)} / {unitLabel(i)}
                          {i.have ? ` · ${t('packs.have')}` : ''}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </Sheet>
  );
}
