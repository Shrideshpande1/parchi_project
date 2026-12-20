import { Icon } from './Icon.jsx';

const VARIANTS = {
  primary:
    'bg-saffron text-on-saffron shadow-sm hover:opacity-95',
  secondary:
    'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface',
  teal: 'bg-teal-total text-on-teal-total shadow-sm hover:opacity-95',
  outline:
    'bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant shadow-sm',
  soft:
    'bg-saffron-soft dark:bg-dark-surface-container text-light-primary dark:text-dark-primary',
  danger:
    'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container',
  ghost:
    'bg-transparent text-light-on-surface-variant dark:text-dark-on-surface-variant',
};

const SIZES = {
  sm: 'min-h-10 px-3.5 text-label-md gap-1.5',
  md: 'min-h-12 px-5 py-3 text-label-lg gap-2',
  lg: 'min-h-14 px-6 py-3.5 text-headline-md gap-2.5',
};

export function Button({
  variant = 'primary',
  size = 'md',
  icon,
  iconRight,
  loading = false,
  full = false,
  className = '',
  children,
  disabled,
  ...rest
}) {
  return (
    <button
      type="button"
      disabled={disabled || loading}
      className={[
        'inline-flex items-center justify-center rounded-md font-body',
        'active:scale-95 transition-transform duration-tile-press ease-tile-press',
        'disabled:opacity-60 disabled:active:scale-100',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-saffron focus-visible:ring-offset-1',
        VARIANTS[variant],
        SIZES[size],
        full ? 'w-full' : '',
        className,
      ].join(' ')}
      {...rest}
    >
      {loading ? (
        <Icon name="progress_activity" size={20} className="animate-spin" />
      ) : (
        icon && <Icon name={icon} size={size === 'lg' ? 24 : 20} />
      )}
      {children && <span>{children}</span>}
      {iconRight && !loading && <Icon name={iconRight} size={20} />}
    </button>
  );
}

export function IconButton({ icon, label, size = 48, filled = false, className = '', ...rest }) {
  return (
    <button
      type="button"
      aria-label={label}
      style={{ width: size, height: size }}
      className={[
        'inline-flex items-center justify-center rounded-full shrink-0',
        'bg-light-surface-container-low dark:bg-dark-surface-container',
        'text-light-on-surface dark:text-dark-on-surface',
        'border border-light-outline-variant dark:border-dark-outline-variant',
        'active:scale-95 transition-transform duration-tile-press ease-tile-press',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-saffron',
        className,
      ].join(' ')}
      {...rest}
    >
      <Icon name={icon} size={Math.round(size * 0.45)} filled={filled} />
    </button>
  );
}

export function Chip({ active = false, icon, className = '', children, ...rest }) {
  return (
    <button
      type="button"
      className={[
        'shrink-0 inline-flex items-center gap-1.5 min-h-10 px-4 rounded-full font-body text-label-md',
        'active:scale-95 transition-transform duration-tile-press',
        active
          ? 'bg-saffron text-on-saffron shadow-sm'
          : 'bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant',
        className,
      ].join(' ')}
      {...rest}
    >
      {icon && <Icon name={icon} size={16} />}
      <span>{children}</span>
    </button>
  );
}
