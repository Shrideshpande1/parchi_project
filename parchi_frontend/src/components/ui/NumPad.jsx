import { useEffect, useState } from 'react';
import { Icon } from './Icon.jsx';
import { Sheet } from './Sheet.jsx';
import { Button } from './Button.jsx';
import { tap } from '../../lib/haptics.js';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del'];

/**
 * The one number entry in the app: a big keypad, no system keyboard.
 *
 * It is used for a weight (1.5 kg) and for today's rate (45), because those
 * are the two numbers a shopkeeper types mid-sale. The display stays a string
 * while it is being typed, so "1." and "0.50" survive long enough to finish.
 */
export function NumPad({
  open,
  onClose,
  onSubmit,
  title,
  subtitle,
  initial = '',
  suffix = '',
  prefix = '',
  allowDecimal = true,
  maxDecimals = 3,
  submitLabel = 'OK',
  quick = [],
  footerNote,
}) {
  const [text, setText] = useState(String(initial ?? ''));
  // The pad opens showing the current value so it can be read, but the first
  // key typed replaces it: nobody wants 40 to become 4050 when they meant 50.
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (open) {
      setText(String(initial ?? ''));
      setTouched(false);
    }
  }, [open, initial]);

  const press = (k) => {
    tap();
    setTouched(true);
    setText((t0) => {
      const t = touched ? t0 : '';
      // backspace edits what is shown rather than clearing it
      if (k === 'del') return t0.slice(0, -1);
      if (k === '.') {
        if (!allowDecimal || t.includes('.')) return t;
        return (t || '0') + '.';
      }
      const [, dec = ''] = t.split('.');
      if (t.includes('.') && dec.length >= maxDecimals) return t;
      // one leading zero only: "05" is a slip, "0.5" is not
      if (t === '0') return k;
      return (t + k).slice(0, 12);
    });
  };

  const value = Number(text);
  const valid = text !== '' && text !== '.' && Number.isFinite(value) && value >= 0;

  const send = () => {
    if (!valid) return;
    onSubmit(value);
    onClose?.();
  };

  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className="flex flex-col gap-gutter-md pb-safe">
        {subtitle && (
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant text-center">
            {subtitle}
          </p>
        )}

        <div
          aria-live="polite"
          className="min-h-16 rounded-lg bg-light-surface-container dark:bg-dark-surface-container
            flex items-center justify-center gap-1 px-4"
        >
          {prefix && <span className="font-mono text-headline-md opacity-60">{prefix}</span>}
          <span className="font-mono text-display-md tabular-nums text-light-on-surface dark:text-dark-on-surface">
            {text || '0'}
          </span>
          {suffix && <span className="font-body text-headline-md opacity-60">{suffix}</span>}
        </div>

        {quick.length > 0 && (
          <div className="flex gap-2 overflow-x-auto no-scrollbar">
            {quick.map((q) => (
              <button
                key={String(q.value)}
                type="button"
                onClick={() => {
                  tap();
                  setText(String(q.value));
                }}
                className="shrink-0 min-h-10 px-4 rounded-full font-body text-label-md
                  bg-saffron-soft dark:bg-dark-surface-container text-light-primary dark:text-dark-primary"
              >
                {q.label}
              </button>
            ))}
          </div>
        )}

        <div className="grid grid-cols-3 gap-2">
          {KEYS.map((k) => {
            if (k === '.' && !allowDecimal) return <span key={k} />;
            return (
              <button
                key={k}
                type="button"
                onClick={() => press(k)}
                aria-label={k === 'del' ? 'Delete' : k}
                className="min-h-14 rounded-lg font-mono text-display-sm tabular-nums
                  bg-light-surface-container dark:bg-dark-surface-container
                  text-light-on-surface dark:text-dark-on-surface
                  active:scale-95 transition-transform duration-tile-press ease-tile-press
                  flex items-center justify-center"
              >
                {k === 'del' ? <Icon name="backspace" size={24} /> : k}
              </button>
            );
          })}
        </div>

        {footerNote && (
          <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant text-center">
            {footerNote}
          </p>
        )}

        <Button size="lg" full onClick={send} disabled={!valid}>
          {submitLabel}
        </Button>
      </div>
    </Sheet>
  );
}
