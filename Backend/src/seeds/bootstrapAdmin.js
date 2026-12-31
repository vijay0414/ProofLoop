import bcrypt from 'bcrypt';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { AuditLog, User } from '../models/index.js';

/**
 * Secure one-time initial administrator bootstrap.
 * Automatically disables itself once any administrator exists in MongoDB.
 */
async function bootstrapAdmin() {
  const connected = await connectDatabase();
  if (!connected) {
    console.error('[bootstrap-admin] Cannot connect to MongoDB. Check MONGODB_URI in Backend/.env.');
    process.exit(1);
  }

  try {
    const existingAdminCount = await User.countDocuments({ role: 'admin' });
    if (existingAdminCount > 0) {
      console.info(
        `[bootstrap-admin] Initial setup disabled: ${existingAdminCount} administrator(s) already exist.`
      );
      return;
    }

    const name = process.env.INITIAL_ADMIN_NAME?.trim();
    const email = process.env.INITIAL_ADMIN_EMAIL?.trim().toLowerCase();
    const phone = process.env.INITIAL_ADMIN_PHONE?.trim();
    const password = process.env.INITIAL_ADMIN_PASSWORD;

    if (!name || !email || !phone || !password || password.length < 8) {
      console.error(
        '[bootstrap-admin] Set INITIAL_ADMIN_NAME, INITIAL_ADMIN_EMAIL, INITIAL_ADMIN_PHONE, and INITIAL_ADMIN_PASSWORD (min 8 chars) in Backend/.env.'
      );
      process.exitCode = 1;
      return;
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const admin = await User.create({
      name,
      email,
      phone,
      role: 'admin',
      status: 'active',
      invitationStatus: 'accepted',
      passwordHash,
    });

    await AuditLog.create({
      actorId: null,
      action: 'initial_admin_bootstrapped',
      targetUserId: admin._id,
      metadata: { email: admin.email },
    });

    console.info(`[bootstrap-admin] Initial administrator created: ${admin.email}`);
  } finally {
    await disconnectDatabase();
  }
}

bootstrapAdmin().catch((error) => {
  console.error('[bootstrap-admin] Fatal error:', error);
  process.exit(1);
});
