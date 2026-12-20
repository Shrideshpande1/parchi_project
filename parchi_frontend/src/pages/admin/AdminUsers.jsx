import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Screen, AppBar, PageBody } from '../../components/layout/Shell.jsx';
import { SearchInput } from '../../components/ui/Field.jsx';
import { Badge } from '../../components/ui/Money.jsx';
import { Chip } from '../../components/ui/Button.jsx';
import { EmptyState, ErrorState, RowSkeleton } from '../../components/ui/Feedback.jsx';
import { api } from '../../lib/api.js';
import { useDebounced } from '../../hooks/useDebounced.js';
import { dateOf } from '../../lib/format.js';
import { useT } from '../../i18n/index.jsx';
import { useAuthStore } from '../../store/authStore.js';
import { toastError, toastSuccess } from '../../store/uiStore.js';

export default function AdminUsers() {
  const t = useT();
  const qc = useQueryClient();
  const me = useAuthStore((s) => s.user);

  const [query, setQuery] = useState('');
  const [role, setRole] = useState('all');
  const search = useDebounced(query.trim(), 300);

  const users = useQuery({
    queryKey: ['admin-users', search, role],
    queryFn: () => api.admin.users({ q: search || undefined, role, limit: 50 }),
  });

  async function update(user, patch) {
    try {
      await api.admin.updateUser(user.id, patch);
      qc.invalidateQueries({ queryKey: ['admin-users'] });
      toastSuccess(t('common.saved'));
    } catch (err) {
      toastError(err);
    }
  }

  return (
    <Screen admin>
      <AppBar
        title={`${t('admin.users')}${users.data ? ` (${users.data.total})` : ''}`}
        subtitle={t('admin.usersHint')}
        actions={<Badge tone="saffron">{t('admin.badge')}</Badge>}
      />

      <PageBody className="gap-gutter-md">
        <SearchInput
          placeholder={t('admin.searchUsers')}
          aria-label={t('admin.searchUsers')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />

        <div className="flex items-center gap-gutter-sm">
          <Chip active={role === 'all'} onClick={() => setRole('all')}>
            {t('common.all')}
          </Chip>
          <Chip active={role === 'user'} onClick={() => setRole('user')}>
            Shopkeepers
          </Chip>
          <Chip active={role === 'superadmin'} onClick={() => setRole('superadmin')}>
            {t('admin.badge')}
          </Chip>
        </div>

        {users.isError ? (
          <ErrorState error={users.error} onRetry={users.refetch} />
        ) : users.isLoading ? (
          <RowSkeleton count={5} />
        ) : users.data?.users?.length ? (
          <div className="list-card">
            {users.data.users.map((user) => {
              const self = String(user.id) === String(me?.id);
              return (
                <div key={user.id} className="p-gutter-lg flex items-center justify-between gap-gutter-sm">
                  <div className="min-w-0">
                    <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">
                      {user.name || user.email}
                      {self && <span className="text-light-on-surface-variant"> · you</span>}
                    </p>
                    <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                      {user.email} · {user.memberships.length} shop
                      {user.memberships.length === 1 ? '' : 's'}
                      {user.lastLoginAt ? ` · ${dateOf(user.lastLoginAt)}` : ' · never signed in'}
                    </p>
                  </div>

                  <div className="flex items-center gap-gutter-sm shrink-0">
                    {user.status === 'blocked' && <Badge tone="danger">{t('admin.blocked')}</Badge>}
                    <select
                      aria-label={`Role for ${user.name || user.email}`}
                      value={user.role}
                      disabled={self}
                      onChange={(e) => update(user, { role: e.target.value })}
                      className="h-11 px-3 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container
                        border border-light-outline-variant dark:border-dark-outline-variant
                        font-body text-label-md text-light-on-surface dark:text-dark-on-surface disabled:opacity-50"
                    >
                      <option value="user">Shopkeeper</option>
                      <option value="superadmin">Admin</option>
                    </select>
                    {!self && (
                      <button
                        type="button"
                        onClick={() =>
                          update(user, { status: user.status === 'blocked' ? 'active' : 'blocked' })
                        }
                        className={`font-body text-label-md ${
                          user.status === 'blocked' ? 'text-teal-total' : 'text-light-error dark:text-dark-error'
                        }`}
                      >
                        {user.status === 'blocked' ? 'Unblock' : 'Block'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <EmptyState icon="group" title="No users match that" />
        )}
      </PageBody>
    </Screen>
  );
}
