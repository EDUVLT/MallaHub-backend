import type { Participant } from '../../domain/model/participant.js';

/** Rol y verificación de una cuenta. Lo resuelve el módulo identity. */
export abstract class ParticipantDirectory {
  abstract find(userId: string): Promise<Participant | null>;
}

/** Cursos publicados del catálogo. Lo resuelve el módulo academic. */
export abstract class CourseCatalog {
  abstract exists(courseId: string): Promise<boolean>;
}
