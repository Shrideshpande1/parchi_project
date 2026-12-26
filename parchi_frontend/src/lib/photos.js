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
 * The whole picture, shrunk to fit a box, nothing cropped away.
 *
 * Item photos are squared because they sit in a square tile. A shop's logo is
 * whatever shape the sign painter made it, and a centred square crop takes the
 * ends off a wide one -- which is how a banner-shaped mark came back as its
 * middle third. This keeps the aspect ratio and simply fits it inside `max`.
 */
export function fitCompress(file, { max = 800, quality = 0.86 } = {}) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      // never upscale: a small logo blown up only gets blurry and heavier
      const scale = Math.min(max / img.width, max / img.height, 1);
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      // a logo is usually a transparent PNG, and the receipt prints on white
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);

      const done = (blob) => (blob ? resolve(blob) : reject(new Error('Could not read that photo')));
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

/**
 * Stores the photo and returns the URL to save on the item or category.
 * Cloudinary when the server has an account, the server's own MongoDB store
 * otherwise -- the caller does not care which.
 */
export async function uploadPhoto(file, { kind = 'item', onProgress } = {}) {
  const { mode, maxBytes } = await uploadConfig();
  // a logo keeps its shape; everything else goes in a square tile
  const shrink =
    kind === 'logo'
      ? (opts) => fitCompress(file, opts && { max: opts.size, quality: opts.quality })
      : (opts) => squareCompress(file, opts);
  let blob = await shrink();

  // one more pass at lower quality rather than failing on the size cap
  if (maxBytes && blob.size > maxBytes) {
    blob = await shrink({ size: 600, quality: 0.7 });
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
export function thumb(url, width = 400, { fit = false } = {}) {
  if (!url) return url;
  if (isOwnImage(url)) return imgSrc(url);
  if (!url.includes('/image/upload/')) return url;
  // c_fill with ar_1:1 crops to a square, which is right for a tile and wrong
  // for a logo: c_fit scales the whole thing into the width and keeps its shape
  const how = fit ? `w_${width},c_fit` : `w_${width},c_fill,ar_1:1`;
  return url.replace('/image/upload/', `/image/upload/f_auto,q_auto,${how}/`);
}
