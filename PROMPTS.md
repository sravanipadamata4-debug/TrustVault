# AI Development & Catch Log (`PROMPTS.md`)

This log records how AI tooling was used to build TrustVault, where the initial AI output or dependency choices had flaws or edge-case gaps, and the concrete fixes made after reviewing and testing the code.

---

### 1. Vulnerable `multer@1.x` dependency chosen in initial `package.json`
- **What happened**: When initializing `package.json`, `multer` was pinned to `^1.4.5-lts.2`. During `npm install`, npm flagged `multer@1.x` as deprecated due to known denial-of-service vulnerabilities fixed in `2.x`.
- **What I did**: Upgraded immediately to `multer@^2.0.1` (`npm install multer@^2.0.1`) and verified `413 Payload Too Large` handling via `MulterError` in [server/src/app.ts](server/src/app.ts) with an automated oversized-upload test (`413` assertion in [tests/security.test.ts](tests/security.test.ts)).

### 2. Audit log hash-chain determinism across PostgreSQL and SQLite
- **What happened**: Initially, storing timestamps as native DB `TIMESTAMPTZ` vs SQLite `TEXT` creates a subtle bug for cryptographic hash verification (`entry_hash = SHA-256(...)`): `pg` returns `TIMESTAMPTZ` as a JavaScript `Date` object with microsecond/timezone formatting that can differ from the string hashed at insert time, causing false integrity-check failures after reading back rows.
- **What I did**: Standardized all `created_at` columns as canonical ISO-8601 UTC strings (`new Date().toISOString()`) in [server/src/services/auditService.ts](server/src/services/auditService.ts), and added `LOCK TABLE audit_logs IN EXCLUSIVE MODE` on PostgreSQL (paired with serialized transactions on SQLite) so concurrent requests cannot race on `seq` or `prev_hash`.

### 3. Cascading document deletion would have erased audit trail history (G5 violation)
- **What happened**: Standard relational schemas often put `ON DELETE CASCADE` on `audit_logs.document_id REFERENCES documents(id)`. That would silently delete every audit entry for a document the moment an owner deletes it — breaking G5 ("No gaps, no edits").
- **What I did**: Removed the foreign key cascade from `audit_logs.document_id` and kept a `document_title` snapshot on each audit row. `DELETE /api/documents/:id` soft-deletes `documents.deleted_at`, immediately revokes active shares, purges the raw bytes from `document_blobs`/disk, and writes a `delete` audit entry while leaving all historical entries (`upload`, `share`, `view`, `download`, `revoke`, `delete`) intact and queryable by the owner/admin. Verified in test `G5: records complete hash-chained audit trail and blocks edits/deletes via API and DB triggers`.

### 4. Re-sharing after revocation could resurrect old bookmarked share tokens (G2 edge case)
- **What happened**: With `UNIQUE (document_id, shared_with_user_id)` on `shares`, simply clearing `revoked_at = NULL` when an owner re-shares a document with a colleague would accidentally reactivate the old `share_token` that had previously been revoked!
- **What I did**: Implemented token rotation in both directions in [server/src/routes/documents.ts](server/src/routes/documents.ts): revoking replaces `share_token` with `revoked_<random>`, and re-sharing generates a brand-new `share_token`. Old revoked links remain permanently dead (`404`/`403`) even if access is granted again later. Added an explicit assertion for this in the G2 test.

### 5. Stored XSS risk on `/api/documents/:id/view` for HTML and SVG files
- **What happened**: Serving uploaded files inline with their original `Content-Type` would allow an attacker who uploads an `.html` or `.svg` file containing `<script>` or `onload=` to execute JavaScript on the TrustVault origin when an authorized user clicks **View**.
- **What I did**: Added `resolveSafeViewMime` in [server/src/routes/documents.ts](server/src/routes/documents.ts) to coerce `text/html`, `image/svg+xml`, `application/xhtml+xml`, `application/javascript`, and XML types to `text/plain; charset=utf-8` on `/view`, combined with `X-Content-Type-Options: nosniff` and `Content-Security-Policy: default-src 'none'`. Added automated tests for both `.html` and `.svg` uploads.

### 6. TypeScript invalid `async` type predicate & audit route sub-path gap
- **What happened**:
  1. Writing `async function authorizeOrRespond(...): Promise<access is ...>` failed `tsc` (`TS1005`) because TypeScript type predicates cannot be wrapped in `Promise<...>`. Changed `authorizeOrRespond` to a synchronous helper.
  2. In [server/src/routes/audit.ts](server/src/routes/audit.ts), route-specific `router.all('/:any', ...)` would not catch nested sub-paths like `DELETE /api/audit/document/123` with a `405` JSON error. Replaced those handlers with a top-level `router.use` guard rejecting every non-`GET`/`HEAD` request under `/api/audit` with `405 Method Not Allowed`.

### 7. Windows PowerShell `npm` execution policy & sandbox port-binding behavior
- **What happened**: Running `npm` directly in Windows PowerShell triggered `PSSecurityException` on `npm.ps1`, and running `supertest` inside a network/port-restricted sandbox failed with `EACCES 127.0.0.1:<port>`.
- **What I did**: Used `npm.cmd` for Windows CLI invocations and ran the integration test suite with local socket binding enabled, confirming all 10 security and functional tests pass cleanly.

### 8. Distinguishing denied access attempts in Audit Logs without breaking the G5 hash chain or CSP
- **What happened**: While upgrading the frontend to a full Tailwind CSS SaaS platform with Inter typography and timeline-based Audit Logs distinguishing successful vs. denied events, two subtleties surfaced:
  1. Logging denied `403` attempts directly inside `audit_logs` would have altered the 1-to-1 G5 action counts (`upload`, `share`, `view`, `download`, `revoke`, `delete`, `login`) and risked failing on existing SQLite databases with strict `CHECK` constraints + `prevent_audit_delete` triggers.
  2. Loading `Inter` from Google Fonts CDN would violate our strict Helmet `Content-Security-Policy` (`default-src 'self'`).
- **What I did**:
  1. Added migration `003_denied_events` in [server/src/db/migrations.ts](server/src/db/migrations.ts) creating a separate append-only `denied_events` table (also protected by DB triggers), recorded real `403` refusals in [server/src/routes/documents.ts](server/src/routes/documents.ts) and [server/src/routes/shares.ts](server/src/routes/shares.ts), and surfaced them alongside `entries` in `GET /api/audit` and `GET /api/documents/:id/audit` (plus a dedicated test in [tests/security.test.ts](tests/security.test.ts)).
  2. Installed and bundled `@fontsource/inter` locally in `client/` with `fontSrc: ["'self'", 'data:']` in [server/src/app.ts](server/src/app.ts), keeping CSP locked down with zero external font CDNs.
