# TrustVault

Confidential document-sharing application with **server-enforced authorization**, **immediate revocation**, **view vs. download permission enforcement**, and a **tamper-evident, append-only audit trail**.

## Architecture Overview

- **Backend**: Node.js 22, TypeScript, Express, Zod, Multer 2.x, Helmet
- **Frontend**: React 19, TypeScript, Vite (built into `client/dist` and served by Express on the same origin)
- **Database**:
  - **PostgreSQL** (`pg`) in production when `DATABASE_URL` is configured
  - **SQLite** (`node:sqlite`, built into Node 22) in local development and automated tests when `DATABASE_URL` is omitted
- **File Storage**: Stored in `document_blobs` (`BYTEA`/`BLOB`) in the database by default (`STORAGE_DRIVER=db`) so files survive ephemeral container restarts and are never reachable via any static URL. Optional off-webroot disk storage (`STORAGE_DRIVER=disk`) uses UUID keys with path-traversal guards.

### Key Security Guarantees

| Guarantee | Implementation |
|---|---|
| **G1 — No unauthorised access** | Random UUIDv4 document IDs, server-side sessions (`SHA-256` token hashes in `sessions`, `HttpOnly` + `SameSite=Lax` cookies), central `resolveDocumentAccess` / `resolveShareTokenAccess` checks in [server/src/security/authz.ts](server/src/security/authz.ts). Share tokens are bound to the granted recipient's authenticated user ID. |
| **G2 — Immediate revocation** | Revoking sets `revoked_at`, rotates `share_token` to a dead value, and purges the document from `shared-with-me`. Every access check queries the DB in real time and sends `Cache-Control: no-store, private`. |
| **G3 — Permission levels enforced** | `view` permission allows `/view` only (`403` on `/download` and `/shares`). Dangerous active content (`.html`, `.svg`, JS) is coerced to `text/plain` + `nosniff` + restrictive CSP on `/view`. |
| **G4 — Owners (or admin) only** | Sharing, revoking, deleting, and reading per-document audit logs require `doc.owner_id === user.id` or `user.role === 'admin'`. Public registration hardcodes `role = 'user'`. |
| **G5 — Tamper-evident audit trail** | Every `login`, `upload`, `share`, `revoke`, `view`, `download`, and `delete` writes one serialized row with `prev_hash` and `entry_hash = SHA-256(...)`. Database triggers (`002_audit_append_only_triggers`) reject `UPDATE`/`DELETE` at the DB level; `/api/audit` rejects non-GET requests with `405`; `GET /api/audit/verify` verifies the full hash chain. |

---

## Project Structure

```text
server/src/
  app.ts                  # Express app, Helmet CSP, routes, static SPA serving
  config.ts               # Environment configuration loader
  index.ts                # Server entrypoint (runs migrations + optional admin seed)
  db/
    database.ts           # Unified Postgres & SQLite query/transaction adapter
    migrations.ts         # Versioned SQL migrations + append-only audit triggers
    migrate.ts            # CLI migration runner
    seedAdmin.ts          # CLI / startup admin account seeder
  middleware/auth.ts      # Server-side session lookup & requireAuth guard
  routes/
    auth.ts               # /api/auth/{register,login,logout,me}
    documents.ts          # /api/documents CRUD, /view, /download, /shares, /revoke, /audit
    shares.ts             # /api/shares/:token{,/view,/download}
    audit.ts              # /api/audit, /api/audit/verify, 405 guards
  security/
    authz.ts              # Central authorization policy (G1-G4)
    crypto.ts             # scrypt password hashing, token generation, SHA-256 chain hashing
  services/
    auditService.ts       # Transactional hash-chained audit writer & verifier
    storageService.ts     # DB blob / off-webroot disk storage helpers
client/                   # React + Vite frontend
tests/security.test.ts    # Automated G1-G5 security & functional test suite
```

---

## Local Setup & Run

### Prerequisites
- **Node.js >= 22.13** (uses built-in `node:sqlite` for zero-dependency local DB & tests)
- **npm >= 10**
- Optional: **PostgreSQL 14+** (for production or Postgres testing via `DATABASE_URL`)

### 1. Install dependencies
```bash
npm install
npm --prefix client install
```

### 2. Configure environment (optional for local SQLite)
Copy `.env.example` to `.env` if you want to customize settings or point to PostgreSQL:
```bash
cp .env.example .env
```

### 3. Build & start in production mode (single server on port 3000)
```bash
npm run build
npm run migrate
npm start
```
Then open `http://localhost:3000`.

### 4. Development mode (hot reload)
Run the API server and Vite dev server in two terminals:
```bash
npm run dev
npm run dev:client
```
Open `http://localhost:5173`.

### 5. Optional: Seed an Admin Account
Public registration always creates `user` accounts. To provision an `admin`:
```bash
SEED_ADMIN_EMAIL=admin@trustvault.local SEED_ADMIN_PASSWORD="StrongAdminPassword123!" npm run seed:admin
```

---

## Running Security & Functional Tests

```bash
npm test
```

See [THREATS.md](THREATS.md) for the full threat-to-test mapping across G1–G5.

---

## Deployment (Render / Railway / Docker)

### Option A: Render Blueprint (`render.yaml`)
1. Push this repository to a **private** GitHub repository (keep it private until the challenge deadline!).
2. In Render, choose **New -> Blueprint**, connect the repo, and deploy `render.yaml` (provisions both the Node web service and managed PostgreSQL database).
3. Migrations run automatically on startup in `server/src/index.ts`.

### Option B: Docker
```bash
docker build -t trustvault .
docker run -p 3000:3000 \
  -e NODE_ENV=production \
  -e DATABASE_URL="postgresql://user:pass@host:5432/trustvault" \
  -e STORAGE_DRIVER=db \
  trustvault
```
