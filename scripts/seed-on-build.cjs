const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { Client } = require('pg');

const ROOT = path.join(__dirname, '..');
const DEFAULT_ADMIN_EMAIL = 'admin@cleanconnect.com';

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

function shouldSkipSeed() {
  if (process.env.SKIP_SEED_ON_BUILD === '1') {
    return 'SKIP_SEED_ON_BUILD=1';
  }
  if (!process.env.DATABASE_URL) {
    if (process.env.VERCEL) {
      throw new Error(
        'DATABASE_URL es obligatoria para correr el seed en el build de Vercel.',
      );
    }
    return 'DATABASE_URL no está definida';
  }
  return null;
}

async function adminAlreadyExists(client, adminEmail) {
  const usersTable = await client.query(
    `SELECT to_regclass('public.users') AS t`,
  );
  if (!usersTable.rows[0].t) {
    throw new Error(
      'No existe la tabla users. Las migraciones tienen que correr antes del seed.',
    );
  }

  const result = await client.query(
    `
    SELECT id
    FROM users
    WHERE role = 'ADMIN'
       OR lower(email) = lower($1)
    LIMIT 1
    `,
    [adminEmail],
  );
  return result.rowCount > 0;
}

function runSeed() {
  const tsxCli = require.resolve('tsx/cli');
  const result = spawnSync(process.execPath, [tsxCli, 'prisma/seed.ts'], {
    cwd: ROOT,
    stdio: 'inherit',
    env: process.env,
  });

  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0) {
    throw new Error(`El seed terminó con código ${result.status ?? 'unknown'}.`);
  }
}

async function main() {
  loadEnvFile(path.join(ROOT, '.env'));

  const skipReason = shouldSkipSeed();
  if (skipReason) {
    console.log(`Seed omitido: ${skipReason}.`);
    return;
  }

  if (process.env.VERCEL) {
    if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      throw new Error(
        'SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY son obligatorias para crear el admin en el build de Vercel.',
      );
    }
  }

  const adminEmail =
    process.env.ADMIN_SEED_EMAIL?.trim() || DEFAULT_ADMIN_EMAIL;
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_URL.includes('localhost')
      ? undefined
      : { rejectUnauthorized: false },
  });

  await client.connect();
  let alreadySeeded = false;
  try {
    alreadySeeded = await adminAlreadyExists(client, adminEmail);
  } finally {
    await client.end();
  }

  if (alreadySeeded) {
    console.log('Seed omitido: el usuario admin ya existe.');
    return;
  }

  console.log('No hay usuario admin. Corriendo seed inicial...');
  runSeed();
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
