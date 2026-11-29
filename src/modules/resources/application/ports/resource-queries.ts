import type {
  Authorship,
  License,
  ResourceKind,
  ResourceStatus,
} from '../../domain/model/resource.js';

/*
 * Modelos de lectura de recursos (CQRS ligero, como en academic). Nunca exponen la clave
 * del archivo: la descarga siempre pasa por un enlace firmado.
 */

export interface ResourceSummary {
  id: string;
  kind: ResourceKind;
  title: string;
  description: string | null;
  period: string | null;
  language: string | null;
  authorName: string | null;
  authorship: Authorship;
  license: License | null;
  source: string | null;
  instructorName: string | null;
  url: string | null;
  file: { name: string; contentType: string; size: number } | null;
  /** Quién lo subió (nombre de usuario público o nombre). */
  uploadedBy: string;
  createdAt: string;
}

export interface CourseRef {
  id: string;
  code: string | null;
  name: string;
}

export interface MyResource extends ResourceSummary {
  status: ResourceStatus;
  reviewNote: string | null;
  course: CourseRef;
}

export interface ReviewItem extends ResourceSummary {
  course: CourseRef & { university: string };
  /** Solo lo ven moderadores: cómo consta el permiso del docente. */
  permissionEvidence: string | null;
  uploader: { id: string; name: string; isVerifiedStudent: boolean };
}

/** Un recurso como objetivo de un reporte o de una decisión. */
export interface ResourceRef {
  id: string;
  title: string;
  status: ResourceStatus;
  course: { id: string; name: string };
}

export interface ReviewStats {
  pending: number;
  /** Horas promedio desde que se envió hasta que se aprobó o rechazó (null si no hay datos). */
  avgReviewHours: number | null;
  reviewed: number;
}

export interface ResourceFilters {
  kind?: ResourceKind;
  period?: string;
}

export abstract class ResourceQueries {
  /** Público: recursos aprobados de un curso, los más recientes primero. */
  abstract listForCourse(
    courseId: string,
    filters: ResourceFilters,
  ): Promise<ResourceSummary[]>;
  abstract listMine(userId: string): Promise<MyResource[]>;
  /** Cola de revisión: pendientes, los más antiguos primero. */
  abstract listPending(): Promise<ReviewItem[]>;
  /** Datos mínimos de un recurso (cualquier estado), o null si no existe. */
  abstract findRef(id: string): Promise<ResourceRef | null>;
  /** Pendientes y tiempo de revisión de lo revisado desde `since`. */
  abstract reviewStats(since: Date): Promise<ReviewStats>;
  /** Subidas que nunca se confirmaron, creadas antes de `before`. */
  abstract abandonedUploads(
    before: Date,
    limit: number,
  ): Promise<{ id: string; fileKey: string | null }[]>;
  /** De estas claves de archivo, las que pertenecen a algún recurso. */
  abstract knownFileKeys(keys: string[]): Promise<Set<string>>;
}
