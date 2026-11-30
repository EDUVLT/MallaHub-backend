/** Lo que el planificador necesita saber de una malla publicada. */
export interface PlannableCurriculum {
  id: string;
  entryIds: Set<string>;
  entries: {
    id: string;
    kind: 'required' | 'elective';
    isSlot: boolean;
    electiveGroupId: string | null;
  }[];
  groups: { id: string; kind: 'restricted' | 'free'; courseIds: string[] }[];
  universityCourseIds: Set<string>;
}

/** Mallas del módulo academic (solo publicadas). */
export abstract class CurriculumCatalog {
  abstract findPublished(id: string): Promise<PlannableCurriculum | null>;
}
