/**
 * Google Identity Services. Loads the script once, then renders the real
 * Google button so the sign-in sheet opens on the phone the way users expect.
 */
let loading = null;

export function loadGis() {
  if (window.google?.accounts?.id) return Promise.resolve(window.google);
  loading =
    loading ||
    new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.defer = true;
      s.onload = () => resolve(window.google);
      s.onerror = () => reject(new Error('Could not reach Google. Check your connection.'));
      document.head.appendChild(s);
    });
  return loading;
}

/**
 * Renders Google's own button into `node` and calls back with the ID token.
 * The token goes to POST /api/auth/google, which verifies it server-side.
 */
export async function renderGoogleButton(node, { clientId, onToken, onError, width = 320 }) {
  if (!clientId) {
    onError?.(new Error('Google sign-in is not configured on the server'));
    return;
  }
  try {
    const google = await loadGis();
    google.accounts.id.initialize({
      client_id: clientId,
      callback: (res) => {
        if (res?.credential) onToken(res.credential);
        else onError?.(new Error('Google sign-in failed'));
      },
      auto_select: false,
      cancel_on_tap_outside: true,
      use_fedcm_for_prompt: true,
    });
    google.accounts.id.renderButton(node, {
      type: 'standard',
      theme: 'outline',
      size: 'large',
      text: 'continue_with',
      shape: 'rectangular',
      logo_alignment: 'center',
      width,
    });
  } catch (err) {
    onError?.(err);
  }
}

export function signOutGoogle() {
  try {
    window.google?.accounts?.id?.disableAutoSelect();
  } catch {
    /* script not loaded */
  }
}
