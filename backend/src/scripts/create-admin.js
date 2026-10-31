/**
 * Secure administrator bootstrap. Admin accounts can never be self-assigned through the API.
 *
 *   ADMIN_EMAIL=you@example.com ADMIN_NAME="Your Name" ADMIN_PASSWORD='...' npm run create-admin
 *
 * If the email already belongs to a user, the admin role is added to that account instead.
 * Accounts created here are super administrators (every privilege, including managing other admins).
 * The password must be strong; nothing is printed back to the console.
 */
import { connectDB, disconnectDB } from '../config/db.js';
import { ADMIN_PERMISSIONS } from '../constants/index.js';
import { AuditLog, User, UserProfile } from '../models/index.js';
import { hashPassword } from '../services/auth.service.js';
import { password as passwordSchema } from '../validators/auth.validators.js';

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const name = process.env.ADMIN_NAME?.trim() || 'Platform Administrator';
const password = process.env.ADMIN_PASSWORD;

if (!email) {
  console.error('ADMIN_EMAIL is required.');
  process.exit(1);
}

await connectDB();
try {
  const existing = await User.findOne({ email });
  if (existing) {
    await User.updateOne({ _id: existing._id }, { $addToSet: { roles: 'admin' }, $set: { adminPermissions: [...ADMIN_PERMISSIONS] } });
    await AuditLog.create({ action: 'admin.bootstrap_role_added', targetType: 'user', targetId: existing._id, metadata: { via: 'cli' } });
    console.log(`Admin role granted to existing account ${email}.`);
  } else {
    const parsed = passwordSchema.min(12, 'Admin passwords must be at least 12 characters').safeParse(password || '');
    if (!parsed.success) {
      console.error(`ADMIN_PASSWORD is invalid: ${parsed.error.issues.map((i) => i.message).join('; ')}`);
      process.exitCode = 1;
    } else {
      const user = await User.create({ name, email, passwordHash: await hashPassword(password), roles: ['member', 'admin'], adminPermissions: [...ADMIN_PERMISSIONS], emailVerified: true, emailVerifiedAt: new Date(), termsAcceptedAt: new Date() });
      await UserProfile.create({ user: user._id, onboardingCompleted: true });
      await AuditLog.create({ action: 'admin.bootstrap_created', targetType: 'user', targetId: user._id, metadata: { via: 'cli' } });
      console.log(`Administrator account created for ${email}.`);
    }
  }
} finally {
  await disconnectDB();
}
