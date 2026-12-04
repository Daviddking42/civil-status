'use strict';

const { Pool } = require('pg');
const { createApp } = require('./app');

function createPoolFromEnv(env = process.env) {
  const required = ['DB_NAME', 'DB_USER', 'DB_PASSWORD'];
  const missing = required.filter((name) => !env[name]);
  if (missing.length > 0) {
    throw new Error(`Missing required database settings: ${missing.join(', ')}`);
  }

  const port = Number(env.DB_PORT || 5432);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('DB_PORT must be an integer between 1 and 65535');
  }

  return new Pool({
    host: env.DB_HOST || 'db-service',
    port,
    database: env.DB_NAME,
    user: env.DB_USER,
    password: env.DB_PASSWORD
  });
}

async function start() {
  const db = createPoolFromEnv();
  await db.query(`
    CREATE TABLE IF NOT EXISTS births (
      id UUID PRIMARY KEY,
      given_name VARCHAR(200) NOT NULL,
      family_name VARCHAR(200) NOT NULL,
      date_of_birth DATE NOT NULL,
      place_of_birth VARCHAR(200) NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  const app = createApp({ db });
  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Birth Registry API listening on port ${port}`);
  });

  const shutdown = () => {
    app.close(async (error) => {
      if (error) {
        console.error('Failed to stop HTTP server cleanly', error);
        process.exitCode = 1;
      }
      await db.end();
    });
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

start().catch((error) => {
  console.error('Failed to start Birth Registry API', error);
  process.exitCode = 1;
});
