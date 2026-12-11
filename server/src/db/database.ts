import { createRequire } from 'node:module';
import type { DatabaseSync } from 'node:sqlite';
import { Pool, type PoolClient } from 'pg';

const require = createRequire(import.meta.url);

export type DbDialect = 'postgres' | 'sqlite';

export interface DbExecutor {
  readonly dialect: DbDialect;
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  queryOne<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | null>;
  execute(sql: string, params?: unknown[]): Promise<{ rowCount: number }>;
  execRaw(sql: string): Promise<void>;
}

export interface Database extends DbExecutor {
  transaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

/**
 * Converts PostgreSQL-style positional placeholders ($1, $2, ...) into SQLite `?`
 * placeholders while preserving string literals and repeating bound parameters if
 * the same placeholder index appears multiple times.
 */
export function translateToSqlite(sql: string, params: unknown[] = []): { sql: string; params: unknown[] } {
  const expandedParams: unknown[] = [];
  let out = '';
  let i = 0;
  let inSingleQuote = false;

  while (i < sql.length) {
    const ch = sql[i];

    if (ch === "'") {
      out += ch;
      if (inSingleQuote && sql[i + 1] === "'") {
        out += "'";
        i += 2;
        continue;
      }
      inSingleQuote = !inSingleQuote;
      i += 1;
      continue;
    }

    if (!inSingleQuote && ch === '$') {
      let j = i + 1;
      while (j < sql.length && sql[j] >= '0' && sql[j] <= '9') {
        j += 1;
      }
      if (j > i + 1) {
        const index = Number(sql.slice(i + 1, j)) - 1;
        if (index < 0 || index >= params.length) {
          throw new Error(`Missing parameter $${index + 1} for SQL query`);
        }
        expandedParams.push(normalizeSqliteParam(params[index]));
        out += '?';
        i = j;
        continue;
      }
    }

    out += ch;
    i += 1;
  }

  return { sql: out, params: expandedParams };
}

function normalizeSqliteParam(value: unknown): string | number | bigint | Uint8Array | null {
  if (value === undefined || value === null) return null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (value instanceof Uint8Array) return value;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'bigint') {
    return value;
  }
  return JSON.stringify(value);
}

class SqliteExecutor implements DbExecutor {
  readonly dialect: DbDialect = 'sqlite';

  constructor(protected readonly db: DatabaseSync) {}

  async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
    const translated = translateToSqlite(sql, params);
    const stmt = this.db.prepare(translated.sql);
    const rows = stmt.all(...(translated.params as never[])) as T[];
    return rows;
  }

  async queryOne<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | null> {
    const rows = await this.query<T>(sql, params);
    return rows.length > 0 ? rows[0] : null;
  }

  async execute(sql: string, params: unknown[] = []): Promise<{ rowCount: number }> {
    const translated = translateToSqlite(sql, params);
    const stmt = this.db.prepare(translated.sql);
    const result = stmt.run(...(translated.params as never[]));
    return { rowCount: Number(result.changes ?? 0) };
  }

  async execRaw(sql: string): Promise<void> {
    this.db.exec(sql);
  }
}

class SqliteDatabase extends SqliteExecutor implements Database {
  private txLock: Promise<void> = Promise.resolve();

  constructor(sqlitePath: string) {
    const { DatabaseSync: SqliteSync } = require('node:sqlite') as typeof import('node:sqlite');
    const db = new SqliteSync(sqlitePath);
    db.exec('PRAGMA foreign_keys = ON;');
    if (sqlitePath !== ':memory:') {
      db.exec('PRAGMA journal_mode = WAL;');
    }
    super(db);
  }

  async transaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T> {
    let release!: () => void;
    const prev = this.txLock;
    this.txLock = new Promise<void>((resolve) => {
      release = resolve;
    });
    await prev;

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      const result = await fn(this);
      this.db.exec('COMMIT;');
      return result;
    } catch (err) {
      try {
        this.db.exec('ROLLBACK;');
      } catch {
        // Ignore rollback errors if transaction already aborted
      }
      throw err;
    } finally {
      release();
    }
  }

  async close(): Promise<void> {
    this.db.close();
  }
}

class PostgresExecutor implements DbExecutor {
  readonly dialect: DbDialect = 'postgres';

  constructor(protected readonly client: Pool | PoolClient) {}

  async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
    const res = await this.client.query(sql, params);
    return res.rows as T[];
  }

  async queryOne<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | null> {
    const rows = await this.query<T>(sql, params);
    return rows.length > 0 ? rows[0] : null;
  }

  async execute(sql: string, params: unknown[] = []): Promise<{ rowCount: number }> {
    const res = await this.client.query(sql, params);
    return { rowCount: res.rowCount ?? 0 };
  }

  async execRaw(sql: string): Promise<void> {
    await this.client.query(sql);
  }
}

class PostgresDatabase extends PostgresExecutor implements Database {
  constructor(private readonly pool: Pool) {
    super(pool);
  }

  async transaction<T>(fn: (tx: DbExecutor) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const tx = new PostgresExecutor(client);
      const result = await fn(tx);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

export function createDatabase(options: { databaseUrl?: string; sqlitePath: string }): Database {
  if (options.databaseUrl) {
    const pool = new Pool({
      connectionString: options.databaseUrl,
      ssl: options.databaseUrl.includes('localhost') || options.databaseUrl.includes('127.0.0.1')
        ? false
        : { rejectUnauthorized: false },
    });
    return new PostgresDatabase(pool);
  }
  return new SqliteDatabase(options.sqlitePath);
}
