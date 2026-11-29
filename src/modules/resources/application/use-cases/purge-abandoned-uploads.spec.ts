import type { ResourceRepository } from '../../domain/ports/resource.repository.js';
import type { FileStore } from '../ports/external.js';
import type { ResourceQueries } from '../ports/resource-queries.js';
import {
  ABANDONED_AFTER_MS,
  PurgeAbandonedUploads,
} from './purge-abandoned-uploads.js';

const now = new Date('2026-11-29T12:00:00Z');

function setup(stored: string[], known: string[]) {
  const deletedFiles: string[] = [];
  const deletedRows: string[] = [];
  let cutoff: Date | undefined;
  const files = {
    delete: vi.fn(async (key: string) => void deletedFiles.push(key)),
    keysStoredBefore: (before: Date) => {
      cutoff = before;
      return (async function* () {
        yield* stored;
      })();
    },
  } as unknown as FileStore;
  const queries = {
    abandonedUploads: vi.fn(async () => [
      { id: 'r-abandonado', fileKey: 'r-abandonado.pdf' },
    ]),
    knownFileKeys: vi.fn(
      async (keys: string[]) => new Set(keys.filter((k) => known.includes(k))),
    ),
  } as unknown as ResourceQueries;
  const resources = {
    delete: vi.fn(async (id: string) => void deletedRows.push(id)),
  } as unknown as ResourceRepository;
  const purge = new PurgeAbandonedUploads(resources, queries, files, {
    now: () => now,
  });
  return { purge, deletedFiles, deletedRows, cutoff: () => cutoff };
}

describe('PurgeAbandonedUploads', () => {
  it('borra las subidas abandonadas y los archivos que no son de ningún recurso', async () => {
    const t = setup(['r-ok.pdf', 'huerfano.pdf'], ['r-ok.pdf']);
    const report = await t.purge.execute();

    expect(report).toEqual({ abandoned: 1, orphanFiles: 1 });
    expect(t.deletedRows).toEqual(['r-abandonado']);
    expect(t.deletedFiles).toEqual(['r-abandonado.pdf', 'huerfano.pdf']);
  });

  it('solo mira archivos anteriores al margen (no toca subidas en curso)', async () => {
    const t = setup([], []);
    await t.purge.execute();
    expect(t.cutoff()?.getTime()).toBe(now.getTime() - ABANDONED_AFTER_MS);
  });
});
