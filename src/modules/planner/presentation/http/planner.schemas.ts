import { z } from 'zod';
import type { MyPlanSummary } from '../../application/ports/planner-queries.js';
import type { PlanView } from '../../application/use-cases/study-plans.js';
import {
  ENROLLMENT_MAX,
  PLAN_STATUSES,
} from '../../domain/model/study-plan.js';

/* ── Peticiones ─────────────────────────────────────────────────────── */

const planEntry = z.object({
  entryId: z.string().min(1).max(64),
  status: z.enum(PLAN_STATUSES),
  /** "2026-0" (verano), "2026-1", "2026-2". */
  period: z.string().max(7).nullable(),
  /** 1 = primera vez, 2 = bica, 3 = trica. */
  enrollment: z.number().int().min(1).max(ENROLLMENT_MAX).default(1),
  chosenCourseId: z.string().nullable().optional(),
});

export const savePlanBody = z.object({
  /** Versión que se editó; null al activar la sincronización. */
  baseRevision: z.number().int().min(0).nullable(),
  entries: z.array(planEntry).max(500),
});

/* ── Respuestas ─────────────────────────────────────────────────────── */

export const planView = z
  .object({
    curriculumId: z.string(),
    revision: z.number(),
    entries: z.array(planEntry.meta({ id: 'PlanEntry' })),
    syncedSince: z.string(),
    updatedAt: z.string(),
  })
  .meta({ id: 'StudyPlan' });

export const myPlans = z
  .array(
    z.object({
      curriculumId: z.string(),
      label: z.string(),
      path: z.string(),
      revision: z.number(),
      updatedAt: z.string(),
      completed: z.number(),
      inProgress: z.number(),
      failed: z.number(),
      total: z.number(),
    }),
  )
  .meta({ id: 'MyPlans' });

type Assert<T extends true> = T;
export type _Contracts = [
  Assert<PlanView extends z.infer<typeof planView> ? true : false>,
  Assert<MyPlanSummary[] extends z.infer<typeof myPlans> ? true : false>,
];
