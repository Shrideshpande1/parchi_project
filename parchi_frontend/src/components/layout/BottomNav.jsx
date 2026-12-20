import { NavLink } from 'react-router-dom';
import { Icon } from '../ui/Icon.jsx';
import { useT } from '../../i18n/index.jsx';
import { useCanSeeReports } from '../../store/authStore.js';

function Tab({ to, icon, label, end }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        `flex flex-col items-center justify-center py-1 gap-0.5 ${
          isActive
            ? 'text-light-primary dark:text-dark-primary'
            : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
        }`
      }
    >
      {({ isActive }) => (
        <>
          <Icon name={icon} size={22} filled={isActive} />
          <span className="font-body text-label-sm">{label}</span>
        </>
      )}
    </NavLink>
  );
}

export function BottomNav() {
  const t = useT();
  const canSeeReports = useCanSeeReports();

  return (
    <nav
      aria-label="Primary"
      className={`fixed bottom-0 inset-x-0 max-w-[480px] mx-auto z-20 pb-safe
        bg-light-surface dark:bg-dark-surface
        border-t border-light-outline-variant dark:border-dark-outline-variant
        px-2 py-1.5 grid ${canSeeReports ? 'grid-cols-5' : 'grid-cols-4'}`}
    >
      <Tab to="/" end icon="home" label="Home" />
      <Tab to="/bills" icon="receipt_long" label={t('common.bills')} />
      <Tab to="/stock" icon="inventory_2" label={t('stock.title')} />
      {canSeeReports && <Tab to="/reports" icon="bar_chart" label={t('reports.title')} />}
      <Tab to="/settings" icon="settings" label={t('settings.title')} />
    </nav>
  );
}

export function AdminNav() {
  const t = useT();
  return (
    <nav
      aria-label="Admin navigation"
      className="fixed bottom-0 inset-x-0 max-w-[480px] mx-auto z-20 pb-safe
        bg-light-surface dark:bg-dark-surface
        border-t border-light-outline-variant dark:border-dark-outline-variant
        px-2 py-1.5 grid grid-cols-4"
    >
      <Tab to="/admin" end icon="dashboard" label={t('admin.dashboard')} />
      <Tab to="/admin/shops" icon="storefront" label={t('admin.shops')} />
      <Tab to="/admin/users" icon="group" label={t('admin.users')} />
      <Tab to="/admin/settings" icon="tune" label={t('common.more')} />
    </nav>
  );
}
