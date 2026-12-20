import mongoose from 'mongoose';
import { UNITS } from './Item.js';

/**
 * Single document holding the global defaults the system admin edits
 * (screen A4): starter categories, default units, announcement banner.
 */
const appConfigSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'global', unique: true },
    units: { type: [String], default: UNITS },
    defaultUnit: { type: String, default: 'piece' },
    starterCategories: {
      type: [
        new mongoose.Schema(
          { name: String, imageUrl: String, sortOrder: Number },
          { _id: false }
        ),
      ],
      default: [],
    },
    announcement: {
      message: { type: String, default: '' },
      level: { type: String, enum: ['info', 'warn'], default: 'info' },
      activeUntil: { type: Date, default: null },
    },
    signupsOpen: { type: Boolean, default: true },
  },
  { timestamps: true }
);

appConfigSchema.statics.load = async function load() {
  return (
    (await this.findOne({ key: 'global' })) ||
    (await this.create({ key: 'global' }))
  );
};

export const AppConfig = mongoose.model('AppConfig', appConfigSchema);
