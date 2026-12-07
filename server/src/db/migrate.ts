import { loadConfig } from '../config.js';
import { createDatabase } from './database.js';
import { runMigrations } from './migrations.js';

async function main() {
  const config = loadConfig();
  const db = createDatabase({
    databaseUrl: config.databaseUrl,
    sqlitePath: config.sqlitePath,
  });

  try {
    const applied = await runMigrations(db);
    if (applied.length === 0) {
      console.log(`Database (${db.dialect}) is already up to date.`);
    } else {
      console.log(`Applied migrations (${db.dialect}): ${applied.join(', ')}`);
    }
  } finally {
    await db.close();
  }
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
