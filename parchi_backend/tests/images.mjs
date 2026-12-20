/**
 * Photos stored in MongoDB, for deployments with no Cloudinary account.
 *   npm run test:images
 */
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/chitti_imgtest';
process.env.JWT_ACCESS_SECRET = 'a';
process.env.JWT_REFRESH_SECRET = 'b';
process.env.CLOUDINARY_CLOUD_NAME = '';
process.env.CLOUDINARY_API_KEY = '';
process.env.CLOUDINARY_API_SECRET = '';

const { connectDb, disconnectDb } = await import('../src/config/db.js');
const { createApp } = await import('../src/app.js');
const { User, Shop, Category } = await import('../src/models/index.js');
const { signAccessToken } = await import('../src/utils/jwt.js');
const mongoose = (await import('mongoose')).default;

await connectDb();
await mongoose.connection.dropDatabase();

const owner = await User.create({ email: 'img@test.com', name: 'Img' });
const shop = await Shop.create({ name: 'Img Shop', ownerId: owner._id, phone: '9800000000' });
owner.memberships.push({ shopId: shop._id, role: 'owner' });
await owner.save();
const staff = await User.create({ email: 'imgstaff@test.com', name: 'Staff' });
staff.memberships.push({ shopId: shop._id, role: 'staff' });
await staff.save();

const token = signAccessToken({ sub: String(owner._id), shopId: String(shop._id), role: 'user', tv: 0 });
const staffToken = signAccessToken({ sub: String(staff._id), shopId: String(shop._id), role: 'user', tv: 0 });

const srv = createApp().listen(4322);
const B = 'http://localhost:4322/api';

let pass = 0, fail = 0;
const ck = (l, ok, x) => { ok ? (pass++, console.log('  ok   ' + l)) : (fail++, console.log('  FAIL ' + l, JSON.stringify(x).slice(0, 220))); };

// a 1x1 PNG is all we need; the browser does the real compressing
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

const put = (bytes, mime, tok = token, qs = '') =>
  fetch(`${B}/uploads${qs}`, {
    method: 'POST',
    headers: { 'content-type': mime, authorization: 'Bearer ' + tok, 'x-shop-id': String(shop._id) },
    body: bytes,
  });

console.log('\n== the server reports which store it is using ==');
let r = await fetch(`${B}/config`);
let cfg = await r.json();
ck('config says db when Cloudinary is unset', cfg.uploads?.mode === 'db', cfg.uploads);
ck('config publishes the size cap', typeof cfg.uploads?.maxBytes === 'number', cfg.uploads);

r = await fetch(`${B}/uploads/sign`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token, 'x-shop-id': String(shop._id) },
  body: JSON.stringify({ kind: 'item' }),
});
ck('signing is refused in db mode, not a 500', r.status === 400, r.status);

console.log('\n== upload ==');
r = await put(PNG, 'image/png');
const up = await r.json();
ck('upload returns 201', r.status === 201, [r.status, up]);
ck('url points at this API', /^\/api\/images\/[a-f0-9]{32}$/.test(up.url || ''), up);
ck('size reported', up.size === PNG.length, up);

console.log('\n== serve ==');
r = await fetch(`http://localhost:4322${up.url}`);
const back = Buffer.from(await r.arrayBuffer());
ck('image comes back', r.status === 200, r.status);
ck('bytes are identical', back.equals(PNG), [back.length, PNG.length]);
ck('content type preserved', r.headers.get('content-type') === 'image/png', r.headers.get('content-type'));
ck('cached hard', /immutable/.test(r.headers.get('cache-control') || ''), r.headers.get('cache-control'));

const etag = r.headers.get('etag');
r = await fetch(`http://localhost:4322${up.url}`, { headers: { 'if-none-match': etag } });
ck('etag gives a 304', r.status === 304, r.status);

r = await fetch(`http://localhost:4322/api/images/${'0'.repeat(32)}`);
ck('unknown key is 404', r.status === 404, r.status);
r = await fetch('http://localhost:4322/api/images/not-a-key');
ck('malformed key is 404, not a crash', r.status === 404, r.status);

console.log('\n== what is refused ==');
r = await put(Buffer.from('<svg/>'), 'image/svg+xml');
ck('svg refused', r.status === 400, r.status);
r = await put(Buffer.alloc(0), 'image/png');
ck('empty body refused', r.status === 400, r.status);
r = await put(Buffer.alloc(3 * 1024 * 1024), 'image/png');
ck('oversized photo refused', r.status === 400 || r.status === 413, r.status);
r = await put(PNG, 'image/png', staffToken);
ck('staff cannot upload', r.status === 403, r.status);
r = await fetch(`${B}/uploads`, { method: 'POST', headers: { 'content-type': 'image/png' }, body: PNG });
ck('signed out cannot upload', r.status === 401, r.status);

console.log('\n== the URL is accepted where a photo goes ==');
r = await fetch(`${B}/categories`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token, 'x-shop-id': String(shop._id) },
  body: JSON.stringify({ name: 'Glass', imageUrl: up.url }),
});
const cat = await r.json();
ck('a category takes the stored path', r.status === 201 && cat.category?.imageUrl === up.url, [r.status, cat]);

r = await fetch(`${B}/categories`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token, 'x-shop-id': String(shop._id) },
  body: JSON.stringify({ name: 'Bad', imageUrl: '/api/images/../../etc/passwd' }),
});
ck('a path that is not an image key is refused', r.status === 400, r.status);
await Category.deleteMany({});

console.log(`\n${pass} passed, ${fail} failed`);
srv.close();
await mongoose.connection.dropDatabase();
await disconnectDb();
process.exit(fail ? 1 : 0);
