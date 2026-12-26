/**
 * An image, reduced to the only thing a 58mm thermal head can print: dots.
 *
 * The paper is 384 dots across and has no grey. So the logo is scaled to fit
 * a box, drawn on white, and every pixel is decided black or white by its
 * brightness, with Floyd–Steinberg spreading the error into its neighbours.
 * Plain thresholding turns a photographed signboard into a black blob; the
 * dither keeps it readable.
 */
export async function monoBitmap(url, { width = 192, height = 96, threshold = 160 } = {}) {
  if (!url || typeof document === 'undefined') return null;

  let img = await loadImage(url);
  if (!img) return null;

  // fit inside the box, never stretch: a squashed logo reads as a misprint
  const scale = Math.min(width / img.width, height / img.height, 1);
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  // transparent PNGs are common for logos, and unset pixels must come out
  // white rather than black
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);

  let pixels;
  try {
    pixels = ctx.getImageData(0, 0, w, h).data;
  } catch {
    // The canvas is tainted: the image loaded, but without the CORS headers
    // that let its pixels be read back. An <img> cannot get past that, so
    // fetch the bytes instead and draw from a blob of our own -- a same-origin
    // object URL taints nothing. If that fails too the receipt still prints,
    // just without the logo: no logo is better than no bill.
    const fromBlob = await loadViaFetch(url);
    if (!fromBlob) return null;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(fromBlob.img, 0, 0, w, h);
    try {
      pixels = ctx.getImageData(0, 0, w, h).data;
    } catch {
      return null;
    } finally {
      fromBlob.revoke();
    }
  }

  // one grey value per pixel
  const grey = new Float32Array(w * h);
  for (let i = 0; i < w * h; i += 1) {
    const r = pixels[i * 4];
    const g = pixels[i * 4 + 1];
    const b = pixels[i * 4 + 2];
    const a = pixels[i * 4 + 3] / 255;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    grey[i] = lum * a + 255 * (1 - a);
  }

  const data = new Uint8Array(w * h);
  const spread = (i, err, f) => {
    if (i >= 0 && i < grey.length) grey[i] += err * f;
  };
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = y * w + x;
      const black = grey[i] < threshold;
      data[i] = black ? 1 : 0;
      const err = grey[i] - (black ? 0 : 255);
      if (x + 1 < w) spread(i + 1, err, 7 / 16);
      if (y + 1 < h) {
        if (x > 0) spread(i + w - 1, err, 3 / 16);
        spread(i + w, err, 5 / 16);
        if (x + 1 < w) spread(i + w + 1, err, 1 / 16);
      }
    }
  }

  return { width: w, height: h, data };
}

/**
 * The same image, but as bytes we fetched ourselves, so the canvas stays clean.
 * Returns the loaded element and the way to let go of the object URL.
 */
async function loadViaFetch(url) {
  try {
    const res = await fetch(url, { credentials: 'omit' });
    if (!res.ok) return null;
    const objectUrl = URL.createObjectURL(await res.blob());
    const img = await loadImage(objectUrl, false);
    if (!img) {
      URL.revokeObjectURL(objectUrl);
      return null;
    }
    return { img, revoke: () => URL.revokeObjectURL(objectUrl) };
  } catch {
    return null;
  }
}

function loadImage(url, cors = true) {
  return new Promise((resolve) => {
    const img = new Image();
    // needed to read the pixels back out of the canvas for anything not
    // served from this origin -- but an object URL is this origin, and asking
    // for CORS on one only makes it fail
    if (cors) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}
