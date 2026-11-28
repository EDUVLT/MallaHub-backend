/**
 * Solo para el CLI de Better Auth (`pnpm auth:generate`), que lee esta configuración
 * para escribir los modelos de auth en prisma/schema.prisma. No se usa en runtime.
 */
import type { PrismaClient } from '../../../../generated/prisma/client.js';
import { createAuth } from './better-auth.config.js';

export const auth = createAuth({
  prisma: {} as PrismaClient,
  mail: { send: async () => {} },
  secret: 'solo-para-generar-el-esquema-0123456789',
  baseURL: 'http://localhost:3000',
  trustedOrigins: [],
  production: false,
  onEmailVerified: async () => {},
});
