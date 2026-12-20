let allowed = true;
try {
  allowed = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
} catch {
  /* no matchMedia */
}

/** A 10ms tap on add / save, where the device supports it. */
export function tap(ms = 10) {
  if (!allowed) return;
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* vibration blocked */
  }
}

export const tapSuccess = () => tap([12, 40, 18]);
export const tapError = () => tap([30, 60, 30]);
