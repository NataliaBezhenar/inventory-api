import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createDb } from './db/client.js';

const config = loadConfig();

if (config.databaseUrl !== ':memory:') {
  mkdirSync(dirname(config.databaseUrl), { recursive: true });
}

const { db } = createDb(config.databaseUrl);
const app = createApp({ db });

app.listen(config.port, () => {
  console.log(`inventory-api listening on port ${config.port}`);
});
