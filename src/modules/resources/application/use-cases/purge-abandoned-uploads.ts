import type { Clock } from '../../../../shared/application/ports/clock.js';
import type { ResourceRepository } from '../../domain/ports/resource.repository.js';
import type { FileStore } from '../ports/external.js';
import type { ResourceQueries } from '../ports/resource-queries.js';

/** Margen tras el que una subida sin confirmar se da por abandonada (el enlace dura 15 min). */
export const ABANDONED_AFTER_MS = 2 * 60 * 60 * 1000;
const BATCH = 200;

export interface PurgeReport {
  abandoned: number;
  orphanFiles: number;
}

/**
 * Limpieza del almacenamiento:
 * 1. Recursos que quedaron "subiendo" (el navegador se cerró, falló la red) y su archivo.
 * 2. Archivos que ya no pertenecen a ningún recurso (p. ej. se borró el curso).
 * Solo toca lo anterior al margen, así que nunca interfiere con una subida en curso.
 */
export class PurgeAbandonedUploads {
  constructor(
    private readonly resources: ResourceRepository,
    private readonly queries: ResourceQueries,
    private readonly files: FileStore,
    private readonly clock: Clock,
  ) {}

  async execute(): Promise<PurgeReport> {
    const cutoff = new Date(this.clock.now().getTime() - ABANDONED_AFTER_MS);

    let abandoned = 0;
    for (;;) {
      const batch = await this.queries.abandonedUploads(cutoff, BATCH);
      for (const r of batch) {
        if (r.fileKey) await this.files.delete(r.fileKey);
        await this.resources.delete(r.id);
      }
      abandoned += batch.length;
      if (batch.length < BATCH) break;
    }

    let orphanFiles = 0;
    let keys: string[] = [];
    const sweep = async () => {
      const known = await this.queries.knownFileKeys(keys);
      for (const key of keys) {
        if (known.has(key)) continue;
        await this.files.delete(key);
        orphanFiles++;
      }
      keys = [];
    };
    for await (const key of this.files.keysStoredBefore(cutoff)) {
      keys.push(key);
      if (keys.length === BATCH) await sweep();
    }
    await sweep();

    return { abandoned, orphanFiles };
  }
}
