import {
  InvalidPlanError,
  PlanConflictError,
} from '../errors/planner.errors.js';

/** Estado de un curso en el plan. «Pendiente» es el valor por defecto. */
export const PLAN_STATUSES = ['pending', 'in_progress', 'completed'] as const;
export type PlanStatus = (typeof PLAN_STATUSES)[number];

/** Período en que el estudiante ubica el curso: texto libre corto ("2026-1", "Verano"). */
export const PERIOD_MAX = 20;

export interface PlanEntry {
  /** Id de la entrada de la malla (curso o espacio de electivo). */
  entryId: string;
  status: PlanStatus;
  period: string | null;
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
    opts: { baseRevision: number; validEntryIds: Set<string>; now: Date },
  ): void {
    if (opts.baseRevision !== this.props.revision) {
      throw new PlanConflictError();
    }
    const seen = new Set<string>();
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
      if (!PLAN_STATUSES.includes(e.status)) {
        throw new InvalidPlanError('Estado de curso no válido');
      }
      const period = e.period?.trim() || null;
      if (period && period.length > PERIOD_MAX) {
        throw new InvalidPlanError(
          `El período admite máximo ${PERIOD_MAX} caracteres`,
        );
      }
      // Un curso pendiente sin período es el valor por defecto: no se guarda.
      if (e.status === 'pending' && !period) continue;
      next.push({ entryId: e.entryId, status: e.status, period });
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
