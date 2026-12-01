export interface CourseMergePreview {
  source: { id: string; code: string | null; name: string };
  destination: { id: string; code: string | null; name: string };
  curricula: { id: string; name: string }[];
  electiveOptions: number;
  duplicateOptions: number;
  concentrationCourses: number;
  duplicateConcentrations: number;
  proposals: number;
  resources: number;
  resourcesWithoutCurriculum: number;
  resourceVotes: number;
  threads: number;
  replies: number;
  chosenPlanEntries: number;
  reports: number;
  conflicts: string[];
}

/** Infraestructura coordina una única transacción entre tablas de varios módulos. */
export abstract class CourseMergeRepository {
  abstract preview(
    sourceId: string,
    destinationId: string,
  ): Promise<CourseMergePreview>;
  abstract merge(
    sourceId: string,
    destinationId: string,
    actorId: string,
  ): Promise<CourseMergePreview>;
}
