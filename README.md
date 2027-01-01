# inventory-api

Inventory API for a small shop. Stack: TypeScript, Express, Drizzle ORM, SQLite (file).

This is the project skeleton: structure, database wiring, tests and `GET /health`. There are no business tables or endpoints yet.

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
    migrations/   generated migrations (empty for now)
  routes/         Express routers
```
