# inventory-api

Inventory API for a small shop. Stack: TypeScript, Express, Drizzle ORM, SQLite (file).

Currently: project skeleton, `GET /health`, Employee registration, login and logout with database-backed Sessions. Every endpoint requires an authenticated Employee by default; only `GET /health`, registration and login are public.

## Requirements

- Node.js 24 LTS (see `.nvmrc`)
- npm

## Getting started

```sh
npm install
cp .env.example .env   # optional; defaults are the same
npm run dev
```

Check that it works:

```sh
curl -i http://localhost:3000/health
```

`200 {"status":"ok"}` means the server and database are up. `503 {"status":"error"}` means the database is unreachable.

## Endpoints

Authentication is default-deny: `requireAuth` is mounted after the public routers, so any route added after them needs a valid `session` cookie and otherwise responds `401`.

| Endpoint              | Auth           | Description                                                                                                                                                                  |
| --------------------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /health`         | public         | Liveness check                                                                                                                                                               |
| `POST /auth/register` | public         | Body `{ email, password }` (password 8-128 chars; email trimmed and lowercased). `201 {id, email}`, `400` invalid input, `409` email taken. Does not log in or set a cookie. |
| `POST /auth/login`    | public         | Body `{ email, password }`. `200 {id, email}` and sets an `HttpOnly` `session` cookie valid for 7 days; `400` invalid input; `401` wrong credentials.                        |
| `POST /auth/logout`   | session cookie | Ends only the current Session. `204` and clears the cookie; `401` without a valid Session.                                                                                   |

Known limitations: registration is open to anyone, and there is no rate limiting or lockout, email confirmation, password reset or roles (see `docs/adr/0001-database-sessions-over-jwt.md`).

## Configuration

| Variable       | Default             | Description             |
| -------------- | ------------------- | ----------------------- |
| `PORT`         | `3000`              | HTTP port               |
| `DATABASE_URL` | `data/inventory.db` | Path to the SQLite file |

The `data/` directory is created on start and is git-ignored. Tests use an in-memory database.

## Scripts

| Script                | Purpose                             |
| --------------------- | ----------------------------------- |
| `npm run dev`         | Start with watch mode (`tsx`)       |
| `npm run build`       | Compile to `dist/`                  |
| `npm start`           | Run the compiled server             |
| `npm test`            | Run tests (Vitest + supertest)      |
| `npm run typecheck`   | Type-check without emitting         |
| `npm run lint`        | ESLint                              |
| `npm run format`      | Prettier                            |
| `npm run db:generate` | Generate migrations (`drizzle-kit`) |
| `npm run db:migrate`  | Apply migrations                    |

## Structure

```
src/
  app.ts          createApp(deps): builds the Express app
  server.ts       entry point: config, DB, listen
  config.ts       environment configuration
  db/
    client.ts     SQLite + Drizzle connection
    migrations/   generated migrations, applied on startup
  middleware/     requireAuth (default-deny authentication)
  session.ts      session cookie name, TTL, token hashing
  routes/         Express routers
```
