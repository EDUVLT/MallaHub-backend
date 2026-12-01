import type { Contributor } from '../../domain/model/contributor.js';

/** Datos de la cuenta (rol y verificación). Lo resuelve el módulo identity. */
export abstract class ContributorDirectory {
  abstract find(userId: string): Promise<Contributor | null>;
}

export abstract class VoterDirectory {
  abstract isEmailVerified(userId: string): Promise<boolean>;
}

/** Cursos del catálogo académico. Lo resuelve el módulo academic. */
export abstract class CourseCatalog {
  abstract exists(courseId: string): Promise<boolean>;
  abstract curriculumContainsPublishedCourse(
    curriculumId: string,
    courseId: string,
  ): Promise<boolean>;
}

/** Enlace firmado para que el navegador suba el archivo directo a la API. */
export interface UploadTicket {
  url: string;
  method: 'PUT';
  headers: Record<string, string>;
  expiresAt: Date;
}

/**
 * Almacenamiento de archivos. Los bytes nunca pasan por el frontend (Vercel limita el
 * tamaño del cuerpo): se suben y descargan con enlaces firmados de corta duración.
 */
export abstract class FileStore {
  abstract uploadTicket(
    key: string,
    file: { contentType: string; size: number },
  ): Promise<UploadTicket>;
  /** Tamaño real y primeros bytes, o null si el archivo no llegó. */
  abstract inspect(
    key: string,
  ): Promise<{ size: number; head: Uint8Array } | null>;
  abstract downloadUrl(
    key: string,
    options: { filename: string; inline: boolean },
  ): Promise<string>;
  abstract delete(key: string): Promise<void>;
  /** Claves de los archivos guardados antes de `before` (para la limpieza). */
  abstract keysStoredBefore(before: Date): AsyncIterable<string>;
}
