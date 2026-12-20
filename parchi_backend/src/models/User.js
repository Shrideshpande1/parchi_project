import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const BCRYPT_ROUNDS = 12;

const membershipSchema = new mongoose.Schema(
  {
    shopId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shop', required: true },
    role: { type: String, enum: ['owner', 'staff'], required: true },
    joinedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    googleId: { type: String, default: null },
    email: { type: String, required: true, lowercase: true, trim: true },
    // bcrypt hash for email + password sign-in. Null for Google-only accounts
    // and for staff who were invited but have not set a password yet.
    // `select: false` keeps it out of every query that does not ask for it.
    passwordHash: { type: String, default: null, select: false },
    // mirrors passwordHash, but is always selected, so toPublic() can report
    // it without pulling the hash into every query
    hasPassword: { type: Boolean, default: false },
    name: { type: String, trim: true, default: '' },
    avatar: { type: String, default: '' },
    role: { type: String, enum: ['superadmin', 'user'], default: 'user', index: true },
    memberships: { type: [membershipSchema], default: [] },
    // 'invited' until the person actually signs in with Google
    status: { type: String, enum: ['active', 'invited', 'blocked'], default: 'active', index: true },
    locale: { type: String, enum: ['en', 'hi', 'mr'], default: 'en' },
    // bumped on logout / block so old refresh tokens stop working
    tokenVersion: { type: Number, default: 0 },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true }
);

userSchema.index({ email: 1 }, { unique: true });
userSchema.index(
  { googleId: 1 },
  { unique: true, partialFilterExpression: { googleId: { $type: 'string' } } }
);
userSchema.index({ 'memberships.shopId': 1 });

userSchema.methods.setPassword = async function setPassword(plain) {
  this.passwordHash = await bcrypt.hash(plain, BCRYPT_ROUNDS);
  this.hasPassword = true;
};

userSchema.methods.checkPassword = async function checkPassword(plain) {
  if (!this.passwordHash) return false;
  return bcrypt.compare(plain, this.passwordHash);
};

userSchema.methods.membershipFor = function membershipFor(shopId) {
  if (!shopId) return null;
  return this.memberships.find((m) => String(m.shopId) === String(shopId)) || null;
};

userSchema.methods.toPublic = function toPublic() {
  return {
    id: this._id,
    email: this.email,
    name: this.name,
    avatar: this.avatar,
    role: this.role,
    status: this.status,
    hasPassword: this.hasPassword,
    hasGoogle: Boolean(this.googleId),
    locale: this.locale,
    memberships: this.memberships.map((m) => ({ shopId: m.shopId, role: m.role })),
    lastLoginAt: this.lastLoginAt,
  };
};

export const User = mongoose.model('User', userSchema);
