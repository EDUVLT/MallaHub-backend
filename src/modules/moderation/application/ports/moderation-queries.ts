import type { ModerationAction } from '../../domain/model/moderation-entry.js';
import type { ReportReason, ReportTarget } from '../../domain/model/report.js';

export interface OpenReport {
  id: string;
  target: { type: ReportTarget; id: string; label: string; path: string };
  reason: ReportReason;
  details: string;
  /** Nombre de usuario de quien reporta, o null si no tiene cuenta. */
  reporter: string | null;
  contactEmail: string | null;
  /** Reportes abiertos sobre el mismo objetivo (incluido este). */
  openOnTarget: number;
  createdAt: string;
}

export interface HistoryEntry {
  id: string;
  curriculum: { id: string; name: string; slug: string } | null;
  action: ModerationAction;
  actor: string;
  target: { type: ReportTarget; id: string; label: string };
  note: string | null;
  at: string;
}

export interface ReportStats {
  open: number;
  resolved: number;
  avgResolutionHours: number | null;
}

export interface ReviewStats {
  reviewed: number;
  avgReviewHours: number | null;
}

export abstract class ModerationQueries {
  /** Reportes abiertos, los más antiguos primero. */
  abstract openReports(): Promise<OpenReport[]>;
  abstract history(filters: {
    targetId?: string;
    limit: number;
  }): Promise<HistoryEntry[]>;
  abstract reportStats(since: Date): Promise<ReportStats>;
  /**
   * Recursos revisados por primera vez desde `since` y tiempo promedio entre el envío y esa
   * primera decisión (un retiro o restauración posterior no la cambia).
   */
  abstract reviewStats(since: Date): Promise<ReviewStats>;
}
