import { z } from 'zod';

/** Variables de entorno de la API. La app no arranca si alguna requerida falta o es inválida. */
export const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'production', 'test'])
    .default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace'])
    .default('info'),

  DATABASE_URL: z.string().startsWith('postgresql://'),

  /** Orígenes permitidos para CORS, separados por comas. */
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:3000')
    .transform((value) =>
      value
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    ),

  /** Cantidad de proxies delante de la API (Nginx = 1). Necesario para leer la IP real. */
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(0),

  /** Carpeta donde se guardan los archivos subidos (fuera del directorio público). */
  STORAGE_ROOT: z.string().min(1).default('./storage'),
  /** Tamaño máximo de una subida, en MB. Cloudflare (plan gratuito) corta a los 100 MB. */
  UPLOAD_MAX_MB: z.coerce.number().int().positive().max(95).default(25),
});

export type Env = z.infer<typeof envSchema>;
