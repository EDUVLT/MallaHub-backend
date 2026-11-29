import type { Prisma } from '../../../../generated/prisma/client.js';
import type { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service.js';
import type {
  MyResource,
  ResourceRef,
  ReviewStats,
  ResourceFilters,
  ResourceQueries,
  ResourceSummary,
  ReviewItem,
} from '../../application/ports/resource-queries.js';
import type {
  Authorship,
  License,
  ResourceKind,
  ResourceStatus,
} from '../../domain/model/resource.js';

const SUMMARY_SELECT = {
  id: true,
  kind: true,
  title: true,
  description: true,
  period: true,
  language: true,
  authorName: true,
  authorship: true,
  license: true,
  source: true,
  instructorName: true,
  url: true,
  fileName: true,
  fileType: true,
  fileSize: true,
  createdAt: true,
  uploader: { select: { name: true, username: true } },
} satisfies Prisma.ResourceSelect;

type SummaryRow = Prisma.ResourceGetPayload<{ select: typeof SUMMARY_SELECT }>;

const COURSE_SELECT = {
  select: {
    id: true,
    code: true,
    name: true,
    university: { select: { shortName: true, name: true } },
  },
} as const;

function summary(row: SummaryRow): ResourceSummary {
  return {
    id: row.id,
    kind: row.kind as ResourceKind,
    title: row.title,
    description: row.description,
    period: row.period,
    language: row.language,
    authorName: row.authorName,
    authorship: row.authorship as Authorship,
    license: row.license as License | null,
    source: row.source,
    instructorName: row.instructorName,
    url: row.url,
    file:
      row.fileName && row.fileType && row.fileSize != null
        ? { name: row.fileName, contentType: row.fileType, size: row.fileSize }
        : null,
    uploadedBy: row.uploader
      ? row.uploader.username
        ? `@${row.uploader.username}`
        : row.uploader.name
      : 'Cuenta eliminada',
    createdAt: row.createdAt.toISOString(),
  };
}

export class PrismaResourceQueries implements ResourceQueries {
  constructor(private readonly prisma: PrismaService) {}

  async listForCourse(
    courseId: string,
    filters: ResourceFilters,
  ): Promise<ResourceSummary[]> {
    const rows = await this.prisma.resource.findMany({
      where: {
        courseId,
        status: 'approved',
        ...(filters.kind && { kind: filters.kind }),
        ...(filters.period && { period: filters.period }),
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
      select: SUMMARY_SELECT,
    });
    return rows.map(summary);
  }

  async listMine(userId: string): Promise<MyResource[]> {
    const rows = await this.prisma.resource.findMany({
      // Las subidas que nunca terminaron no le sirven al usuario.
      where: { uploaderId: userId, status: { not: 'uploading' } },
      orderBy: { createdAt: 'desc' },
      take: 200,
      select: {
        ...SUMMARY_SELECT,
        status: true,
        reviewNote: true,
        course: COURSE_SELECT,
      },
    });
    return rows.map((row) => ({
      ...summary(row),
      status: row.status as ResourceStatus,
      reviewNote: row.reviewNote,
      course: {
        id: row.course.id,
        code: row.course.code,
        name: row.course.name,
      },
    }));
  }

  async findRef(id: string): Promise<ResourceRef | null> {
    const row = await this.prisma.resource.findUnique({
      where: { id },
      select: {
        id: true,
        title: true,
        status: true,
        course: { select: { id: true, name: true } },
      },
    });
    return row ? { ...row, status: row.status as ResourceStatus } : null;
  }

  async reviewStats(since: Date): Promise<ReviewStats> {
    const [pending, reviewed] = await Promise.all([
      this.prisma.resource.count({ where: { status: 'pending' } }),
      this.prisma.resource.findMany({
        where: {
          status: { in: ['approved', 'rejected'] },
          reviewedAt: { gte: since },
        },
        select: { createdAt: true, reviewedAt: true },
        take: 5000,
      }),
    ]);
    const hours = reviewed.flatMap((r) =>
      r.reviewedAt
        ? [(r.reviewedAt.getTime() - r.createdAt.getTime()) / 3_600_000]
        : [],
    );
    return {
      pending,
      reviewed: hours.length,
      avgReviewHours: hours.length
        ? hours.reduce((a, b) => a + b, 0) / hours.length
        : null,
    };
  }

  async abandonedUploads(
    before: Date,
    limit: number,
  ): Promise<{ id: string; fileKey: string | null }[]> {
    return this.prisma.resource.findMany({
      where: { status: 'uploading', createdAt: { lt: before } },
      orderBy: { createdAt: 'asc' },
      take: limit,
      select: { id: true, fileKey: true },
    });
  }

  async knownFileKeys(keys: string[]): Promise<Set<string>> {
    if (keys.length === 0) return new Set();
    const rows = await this.prisma.resource.findMany({
      where: { fileKey: { in: keys } },
      select: { fileKey: true },
    });
    return new Set(rows.flatMap((r) => (r.fileKey ? [r.fileKey] : [])));
  }

  async listPending(): Promise<ReviewItem[]> {
    const rows = await this.prisma.resource.findMany({
      where: { status: 'pending' },
      orderBy: { createdAt: 'asc' },
      take: 100,
      select: {
        ...SUMMARY_SELECT,
        permissionEvidence: true,
        course: COURSE_SELECT,
        uploader: {
          select: {
            id: true,
            name: true,
            username: true,
            studentVerification: { select: { id: true } },
          },
        },
      },
    });
    return rows.map((row) => ({
      ...summary(row),
      permissionEvidence: row.permissionEvidence,
      course: {
        id: row.course.id,
        code: row.course.code,
        name: row.course.name,
        university:
          row.course.university.shortName ?? row.course.university.name,
      },
      uploader: row.uploader
        ? {
            id: row.uploader.id,
            name: row.uploader.username
              ? `@${row.uploader.username}`
              : row.uploader.name,
            isVerifiedStudent: row.uploader.studentVerification !== null,
          }
        : { id: '', name: 'Cuenta eliminada', isVerifiedStudent: false },
    }));
  }
}
