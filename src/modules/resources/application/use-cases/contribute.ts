import type { Clock } from '../../../../shared/application/ports/clock.js';
import type { IdGenerator } from '../../../../shared/domain/id-generator.js';
import {
  FileNotAllowedError,
  InvalidResourceError,
  NotAllowedToContributeError,
  ResourceNotFoundError,
} from '../../domain/errors/resource.errors.js';
import {
  autoApproves,
  canContribute,
  type Contributor,
} from '../../domain/model/contributor.js';
import { fileSpec, matchesSignature } from '../../domain/model/file-type.js';
import { Resource, type ResourceStatus } from '../../domain/model/resource.js';
import type { ResourceRepository } from '../../domain/ports/resource.repository.js';
import type {
  ContributorDirectory,
  CourseCatalog,
  FileStore,
  UploadTicket,
} from '../ports/external.js';

export interface SubmitResourceInput {
  courseId: string;
  curriculumId?: string | null;
  kind: string;
  title: string;
  description?: string | null;
  period?: string | null;
  language?: string | null;
  authorName?: string | null;
  authorship: string;
  license?: string | null;
  source?: string | null;
  instructorName?: string | null;
  permissionEvidence?: string | null;
  url?: string | null;
  /** Archivo a subir (todos los tipos salvo enlace). */
  file?: { name: string; size: number } | null;
}

export interface SubmitResult {
  id: string;
  status: ResourceStatus;
  /** Solo si hay archivo: subirlo con este enlace y luego llamar a completeUpload. */
  upload: UploadTicket | null;
}

async function contributor(
  directory: ContributorDirectory,
  userId: string,
): Promise<Contributor> {
  const found = await directory.find(userId);
  if (!found || !canContribute(found)) {
    throw new NotAllowedToContributeError(
      'Solo los estudiantes verificados pueden aportar recursos. Confirma tu correo institucional',
    );
  }
  return found;
}

/**
 * Aporta un recurso. Un enlace queda listo de inmediato; un archivo se crea "subiendo" y se
 * entrega un enlace firmado para subirlo directo al almacenamiento.
 */
export class SubmitResource {
  constructor(
    private readonly resources: ResourceRepository,
    private readonly directory: ContributorDirectory,
    private readonly courses: CourseCatalog,
    private readonly files: FileStore,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly maxUploadBytes: number,
  ) {}

  async execute(
    userId: string,
    input: SubmitResourceInput,
  ): Promise<SubmitResult> {
    const who = await contributor(this.directory, userId);
    if (!(await this.courses.exists(input.courseId))) {
      throw new InvalidResourceError('El curso no existe');
    }
    if (
      input.curriculumId != null &&
      !(await this.courses.curriculumContainsPublishedCourse(
        input.curriculumId,
        input.courseId,
      ))
    ) {
      throw new InvalidResourceError(
        'La malla debe estar publicada y contener este curso',
      );
    }

    const id = this.ids.next();
    const spec = input.file
      ? fileSpec(input.file.name, input.file.size, this.maxUploadBytes)
      : null;
    const file = spec ? { key: `${id}.${spec.extension}`, spec } : null;
    const now = this.clock.now();
    const resource = Resource.create({
      ...input,
      id,
      uploaderId: who.id,
      file,
      now,
    });

    if (!resource.needsFile() && autoApproves(who)) {
      resource.approve(who.id, now);
    }
    await this.resources.save(resource);

    const upload = file
      ? await this.files.uploadTicket(file.key, {
          contentType: file.spec.contentType,
          size: file.spec.size,
        })
      : null;
    return { id, status: resource.status, upload };
  }
}

/**
 * Cierra la subida: comprueba que el archivo llegó entero y que su contenido es del formato
 * declarado. Si no, lo borra junto con el recurso (hay que volver a empezar).
 */
export class CompleteUpload {
  constructor(
    private readonly resources: ResourceRepository,
    private readonly directory: ContributorDirectory,
    private readonly files: FileStore,
    private readonly clock: Clock,
  ) {}

  async execute(
    userId: string,
    resourceId: string,
  ): Promise<{ status: ResourceStatus }> {
    const resource = await this.resources.findById(resourceId);
    if (!resource || resource.uploaderId !== userId) {
      throw new ResourceNotFoundError(resourceId);
    }
    const expected = resource.file;
    if (!resource.needsFile() || !expected) {
      return { status: resource.status };
    }

    const stored = await this.files.inspect(expected.key);
    if (!stored) {
      throw new FileNotAllowedError(
        'El archivo todavía no llegó. Vuelve a intentar la subida',
      );
    }
    if (
      stored.size !== expected.size ||
      !matchesSignature(expected.contentType, stored.head)
    ) {
      await this.files.delete(expected.key);
      await this.resources.delete(resource.id);
      throw new FileNotAllowedError(
        'El contenido del archivo no corresponde a su formato. Revisa el archivo y vuelve a subirlo',
      );
    }

    resource.confirmUpload();
    const who = await this.directory.find(userId);
    if (who && autoApproves(who)) resource.approve(who.id, this.clock.now());
    await this.resources.save(resource);
    return { status: resource.status };
  }
}
