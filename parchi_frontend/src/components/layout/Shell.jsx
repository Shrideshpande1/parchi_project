import { motion } from 'framer-motion';
import { useUiStore } from '../../store/uiStore.js';
import { IconButton } from '../ui/Button.jsx';
import { Icon } from '../ui/Icon.jsx';
import { BottomNav, AdminNav } from './BottomNav.jsx';
import { useAuthStore } from '../../store/authStore.js';
import { useT } from '../../i18n/index.jsx';

export function ThemeToggle({ size = 44 }) {
  const theme = useUiStore((s) => s.theme);
  const toggle = useUiStore((s) => s.toggleTheme);
  return (
    <IconButton
      icon={theme === 'dark' ? 'light_mode' : 'dark_mode'}
      label="Toggle dark mode"
      size={size}
      onClick={toggle}
    />
  );
}

export function AppBar({ title, subtitle, subtitleTone = 'muted', back, actions, children }) {
  const tone = {
    muted: 'text-light-on-surface-variant dark:text-dark-on-surface-variant',
    teal: 'text-teal-total dark:text-dark-secondary',
    error: 'text-light-error dark:text-dark-error',
  }[subtitleTone];

  return (
    <header className="appbar pt-safe">
      <div className="flex items-center gap-gutter-md min-w-0">
        {back && <IconButton icon="arrow_back" label="Back" size={48} onClick={back} />}
        <div className="min-w-0">
          <h1 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface truncate">
            {title}
          </h1>
          {subtitle && <p className={`font-body text-label-sm truncate ${tone}`}>{subtitle}</p>}
        </div>
      </div>
      <div className="flex items-center gap-gutter-sm shrink-0">
        {children}
        {actions ?? <ThemeToggle />}
      </div>
    </header>
  );
}

/** Thin bar that says the phone is offline, or that the admin is impersonating. */
export function StatusStrip() {
  const online = useUiStore((s) => s.online);
  const impersonating = useAuthStore((s) => s.impersonating);
  const announcement = useAuthStore((s) => s.announcement);
  const t = useT();

  if (online && !impersonating && !announcement) return null;

  return (
    <div className="flex flex-col">
      {!online && (
        <div className="px-gutter-lg py-1.5 bg-warning text-on-warning font-body text-label-sm flex items-center justify-center gap-1.5">
          <Icon name="cloud_off" size={16} />
          <span>{t('common.offline')} — {t('bill.queued')}</span>
        </div>
      )}
      {impersonating && (
        <div className="px-gutter-lg py-1.5 bg-light-tertiary text-light-on-tertiary font-body text-label-sm flex items-center justify-center gap-1.5">
          <Icon name="support_agent" size={16} />
          <span>Admin support mode</span>
        </div>
      )}
      {announcement?.message && (
        <div
          className={`px-gutter-lg py-1.5 font-body text-label-sm flex items-center justify-center gap-1.5 ${
            announcement.level === 'warn'
              ? 'bg-light-error-container text-light-on-error-container'
              : 'bg-teal-soft text-teal-total'
          }`}
        >
          <Icon name="campaign" size={16} />
          <span>{announcement.message}</span>
        </div>
      )}
    </div>
  );
}

/** Page frame for the shop screens: 390px-first, wider on a tablet. */
export function Screen({ children, nav = true, admin = false, className = '', wide = false }) {
  return (
    <div
      className={`screen ${wide ? 'max-w-none' : 'max-w-[480px]'} ${nav ? 'pb-24' : ''} ${className}`}
    >
      <StatusStrip />
      {children}
      {nav && (admin ? <AdminNav /> : <BottomNav />)}
    </div>
  );
}

/** Fade-up used when a route's content first appears. */
export function PageBody({ children, className = '' }) {
  return (
    <motion.main
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className={`p-gutter-lg flex flex-col gap-gutter-lg flex-1 ${className}`}
    >
      {children}
    </motion.main>
  );
}
