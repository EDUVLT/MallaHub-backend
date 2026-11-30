import type { Clock } from '../../../../shared/application/ports/clock.js';
import type { IdGenerator } from '../../../../shared/domain/id-generator.js';
import {
  DuplicateReportError,
  ReportNotFoundError,
  ReportTargetNotFoundError,
} from '../../domain/errors/moderation.errors.js';
import type { ModerationEntry } from '../../domain/model/moderation-entry.js';
import {
  Report,
  type ReportOutcome,
  type ReportReason,
  type ReportTarget,
} from '../../domain/model/report.js';
import type {
  ModerationLog,
  ReportRepository,
} from '../../domain/ports/moderation.ports.js';
import type {
  DiscussionDecisions,
  ReportTargets,
  ResourceDecisions,
} from '../ports/external.js';

export interface SubmitReportInput {
  targetType: ReportTarget;
  targetId: string;
  reason: ReportReason;
  details: string;
  contactEmail?: string | null;
}

/** Cualquiera puede reportar, con o sin cuenta (p. ej. un docente que pide un retiro). */
export class SubmitReport {
  constructor(
    private readonly reports: ReportRepository,
    private readonly targets: ReportTargets,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(
    reporterId: string | null,
    input: SubmitReportInput,
  ): Promise<{ id: string }> {
    const target = await this.targets.find(input.targetType, input.targetId);
    if (!target) throw new ReportTargetNotFoundError();
    if (
      reporterId &&
      (await this.reports.hasOpenFrom(
        reporterId,
        input.targetType,
        input.targetId,
      ))
    ) {
      throw new DuplicateReportError();
    }

    const report = Report.create({
      id: this.ids.next(),
      target: { type: input.targetType, id: input.targetId, ...target },
      reason: input.reason,
      details: input.details,
      reporterId,
      contactEmail: input.contactEmail,
      now: this.clock.now(),
    });
    await this.reports.save(report);
    return { id: report.id };
  }
}

/**
 * Resuelve un reporte y, con él, los demás abiertos sobre lo mismo. Si el resultado es
 * retirar, retira el recurso (si no lo estaba). Todo queda en el historial.
 */
export class ResolveReport {
  constructor(
    private readonly reports: ReportRepository,
    private readonly decisions: ResourceDecisions,
    private readonly discussions: DiscussionDecisions,
    private readonly log: ModerationLog,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(
    moderatorId: string,
    reportId: string,
    outcome: ReportOutcome,
    note: string | null,
  ): Promise<{ resolved: number }> {
    const report = await this.reports.findById(reportId);
    if (!report) throw new ReportNotFoundError(reportId);
    const now = this.clock.now();
    // Valida el estado y el resultado antes de tocar el recurso.
    report.resolve(moderatorId, outcome, note, now);

    const entry = (
      action: ModerationEntry['action'],
      text: string | null,
    ): ModerationEntry => ({
      id: this.ids.next(),
      actorId: moderatorId,
      action,
      targetType: report.targetType,
      targetId: report.targetId,
      targetLabel: report.targetLabel,
      note: text,
      at: now,
    });

    if (outcome === 'withdrawn') {
      const type = report.targetType;
      if (type === 'thread' || type === 'reply') {
        const removed = await this.discussions.remove(
          moderatorId,
          type,
          report.targetId,
          note?.trim() || null,
        );
        if (removed) await this.log.append(entry(`${type}.removed`, note));
      } else {
        const withdrawn = await this.decisions.withdraw(
          moderatorId,
          report.targetId,
          note?.trim() || 'Retirado tras un reporte',
        );
        if (withdrawn) await this.log.append(entry('resource.withdrawn', note));
      }
    }

    const others = (
      await this.reports.findOpenFor(report.targetType, report.targetId)
    ).filter((r) => r.id !== report.id);
    for (const other of others) other.resolve(moderatorId, outcome, note, now);
    for (const r of [report, ...others]) await this.reports.save(r);

    const count = others.length + 1;
    await this.log.append(
      entry(
        'report.resolved',
        [OUTCOME_TEXT[outcome], count > 1 ? `(${count} reportes)` : null, note]
          .filter(Boolean)
          .join(' · '),
      ),
    );
    return { resolved: count };
  }
}

const OUTCOME_TEXT: Record<ReportOutcome, string> = {
  withdrawn: 'Retirado',
  corrected: 'Corregido',
  dismissed: 'Descartado',
};
