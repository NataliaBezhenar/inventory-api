import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';

// Relative to the project root so it also works from the compiled dist/
// (tsc does not copy .sql files).
const migrationsFolder = 'src/db/migrations';

export function createDb(url: string) {
  const sqlite = new Database(url);
  sqlite.pragma('foreign_keys = ON');
  const db = drizzle(sqlite);
  migrate(db, { migrationsFolder });
  return { db, close: () => sqlite.close() };
}

export type Db = ReturnType<typeof createDb>['db'];
