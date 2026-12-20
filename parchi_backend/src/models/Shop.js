import mongoose from 'mongoose';

const shopSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    address: { type: String, trim: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    upiId: { type: String, trim: true, default: '' },
    logoUrl: { type: String, default: '' },
    // which starter pack the shop was set up from, so the chooser can say
    // what has already been installed. Free text: a pack can be retired
    shopType: { type: String, default: '', trim: true },
    billFooter: { type: String, default: 'Kripya bill sambhal kar rakhein' },
    billPrefix: { type: String, default: '', trim: true },
    // bill numbers reset every month: Dec'26/007
    billSeqPeriod: { type: String, default: '' }, // "2026-12"
    nextBillSeq: { type: Number, default: 1 },
    locale: { type: String, enum: ['en', 'hi', 'mr'], default: 'en' },
    settings: {
      staffCanViewReports: { type: Boolean, default: false },
      // local rates move daily, so a bill may be priced by hand. Off by
      // default: it is the owner's margin a wrong rate comes out of
      staffCanChangePrice: { type: Boolean, default: false },
      defaultLowStockAt: { type: Number, default: 5, min: 0 },
    },
    status: { type: String, enum: ['active', 'blocked'], default: 'active', index: true },
    blockedReason: { type: String, default: '' },
  },
  { timestamps: true }
);

shopSchema.index({ name: 'text', phone: 'text' });

shopSchema.methods.toPublic = function toPublic() {
  return {
    id: this._id,
    name: this.name,
    ownerId: this.ownerId,
    address: this.address,
    phone: this.phone,
    upiId: this.upiId,
    logoUrl: this.logoUrl,
    shopType: this.shopType,
    billFooter: this.billFooter,
    billPrefix: this.billPrefix,
    locale: this.locale,
    settings: this.settings,
    status: this.status,
    createdAt: this.createdAt,
  };
};

export const Shop = mongoose.model('Shop', shopSchema);
