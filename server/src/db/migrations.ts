import type { Database, DbDialect, DbExecutor } from './database.js';

export interface Migration {
  version: string;
  description: string;
  up: (tx: DbExecutor, dialect: DbDialect) => Promise<void>;
}

export const MIGRATIONS: Migration[] = [
  {
    version: '001_initial_schema',
    description: 'Create users, sessions, documents, document_blobs, shares, and audit_logs tables',
    up: async (tx, dialect) => {
      const blobType = dialect === 'postgres' ? 'BYTEA' : 'BLOB';
      const seqType = dialect === 'postgres' ? 'BIGINT PRIMARY KEY' : 'INTEGER PRIMARY KEY';

      await tx.execRaw(`
        CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY,
          email TEXT NOT NULL UNIQUE,
          name TEXT NOT NULL,
          password_hash TEXT NOT NULL,
          role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
          created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS sessions (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          token_hash TEXT NOT NULL UNIQUE,
          expires_at TEXT NOT NULL,
          created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
        CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);

        CREATE TABLE IF NOT EXISTS documents (
          id TEXT PRIMARY KEY,
          owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          title TEXT NOT NULL,
          original_filename TEXT NOT NULL,
          mime_type TEXT NOT NULL,
          size_bytes INTEGER NOT NULL,
          storage_driver TEXT NOT NULL CHECK (storage_driver IN ('db', 'disk')),
          storage_key TEXT,
          sha256_checksum TEXT NOT NULL,
          created_at TEXT NOT NULL,
          deleted_at TEXT
        );
        CREATE INDEX IF NOT EXISTS idx_documents_owner_id ON documents(owner_id);
        CREATE INDEX IF NOT EXISTS idx_documents_deleted_at ON documents(deleted_at);

        CREATE TABLE IF NOT EXISTS document_blobs (
          document_id TEXT PRIMARY KEY REFERENCES documents(id) ON DELETE CASCADE,
          content ${blobType} NOT NULL
        );

        CREATE TABLE IF NOT EXISTS shares (
          id TEXT PRIMARY KEY,
          document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
          shared_with_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          granted_by_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          permission TEXT NOT NULL CHECK (permission IN ('view', 'download')),
          share_token TEXT NOT NULL UNIQUE,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          revoked_at TEXT,
          revoked_by_user_id TEXT REFERENCES users(id),
          UNIQUE (document_id, shared_with_user_id)
        );
        CREATE INDEX IF NOT EXISTS idx_shares_recipient ON shares(shared_with_user_id, revoked_at);
        CREATE INDEX IF NOT EXISTS idx_shares_document ON shares(document_id, revoked_at);
        CREATE INDEX IF NOT EXISTS idx_shares_token ON shares(share_token);

        CREATE TABLE IF NOT EXISTS audit_logs (
          seq ${seqType},
          id TEXT NOT NULL UNIQUE,
          actor_id TEXT,
          actor_email TEXT NOT NULL,
          action TEXT NOT NULL CHECK (action IN ('login', 'upload', 'share', 'revoke', 'view', 'download', 'delete')),
          document_id TEXT,
          document_title TEXT,
          target_user_id TEXT,
          target_email TEXT,
          metadata TEXT NOT NULL,
          created_at TEXT NOT NULL,
          prev_hash TEXT NOT NULL,
          entry_hash TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_audit_document ON audit_logs(document_id, seq);
        CREATE INDEX IF NOT EXISTS idx_audit_actor ON audit_logs(actor_id, seq);
        CREATE INDEX IF NOT EXISTS idx_audit_action ON audit_logs(action, seq);
      `);
    },
  },
  {
    version: '002_audit_append_only_triggers',
    description: 'Enforce append-only immutability on audit_logs via database triggers',
    up: async (tx, dialect) => {
      if (dialect === 'postgres') {
        await tx.execRaw(`
          CREATE OR REPLACE FUNCTION reject_audit_mutation()
          RETURNS trigger AS $$
          BEGIN
            RAISE EXCEPTION 'audit_logs is append-only: % operations are forbidden', TG_OP;
          END;
          $$ LANGUAGE plpgsql;

          DROP TRIGGER IF EXISTS prevent_audit_mutation ON audit_logs;
          CREATE TRIGGER prevent_audit_mutation
          BEFORE UPDATE OR DELETE ON audit_logs
          FOR EACH ROW EXECUTE FUNCTION reject_audit_mutation();
        `);
      } else {
        await tx.execRaw(`
          CREATE TRIGGER IF NOT EXISTS prevent_audit_update
          BEFORE UPDATE ON audit_logs
          BEGIN
            SELECT RAISE(ABORT, 'audit_logs is append-only: UPDATE operations are forbidden');
          END;

          CREATE TRIGGER IF NOT EXISTS prevent_audit_delete
          BEFORE DELETE ON audit_logs
          BEGIN
            SELECT RAISE(ABORT, 'audit_logs is append-only: DELETE operations are forbidden');
          END;
        `);
      }
    },
  },
  {
    version: '003_denied_events',
    description: 'Create append-only denied_events table to record server-refused access attempts',
    up: async (tx, dialect) => {
      await tx.execRaw(`
        CREATE TABLE IF NOT EXISTS denied_events (
          id TEXT PRIMARY KEY,
          actor_id TEXT,
          actor_email TEXT NOT NULL,
          attempted_action TEXT NOT NULL,
          document_id TEXT,
          document_title TEXT,
          reason TEXT NOT NULL,
          created_at TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_denied_document ON denied_events(document_id, created_at);
        CREATE INDEX IF NOT EXISTS idx_denied_actor ON denied_events(actor_id, created_at);
      `);

      if (dialect === 'postgres') {
        await tx.execRaw(`
          DROP TRIGGER IF EXISTS prevent_denied_mutation ON denied_events;
          CREATE TRIGGER prevent_denied_mutation
          BEFORE UPDATE OR DELETE ON denied_events
          FOR EACH ROW EXECUTE FUNCTION reject_audit_mutation();
        `);
      } else {
        await tx.execRaw(`
          CREATE TRIGGER IF NOT EXISTS prevent_denied_update
          BEFORE UPDATE ON denied_events
          BEGIN
            SELECT RAISE(ABORT, 'denied_events is append-only: UPDATE operations are forbidden');
          END;

          CREATE TRIGGER IF NOT EXISTS prevent_denied_delete
          BEFORE DELETE ON denied_events
          BEGIN
            SELECT RAISE(ABORT, 'denied_events is append-only: DELETE operations are forbidden');
          END;
        `);
      }
    },
  },
];

export async function runMigrations(db: Database): Promise<string[]> {
  await db.execRaw(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      description TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  const appliedRows = await db.query<{ version: string }>('SELECT version FROM schema_migrations');
  const applied = new Set(appliedRows.map((row) => row.version));
  const newlyApplied: string[] = [];

  for (const migration of MIGRATIONS) {
    if (applied.has(migration.version)) continue;

    await db.transaction(async (tx) => {
      await migration.up(tx, db.dialect);
      await tx.execute(
        'INSERT INTO schema_migrations (version, description, applied_at) VALUES ($1, $2, $3)',
        [migration.version, migration.description, new Date().toISOString()]
      );
    });

    newlyApplied.push(migration.version);
  }

  return newlyApplied;
}
