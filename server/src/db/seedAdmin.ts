import crypto from 'node:crypto';
import { loadConfig } from '../config.js';
import { createDatabase, type Database } from './database.js';
import { runMigrations } from './migrations.js';
import { hashPassword } from '../security/crypto.js';

export async function ensureAdminUser(
  db: Database,
  email: string,
  password: string,
  name = 'System Admin'
): Promise<{ created: boolean; id: string }> {
  const normalizedEmail = email.trim().toLowerCase();
  const existing = await db.queryOne<{ id: string; role: string }>(
    'SELECT id, role FROM users WHERE email = $1',
    [normalizedEmail]
  );

  if (existing) {
    if (existing.role !== 'admin') {
      await db.execute('UPDATE users SET role = $1 WHERE id = $2', ['admin', existing.id]);
    }
    return { created: false, id: existing.id };
  }

  const id = crypto.randomUUID();
  const passwordHash = await hashPassword(password);
  await db.execute(
    'INSERT INTO users (id, email, name, password_hash, role, created_at) VALUES ($1, $2, $3, $4, $5, $6)',
    [id, normalizedEmail, name, passwordHash, 'admin', new Date().toISOString()]
  );

  return { created: true, id };
}

async function main() {
  const email = process.env.SEED_ADMIN_EMAIL;
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!email || !password) {
    console.error('Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD environment variables to seed an admin.');
    process.exit(1);
  }

  const config = loadConfig();
  const db = createDatabase({
    databaseUrl: config.databaseUrl,
    sqlitePath: config.sqlitePath,
  });

  try {
    await runMigrations(db);
    const result = await ensureAdminUser(db, email, password);
    console.log(result.created ? `Created admin user ${email}` : `Ensured admin user ${email}`);
  } finally {
    await db.close();
  }
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('seedAdmin.ts')) {
  main().catch((err) => {
    console.error('Admin seeding failed:', err);
    process.exit(1);
  });
}
