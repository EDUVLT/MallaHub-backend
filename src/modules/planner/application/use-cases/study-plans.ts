import type { Clock } from '../../../../shared/application/ports/clock.js';
import type { IdGenerator } from '../../../../shared/domain/id-generator.js';
import {
  PlanConflictError,
  PlanCurriculumNotFoundError,
  PlanNotFoundError,
} from '../../domain/errors/planner.errors.js';
import { type PlanEntry, StudyPlan } from '../../domain/model/study-plan.js';
import type { StudyPlanRepository } from '../../domain/ports/study-plan.repository.js';
import type { CurriculumCatalog } from '../ports/external.js';

export interface PlanView {
  curriculumId: string;
  revision: number;
  entries: PlanEntry[];
  /** Desde cuándo se sincroniza. */
  syncedSince: string;
  updatedAt: string;
}

function view(plan: StudyPlan): PlanView {
  const s = plan.snapshot();
  return {
    curriculumId: s.curriculumId,
    revision: s.revision,
    entries: s.entries,
    syncedSince: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString(),
  };
}

export class GetMyPlan {
  constructor(private readonly plans: StudyPlanRepository) {}

  async execute(userId: string, curriculumId: string): Promise<PlanView> {
    const plan = await this.plans.findFor(userId, curriculumId);
    if (!plan) throw new PlanNotFoundError();
    return view(plan);
  }
}

/**
 * Guarda el plan en la cuenta. Con `baseRevision: null` es el primer guardado: el
 * estudiante acaba de activar la sincronización en este dispositivo. Si ya existía un plan
 * (activado desde otro dispositivo), es un conflicto y el cliente debe preguntar cuál usar.
 */
export class SaveMyPlan {
  constructor(
    private readonly plans: StudyPlanRepository,
    private readonly curricula: CurriculumCatalog,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(
    userId: string,
    curriculumId: string,
    input: { baseRevision: number | null; entries: PlanEntry[] },
  ): Promise<PlanView> {
    const curriculum = await this.curricula.findPublished(curriculumId);
    if (!curriculum) throw new PlanCurriculumNotFoundError();

    const existing = await this.plans.findFor(userId, curriculumId);
    if (existing && input.baseRevision === null) throw new PlanConflictError();
    if (!existing && input.baseRevision !== null) {
      // Se dejó de sincronizar desde otro dispositivo.
      throw new PlanNotFoundError();
    }

    const now = this.clock.now();
    const plan =
      existing ??
      StudyPlan.create({ id: this.ids.next(), userId, curriculumId, now });
    const expected = existing ? existing.revision : null;
    plan.replace(input.entries, {
      baseRevision: input.baseRevision ?? 0,
      validEntryIds: curriculum.entryIds,
      universityCourseIds: curriculum.universityCourseIds,
      eligibility: new Map(
        curriculum.entries
          .filter((e) => e.kind === 'elective' && e.isSlot)
          .map((e) => {
            const group = curriculum.groups.find(
              (g) => g.id === e.electiveGroupId,
            );
            return [
              e.id,
              group?.kind === 'restricted'
                ? new Set(group.courseIds)
                : curriculum.universityCourseIds,
            ];
          }),
      ),
      now,
    });
    await this.plans.save(plan, expected);
    return view(plan);
  }
}

/** Deja de sincronizar: borra el plan de la cuenta (el dispositivo conserva su copia). */
export class StopSyncingPlan {
  constructor(private readonly plans: StudyPlanRepository) {}

  async execute(userId: string, curriculumId: string): Promise<void> {
    await this.plans.delete(userId, curriculumId);
  }
}
