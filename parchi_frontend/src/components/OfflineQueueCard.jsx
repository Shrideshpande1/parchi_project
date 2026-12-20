import { useEffect, useState } from 'react';
import { Icon } from './ui/Icon.jsx';
import { Button } from './ui/Button.jsx';
import { subscribeQueue, syncQueue } from '../lib/offlineQueue.js';
import { useUiStore, toastError, toastSuccess } from '../store/uiStore.js';
import { useBillsInvalidator } from '../hooks/useQueries.js';
import { useT } from '../i18n/index.jsx';

/** Shown on Bills while any bill is still waiting to reach the server. */
export function OfflineQueueCard() {
  const t = useT();
  const online = useUiStore((s) => s.online);
  const invalidate = useBillsInvalidator();
  const [queue, setQueue] = useState([]);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => subscribeQueue(setQueue), []);

  if (!queue.length) return null;

  async function sync() {
    setSyncing(true);
    try {
      const res = await syncQueue();
      invalidate();
      if (res?.synced) toastSuccess(`${res.synced} ${t('common.bills')} synced`);
      if (res?.failed) toastError({ message: `${res.failed} could not sync` });
    } catch (err) {
      toastError(err);
    } finally {
      setSyncing(false);
    }
  }

  return (
    <section className="card p-gutter-lg flex items-center justify-between gap-gutter-md">
      <div className="flex items-center gap-gutter-md min-w-0">
        <Icon name="cloud_upload" size={22} className="text-warning shrink-0" />
        <div className="min-w-0">
          <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
            {queue.length} {queue.length === 1 ? t('common.item') : t('common.bills')} waiting to sync
          </p>
          <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {online ? 'Tap to send them now.' : t('common.offline')}
          </p>
        </div>
      </div>
      <Button size="sm" variant="soft" loading={syncing} disabled={!online} onClick={sync}>
        Sync
      </Button>
    </section>
  );
}
