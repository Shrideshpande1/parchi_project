import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiError } from '../utils/ApiError.js';
import { signUpload } from '../services/cloudinary.service.js';
import { env, uploadMode } from '../config/env.js';
import { Image, IMAGE_MIMES } from '../models/index.js';

/** POST /api/uploads/sign -- the phone uploads straight to Cloudinary. */
export const sign = asyncHandler(async (req, res) => {
  if (uploadMode() !== 'cloudinary') {
    throw ApiError.badRequest('This server stores photos itself; POST them to /api/uploads');
  }
  const { kind, publicId } = req.valid.body;
  res.json(signUpload({ shopId: String(req.shopId), kind, publicId }));
});

/**
 * POST /api/uploads -- the photo itself, as raw bytes with an image
 * Content-Type. Used when there is no Cloudinary account: the bytes land in
 * MongoDB and the item or category stores the returned URL.
 */
export const upload = asyncHandler(async (req, res) => {
  const mime = (req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  if (!IMAGE_MIMES.includes(mime)) {
    throw ApiError.badRequest(`Send one of ${IMAGE_MIMES.join(', ')} as the Content-Type`);
  }
  if (!Buffer.isBuffer(req.body) || !req.body.length) {
    throw ApiError.badRequest('No image data received');
  }
  if (req.body.length > env.maxImageBytes) {
    throw ApiError.badRequest(`That photo is larger than ${Math.round(env.maxImageBytes / 1024)} KB`);
  }

  const kindRaw = typeof req.query.kind === 'string' ? req.query.kind : 'item';
  const kind = ['item', 'category', 'logo'].includes(kindRaw) ? kindRaw : 'item';

  const image = await Image.create({
    shopId: req.shopId,
    kind,
    mime,
    size: req.body.length,
    bytes: req.body,
    uploadedBy: req.user?._id || null,
  });

  res.status(201).json({ url: image.publicUrl(), key: image.key, size: image.size, mime });
});

/**
 * GET /api/images/:key -- serves a stored photo.
 *
 * Deliberately unauthenticated: an <img> tag cannot send a bearer token. The
 * key is 16 random bytes, so the URL is the capability, the same way a
 * Cloudinary URL is. Treat these URLs as semi-public and do not put anything
 * in a shop photo that must not be seen by someone holding the link.
 */
export const serve = asyncHandler(async (req, res) => {
  const key = String(req.params.key || '');
  if (!/^[a-f0-9]{32}$/.test(key)) throw ApiError.notFound('Image not found');

  const image = await Image.findOne({ key });
  if (!image) throw ApiError.notFound('Image not found');

  const etag = `"${image.key}"`;
  if (req.headers['if-none-match'] === etag) return res.status(304).end();

  res.set({
    'Content-Type': image.mime,
    'Content-Length': String(image.size),
    // the key never names a different image, so this can be cached forever
    'Cache-Control': 'public, max-age=31536000, immutable',
    ETag: etag,
    'Cross-Origin-Resource-Policy': 'cross-origin',
  });
  res.end(image.bytes);
});
