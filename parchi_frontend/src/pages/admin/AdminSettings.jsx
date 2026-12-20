import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Screen, AppBar, PageBody } from '../../components/layout/Shell.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Badge } from '../../components/ui/Money.jsx';
import { Icon } from '../../components/ui/Icon.jsx';
import { TextArea, TextInput } from '../../components/ui/Field.jsx';
import { ErrorState, RowSkeleton } from '../../components/ui/Feedback.jsx';
import { api } from '../../lib/api.js';
import { useT } from '../../i18n/index.jsx';
import { toastError, toastSuccess } from '../../store/uiStore.js';

function TagEditor({ title, tags, tone = 'neutral', onAdd, onRemove, placeholder }) {
  const [value, setValue] = useState('');
  const toneClass =
    tone === 'teal'
      ? 'bg-teal-soft text-teal-total'
      : 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface';

  return (
    <section className="card p-gutter-lg flex flex-col gap-gutter-md">
      <div className="flex items-center justify-between">
        <h2 className="font-body text-title-md text-light-on-surface dark:text-dark-on-surface">{title}</h2>
      </div>

      <div className="flex flex-wrap gap-gutter-sm">
        {tags.length === 0 && (
          <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Nothing yet.
          </p>
        )}
        {tags.map((tag) => (
          <span key={tag} className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full font-body text-label-md ${toneClass}`}>
            {tag}
            <button type="button" aria-label={`Remove ${tag}`} onClick={() => onRemove(tag)}>
              <Icon name="close" size={14} />
            </button>
          </span>
        ))}
      </div>

      <div className="flex items-end gap-gutter-sm">
        <TextInput
          className="flex-1"
          placeholder={placeholder}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && value.trim()) {
              onAdd(value.trim());
              setValue('');
            }
          }}
        />
        <Button
          variant="soft"
          size="sm"
          icon="add"
          className="rounded-full"
          disabled={!value.trim()}
          onClick={() => {
            onAdd(value.trim());
            setValue('');
          }}
        >
          Add
        </Button>
      </div>
    </section>
  );
}

export default function AdminSettings() {
  const t = useT();
  const settings = useQuery({ queryKey: ['admin-settings'], queryFn: api.admin.settings });

  const [units, setUnits] = useState([]);
  const [categories, setCategories] = useState([]);
  const [announcement, setAnnouncement] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const s = settings.data?.settings;
    if (!s) return;
    setUnits(s.units || []);
    setCategories((s.starterCategories || []).map((c) => c.name));
    setAnnouncement(s.announcement?.message || '');
  }, [settings.data]);

  async function save(patch, message) {
    setSaving(true);
    try {
      await api.admin.updateSettings(patch);
      settings.refetch();
      toastSuccess(message || t('common.saved'));
    } catch (err) {
      toastError(err);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen admin>
      <AppBar
        title={t('admin.settings')}
        subtitle={t('admin.settingsHint')}
        actions={<Badge tone="saffron">{t('admin.badge')}</Badge>}
      />

      <PageBody>
        {settings.isError ? (
          <ErrorState error={settings.error} onRetry={settings.refetch} />
        ) : settings.isLoading ? (
          <RowSkeleton count={3} />
        ) : (
          <>
            <TagEditor
              title={t('admin.starterCategories')}
              tags={categories}
              placeholder="Glass"
              onAdd={(name) => {
                const next = [...categories, name];
                setCategories(next);
                save(
                  { starterCategories: next.map((n, i) => ({ name: n, sortOrder: i })) },
                  'Starter categories updated'
                );
              }}
              onRemove={(name) => {
                const next = categories.filter((c) => c !== name);
                setCategories(next);
                save({ starterCategories: next.map((n, i) => ({ name: n, sortOrder: i })) });
              }}
            />
            <p className="-mt-gutter-sm px-1 font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Every new shop starts with these, so Home is never empty.
            </p>

            <TagEditor
              title={t('admin.defaultUnits')}
              tags={units}
              tone="teal"
              placeholder="pack"
              onAdd={(unit) => {
                const next = [...units, unit];
                setUnits(next);
                save({ units: next });
              }}
              onRemove={(unit) => {
                const next = units.filter((u) => u !== unit);
                setUnits(next);
                save({ units: next });
              }}
            />

            <section className="card p-gutter-lg flex flex-col gap-gutter-md">
              <h2 className="font-body text-title-md text-light-on-surface dark:text-dark-on-surface">
                {t('admin.announcement')}
              </h2>
              <TextArea
                rows={3}
                value={announcement}
                placeholder={t('admin.announcementPlaceholder')}
                onChange={(e) => setAnnouncement(e.target.value)}
              />
              <div className="grid grid-cols-2 gap-gutter-sm">
                <Button
                  variant="secondary"
                  disabled={saving}
                  onClick={() => {
                    setAnnouncement('');
                    save({ announcement: { message: '', activeUntil: null } }, 'Announcement cleared');
                  }}
                >
                  Clear
                </Button>
                <Button
                  loading={saving}
                  onClick={() =>
                    save(
                      { announcement: { message: announcement.trim(), level: 'info' } },
                      'Announcement published'
                    )
                  }
                >
                  {t('admin.publish')}
                </Button>
              </div>
            </section>

            <section className="card p-gutter-lg flex items-center justify-between gap-gutter-md">
              <div>
                <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                  New sign-ups
                </p>
                <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Turn this off to pause new shops joining.
                </p>
              </div>
              <input
                type="checkbox"
                aria-label="New sign-ups open"
                checked={Boolean(settings.data?.settings?.signupsOpen)}
                onChange={(e) => save({ signupsOpen: e.target.checked })}
                className="w-6 h-6 rounded text-saffron focus:ring-saffron"
              />
            </section>
          </>
        )}
      </PageBody>
    </Screen>
  );
}
