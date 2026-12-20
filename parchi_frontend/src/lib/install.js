/**
 * "Install app" -- putting Chitti on the home screen.
 *
 * Chrome fires `beforeinstallprompt` once, early, and will not fire it again
 * on demand. So the event is caught here at module load, before React has
 * mounted, and kept. The Settings button then replays it when the shopkeeper
 * asks, which is the only way a browser allows an install to be triggered.
 *
 * iPhones have no such event at all: Safari installs only through its own
 * Share menu, so there the button becomes an instruction instead.
 */

let deferred = null;
const listeners = new Set();

const notify = () => listeners.forEach((fn) => fn());

/** Running from the home screen rather than a browser tab. */
export function isInstalled() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.matchMedia?.('(display-mode: fullscreen)')?.matches ||
    window.navigator.standalone === true // iOS
  );
}

/** Safari on iPhone and iPad: installable, but only by hand. */
export function isIosSafari() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const ios = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const safari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
  return ios && safari;
}

export const canInstall = () => Boolean(deferred);

/**
 * Show the button at all? Anything but already being installed.
 *
 * It is deliberately not gated on `canInstall()`. A button that is simply
 * absent teaches nobody anything -- and it is absent exactly when something is
 * wrong, such as running the dev server, which has no service worker and so
 * never gets an install offer from Chrome. Pressing it always says something
 * useful; `installHint()` is what it says.
 */
export const installable = () => !isInstalled();

/** Why the browser cannot install right now, or null when it can. */
export function installBlocker() {
  if (canInstall()) return null;
  if (isIosSafari()) return 'ios';
  // No service worker means no install offer, and `npm run dev` has none
  if (typeof navigator !== 'undefined' && !('serviceWorker' in navigator)) return 'unsupported';
  if (typeof window !== 'undefined') {
    const { protocol, hostname } = window.location;
    const local = hostname === 'localhost' || hostname === '127.0.0.1';
    if (protocol !== 'https:' && !local) return 'insecure';
  }
  return 'notyet';
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    // without this Chrome shows its own banner and never hands us the event
    e.preventDefault();
    deferred = e;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    notify();
  });
}

/** Subscribe to "can I offer this now?" changing. Returns an unsubscribe. */
export function onChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/**
 * Ask the browser to install. Resolves 'accepted', 'dismissed', or
 * 'unavailable' when there was no prompt to replay.
 *
 * The event is single-use: once replayed it is dropped, whatever the answer.
 * Chrome fires a fresh one later if the shopkeeper changes their mind.
 */
export async function promptInstall() {
  if (!deferred) return 'unavailable';
  const e = deferred;
  deferred = null;
  notify();
  try {
    e.prompt();
    const { outcome } = await e.userChoice;
    return outcome === 'accepted' ? 'accepted' : 'dismissed';
  } catch {
    return 'dismissed';
  }
}
