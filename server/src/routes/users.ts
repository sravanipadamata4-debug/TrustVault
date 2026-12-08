import { Router } from 'express';
import type { Database } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';
import type { AuthUser } from '../security/authz.js';

export function createUsersRouter(db: Database): Router {
  const router = Router();
  router.use(requireAuth);

  // Search registered users by email or name for document sharing autocomplete.
  // Never exposes password hashes, roles, or other users' documents.
  router.get('/search', async (req, res, next) => {
    try {
      const user = req.user as AuthUser;
      const raw = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
      if (raw.length < 2) {
        res.json({ users: [] });
        return;
      }

      const pattern = `%${raw}%`;
      const rows = await db.query<{ id: string; email: string; name: string }>(
        `SELECT id, email, name
         FROM users
         WHERE id != $1
           AND (LOWER(email) LIKE $2 OR LOWER(name) LIKE $2)
         ORDER BY email ASC
         LIMIT 8`,
        [user.id, pattern]
      );

      res.json({ users: rows });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
