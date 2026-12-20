/** Backend for the browser test: disposable DB, port 4100. */
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/chitti_e2e';
process.env.JWT_ACCESS_SECRET = 'e2e-access';
process.env.JWT_REFRESH_SECRET = 'e2e-refresh';
process.env.PORT = '4100';
process.env.NODE_ENV = 'development';
process.env.CORS_ORIGINS = 'http://localhost:5174,http://localhost:4173';

const { connectDb } = await import('../src/config/db.js');
const { createApp } = await import('../src/app.js');

await connectDb();
createApp().listen(4100, () => console.log('E2E API on 4100'));
