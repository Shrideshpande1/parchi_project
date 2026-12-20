process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/chitti_e2e';
process.env.JWT_ACCESS_SECRET = 'e2e-access';
process.env.JWT_REFRESH_SECRET = 'e2e-refresh';
const { connectDb, disconnectDb } = await import('../src/config/db.js');
const { User } = await import('../src/models/index.js');
const { signAccessToken } = await import('../src/utils/jwt.js');

await connectDb();
let admin = await User.findOne({ email: 'e2e.admin@test.com' });
if (!admin) {
  admin = await User.create({ email: 'e2e.admin@test.com', name: 'E2E Admin', googleId: 'e2e-admin', role: 'superadmin' });
}
console.log(signAccessToken({ sub: String(admin._id), role: 'superadmin', tv: admin.tokenVersion }));
await disconnectDb();
