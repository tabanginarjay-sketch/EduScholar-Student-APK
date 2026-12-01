// backend/tests/helpers/globalSetup.mjs
// Vitest global setup for isolated PostgreSQL integration tests.
// - Never connects to Neon or any remote/production PostgreSQL host.
// - Reuses an already-reachable local PostgreSQL server (e.g. GitHub Actions postgres:16-alpine)
//   if DB_HOST/DB_PORT/DB_USER/DB_PASSWORD connect cleanly.
// - Otherwise spins up a completely isolated ephemeral local PostgreSQL cluster using initdb/pg_ctl
//   bound strictly to 127.0.0.1 on an unused port, then stops and deletes it on teardown.

import fs from 'fs';
import os from 'os';
import net from 'net';
import path from 'path';
import crypto from 'crypto';
import { execFileSync } from 'child_process';
import pg from 'pg';

const { Client } = pg;

function findFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

async function canConnectPostgres({ host, port, user, password }) {
  const client = new Client({
    host,
    port: Number(port),
    user,
    password,
    database: 'postgres',
    connectionTimeoutMillis: 2500,
  });
  try {
    await client.connect();
    await client.query('SELECT 1');
    return true;
  } catch {
    return false;
  } finally {
    await client.end().catch(() => {});
  }
}

function isUnitOnlyRun() {
  const args = process.argv.slice(2).map((a) => a.replace(/\\/g, '/'));
  const hasUnit = args.some((a) => a.includes('tests/unit'));
  const hasIntegration = args.some((a) => a.includes('tests/integration'));
  return hasUnit && !hasIntegration;
}

export async function setup() {
  process.env.NODE_ENV = 'test';
  process.env.TEST_DB_NAME = process.env.TEST_DB_NAME || 'eduscholar_test';
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'eduscholar_test_jwt_secret_isolated_2026';

  // Hard production safety check
  const forbiddenRemote = /neon\.tech|supabase|railway\.app|render\.com|amazonaws\.com/i;
  for (const key of ['DATABASE_URL', 'TEST_DATABASE_URL', 'NEON_DATABASE_URL', 'POSTGRES_URL']) {
    if (process.env[key] && forbiddenRemote.test(process.env[key])) {
      throw new Error(`SAFETY ABORT: ${key} points to a remote/production database.`);
    }
  }

  // Unit-only runs do not need PostgreSQL at all
  if (isUnitOnlyRun()) {
    return async () => {};
  }

  const configuredHost = process.env.DB_HOST || '127.0.0.1';
  if (!['localhost', '127.0.0.1', '::1'].includes(configuredHost)) {
    throw new Error(`SAFETY ABORT: Refusing to run integration tests against non-local host "${configuredHost}".`);
  }

  const configuredPort = Number(process.env.DB_PORT || 5432);
  const configuredUser = process.env.DB_USER || 'postgres';
  const configuredPassword =
    process.env.DB_PASSWORD !== undefined ? process.env.DB_PASSWORD : 'January10';

  // 1. Reuse configured local PostgreSQL if reachable (e.g., CI postgres:16-alpine or local dev DB)
  const reachable = await canConnectPostgres({
    host: configuredHost,
    port: configuredPort,
    user: configuredUser,
    password: configuredPassword,
  });

  if (reachable) {
    process.env.DB_HOST = configuredHost;
    process.env.DB_PORT = String(configuredPort);
    process.env.DB_USER = configuredUser;
    process.env.DB_PASSWORD = configuredPassword;
    return async () => {};
  }

  // 2. Otherwise start an isolated ephemeral PostgreSQL cluster using local initdb + pg_ctl
  const port = await findFreePort();
  const baseTmpDir = path.resolve(process.cwd(), '.tmp-pg-test');
  fs.mkdirSync(baseTmpDir, { recursive: true });
  const dataDir = path.join(baseTmpDir, `pg-${crypto.randomBytes(4).toString('hex')}`);
  const logFile = path.join(baseTmpDir, `pg-${port}.log`);

  try {
    execFileSync(
      'initdb',
      ['-D', dataDir, '-U', 'postgres', '--auth=trust', '--encoding=UTF8', '--no-locale'],
      { stdio: 'pipe' }
    );

    const pgOpts =
      process.platform === 'win32'
        ? `-p ${port} -h 127.0.0.1 -c listen_addresses=127.0.0.1 -c fsync=off`
        : `-p ${port} -h 127.0.0.1 -k "${dataDir}" -c listen_addresses=127.0.0.1 -c fsync=off`;

    execFileSync('pg_ctl', ['-D', dataDir, '-l', logFile, '-o', pgOpts, 'start'], {
      stdio: 'ignore',
    });

    // Wait for PostgreSQL to accept connections
    let ready = false;
    for (let attempt = 0; attempt < 25; attempt += 1) {
      if (await canConnectPostgres({ host: '127.0.0.1', port, user: 'postgres', password: '' })) {
        ready = true;
        break;
      }
      await new Promise((r) => setTimeout(r, 200));
    }

    if (!ready) {
      const logTail = fs.existsSync(logFile) ? fs.readFileSync(logFile, 'utf8') : '';
      throw new Error(`Ephemeral PostgreSQL failed to start on 127.0.0.1:${port}.\n${logTail}`);
    }

    process.env.DB_HOST = '127.0.0.1';
    process.env.DB_PORT = String(port);
    process.env.DB_USER = 'postgres';
    process.env.DB_PASSWORD = '';
    process.env.TEST_DB_NAME = 'eduscholar_test';

    console.log(`[test-pg] Started isolated ephemeral PostgreSQL on 127.0.0.1:${port} (db: eduscholar_test)`);
  } catch (err) {
    try {
      fs.rmSync(dataDir, { recursive: true, force: true });
      fs.rmSync(logFile, { force: true });
    } catch {}
    throw new Error(
      `Cannot connect to local PostgreSQL (${configuredHost}:${configuredPort}) and could not start ephemeral PostgreSQL: ${err.message}`
    );
  }

  return async () => {
    try {
      execFileSync('pg_ctl', ['-D', dataDir, '-m', 'immediate', 'stop'], { stdio: 'ignore' });
    } catch {}
    for (let attempt = 0; attempt < 6; attempt += 1) {
      try {
        fs.rmSync(dataDir, { recursive: true, force: true });
        fs.rmSync(logFile, { force: true });
        break;
      } catch {
        await new Promise((r) => setTimeout(r, 250));
      }
    }
  };
}
