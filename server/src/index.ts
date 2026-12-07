import { loadConfig } from './config.js';
import { createDatabase } from './db/database.js';
import { runMigrations } from './db/migrations.js';
import { ensureAdminUser } from './db/seedAdmin.js';
import { createApp } from './app.js';

async function bootstrap() {
  const config = loadConfig();
  const db = createDatabase({
    databaseUrl: config.databaseUrl,
    sqlitePath: config.sqlitePath,
  });

  await runMigrations(db);

  if (process.env.SEED_ADMIN_EMAIL && process.env.SEED_ADMIN_PASSWORD) {
    await ensureAdminUser(
      db,
      process.env.SEED_ADMIN_EMAIL,
      process.env.SEED_ADMIN_PASSWORD
    );
  }

  const app = createApp(db, config);
  const server = app.listen(config.port, () => {
    console.log(`TrustVault server listening on http://localhost:${config.port} (db: ${db.dialect})`);
  });

  const shutdown = async () => {
    server.close(async () => {
      await db.close();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('Failed to start TrustVault:', err);
  process.exit(1);
});
