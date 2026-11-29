/** Lo que el planificador necesita saber de una malla publicada. */
export interface PlannableCurriculum {
  id: string;
  entryIds: Set<string>;
}

/** Mallas del módulo academic (solo publicadas). */
export abstract class CurriculumCatalog {
  abstract findPublished(id: string): Promise<PlannableCurriculum | null>;
}
