import mongoose from 'mongoose';

export const PAYMENT_MODES = ['cash', 'upi', 'credit'];

const lineSchema = new mongoose.Schema(
  {
    itemId: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', required: true },
    // name / unit / price are copied at sale time so later edits never
    // rewrite an old bill
    name: { type: String, required: true },
    localName: { type: String, default: '' },
    unit: { type: String, default: 'piece' },
    packSize: { type: Number, default: null },
    // what the customer was actually charged, per unit, in paise
    price: { type: Number, required: true, min: 0 },
    // the catalogue price at the time of sale, kept even when it was the same,
    // so a receipt can always say what the rate "should" have been
    listPrice: { type: Number, required: true, min: 0 },
    // true when the shopkeeper typed a different rate for this bill only
    priceChanged: { type: Boolean, default: false },
    // whole for counted units, up to 3 decimals for kg / gram / litre / ml
    qty: { type: Number, required: true, min: 0 },
    amount: { type: Number, required: true, min: 0 }, // price * qty, paise
  },
  { _id: false }
);

const billSchema = new mongoose.Schema(
  {
    shopId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shop', required: true, index: true },
    billNo: { type: String, required: true }, // Dec'26/007
    billSeq: { type: Number, required: true },
    billPeriod: { type: String, required: true }, // 2026-12
    customer: {
      name: { type: String, trim: true, default: '' },
      phone: { type: String, trim: true, default: '' },
    },
    lines: { type: [lineSchema], required: true },
    itemsTotal: { type: Number, required: true, min: 0 },
    charges: { type: Number, default: 0, min: 0 },
    discount: { type: Number, default: 0, min: 0 },
    total: { type: Number, required: true, min: 0 },
    paymentMode: { type: String, enum: PAYMENT_MODES, default: 'cash' },
    paid: { type: Boolean, default: true }, // false => udhaar
    note: { type: String, default: '', trim: true },
    status: { type: String, enum: ['active', 'void'], default: 'active', index: true },
    voidedAt: { type: Date, default: null },
    voidedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    voidReason: { type: String, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // set by the phone when the bill was made offline; makes /bills/sync idempotent
    clientId: { type: String, default: null },
  },
  { timestamps: true }
);

billSchema.index({ shopId: 1, createdAt: -1 });
billSchema.index({ shopId: 1, billNo: 1 }, { unique: true });
billSchema.index(
  { shopId: 1, clientId: 1 },
  { unique: true, partialFilterExpression: { clientId: { $type: 'string' } } }
);
billSchema.index({ shopId: 1, 'customer.phone': 1 });

billSchema.methods.toPublic = function toPublic() {
  return {
    id: this._id,
    billNo: this.billNo,
    customer: this.customer,
    lines: this.lines.map((l) => ({
      itemId: l.itemId,
      name: l.name,
      localName: l.localName,
      unit: l.unit,
      packSize: l.packSize,
      price: l.price,
      listPrice: l.listPrice ?? l.price,
      priceChanged: Boolean(l.priceChanged),
      qty: l.qty,
      amount: l.amount,
    })),
    itemsTotal: this.itemsTotal,
    charges: this.charges,
    discount: this.discount,
    total: this.total,
    paymentMode: this.paymentMode,
    paid: this.paid,
    note: this.note,
    status: this.status,
    clientId: this.clientId,
    createdBy: this.createdBy,
    createdAt: this.createdAt,
    voidedAt: this.voidedAt,
  };
};

export const Bill = mongoose.model('Bill', billSchema);
