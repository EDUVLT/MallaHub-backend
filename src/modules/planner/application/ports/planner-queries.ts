/** Plan sincronizado, como resumen para el perfil. */
export interface MyPlanSummary {
  curriculumId: string;
  /** "Ciencia de la Computación · Malla 2021 · UTEC" */
  label: string;
  path: string;
  revision: number;
  updatedAt: string;
  completed: number;
  inProgress: number;
  failed: number;
  /** Cursos de la malla. */
  total: number;
}

export abstract class PlannerQueries {
  abstract listMine(userId: string): Promise<MyPlanSummary[]>;
}
