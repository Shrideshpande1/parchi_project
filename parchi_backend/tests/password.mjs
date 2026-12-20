/**
 * Email + password sign-in, against a disposable database on :4321.
 *   npm run test:password
 */
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/chitti_pwtest';
process.env.JWT_ACCESS_SECRET = 'a';
process.env.JWT_REFRESH_SECRET = 'b';
process.env.SUPER_ADMIN_EMAILS = 'boss@shop.com';
const { connectDb, disconnectDb } = await import('../src/config/db.js');
const { createApp } = await import('../src/app.js');
const mongoose = (await import('mongoose')).default;
await connectDb();
await mongoose.connection.dropDatabase();
const srv = createApp().listen(4321);
const B = 'http://localhost:4321/api';
const call = async (p, body, hdr = {}) => {
  const r = await fetch(B + p, { method: 'POST', headers: { 'content-type': 'application/json', ...hdr }, body: JSON.stringify(body) });
  return [r.status, await r.json()];
};
let pass = 0, fail = 0;
const ck = (l, ok, x) => { ok ? (pass++, console.log('  ok   ' + l)) : (fail++, console.log('  FAIL ' + l, JSON.stringify(x).slice(0, 200))); };

let [s, d] = await call('/auth/register', { email: 'Ravi@Shop.com', password: 'hunter2345', name: 'Ravi' });
ck('register returns 201', s === 201, [s, d]);
ck('register hands back a token', typeof d.accessToken === 'string', d);
ck('new user goes to setup', d.next === 'setup', d.next);
ck('email lower-cased', d.user?.email === 'ravi@shop.com', d.user);
ck('hasPassword reported', d.user?.hasPassword === true, d.user);
ck('hash never leaves the server', !JSON.stringify(d).includes('$2a$') && !JSON.stringify(d).includes('passwordHash'), Object.keys(d.user || {}));

[s, d] = await call('/auth/register', { email: 'ravi@shop.com', password: 'other12345', name: 'Imposter' });
ck('duplicate register is 409', s === 409, [s, d]);

[s, d] = await call('/auth/login', { email: 'ravi@shop.com', password: 'hunter2345' });
ck('login works', s === 200 && typeof d.accessToken === 'string', [s, d]);

[s, d] = await call('/auth/login', { email: 'ravi@shop.com', password: 'wrongpass' });
ck('wrong password is 401', s === 401, [s, d]);
const msgWrong = d.error?.message;
[s, d] = await call('/auth/login', { email: 'nobody@shop.com', password: 'wrongpass' });
ck('unknown email gives the same message', s === 401 && d.error?.message === msgWrong, [s, d.error]);

[s, d] = await call('/auth/register', { email: 'x@y.com', password: 'short' });
ck('short password rejected', s === 400, [s, d]);
[s, d] = await call('/auth/register', { email: 'not-an-email', password: 'longenough1', name: 'A' });
ck('bad email rejected', s === 400, [s, d]);

[s, d] = await call('/auth/register', { email: 'boss@shop.com', password: 'bosspass123', name: 'Boss' });
ck('SUPER_ADMIN_EMAILS makes a superadmin', d.user?.role === 'superadmin', d.user);
ck('superadmin with no shop goes to admin', d.next === 'admin', d.next);

const tok = d.accessToken;
[s, d] = await call('/auth/password', { newPassword: 'newbosspass1' }, { authorization: 'Bearer ' + tok });
ck('change needs the current password', s === 400, [s, d]);
[s, d] = await call('/auth/password', { currentPassword: 'bosspass123', newPassword: 'newbosspass1' }, { authorization: 'Bearer ' + tok });
ck('password changed', s === 200, [s, d]);
[s, d] = await call('/auth/login', { email: 'boss@shop.com', password: 'newbosspass1' });
ck('new password works', s === 200, [s, d]);
[s, d] = await call('/auth/login', { email: 'boss@shop.com', password: 'bosspass123' });
ck('old password dead', s === 401, [s, d]);

// invited staff claiming their account
const { User } = await import('../src/models/index.js');
await User.create({ email: 'staff@shop.com', name: 'Staff', status: 'invited' });
[s, d] = await call('/auth/register', { email: 'staff@shop.com', password: 'staffpass12', name: 'Staff' });
ck('invited staff can claim with a password', s === 201 && d.user?.status === 'active', [s, d.user]);

// a Google-only account cannot be taken over
await User.create({ email: 'g@shop.com', name: 'G', googleId: 'g-1' });
[s, d] = await call('/auth/register', { email: 'g@shop.com', password: 'takeover123', name: 'G' });
ck('Google-only account cannot be claimed', s === 409, [s, d]);

console.log(`\n${pass} passed, ${fail} failed`);
srv.close();
await mongoose.connection.dropDatabase();
await disconnectDb();
process.exit(fail ? 1 : 0);
