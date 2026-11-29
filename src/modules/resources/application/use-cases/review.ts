import type { Clock } from '../../../../shared/application/ports/clock.js';
import {
  NotAllowedToContributeError,
  ResourceNotFoundError,
} from '../../domain/errors/resource.errors.js';
import { canModerate } from '../../domain/model/contributor.js';
import type { ResourceRepository } from '../../domain/ports/resource.repository.js';
import type { ContributorDirectory, FileStore } from '../ports/external.js';

/** Revisión básica (la Fase 4 la amplía con reportes e historial). */
export class ReviewResource {
  constructor(
    private readonly resources: ResourceRepository,
    private readonly directory: ContributorDirectory,
    private readonly clock: Clock,
  ) {}

  async approve(reviewerId: string, resourceId: string): Promise<void> {
    const resource = await this.load(reviewerId, resourceId);
    resource.approve(reviewerId, this.clock.now());
    await this.resources.save(resource);
  }

  async reject(
    reviewerId: string,
    resourceId: string,
    note: string,
  ): Promise<void> {
    const resource = await this.load(reviewerId, resourceId);
    resource.reject(reviewerId, note, this.clock.now());
    await this.resources.save(resource);
  }

  private async load(reviewerId: string, resourceId: string) {
    const reviewer = await this.directory.find(reviewerId);
    if (!reviewer || !canModerate(reviewer)) {
      throw new NotAllowedToContributeError(
        'Solo moderadores y admins revisan',
      );
    }
    const resource = await this.resources.findById(resourceId);
    if (!resource) throw new ResourceNotFoundError(resourceId);
    return resource;
  }
}

/** Tipos que el navegador puede mostrar sin riesgo en lugar de descargarlos. */
const INLINE = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

/**
 * Enlace firmado de descarga (vence en minutos). Un recurso aprobado lo descarga
 * cualquiera; uno en revisión, solo quien lo subió y quien modera.
 */
export class GetDownloadUrl {
  constructor(
    private readonly resources: ResourceRepository,
    private readonly directory: ContributorDirectory,
    private readonly files: FileStore,
  ) {}

  async execute(viewerId: string | null, resourceId: string): Promise<string> {
    const resource = await this.resources.findById(resourceId);
    const file = resource?.file;
    if (!resource || !file || resource.needsFile()) {
      throw new ResourceNotFoundError(resourceId);
    }

    const viewer = viewerId ? await this.directory.find(viewerId) : null;
    const visible = resource.isVisibleTo(
      viewer ? { id: viewer.id, canModerate: canModerate(viewer) } : null,
    );
    // Lo que no se puede ver se trata como inexistente.
    if (!visible) throw new ResourceNotFoundError(resourceId);

    const extension = file.key.split('.').pop() ?? '';
    return this.files.downloadUrl(file.key, {
      filename: `${slugFilename(resource.title)}.${extension}`,
      inline: INLINE.has(file.contentType),
    });
  }
}

/** Nombre de archivo legible y seguro a partir del título. */
function slugFilename(title: string): string {
  const slug = title
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return slug || 'recurso';
}
