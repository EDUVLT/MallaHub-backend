import type { StudyPlan } from '../model/study-plan.js';

export abstract class StudyPlanRepository {
  abstract findFor(
    userId: string,
    curriculumId: string,
  ): Promise<StudyPlan | null>;
  /**
   * Guarda el plan si en la base sigue en `expectedRevision` (null = aún no existe). Si otro
   * dispositivo se adelantó, lanza PlanConflictError.
   */
  abstract save(
    plan: StudyPlan,
    expectedRevision: number | null,
  ): Promise<void>;
  abstract delete(userId: string, curriculumId: string): Promise<boolean>;
}
