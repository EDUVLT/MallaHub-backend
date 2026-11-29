import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // Comparten la base de datos (y `prisma dev` admite una sola conexión activa).
    fileParallelism: false,
  },
});
