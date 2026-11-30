import {
  InvalidPlanError,
  PlanConflictError,
} from '../errors/planner.errors.js';

/**
 * Estado de un curso en el plan. «Pendiente» es el valor por defecto; «desaprobado» es un
 * curso cuya última matrícula no se aprobó (la siguiente será bica o trica).
 */
export const PLAN_STATUSES = [
  'pending',
  'in_progress',
  'completed',
  'failed',
] as const;
export type PlanStatus = (typeof PLAN_STATUSES)[number];

/**
 * Período académico "AAAA-E": la etapa es 0 (verano), 1 (ciclo 1) o 2 (ciclo 2), como en
 * el historial de UTEC ("2026 - 1").
 */
export const PERIOD_PATTERN = /^(19|20)\d{2}-[0-2]$/;

/** Veces que se matriculó en el curso: 1 = primera, 2 = bica, 3 = trica… */
export const ENROLLMENT_MAX = 9;

export interface PlanEntry {
  /** Id de la entrada de la malla (curso o espacio de electivo). */
  entryId: string;
  status: PlanStatus;
  /** Período de la última matrícula (o en que se planea llevar). */
  period: string | null;
  enrollment: number;
  chosenCourseId?: string | null;
}

export interface StudyPlanProps {
  id: string;
  userId: string;
  curriculumId: string;
  /** Sube con cada cambio; sirve para detectar ediciones desde otro dispositivo. */
  revision: number;
  entries: PlanEntry[];
  /** Cuándo el estudiante activó la sincronización. */
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Plan personal sobre una malla, guardado en la cuenta solo porque el estudiante activó la
 * sincronización. Se reemplaza completo en cada guardado (es pequeño) y usa `revision` para
 * no pisar cambios hechos en otro dispositivo.
 */
export class StudyPlan {
  private constructor(private props: StudyPlanProps) {}

  static create(input: {
    id: string;
    userId: string;
    curriculumId: string;
    now: Date;
  }): StudyPlan {
    return new StudyPlan({
      ...input,
      revision: 0,
      entries: [],
      createdAt: input.now,
      updatedAt: input.now,
    });
  }

  static restore(props: StudyPlanProps): StudyPlan {
    return new StudyPlan(props);
  }

  get id() {
    return this.props.id;
  }
  get revision() {
    return this.props.revision;
  }

  /**
   * Reemplaza el plan. `baseRevision` es la versión que el cliente editó: si no coincide,
   * alguien lo cambió en otro dispositivo.
   */
  replace(
    entries: PlanEntry[],
    opts: {
      baseRevision: number;
      validEntryIds: Set<string>;
      now: Date;
      eligibility?: Map<string, Set<string>>;
      universityCourseIds?: Set<string>;
    },
  ): void {
    if (opts.baseRevision !== this.props.revision) {
      throw new PlanConflictError();
    }
    const seen = new Set<string>();
    const chosen = new Set<string>();
    const next: PlanEntry[] = [];
    for (const e of entries) {
      if (!opts.validEntryIds.has(e.entryId)) {
        throw new InvalidPlanError(
          'El plan incluye un curso que no está en la malla',
        );
      }
      if (seen.has(e.entryId)) {
        throw new InvalidPlanError('El plan repite un curso');
      }
      seen.add(e.entryId);
      if (e.chosenCourseId) {
        const allowed = opts.eligibility?.get(e.entryId);
        if (!allowed?.has(e.chosenCourseId))
          throw new InvalidPlanError(
            'El curso elegido no es válido para este espacio electivo',
          );
        if (chosen.has(e.chosenCourseId))
          throw new InvalidPlanError(
            'Un curso no puede llenar dos espacios electivos',
          );
        chosen.add(e.chosenCourseId);
      }
      if (!PLAN_STATUSES.includes(e.status)) {
        throw new InvalidPlanError('Estado de curso no válido');
      }
      const period = e.period?.trim() || null;
      if (period && !PERIOD_PATTERN.test(period)) {
        throw new InvalidPlanError(
          'El período debe ser año y etapa: 2026-0 (verano), 2026-1 o 2026-2',
        );
      }
      if (
        !Number.isInteger(e.enrollment) ||
        e.enrollment < 1 ||
        e.enrollment > ENROLLMENT_MAX
      ) {
        throw new InvalidPlanError(
          `Las veces matriculado van de 1 a ${ENROLLMENT_MAX}`,
        );
      }
      // Un curso pendiente sin período es el valor por defecto: no se guarda.
      if (e.status === 'pending' && !period && !e.chosenCourseId) continue;
      next.push({
        entryId: e.entryId,
        status: e.status,
        period,
        enrollment: e.enrollment,
        ...(e.chosenCourseId ? { chosenCourseId: e.chosenCourseId } : {}),
      });
    }
    this.props = {
      ...this.props,
      entries: next,
      revision: this.props.revision + 1,
      updatedAt: opts.now,
    };
  }

  snapshot(): StudyPlanProps {
    return { ...this.props, entries: [...this.props.entries] };
  }
}
