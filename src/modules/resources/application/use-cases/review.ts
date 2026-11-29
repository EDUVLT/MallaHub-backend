import type { Clock } from '../../../../shared/application/ports/clock.js';
import {
  FileNotAllowedError,
  NotAllowedToContributeError,
  ResourceNotFoundError,
} from '../../domain/errors/resource.errors.js';
import { canModerate } from '../../domain/model/contributor.js';
import { isPreviewable } from '../../domain/model/file-type.js';
import type { Resource } from '../../domain/model/resource.js';
import type { ResourceRepository } from '../../domain/ports/resource.repository.js';
import type { ContributorDirectory, FileStore } from '../ports/external.js';

/** Lo que moderación necesita para registrar una decisión en el historial. */
export interface ReviewedResource {
  id: string;
  title: string;
  courseId: string;
}

/**
 * Decisiones de moderación sobre un recurso: aprobar, rechazar, retirar y restaurar. Las
 * expone el módulo moderation, que además las deja en el historial.
 */
export class ReviewResource {
  constructor(
    private readonly resources: ResourceRepository,
    private readonly directory: ContributorDirectory,
    private readonly clock: Clock,
  ) {}

  approve(moderatorId: string, resourceId: string) {
    return this.apply(moderatorId, resourceId, (r, now) =>
      r.approve(moderatorId, now),
    );
  }

  reject(moderatorId: string, resourceId: string, note: string) {
    return this.apply(moderatorId, resourceId, (r, now) =>
      r.reject(moderatorId, note, now),
    );
  }

  withdraw(moderatorId: string, resourceId: string, note: string) {
    return this.apply(moderatorId, resourceId, (r, now) =>
      r.withdraw(moderatorId, note, now),
    );
  }

  restore(moderatorId: string, resourceId: string) {
    return this.apply(moderatorId, resourceId, (r, now) =>
      r.restore(moderatorId, now),
    );
  }

  private async apply(
    moderatorId: string,
    resourceId: string,
    change: (resource: Resource, now: Date) => void,
  ): Promise<ReviewedResource> {
    const moderator = await this.directory.find(moderatorId);
    if (!moderator || !canModerate(moderator)) {
      throw new NotAllowedToContributeError(
        'Solo moderadores y admins revisan',
      );
    }
    const resource = await this.resources.findById(resourceId);
    if (!resource) throw new ResourceNotFoundError(resourceId);
    change(resource, this.clock.now());
    await this.resources.save(resource);
    const { title, courseId } = resource.snapshot();
    return { id: resource.id, title, courseId };
  }
}

/**
 * Enlaces firmados del archivo (vencen en minutos): descarga y vista previa. Un recurso
 * aprobado lo ve cualquiera; uno en revisión, solo quien lo subió y quien modera.
 */
export class GetDownloadUrl {
  constructor(
    private readonly resources: ResourceRepository,
    private readonly directory: ContributorDirectory,
    private readonly files: FileStore,
  ) {}

  async execute(viewerId: string | null, resourceId: string): Promise<string> {
    const { resource, file } = await this.visibleFile(viewerId, resourceId);
    return this.files.downloadUrl(file.key, {
      filename: downloadName(resource.title, file.key),
      inline: isPreviewable(file.contentType),
    });
  }

  /** Enlace para mostrar el archivo en la página (PDF e imágenes). */
  async preview(
    viewerId: string | null,
    resourceId: string,
  ): Promise<{ url: string; contentType: string }> {
    const { resource, file } = await this.visibleFile(viewerId, resourceId);
    if (!isPreviewable(file.contentType)) {
      throw new FileNotAllowedError(
        'Este formato no tiene vista previa; descárgalo para verlo',
      );
    }
    const url = await this.files.downloadUrl(file.key, {
      filename: downloadName(resource.title, file.key),
      inline: true,
    });
    return { url, contentType: file.contentType };
  }

  private async visibleFile(viewerId: string | null, resourceId: string) {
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
    return { resource, file };
  }
}

function downloadName(title: string, key: string): string {
  return `${slugFilename(title)}.${key.split('.').pop() ?? ''}`;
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
