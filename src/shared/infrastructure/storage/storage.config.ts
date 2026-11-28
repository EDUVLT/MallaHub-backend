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
  return {
    default: 'resources',
    disks: {
      resources: new LocalDisk({ root: `${root}/resources` }),
    },
  };
}
