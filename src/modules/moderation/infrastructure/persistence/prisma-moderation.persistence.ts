import type { Report as ReportRow } from '../../../../generated/prisma/client.js';
import type { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service.js';
import type {
  HistoryEntry,
  ModerationQueries,
  OpenReport,
  ReportStats,
  ReviewStats,
} from '../../application/ports/moderation-queries.js';
import type {
  ModerationAction,
  ModerationEntry,
} from '../../domain/model/moderation-entry.js';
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

export class PrismaReportRepository implements ReportRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: string): Promise<Report | null> {
    const row = await this.prisma.report.findUnique({ where: { id } });
    return row ? toDomain(row) : null;
  }

  async findOpenFor(type: ReportTarget, id: string): Promise<Report[]> {
    const rows = await this.prisma.report.findMany({
      where: { targetType: type, targetId: id, status: 'open' },
    });
    return rows.map(toDomain);
  }

  async hasOpenFrom(
    reporterId: string,
    type: ReportTarget,
    id: string,
  ): Promise<boolean> {
    const count = await this.prisma.report.count({
      where: { reporterId, targetType: type, targetId: id, status: 'open' },
    });
    return count > 0;
  }

  async save(report: Report): Promise<void> {
    const p = report.snapshot();
    const data = {
      targetType: p.targetType,
      targetId: p.targetId,
      targetLabel: p.targetLabel,
      targetPath: p.targetPath,
      reason: p.reason,
      details: p.details,
      reporterId: p.reporterId,
      contactEmail: p.contactEmail,
      status: p.status,
      outcome: p.resolution?.outcome ?? null,
      resolverId: p.resolution?.moderatorId ?? null,
      resolvedAt: p.resolution?.at ?? null,
      resolutionNote: p.resolution?.note ?? null,
    };
    await this.prisma.report.upsert({
      where: { id: report.id },
      create: { id: report.id, createdAt: p.createdAt, ...data },
      update: data,
    });
  }
}

function toDomain(row: ReportRow): Report {
  return Report.restore(row.id, {
    targetType: row.targetType as ReportTarget,
    targetId: row.targetId,
    targetLabel: row.targetLabel,
    targetPath: row.targetPath,
    reason: row.reason as ReportReason,
    details: row.details,
    reporterId: row.reporterId,
    contactEmail: row.contactEmail,
    status: row.status === 'resolved' ? 'resolved' : 'open',
    resolution:
      row.outcome && row.resolverId && row.resolvedAt
        ? {
            moderatorId: row.resolverId,
            outcome: row.outcome as ReportOutcome,
            note: row.resolutionNote,
            at: row.resolvedAt,
          }
        : null,
    createdAt: row.createdAt,
  });
}

export class PrismaModerationLog implements ModerationLog {
  constructor(private readonly prisma: PrismaService) {}

  async append(entry: ModerationEntry): Promise<void> {
    await this.prisma.moderationEntry.create({
      data: {
        id: entry.id,
        actorId: entry.actorId,
        action: entry.action,
        targetType: entry.targetType,
        targetId: entry.targetId,
        targetLabel: entry.targetLabel,
        note: entry.note,
        createdAt: entry.at,
      },
    });
  }
}

const handle = (u: { username: string | null; name: string } | null) =>
  u ? (u.username ? `@${u.username}` : u.name) : null;

export class PrismaModerationQueries implements ModerationQueries {
  constructor(private readonly prisma: PrismaService) {}

  async openReports(): Promise<OpenReport[]> {
    const rows = await this.prisma.report.findMany({
      where: { status: 'open' },
      orderBy: { createdAt: 'asc' },
      take: 200,
      include: { reporter: { select: { username: true, name: true } } },
    });
    const counts = new Map<string, number>();
    for (const r of rows) {
      const key = `${r.targetType}:${r.targetId}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return rows.map((r) => ({
      id: r.id,
      target: {
        type: r.targetType as ReportTarget,
        id: r.targetId,
        label: r.targetLabel,
        path: r.targetPath,
      },
      reason: r.reason as ReportReason,
      details: r.details,
      reporter: handle(r.reporter),
      contactEmail: r.contactEmail,
      openOnTarget: counts.get(`${r.targetType}:${r.targetId}`) ?? 1,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async history(filters: {
    targetId?: string;
    limit: number;
  }): Promise<HistoryEntry[]> {
    const rows = await this.prisma.moderationEntry.findMany({
      where: filters.targetId ? { targetId: filters.targetId } : {},
      orderBy: [{ createdAt: 'desc' }, { seq: 'desc' }],
      take: filters.limit,
      include: { actor: { select: { username: true, name: true } } },
    });
    const resourceIds = [
      ...new Set(
        rows
          .filter((row) => row.targetType === 'resource')
          .map((row) => row.targetId),
      ),
    ];
    const resources = resourceIds.length
      ? await this.prisma.resource.findMany({
          where: { id: { in: resourceIds } },
          select: {
            id: true,
            curriculum: { select: { id: true, name: true, slug: true } },
          },
        })
      : [];
    const curriculumByResource = new Map(
      resources.map((resource) => [resource.id, resource.curriculum]),
    );
    return rows.map((r) => ({
      id: r.id,
      curriculum:
        r.targetType === 'resource'
          ? (curriculumByResource.get(r.targetId) ?? null)
          : null,
      action: r.action as ModerationAction,
      actor: handle(r.actor) ?? 'Cuenta eliminada',
      target: {
        type: r.targetType as ReportTarget,
        id: r.targetId,
        label: r.targetLabel,
      },
      note: r.note,
      at: r.createdAt.toISOString(),
    }));
  }

  async reportStats(since: Date): Promise<ReportStats> {
    const [open, resolved] = await Promise.all([
      this.prisma.report.count({ where: { status: 'open' } }),
      this.prisma.report.findMany({
        where: { status: 'resolved', resolvedAt: { gte: since } },
        select: { createdAt: true, resolvedAt: true },
        take: 5000,
      }),
    ]);
    const hours = resolved.flatMap((r) =>
      r.resolvedAt
        ? [(r.resolvedAt.getTime() - r.createdAt.getTime()) / 3_600_000]
        : [],
    );
    return {
      open,
      resolved: hours.length,
      avgResolutionHours: hours.length
        ? hours.reduce((a, b) => a + b, 0) / hours.length
        : null,
    };
  }

  async reviewStats(since: Date): Promise<ReviewStats> {
    const [row] = await this.prisma.$queryRaw<
      { reviewed: number; hours: number | null }[]
    >`
      SELECT count(*)::int AS reviewed,
             avg(extract(epoch FROM (f.at - r."createdAt")) / 3600)::float AS hours
      FROM (
        SELECT DISTINCT ON ("targetId") "targetId", "createdAt" AS at
        FROM moderation_entry
        WHERE action IN ('resource.approved', 'resource.rejected')
        ORDER BY "targetId", "createdAt", seq
      ) f
      JOIN resource r ON r.id = f."targetId"
      WHERE f.at >= ${since}`;
    return { reviewed: row?.reviewed ?? 0, avgReviewHours: row?.hours ?? null };
  }
}
