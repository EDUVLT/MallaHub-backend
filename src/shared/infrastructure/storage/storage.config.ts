import { createHmac } from 'node:crypto';
import type { ConfigService } from '@nestjs/config';
import { LocalDisk, type StorageModuleOptions } from '@nestjs/storage';
import type { Env } from '../config/env.js';

/**
 * Discos de almacenamiento. Hoy todo vive en el disco del servidor; para migrar a un
 * servicio compatible con S3 (R2, B2, MinIO) basta con cambiar `LocalDisk` por `S3Disk`.
 * La base de datos guarda solo la clave del archivo, nunca su contenido.
 */
export function createStorageOptions(
  config: ConfigService<Env, true>,
): StorageModuleOptions {
  const root = config.get('STORAGE_ROOT', { infer: true });
  const signingKey =
    config.get('FILES_SIGNING_KEY', { infer: true }) ??
    createHmac('sha256', config.get('BETTER_AUTH_SECRET', { infer: true }))
      .update('mallahub:files')
      .digest('base64url');
  return {
    default: 'resources',
    disks: {
      // Los navegadores suben y descargan con enlaces firmados de corta duración que
      // apuntan directo a la API (/api/files/*), no al frontend.
      resources: new LocalDisk({
        root: `${root}/resources`,
        signedUrls: {
          baseUrl: config.get('FILES_PUBLIC_URL', { infer: true }),
          keys: [signingKey],
        },
      }),
    },
  };
}
