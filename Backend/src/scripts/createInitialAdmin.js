import bcrypt from 'bcrypt';
import '../config/env.js';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { AuditLog, User } from '../models/index.js';

const BCRYPT_ROUNDS = 12;

async function createInitialAdmin() {
  const name = process.env.INITIAL_ADMIN_NAME?.trim();
  const email = process.env.INITIAL_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.INITIAL_ADMIN_PASSWORD;
  const phone = process.env.INITIAL_ADMIN_PHONE?.trim() || '0000000000';

  if (!name || !email || !password) {
    console.error(
      '[create:admin] Missing required environment variables: INITIAL_ADMIN_NAME, INITIAL_ADMIN_EMAIL, INITIAL_ADMIN_PASSWORD.'
    );
    process.exit(1);
  }

  if (password.length < 8) {
    console.error('[create:admin] INITIAL_ADMIN_PASSWORD must be at least 8 characters long.');
    process.exit(1);
  }

  const connected = await connectDatabase();
  if (!connected) {
    console.error('[create:admin] Failed to connect to MongoDB. Check MONGODB_URI in Backend/.env.');
    process.exit(1);
  }

  try {
    const existingAdmin = await User.exists({ role: 'admin' });
    if (existingAdmin) {
      console.info(
        '[create:admin] An administrator account already exists. Stopping without creating another account.'
      );
      return;
    }

    const existingEmail = await User.exists({ email });
    if (existingEmail) {
      console.error(
        `[create:admin] An account with email "${email}" already exists. Stopping without overwriting it.`
      );
      process.exitCode = 1;
      return;
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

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

    console.info('[create:admin] Initial administrator created successfully.');
    console.info(`[create:admin] Name: ${admin.name}`);
    console.info(`[create:admin] Email: ${admin.email}`);
    console.info(`[create:admin] Role: ${admin.role}`);
    console.info(`[create:admin] Status: ${admin.status}`);
    if (!process.env.INITIAL_ADMIN_PHONE) {
      console.info(
        '[create:admin] Note: INITIAL_ADMIN_PHONE was not set; update phone number later if needed.'
      );
    }
  } finally {
    await disconnectDatabase();
  }
}

createInitialAdmin().catch((error) => {
  console.error('[create:admin] Unexpected error:', error.message);
  process.exit(1);
});
