# Database-backed sessions in a cookie instead of JWT

Employees authenticate with email and password (argon2 hash). Login creates a row in the `sessions` table; the client receives a random 32-byte token in an `httpOnly`, `sameSite=Strict` cookie, and only the SHA-256 hash of the token is stored. A Session lasts a fixed 7 days (`expiresAt` is set once at Login, never renewed) and is revoked by deleting its row: on Logout, on password change, and on Employee removal (cascade). There are no JWTs and no refresh tokens.

We chose this over JWT because revocation must be immediate and simple, and a database lookup per request is cheap with SQLite. Storing only the hash means a leaked database does not yield usable tokens.

## Consequences

- Every authenticated request hits the database (`requireAuth` hashes the cookie token, looks up the session, checks `expiresAt`).
- No CSRF tokens: `sameSite=Strict` is the CSRF defence, which is sufficient while there is no browser UI on another origin. Revisit if one appears.
- Registration is open to anyone, so anyone who can reach the API can become an Employee. This is a deliberate choice for this study project, not an oversight. There are no roles; all Employees have equal rights.
- Rate limiting, account lockout, email confirmation and password reset are out of scope.
