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

  DATABASE_URL: z
    .string()
    .regex(/^postgres(ql)?:\/\//, 'Debe ser una URL de PostgreSQL'),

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

  /** Secreto de Better Auth para firmar sesiones. Generar con: openssl rand -base64 32 */
  BETTER_AUTH_SECRET: z.string().min(32),
  /**
   * URL pública desde la que los usuarios usan la app (el frontend). Las rutas de auth
   * llegan a través del reenvío /api/* del frontend, así que las cookies son de ese dominio.
   */
  BETTER_AUTH_URL: z.url().default('http://localhost:3000'),

  /** SMTP para enviar correos. Si SMTP_HOST está vacío, los correos solo se escriben en el log. */
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  MAIL_FROM: z.string().default('MallaHub <no-reply@localhost>'),

  /** Carpeta donde se guardan los archivos subidos (fuera del directorio público). */
  STORAGE_ROOT: z.string().min(1).default('./storage'),
  /** Tamaño máximo de una subida, en MB. Cloudflare (plan gratuito) corta a los 100 MB. */
  UPLOAD_MAX_MB: z.coerce.number().int().positive().max(95).default(20),
  /**
   * URL pública con la que el navegador llega a /api/files de esta API, sin pasar por el
   * frontend (Vercel recorta los cuerpos grandes). Ej.: https://mallahub-api.yiu.lat/api/files
   */
  FILES_PUBLIC_URL: z.url().default('http://localhost:4000/api/files'),
  /**
   * Clave para firmar los enlaces de subida y descarga (mín. 32 caracteres). Si falta, se
   * deriva de BETTER_AUTH_SECRET. Rotarla invalida los enlaces vigentes (duran minutos).
   */
  FILES_SIGNING_KEY: z.string().min(32).optional(),

  /**
   * Carpeta con los backups diarios (montada de solo lectura). Si está definida,
   * /api/health/ops avisa cuando el último backup tiene más de un día.
   */
  BACKUPS_DIR: z.string().min(1).optional(),
  /**
   * Token del monitoreo externo para /api/health/ops (header X-Monitor-Token). Sin él, la
   * ruta responde 404. Generar con: openssl rand -hex 32
   */
  MONITOR_TOKEN: z.string().min(32).optional(),
});

export type Env = z.infer<typeof envSchema>;
