import mongoose from 'mongoose';

export const STOCK_REASONS = ['sale', 'restock', 'correction', 'void', 'initial'];

const stockMoveSchema = new mongoose.Schema(
  {
    shopId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shop', required: true, index: true },
    itemId: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', required: true },
    change: { type: Number, required: true }, // signed: -3 sold, +10 restocked
    stockAfter: { type: Number, default: null },
    reason: { type: String, enum: STOCK_REASONS, required: true },
    billId: { type: mongoose.Schema.Types.ObjectId, ref: 'Bill', default: null },
    note: { type: String, default: '' },
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    at: { type: Date, default: Date.now },
  },
  { timestamps: false }
);

stockMoveSchema.index({ shopId: 1, itemId: 1, at: -1 });

export const StockMove = mongoose.model('StockMove', stockMoveSchema);
