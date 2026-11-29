import type { Clock } from '../../../../shared/application/ports/clock.js';
import type { IdGenerator } from '../../../../shared/domain/id-generator.js';
import type { ModerationAction } from '../../domain/model/moderation-entry.js';
import type { ModerationLog } from '../../domain/ports/moderation.ports.js';
import type { ResourceDecisions, TargetInfo } from '../ports/external.js';
import type { ModerationQueries } from '../ports/moderation-queries.js';

/** Decisiones sobre un recurso, cada una registrada en el historial. */
export class ModerateResource {
  constructor(
    private readonly decisions: ResourceDecisions,
    private readonly log: ModerationLog,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async approve(moderatorId: string, id: string): Promise<void> {
    const info = await this.decisions.approve(moderatorId, id);
    await this.record(moderatorId, id, 'resource.approved', info, null);
  }

  async reject(moderatorId: string, id: string, note: string): Promise<void> {
    const info = await this.decisions.reject(moderatorId, id, note);
    await this.record(moderatorId, id, 'resource.rejected', info, note);
  }

  async withdraw(moderatorId: string, id: string, note: string): Promise<void> {
    const info = await this.decisions.withdraw(moderatorId, id, note);
    if (info)
      await this.record(moderatorId, id, 'resource.withdrawn', info, note);
  }

  async restore(moderatorId: string, id: string): Promise<void> {
    const info = await this.decisions.restore(moderatorId, id);
    await this.record(moderatorId, id, 'resource.restored', info, null);
  }

  private record(
    actorId: string,
    targetId: string,
    action: ModerationAction,
    info: TargetInfo,
    note: string | null,
  ) {
    return this.log.append({
      id: this.ids.next(),
      actorId,
      action,
      targetType: 'resource',
      targetId,
      targetLabel: info.label,
      note: note?.trim() || null,
      at: this.clock.now(),
    });
  }
}

export interface ModerationSummary {
  pendingResources: number;
  openReports: number;
  /** Últimos 30 días. */
  reviewed: number;
  avgReviewHours: number | null;
  resolvedReports: number;
  avgResolutionHours: number | null;
}

/** Indicadores de la propuesta: pendientes, reportes y tiempos de respuesta (30 días). */
export class GetModerationSummary {
  constructor(
    private readonly decisions: ResourceDecisions,
    private readonly queries: ModerationQueries,
    private readonly clock: Clock,
  ) {}

  async execute(): Promise<ModerationSummary> {
    const since = new Date(this.clock.now().getTime() - 30 * 86_400_000);
    const [pending, reviews, reports] = await Promise.all([
      this.decisions.countPending(),
      this.queries.reviewStats(since),
      this.queries.reportStats(since),
    ]);
    return {
      pendingResources: pending,
      openReports: reports.open,
      reviewed: reviews.reviewed,
      avgReviewHours: reviews.avgReviewHours,
      resolvedReports: reports.resolved,
      avgResolutionHours: reports.avgResolutionHours,
    };
  }
}
