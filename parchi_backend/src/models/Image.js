import mongoose from 'mongoose';
import crypto from 'node:crypto';

export const IMAGE_MIMES = ['image/webp', 'image/jpeg', 'image/png'];

/**
 * A photo kept in MongoDB, for deployments with no Cloudinary account.
 *
 * The browser squares and compresses every photo to roughly 100 KB before it
 * is sent, and the route caps the body well below Mongo's 16 MB document
 * limit, so these stay small. If a shop ever grows past a few thousand items,
 * move to object storage rather than raising the cap.
 */
const imageSchema = new mongoose.Schema(
  {
    // what appears in the URL: 32 random hex characters, not the _id, so an
    // image cannot be found by guessing or by walking ids
    key: {
      type: String,
      required: true,
      unique: true,
      default: () => crypto.randomBytes(16).toString('hex'),
    },
    shopId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shop', required: true, index: true },
    kind: { type: String, enum: ['item', 'category', 'logo'], default: 'item' },
    mime: { type: String, enum: IMAGE_MIMES, required: true },
    size: { type: Number, required: true },
    bytes: { type: Buffer, required: true },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

imageSchema.methods.publicUrl = function publicUrl() {
  return `/api/images/${this.key}`;
};

export const Image = mongoose.model('Image', imageSchema);
