import mongoose from 'mongoose';

export const UNITS = ['piece', 'pack', 'dozen', 'kg', 'gram', 'litre', 'ml', 'box', 'bundle'];

/**
 * Units that can be sold in a part: half a kilo, 250 ml. Everything else is
 * counted, so a quantity of 1.5 pieces is a typo, not a sale.
 */
export const LOOSE_UNITS = ['kg', 'gram', 'litre', 'ml'];
export const isLooseUnit = (unit) => LOOSE_UNITS.includes(unit);

/** Loose quantities are kept to 3 decimals: 1 gram of a kilo. */
export const QTY_DECIMALS = 3;
export const roundQty = (n) => Math.round(Number(n) * 1000) / 1000;

const itemSchema = new mongoose.Schema(
  {
    shopId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shop', required: true, index: true },
    // Null is a real state: plenty of stock is just stock, and forcing a
    // category on it only invents bookkeeping the shopkeeper did not ask for.
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      default: null,
    },
    name: { type: String, required: true, trim: true },
    // Hindi / Marathi name shown under the English one ("More" in the item sheet)
    localName: { type: String, default: '', trim: true },
    imageUrl: { type: String, default: '' },
    // a Material Symbols name, shown on the tile when there is no photo yet.
    // Starter-pack items arrive with one so a new shop is not a grid of blanks
    icon: { type: String, default: '', trim: true, maxlength: 40 },
    // paise, never rupees
    price: { type: Number, required: true, min: 0 },
    costPrice: { type: Number, default: null, min: 0 },
    unit: { type: String, enum: UNITS, default: 'piece' },
    packSize: { type: Number, default: null, min: 1 }, // "pack of 50" -> 50
    stock: { type: Number, default: 0 },
    lowStockAt: { type: Number, default: 5, min: 0 },
    barcode: { type: String, default: null, trim: true },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

itemSchema.index({ shopId: 1, categoryId: 1, sortOrder: 1 });
itemSchema.index({ shopId: 1, name: 'text' });
itemSchema.index(
  { shopId: 1, barcode: 1 },
  { unique: true, partialFilterExpression: { barcode: { $type: 'string' } } }
);

/** "pack of 50" / "piece" -- what the receipt prints next to the quantity. */
itemSchema.methods.unitLabel = function unitLabel() {
  return this.packSize ? `${this.unit} of ${this.packSize}` : this.unit;
};

itemSchema.methods.toPublic = function toPublic() {
  return {
    id: this._id,
    categoryId: this.categoryId,
    name: this.name,
    localName: this.localName,
    imageUrl: this.imageUrl,
    icon: this.icon,
    price: this.price,
    costPrice: this.costPrice,
    unit: this.unit,
    packSize: this.packSize,
    unitLabel: this.unitLabel(),
    stock: this.stock,
    lowStockAt: this.lowStockAt,
    stockState: this.stock <= 0 ? 'out' : this.stock <= this.lowStockAt ? 'low' : 'ok',
    barcode: this.barcode,
    sortOrder: this.sortOrder,
    isActive: this.isActive,
  };
};

export const Item = mongoose.model('Item', itemSchema);
