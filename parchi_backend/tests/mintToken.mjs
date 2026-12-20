process.env.JWT_ACCESS_SECRET = 'e2e-access';
process.env.JWT_REFRESH_SECRET = 'e2e-refresh';
const { signAccessToken } = await import('../src/utils/jwt.js');
const [sub, shopId] = process.argv.slice(2);
console.log(signAccessToken({ sub, shopId, role: 'user', tv: 0 }));
