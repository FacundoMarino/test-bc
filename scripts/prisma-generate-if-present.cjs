const { existsSync } = require('node:fs');
const { execSync } = require('node:child_process');

if (!existsSync('prisma/schema.prisma')) {
  process.exit(0);
}

execSync('prisma generate', { stdio: 'inherit' });
