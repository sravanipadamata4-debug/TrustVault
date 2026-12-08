import fs from 'node:fs';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import multer from 'multer';
import type { AppConfig } from './config.js';
import type { Database } from './db/database.js';
import { attachAuthSession } from './middleware/auth.js';
import { createAuditRouter } from './routes/audit.js';
import { createAuthRouter } from './routes/auth.js';
import { createDocumentsRouter } from './routes/documents.js';
import { createSharesRouter } from './routes/shares.js';
import { createUsersRouter } from './routes/users.js';

export function createApp(db: Database, config: AppConfig) {
  const app = express();

  if (config.isProduction) {
    app.set('trust proxy', 1);
  }

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          fontSrc: ["'self'", 'data:'],
          imgSrc: ["'self'", 'data:', 'blob:'],
          frameSrc: ["'self'", 'blob:'],
          objectSrc: ["'self'", 'blob:'],
          connectSrc: ["'self'"],
        },
      },
      crossOriginEmbedderPolicy: false,
      referrerPolicy: { policy: 'no-referrer' },
    })
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use(attachAuthSession(db, config));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', dialect: db.dialect });
  });

  app.use('/api/auth', createAuthRouter(db, config));
  app.use('/api/documents', createDocumentsRouter(db, config));
  app.use('/api/shares', createSharesRouter(db, config));
  app.use('/api/audit', createAuditRouter(db));
  app.use('/api/users', createUsersRouter(db));

  // Reject unknown /api routes with JSON 404 rather than falling through to SPA HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  // Serve built React frontend in production/single-server mode
  const clientDistPath = path.resolve(process.cwd(), 'client', 'dist');
  if (fs.existsSync(clientDistPath)) {
    app.use(express.static(clientDistPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(clientDistPath, 'index.html'));
    });
  }

  // Centralized error handler (never leaks stack traces to clients)
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(413).json({
          error: `File exceeds maximum allowed size of ${Math.round(config.maxUploadBytes / (1024 * 1024))} MB`,
        });
        return;
      }
      res.status(400).json({ error: err.message });
      return;
    }

    if (config.nodeEnv !== 'test') {
      console.error('Unhandled server error:', err);
    }
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}
