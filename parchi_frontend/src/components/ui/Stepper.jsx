import { Icon } from './Icon.jsx';
import { tap } from '../../lib/haptics.js';

/**
 * The +/- pair used on bill lines and the stock list.
 *
 * `onTapValue` makes the number itself a button. Twenty taps on + to sell
 * twenty glasses is not a counter workflow, so the number opens the keypad.
 */
export function Stepper({
  value, onChange, label, min = 0, max = 99999, size = 38,
  editable = false, onTapValue,
}) {
  const step = (delta) => {
    const next = Math.min(max, Math.max(min, value + delta));
    if (next !== value) {
      tap();
      onChange(next);
    }
  };

  return (
    <div role="group" aria-label={label} className="inline-flex items-center gap-1 shrink-0">
      <button
        type="button"
        aria-label={`Decrease ${label}`}
        onClick={() => step(-1)}
        style={{ width: size, height: size }}
        className="inline-flex items-center justify-center rounded-md
          bg-light-surface-container dark:bg-dark-surface-container
          text-light-on-surface dark:text-dark-on-surface
          border border-light-outline-variant dark:border-dark-outline-variant
          active:scale-95 transition-transform duration-tile-press disabled:opacity-40"
        disabled={value <= min}
      >
        <Icon name="remove" size={17} />
      </button>

      {editable ? (
        <input
          type="number"
          inputMode="numeric"
          aria-label={`${label} quantity`}
          value={value}
          onChange={(e) => {
            const n = Number(e.target.value);
            onChange(Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : min);
          }}
          className="w-12 h-10 text-center rounded-md bg-transparent font-mono text-mono-lg tabular-nums
            text-light-on-surface dark:text-dark-on-surface
            border border-transparent focus:border-saffron focus:outline-none"
        />
      ) : onTapValue ? (
        <button
          type="button"
          aria-label={`Type ${label} quantity`}
          onClick={() => {
            tap();
            onTapValue();
          }}
          style={{ height: size }}
          className="min-w-9 px-1 rounded-md font-mono text-mono-lg tabular-nums
            text-light-on-surface dark:text-dark-on-surface
            underline decoration-dotted underline-offset-2
            active:scale-95 transition-transform duration-tile-press"
        >
          {value}
        </button>
      ) : (
        <span className="w-8 text-center font-mono text-mono-lg tabular-nums text-light-on-surface dark:text-dark-on-surface">
          {value}
        </span>
      )}

      <button
        type="button"
        aria-label={`Increase ${label}`}
        onClick={() => step(1)}
        style={{ width: size, height: size }}
        className="inline-flex items-center justify-center rounded-md
          bg-saffron-soft dark:bg-dark-surface-container-high
          text-light-primary dark:text-dark-primary border border-saffron/40
          active:scale-95 transition-transform duration-tile-press disabled:opacity-40"
        disabled={value >= max}
      >
        <Icon name="add" size={17} />
      </button>
    </div>
  );
}
