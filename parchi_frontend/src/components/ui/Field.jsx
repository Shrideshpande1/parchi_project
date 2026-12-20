import { useId } from 'react';
import { Icon } from './Icon.jsx';

export function Field({ label, hint, error, children, className = '' }) {
  return (
    <div className={`flex flex-col gap-gutter-xs ${className}`}>
      {label && (
        <span className="font-body text-label-md text-light-on-surface dark:text-dark-on-surface">
          {label}
        </span>
      )}
      {children}
      {error ? (
        <p className="font-body text-label-sm text-light-error dark:text-dark-error">{error}</p>
      ) : (
        hint && (
          <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {hint}
          </p>
        )
      )}
    </div>
  );
}

export function TextInput({ label, hint, error, className = '', mono = false, ...rest }) {
  const id = useId();
  return (
    <Field label={label && <label htmlFor={id}>{label}</label>} hint={hint} error={error}>
      <input
        id={id}
        className={[
          'field',
          mono ? 'font-mono text-mono-md tabular-nums' : '',
          error ? 'border-light-error dark:border-dark-error' : '',
          className,
        ].join(' ')}
        {...rest}
      />
    </Field>
  );
}

export function TextArea({ label, hint, error, rows = 3, className = '', ...rest }) {
  const id = useId();
  return (
    <Field label={label && <label htmlFor={id}>{label}</label>} hint={hint} error={error}>
      <textarea id={id} rows={rows} className={`field h-auto py-3 text-body-md ${className}`} {...rest} />
    </Field>
  );
}

export function Select({ label, hint, error, options = [], className = '', ...rest }) {
  const id = useId();
  return (
    <Field label={label && <label htmlFor={id}>{label}</label>} hint={hint} error={error}>
      <select id={id} className={`field text-body-md ${className}`} {...rest}>
        {options.map((o) =>
          typeof o === 'string' ? (
            <option key={o} value={o}>{o}</option>
          ) : (
            <option key={o.value} value={o.value}>{o.label}</option>
          )
        )}
      </select>
    </Field>
  );
}

/** The one search box used on Home, Make bill, Bills, Stock and admin lists. */
export function SearchInput({ className = '', ...rest }) {
  return (
    <div className={`relative ${className}`}>
      <Icon
        name="search"
        size={20}
        className="text-light-on-surface-variant dark:text-dark-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
      />
      <input
        type="search"
        className="field pl-10 pr-4 bg-light-surface dark:bg-dark-surface text-body-md"
        {...rest}
      />
    </div>
  );
}

/** A money field that takes rupees and reports paise. */
export function MoneyInput({ valuePaise, onChangePaise, label, hint, error, ...rest }) {
  const id = useId();
  const shown = valuePaise === 0 || valuePaise == null ? '' : String(valuePaise / 100);
  return (
    <Field label={label && <label htmlFor={id}>{label}</label>} hint={hint} error={error}>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        min="0"
        step="0.01"
        value={shown}
        onChange={(e) => {
          const v = e.target.value;
          onChangePaise(v === '' ? 0 : Math.round(Number(v) * 100));
        }}
        className="field font-mono text-mono-md tabular-nums text-teal-total dark:text-dark-secondary"
        {...rest}
      />
    </Field>
  );
}
