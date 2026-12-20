import { api, apiUrl } from './api.js';

let configPromise = null;
/** Cached once per load: the server decides where photos go. */
function uploadConfig() {
  configPromise ||= api
    .config()
    .then((c) => c?.uploads || { mode: 'db', maxBytes: 2 * 1024 * 1024 })
    .catch(() => ({ mode: 'db', maxBytes: 2 * 1024 * 1024 }));
  return configPromise;
}

/**
 * Crops the picked photo to a centred square and shrinks it on the phone,
 * so a 4 MB camera shot leaves as a ~120 KB tile. This is what keeps photos
 * small enough to sit in MongoDB when there is no Cloudinary account.
 */
export function squareCompress(file, { size = 800, quality = 0.82 } = {}) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const side = Math.min(img.width, img.height);
      const sx = (img.width - side) / 2;
      const sy = (img.height - side) / 2;
      const out = Math.min(size, side);

      const canvas = document.createElement('canvas');
      canvas.width = out;
      canvas.height = out;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, sx, sy, side, side, 0, 0, out, out);

      const done = (blob) => (blob ? resolve(blob) : reject(new Error('Could not read that photo')));
      // Safari before 16 cannot encode WebP from a canvas and hands back null
      canvas.toBlob(
        (blob) => (blob ? done(blob) : canvas.toBlob(done, 'image/jpeg', quality)),
        'image/webp',
        quality
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read that photo'));
    };
    img.src = url;
  });
}

/** Phone -> Cloudinary directly; the API only signs the upload. */
async function uploadToCloudinary(blob, { kind, onProgress }) {
  const sig = await api.uploads.sign({ kind });

  const form = new FormData();
  form.append('file', blob, 'photo.webp');
  form.append('api_key', sig.apiKey);
  form.append('timestamp', sig.timestamp);
  form.append('signature', sig.signature);
  form.append('folder', sig.folder);
  if (sig.publicId) form.append('public_id', sig.publicId);

  const json = await new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', sig.uploadUrl);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      try {
        const body = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300) resolve(body);
        else reject(new Error(body?.error?.message || 'Photo upload failed'));
      } catch {
        reject(new Error('Photo upload failed'));
      }
    };
    xhr.onerror = () => reject(new Error('Photo upload failed'));
    xhr.send(form);
  });

  return json.secure_url;
}

/**
 * Stores the photo and returns the URL to save on the item or category.
 * Cloudinary when the server has an account, the server's own MongoDB store
 * otherwise -- the caller does not care which.
 */
export async function uploadPhoto(file, { kind = 'item', onProgress } = {}) {
  const { mode, maxBytes } = await uploadConfig();
  let blob = await squareCompress(file);

  // one more pass at lower quality rather than failing on the size cap
  if (maxBytes && blob.size > maxBytes) {
    blob = await squareCompress(file, { size: 600, quality: 0.7 });
  }
  if (maxBytes && blob.size > maxBytes) {
    throw new Error('That photo is too large. Try a smaller one.');
  }

  if (mode === 'cloudinary') return uploadToCloudinary(blob, { kind, onProgress });
  const res = await api.uploads.raw(blob, { kind, onProgress });
  return res.url;
}

/** True for a photo this API stores itself. */
const isOwnImage = (url) => typeof url === 'string' && url.startsWith('/api/images/');

/**
 * What to put in an <img src>. Server-stored photos are relative paths, which
 * only resolve on their own if the app and the API share an origin.
 */
export function imgSrc(url) {
  if (!url) return url;
  return isOwnImage(url) ? apiUrl(url.replace(/^\/api/, '')) : url;
}

/**
 * A smaller copy. Cloudinary resizes on the fly; photos in our own store were
 * already squared and compressed on the phone, so they are served as they are.
 */
export function thumb(url, width = 400) {
  if (!url) return url;
  if (isOwnImage(url)) return imgSrc(url);
  if (!url.includes('/image/upload/')) return url;
  return url.replace('/image/upload/', `/image/upload/f_auto,q_auto,w_${width},c_fill,ar_1:1/`);
}
