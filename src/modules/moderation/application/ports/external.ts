import type { ReportTarget } from '../../domain/model/report.js';

/** Lo reportable, visto desde moderación. */
export interface TargetInfo {
  label: string;
  /** Ruta en la web para revisarlo. */
  path: string;
}

/** Busca objetivos de reportes en academic y resources. Solo lo público es reportable. */
export abstract class ReportTargets {
  abstract find(type: ReportTarget, id: string): Promise<TargetInfo | null>;
}

/** Decisiones sobre recursos (las aplica el módulo resources). */
export abstract class ResourceDecisions {
  abstract approve(moderatorId: string, id: string): Promise<TargetInfo>;
  abstract reject(
    moderatorId: string,
    id: string,
    note: string,
  ): Promise<TargetInfo>;
  /** Devuelve null si ya estaba retirado. */
  abstract withdraw(
    moderatorId: string,
    id: string,
    note: string,
  ): Promise<TargetInfo | null>;
  abstract restore(moderatorId: string, id: string): Promise<TargetInfo>;
  abstract stats(since: Date): Promise<{
    pending: number;
    reviewed: number;
    avgReviewHours: number | null;
  }>;
}
