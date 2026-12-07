import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config();

export interface AppConfig {
  port: number;
  nodeEnv: string;
  isProduction: boolean;
  databaseUrl: string | undefined;
  sqlitePath: string;
  storageDriver: 'db' | 'disk';
  storageDir: string;
  maxUploadBytes: number;
  sessionTtlMs: number;
  cookieName: string;
}

export function loadConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  const nodeEnv = overrides.nodeEnv ?? process.env.NODE_ENV ?? 'development';
  const maxUploadMb = Number(process.env.MAX_UPLOAD_MB ?? '10');
  const storageDriverEnv = process.env.STORAGE_DRIVER === 'disk' ? 'disk' : 'db';

  return {
    port: overrides.port ?? Number(process.env.PORT ?? '3000'),
    nodeEnv,
    isProduction: nodeEnv === 'production',
    databaseUrl: overrides.databaseUrl !== undefined ? overrides.databaseUrl : process.env.DATABASE_URL,
    sqlitePath: overrides.sqlitePath ?? process.env.SQLITE_PATH ?? path.resolve(process.cwd(), 'trustvault.db'),
    storageDriver: overrides.storageDriver ?? storageDriverEnv,
    storageDir: overrides.storageDir ?? path.resolve(process.cwd(), process.env.STORAGE_DIR ?? 'storage'),
    maxUploadBytes: overrides.maxUploadBytes ?? (Number.isFinite(maxUploadMb) && maxUploadMb > 0 ? maxUploadMb : 10) * 1024 * 1024,
    sessionTtlMs: overrides.sessionTtlMs ?? 24 * 60 * 60 * 1000, // 24 hours
    cookieName: overrides.cookieName ?? 'trustvault_sid',
  };
}
