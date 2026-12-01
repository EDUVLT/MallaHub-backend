import { Entity } from '../../../../shared/domain/entity.js';
import {
  InvalidResourceError,
  InvalidResourceStateError,
  LicenseNotAllowedError,
} from '../errors/resource.errors.js';
import type { FileSpec } from './file-type.js';

export const RESOURCE_KINDS = [
  'syllabus',
  'notes',
  'slides',
  'exercises',
  'exam',
  'project',
  'bibliography',
  /** Clases grabadas, listas de reproducción, explicaciones en video. */
  'video',
  /** Simuladores, visualizadores, jueces en línea, documentación de una herramienta. */
  'tool',
  'other',
] as const;
export type ResourceKind = (typeof RESOURCE_KINDS)[number];

/**
 * Quién creó el contenido. Decide qué licencias valen:
 * - own: lo hizo quien lo sube (apuntes, resúmenes, proyectos propios).
 * - third_party: obra de otra persona publicada con licencia abierta (un libro CC BY).
 * - institution: documento que la universidad entrega o publica (el sílabo).
 * - instructor: material de clase del docente (PPT, prácticas, exámenes): solo con su permiso.
 * - external: un enlace; MallaHub no aloja nada. Vale para cualquier tipo (un video, el
 *   sílabo en la web de la universidad, un simulador): el tipo dice qué es; la autoría
 *   `external`, que se abre afuera.
 */
export const AUTHORSHIPS = [
  'own',
  'third_party',
  'institution',
  'instructor',
  'external',
] as const;
export type Authorship = (typeof AUTHORSHIPS)[number];

/** Licencias abiertas que un autor puede elegir para su propio material. */
export const OPEN_LICENSES = [
  'cc-by-4.0',
  'cc-by-sa-4.0',
  'cc-by-nc-4.0',
  'cc-by-nc-sa-4.0',
  'cc0-1.0',
] as const;
export const LICENSES = [
  ...OPEN_LICENSES,
  /** Documento institucional que la universidad comparte con sus estudiantes. */
  'institutional',
  /** El docente autorizó compartirlo. */
  'instructor-permission',
] as const;
export type License = (typeof LICENSES)[number];

export const RESOURCE_STATUSES = [
  'uploading',
  'pending',
  'approved',
  'rejected',
  /** Retirado por moderación (p. ej. tras un reporte de derechos de autor). */
  'withdrawn',
] as const;
export type ResourceStatus = (typeof RESOURCE_STATUSES)[number];

export interface StoredFile {
  key: string;
  name: string;
  contentType: string;
  size: number;
}

export interface Review {
  reviewerId: string;
  at: Date;
  note: string | null;
}

interface ResourceProps {
  courseId: string;
  curriculumId: string | null;
  uploaderId: string;
  kind: ResourceKind;
  title: string;
  description: string | null;
  /** Período académico: "2025-1". */
  period: string | null;
  language: string | null;
  /** Autor que se muestra (persona u organización), si no es quien sube. */
  authorName: string | null;
  authorship: Authorship;
  license: License | null;
  /** De dónde sale: URL, "Canvas UTEC 2025-1", "Libro X, cap. 3"... */
  source: string | null;
  instructorName: string | null;
  /** Cómo consta el permiso del docente (correo, fecha, mensaje). */
  permissionEvidence: string | null;
  url: string | null;
  file: StoredFile | null;
  status: ResourceStatus;
  review: Review | null;
  createdAt: Date;
}

export interface NewResource {
  id: string;
  courseId: string;
  curriculumId?: string | null;
  uploaderId: string;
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
  /** Solo con autoría `external`. */
  url?: string | null;
  /** Archivo esperado (todo salvo los enlaces): clave en el almacenamiento y datos. */
  file?: { key: string; spec: FileSpec } | null;
  now: Date;
}

const PERIOD = /^\d{4}-[0-9A-Za-z]{1,3}$/;

/**
 * Recurso académico asociado a un curso. Reúne las reglas de publicación:
 * - Solo se aloja lo que se puede redistribuir; la licencia es obligatoria y no existe
 *   "desconocida".
 * - El material del docente requiere su permiso explícito y lo revisa una persona.
 * - Nada es público hasta que se aprueba (salvo autoaprobación, que decide la aplicación).
 */
export class Resource extends Entity<ResourceProps> {
  static create(input: NewResource): Resource {
    const kind = oneOf(input.kind, RESOURCE_KINDS, 'Tipo de recurso');
    const authorship = oneOf(input.authorship, AUTHORSHIPS, 'Autoría');
    // Un enlace es cualquier tipo de recurso que vive fuera de MallaHub.
    const isLink = authorship === 'external';

    const props: ResourceProps = {
      courseId: input.courseId,
      curriculumId: input.curriculumId ?? null,
      uploaderId: input.uploaderId,
      kind,
      title: text(input.title, 'Título', 160, 3),
      description: optional(input.description, 'Descripción', 2000),
      period: period(input.period),
      language: optional(input.language, 'Idioma', 20),
      authorName: optional(input.authorName, 'Autor', 120),
      authorship,
      license: null,
      source: optional(input.source, 'Fuente', 300),
      instructorName: optional(input.instructorName, 'Docente', 120),
      permissionEvidence: optional(
        input.permissionEvidence,
        'Permiso del docente',
        1000,
      ),
      url: isLink ? httpUrl(input.url, 'Enlace') : null,
      file: Resource.expectedFile(isLink, input.file ?? null),
      // Un enlace ya está completo; un archivo espera a que termine la subida.
      status: isLink ? 'pending' : 'uploading',
      review: null,
      createdAt: input.now,
    };
    props.license = Resource.checkLicense(props, input.license ?? null);
    return new Resource(input.id, props);
  }

  private static expectedFile(
    isLink: boolean,
    file: { key: string; spec: FileSpec } | null,
  ): StoredFile | null {
    if (isLink) {
      if (file) {
        throw new InvalidResourceError('Un enlace no lleva archivo');
      }
      return null;
    }
    if (!file) {
      throw new InvalidResourceError('Falta el archivo');
    }
    return {
      key: file.key,
      name: file.spec.name,
      contentType: file.spec.contentType,
      size: file.spec.size,
    };
  }

  /** Aplica las reglas de procedencia y devuelve la licencia que corresponde. */
  private static checkLicense(
    p: ResourceProps,
    raw: string | null,
  ): License | null {
    switch (p.authorship) {
      case 'external':
        return null;
      case 'institution':
        if (p.kind !== 'syllabus') {
          throw new LicenseNotAllowedError(
            'Como documento institucional solo se aceptan sílabos. El material de clase del docente necesita su permiso',
          );
        }
        if (!p.source) {
          throw new LicenseNotAllowedError(
            'Indica la fuente del sílabo (por ejemplo, "Canvas UTEC 2025-1" o la URL de la universidad)',
          );
        }
        return 'institutional';
      case 'instructor':
        if (!p.instructorName || !p.permissionEvidence) {
          throw new LicenseNotAllowedError(
            'El material del docente solo se publica con su permiso: indica su nombre y cómo lo autorizó',
          );
        }
        if (p.permissionEvidence.length < 15) {
          throw new LicenseNotAllowedError(
            'Describe cómo consta el permiso del docente (por ejemplo, "correo del 12/03/2025 autorizando compartir las diapositivas")',
          );
        }
        return 'instructor-permission';
      case 'third_party':
        if (!p.source || !p.authorName) {
          throw new LicenseNotAllowedError(
            'Para material de terceros indica el autor y la fuente original',
          );
        }
        return openLicense(raw);
      case 'own':
        if (p.kind === 'syllabus') {
          throw new LicenseNotAllowedError(
            'Un sílabo es un documento institucional o del docente, no material propio',
          );
        }
        return openLicense(raw);
    }
  }

  static restore(id: string, props: ResourceProps): Resource {
    return new Resource(id, props);
  }

  get courseId() {
    return this.props.courseId;
  }
  get uploaderId() {
    return this.props.uploaderId;
  }
  get kind() {
    return this.props.kind;
  }
  get title() {
    return this.props.title;
  }
  get status() {
    return this.props.status;
  }
  get file() {
    return this.props.file;
  }
  get url() {
    return this.props.url;
  }
  get review() {
    return this.props.review;
  }
  /** Copia de solo lectura para persistir. */
  snapshot(): Readonly<ResourceProps> {
    return { ...this.props };
  }

  needsFile(): boolean {
    return this.props.status === 'uploading';
  }

  /** La subida terminó y el archivo se comprobó: pasa a revisión. */
  confirmUpload(): void {
    if (!this.needsFile()) {
      throw new InvalidResourceStateError('Este recurso ya tiene su archivo');
    }
    this.props.status = 'pending';
  }

  approve(reviewerId: string, now: Date): void {
    if (this.props.status !== 'pending') {
      throw new InvalidResourceStateError(
        'Solo se aprueba un recurso pendiente de revisión',
      );
    }
    this.props.status = 'approved';
    this.props.review = { reviewerId, at: now, note: null };
  }

  reject(reviewerId: string, note: string, now: Date): void {
    if (this.props.status !== 'pending') {
      throw new InvalidResourceStateError(
        'Solo se rechaza un recurso pendiente de revisión',
      );
    }
    // Validar antes de cambiar el estado: un motivo inválido no deja el recurso a medias.
    const reason = text(note, 'Motivo del rechazo', 1000, 5);
    this.props.status = 'rejected';
    this.props.review = { reviewerId, at: now, note: reason };
  }

  /** Público: aprobado. Antes, solo quien lo subió y quien modera. */
  /**
   * Retirar: deja de estar disponible (reporte de derechos, datos personales...). El
   * archivo se conserva por si se restaura.
   */
  withdraw(moderatorId: string, note: string, now: Date): void {
    if (this.props.status !== 'approved' && this.props.status !== 'pending') {
      throw new InvalidResourceStateError(
        'Solo se retira un recurso publicado o en revisión',
      );
    }
    const reason = text(note, 'Motivo del retiro', 1000, 5);
    this.props.status = 'withdrawn';
    this.props.review = { reviewerId: moderatorId, at: now, note: reason };
  }

  /** Deshacer un retiro: vuelve a estar publicado. */
  restore(moderatorId: string, now: Date): void {
    if (this.props.status !== 'withdrawn') {
      throw new InvalidResourceStateError(
        'Solo se restaura un recurso retirado',
      );
    }
    this.props.status = 'approved';
    this.props.review = { reviewerId: moderatorId, at: now, note: null };
  }

  isVisibleTo(viewer: { id: string; canModerate: boolean } | null): boolean {
    if (this.props.status === 'approved') return true;
    if (!viewer) return false;
    return viewer.canModerate || viewer.id === this.props.uploaderId;
  }
}

function oneOf<T extends string>(
  raw: string,
  values: readonly T[],
  field: string,
): T {
  if (!values.includes(raw as T)) {
    throw new InvalidResourceError(`${field}: valor no válido "${raw}"`);
  }
  return raw as T;
}

function text(raw: string, field: string, max: number, min = 1): string {
  const value = (raw ?? '').trim().replace(/\s+/g, ' ');
  if (value.length < min) {
    throw new InvalidResourceError(
      min > 1
        ? `${field}: mínimo ${min} caracteres`
        : `${field}: no puede estar vacío`,
    );
  }
  if (value.length > max) {
    throw new InvalidResourceError(`${field}: máximo ${max} caracteres`);
  }
  return value;
}

function optional(
  raw: string | null | undefined,
  field: string,
  max: number,
): string | null {
  if (raw == null || raw.trim() === '') return null;
  return text(raw, field, max);
}

function period(raw: string | null | undefined): string | null {
  const value = optional(raw, 'Período', 10);
  if (value && !PERIOD.test(value)) {
    throw new InvalidResourceError(
      'Período: usa el formato año-ciclo, por ejemplo 2025-1',
    );
  }
  return value;
}

function httpUrl(raw: string | null | undefined, field: string): string {
  const value = text(raw ?? '', field, 500);
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' || url.protocol === 'http:') return value;
  } catch {
    // se informa abajo
  }
  throw new InvalidResourceError(`${field}: debe ser una URL http(s)`);
}

function openLicense(raw: string | null): License {
  if (!raw) {
    throw new LicenseNotAllowedError(
      'Elige una licencia abierta (CC BY, CC BY-SA, CC BY-NC, CC BY-NC-SA o CC0)',
    );
  }
  if (!(OPEN_LICENSES as readonly string[]).includes(raw)) {
    throw new LicenseNotAllowedError(
      'Para material propio o de terceros solo se aceptan licencias abiertas Creative Commons o CC0',
    );
  }
  return raw as License;
}
