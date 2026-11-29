import type { ModerationEntry } from '../model/moderation-entry.js';
import type { Report, ReportTarget } from '../model/report.js';

export abstract class ReportRepository {
  abstract findById(id: string): Promise<Report | null>;
  abstract save(report: Report): Promise<void>;
  /** Reportes abiertos sobre un mismo objetivo. */
  abstract findOpenFor(type: ReportTarget, id: string): Promise<Report[]>;
  abstract hasOpenFrom(
    reporterId: string,
    type: ReportTarget,
    id: string,
  ): Promise<boolean>;
}

/** Historial de moderación: solo se agregan entradas, nunca se editan. */
export abstract class ModerationLog {
  abstract append(entry: ModerationEntry): Promise<void>;
}
