import type { INestApplication } from '@nestjs/common';

const PORT = 3003;

export async function listenOnAvailablePort(
  app: INestApplication,
): Promise<{ port: number; preferred: number; usedFallback: boolean }> {
  await app.listen(PORT);
  return { port: PORT, preferred: PORT, usedFallback: false };
}
