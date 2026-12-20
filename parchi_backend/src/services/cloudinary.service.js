import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

let configured = false;
function configure() {
  const { cloudName, apiKey, apiSecret } = env.cloudinary;
  if (!cloudName || !apiKey || !apiSecret) {
    throw ApiError.internal('Cloudinary is not configured on the server');
  }
  if (!configured) {
    cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret, secure: true });
    configured = true;
  }
}

/**
 * Signature for a direct browser -> Cloudinary upload, so photo bytes never
 * pass through this API. The phone POSTs the file plus these fields to
 * https://api.cloudinary.com/v1_1/<cloudName>/image/upload
 */
export function signUpload({ shopId, kind = 'item', publicId }) {
  configure();
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = `${env.cloudinary.folder}/${shopId}/${kind}`;

  // every field below (except file / api_key / signature) must be signed
  const toSign = { folder, timestamp };
  if (publicId) toSign.public_id = publicId;

  const signature = cloudinary.utils.api_sign_request(toSign, env.cloudinary.apiSecret);

  return {
    cloudName: env.cloudinary.cloudName,
    apiKey: env.cloudinary.apiKey,
    uploadUrl: `https://api.cloudinary.com/v1_1/${env.cloudinary.cloudName}/image/upload`,
    folder,
    timestamp,
    signature,
    ...(publicId ? { publicId } : {}),
    // what the client should send for a square, compressed tile image
    recommended: { format: 'webp', crop: 'fill', width: 800, quality: 'auto' },
  };
}

export async function destroyImage(publicId) {
  configure();
  return cloudinary.uploader.destroy(publicId);
}
