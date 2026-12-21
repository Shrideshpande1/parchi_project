import { AnimatePresence, motion } from 'framer-motion';
import { useUiStore } from '../../store/uiStore.js';
import { Icon } from './Icon.jsx';
import { Button } from './Button.jsx';

const TOAST_STYLE = {
  info: 'bg-light-inverse-surface dark:bg-dark-inverse-surface text-light-inverse-on-surface dark:text-dark-inverse-on-surface',
  success: 'bg-teal-total text-on-teal-total',
  error: 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container',
};
const TOAST_ICON = { info: 'info', success: 'check_circle', error: 'error' };

export function Toaster() {
  const toasts = useUiStore((s) => s.toasts);
  const dismiss = useUiStore((s) => s.dismiss);

  return (
    <div className="fixed top-4 inset-x-0 z-[60] flex flex-col items-center gap-2 px-gutter-lg pointer-events-none pt-safe">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.button
            key={t.id}
            type="button"
            onClick={() => dismiss(t.id)}
            initial={{ opacity: 0, y: -16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.96 }}
            transition={{ duration: 0.18 }}
            role="status"
            className={`pointer-events-auto max-w-sm px-4 py-3 rounded-full shadow-lg flex items-center gap-2 font-body text-label-md ${TOAST_STYLE[t.type]}`}
          >
            <Icon name={TOAST_ICON[t.type]} size={20} />
            <span className="text-left">{t.message}</span>
          </motion.button>
        ))}
      </AnimatePresence>
    </div>
  );
}

export function Spinner({ size = 24, className = '' }) {
  return <Icon name="progress_activity" size={size} className={`animate-spin ${className}`} />;
}

export function FullPageLoader({ label }) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-gutter-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
      <Spinner size={26} className="text-saffron" />
      {label && <p className="font-body text-body-md">{label}</p>}
    </div>
  );
}

export function EmptyState({ icon = 'inbox', title, body, actionLabel, onAction }) {
  return (
    <div className="flex flex-col items-center text-center gap-gutter-md py-section px-gutter-lg">
      <div className="w-14 h-14 rounded-xl bg-saffron-soft dark:bg-dark-surface-container flex items-center justify-center">
        <Icon name={icon} size={26} className="text-saffron" />
      </div>
      <div className="flex flex-col gap-gutter-xs">
        <p className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
          {title}
        </p>
        {body && (
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-xs">
            {body}
          </p>
        )}
      </div>
      {actionLabel && (
        <Button icon="add" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}

export function ErrorState({ error, onRetry }) {
  return (
    <div className="flex flex-col items-center text-center gap-gutter-md py-section px-gutter-lg">
      <Icon name="cloud_off" size={28} className="text-light-error dark:text-dark-error" />
      <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
        {error?.message || 'Something went wrong'}
      </p>
      {onRetry && (
        <Button variant="secondary" icon="refresh" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

/** Tile-shaped shimmer shown while photos load. */
export function TileSkeleton({ count = 4 }) {
  return (
    <>
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="aspect-square rounded-lg bg-light-surface-container dark:bg-dark-surface-container shimmer"
        />
      ))}
    </>
  );
}

export function RowSkeleton({ count = 5 }) {
  return (
    <div className="list-card">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="p-gutter-md flex items-center gap-gutter-md">
          <div className="w-12 h-12 rounded-md bg-light-surface-container dark:bg-dark-surface-container shimmer" />
          <div className="flex-1 flex flex-col gap-2">
            <div className="h-3 w-1/2 rounded bg-light-surface-container dark:bg-dark-surface-container shimmer" />
            <div className="h-3 w-1/4 rounded bg-light-surface-container dark:bg-dark-surface-container shimmer" />
          </div>
        </div>
      ))}
    </div>
  );
}
