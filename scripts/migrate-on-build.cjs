const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { Client } = require('pg');

const ROOT = path.join(__dirname, '..');
const MIGRATIONS_DIR = path.join(ROOT, 'prisma', 'migrations');
const ADVISORY_LOCK_ID = 72707369;
const PRISMA_MIGRATIONS_DDL = `
CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
    "id" VARCHAR(36) PRIMARY KEY NOT NULL,
    "checksum" VARCHAR(64) NOT NULL,
    "finished_at" TIMESTAMPTZ,
    "migration_name" VARCHAR(255) NOT NULL,
    "logs" TEXT,
    "rolled_back_at" TIMESTAMPTZ,
    "started_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
    "applied_steps_count" INTEGER NOT NULL DEFAULT 0
);
`;

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  for (const line of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    if (process.env[key]) continue;
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

function sha256(value) {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function checksumCandidates(sql) {
  const lf = sql.replace(/\r\n/g, '\n');
  const crlf = lf.replace(/\n/g, '\r\n');
  return new Set([sha256(sql), sha256(lf), sha256(crlf)]);
}

function canonicalChecksum(sql) {
  return sha256(sql.replace(/\r\n/g, '\n'));
}

function listLocalMigrations() {
  if (!fs.existsSync(MIGRATIONS_DIR)) {
    throw new Error(`No existe ${MIGRATIONS_DIR}`);
  }

  return fs
    .readdirSync(MIGRATIONS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
    .map((name) => {
      const filePath = path.join(MIGRATIONS_DIR, name, 'migration.sql');
      if (!fs.existsSync(filePath)) {
        throw new Error(`Falta migration.sql en ${name}`);
      }
      const sql = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
      return { name, sql, checksum: canonicalChecksum(sql) };
    });
}

function shouldSkipMigrations() {
  if (process.env.SKIP_MIGRATE_ON_BUILD === '1') {
    return 'SKIP_MIGRATE_ON_BUILD=1';
  }
  if (!process.env.DATABASE_URL) {
    if (process.env.VERCEL) {
      throw new Error(
        'DATABASE_URL es obligatoria para correr migraciones en el build de Vercel.',
      );
    }
    return 'DATABASE_URL no está definida';
  }
  return null;
}

async function main() {
  loadEnvFile(path.join(ROOT, '.env'));

  const skipReason = shouldSkipMigrations();
  if (skipReason) {
    console.log(`Migraciones omitidas: ${skipReason}.`);
    return;
  }

  const localMigrations = listLocalMigrations();
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_URL.includes('localhost')
      ? undefined
      : { rejectUnauthorized: false },
  });

  await client.connect();

  try {
    await client.query('SELECT pg_advisory_lock($1)', [ADVISORY_LOCK_ID]);
    await client.query(PRISMA_MIGRATIONS_DDL);

    const failed = await client.query(`
      SELECT migration_name
      FROM "_prisma_migrations"
      WHERE finished_at IS NULL
        AND rolled_back_at IS NULL
      ORDER BY started_at ASC
    `);
    if (failed.rowCount > 0) {
      const names = failed.rows.map((row) => row.migration_name).join(', ');
      throw new Error(
        `Hay migraciones fallidas sin resolver: ${names}. Corregilas con prisma migrate resolve antes del próximo build.`,
      );
    }

    const appliedResult = await client.query(`
      SELECT migration_name, checksum
      FROM "_prisma_migrations"
      WHERE finished_at IS NOT NULL
        AND rolled_back_at IS NULL
    `);
    const applied = new Map(
      appliedResult.rows.map((row) => [row.migration_name, row.checksum]),
    );

    for (const migration of localMigrations) {
      const stored = applied.get(migration.name);
      if (!stored) continue;
      if (!checksumCandidates(migration.sql).has(stored)) {
        throw new Error(
          `La migración ${migration.name} cambió después de aplicarse. El build se detiene para no desincronizar la base.`,
        );
      }
    }

    const pending = localMigrations.filter(
      (migration) => !applied.has(migration.name),
    );

    if (pending.length === 0) {
      console.log(
        `Migraciones al día: ${localMigrations.length} aplicadas, 0 pendientes.`,
      );
      return;
    }

    console.log(
      `Aplicando ${pending.length} migración(es) pendiente(s): ${pending
        .map((migration) => migration.name)
        .join(', ')}`,
    );

    try {
      await client.query('BEGIN');
      for (const migration of pending) {
        console.log(`→ ${migration.name}`);
        await client.query(migration.sql);
        await client.query(
          `
          INSERT INTO "_prisma_migrations" (
            id, checksum, finished_at, migration_name, logs, rolled_back_at, started_at, applied_steps_count
          ) VALUES ($1, $2, NOW(), $3, NULL, NULL, NOW(), 1)
          `,
          [crypto.randomUUID(), migration.checksum, migration.name],
        );
      }
      await client.query('COMMIT');
      console.log('Migraciones aplicadas y confirmadas.');
    } catch (error) {
      try {
        await client.query('ROLLBACK');
        console.error(
          'El build falló al migrar. Se revirtieron las migraciones de este build.',
        );
      } catch (rollbackError) {
        console.error('No se pudo revertir la transacción de migraciones.');
        console.error(rollbackError);
      }
      throw error;
    }
  } finally {
    try {
      await client.query('SELECT pg_advisory_unlock($1)', [ADVISORY_LOCK_ID]);
    } catch {
      // The connection is closing anyway.
    }
    await client.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
