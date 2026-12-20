import { connectDb, disconnectDb } from '../config/db.js';
import { env } from '../config/env.js';
import { User, AppConfig } from '../models/index.js';

/**
 * npm run seed:admin
 * Creates or upgrades every address in SUPER_ADMIN_EMAILS to role "superadmin".
 * There is no admin sign-up screen, so this env var is the only path in.
 *
 * Set SUPER_ADMIN_PASSWORD as well to give each of them a password, so they
 * can sign in before Google is configured. Prefer the env var over the
 * --password flag: a flag ends up in your shell history.
 */
async function run() {
  if (!env.superAdminEmails.length) {
    console.error('Set SUPER_ADMIN_EMAILS in .env first, e.g. you@gmail.com');
    process.exit(1);
  }

  const flag = process.argv.indexOf('--password');
  const password = process.env.SUPER_ADMIN_PASSWORD || (flag > -1 ? process.argv[flag + 1] : '');
  if (password && password.length < 8) {
    console.error('SUPER_ADMIN_PASSWORD must be at least 8 characters');
    process.exit(1);
  }

  await connectDb();
  await AppConfig.load();

  for (const email of env.superAdminEmails) {
    const existing = await User.findOne({ email }).select('+passwordHash');
    if (existing) {
      existing.role = 'superadmin';
      if (existing.status === 'invited' && password) existing.status = 'active';
      if (password) await existing.setPassword(password);
      await existing.save();
      console.log(`upgraded  ${email}${password ? ' (password set)' : ''}`);
    } else {
      const user = new User({
        email,
        name: email.split('@')[0],
        role: 'superadmin',
        // becomes active on their first sign-in, unless a password is set here
        status: password ? 'active' : 'invited',
      });
      if (password) await user.setPassword(password);
      await user.save();
      console.log(`created   ${email}${password ? ' (password set)' : ''}`);
    }
  }

  await disconnectDb();
  console.log('done');
}

run().catch(async (err) => {
  console.error(err);
  await disconnectDb().catch(() => {});
  process.exit(1);
});
