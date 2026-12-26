import { useRef, useState } from 'react';
import { Icon } from './ui/Icon.jsx';
import { uploadPhoto, thumb } from '../lib/photos.js';
import { toastError } from '../store/uiStore.js';
import { useT } from '../i18n/index.jsx';

const pickBtn =
  'inline-flex items-center justify-center gap-1.5 min-h-10 px-2 rounded-md ' +
  'bg-light-surface-container dark:bg-dark-surface-container ' +
  'text-light-on-surface dark:text-dark-on-surface ' +
  'border border-light-outline-variant dark:border-dark-outline-variant ' +
  'font-body text-label-md disabled:opacity-60 ' +
  'active:scale-95 transition-transform duration-tile-press';

/**
 * Shrinks a photo on the phone and uploads it, then reports back the stored
 * URL. Item and category photos are cropped to a square for their tile; a shop
 * logo keeps its own shape, square or wide.
 *
 * Camera and gallery are two separate inputs on purpose. A single input with
 * capture="environment" makes Android open the camera and nothing else, so
 * there is no way to reach a photo already on the phone -- which is how most
 * shopkeepers have their product shots.
 */
export function PhotoPicker({ value, onChange, kind = 'item', size = 'lg', label, hint }) {
  const t = useT();
  const cameraInput = useRef(null);
  const galleryInput = useRef(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);

  // A logo is whatever shape it is: show it in a wide box, whole, on white.
  // Item photos stay square, because the tile they end up in is square.
  const isLogo = kind === 'logo';
  const dims = isLogo
    ? { sm: 'w-28 h-16', lg: 'w-32 h-20' }[size]
    : { sm: 'w-20 h-20', lg: 'w-24 h-24' }[size];

  async function handle(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setBusy(true);
    setProgress(0);
    try {
      const url = await uploadPhoto(file, { kind, onProgress: setProgress });
      onChange(url);
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center gap-gutter-lg">
      <button
        type="button"
        onClick={() => galleryInput.current?.click()}
        aria-label={label || 'Change photo'}
        className={`relative ${dims} rounded-lg overflow-hidden shrink-0
          bg-light-surface-container dark:bg-dark-surface-container
          border border-light-outline-variant dark:border-dark-outline-variant`}
      >
        {value ? (
          <img
            src={thumb(value, 240, { fit: isLogo })}
            alt=""
            className={`w-full h-full ${isLogo ? 'object-contain p-1 bg-white' : 'object-cover'}`}
          />
        ) : (
          <span className="w-full h-full flex items-center justify-center">
            <Icon name="add_a_photo" size={28} className="text-saffron" />
          </span>
        )}

        {busy && (
          <span className="absolute inset-0 bg-light-scrim/60 flex items-center justify-center text-white font-mono text-mono-sm">
            {progress}%
          </span>
        )}

        <span className="absolute bottom-1 right-1 w-7 h-7 rounded-full bg-saffron text-on-saffron flex items-center justify-center shadow-sm">
          <Icon name="photo_camera" size={16} />
        </span>
      </button>

      <div className="flex flex-col gap-gutter-sm flex-1 min-w-0">
        <div className="grid grid-cols-2 gap-gutter-sm">
          <button
            type="button"
            onClick={() => cameraInput.current?.click()}
            disabled={busy}
            className={pickBtn}
          >
            <Icon name="photo_camera" size={18} />
            <span>{t('sheet.camera')}</span>
          </button>
          <button
            type="button"
            onClick={() => galleryInput.current?.click()}
            disabled={busy}
            className={pickBtn}
          >
            <Icon name="image" size={18} />
            <span>{t('sheet.gallery')}</span>
          </button>
        </div>
        {hint && (
          <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {hint}
          </p>
        )}
      </div>

      {/* Kept in the layout rather than `hidden`: a display:none input ignores
          a programmatic click in some Android WebViews, which is why the
          button did nothing at all for some shopkeepers. */}
      <input
        ref={cameraInput}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={handle}
      />
      <input
        ref={galleryInput}
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={handle}
      />
    </div>
  );
}
