import { randomBytes } from 'node:crypto';
import { db, upsertSetting } from '@/lib/db';
import { hashPassword } from '@/lib/auth';

async function rotateSecrets() {
  console.log('🔄 Starting secret rotation...\n');

  // 1. Rotate JWT Secret
  const newJwtSecret = randomBytes(32).toString('hex');
  await upsertSetting('auth_jwt_secret', newJwtSecret);
  console.log('✅ JWT secret rotated in database.');
  console.log('   (If you use JWT_SECRET_OVERRIDE in .env, update it to match or delete the override.)\n');

  // 2. Rotate Owner Password
  const owner = await db.userAccount.findFirst({ where: { role: 'owner' } });
  if (owner) {
    const tempPassword = randomBytes(16).toString('hex');
    const newHash = hashPassword(tempPassword);
    await db.userAccount.update({
      where: { id: owner.id },
      data: { passwordHash: newHash },
    });
    console.log('✅ Owner password rotated.');
    console.log(`   👤 Email: ${owner.email}`);
    console.log(`   🔑 New Temp Password: ${tempPassword}`);
    console.log('   ⚠️  Please log in with this password and change it immediately in the UI.\n');
  } else {
    console.log('⚠️  No owner account found. Create one via the UI first.\n');
  }

  console.log('🎉 Rotation complete.');
}

rotateSecrets().catch((err) => {
  console.error('❌ Rotation failed:', err);
  process.exit(1);
});
