import mongoose from 'mongoose';

const categorySchema = new mongoose.Schema(
  {
    shopId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shop', required: true, index: true },
    name: { type: String, required: true, trim: true },
    localName: { type: String, default: '', trim: true },
    imageUrl: { type: String, default: '' },
    // a Material Symbols name, used for the tile until a photo is taken
    icon: { type: String, default: '', trim: true, maxlength: 40 },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

categorySchema.index({ shopId: 1, sortOrder: 1 });
categorySchema.index({ shopId: 1, name: 1 });

categorySchema.methods.toPublic = function toPublic() {
  return {
    id: this._id,
    name: this.name,
    localName: this.localName,
    imageUrl: this.imageUrl,
    icon: this.icon,
    sortOrder: this.sortOrder,
    isActive: this.isActive,
  };
};

export const Category = mongoose.model('Category', categorySchema);
