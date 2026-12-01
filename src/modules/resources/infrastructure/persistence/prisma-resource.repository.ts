import type { Resource as ResourceRow } from '../../../../generated/prisma/client.js';
import type { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service.js';
import {
  type Authorship,
  type License,
  Resource,
  type ResourceKind,
  type ResourceStatus,
} from '../../domain/model/resource.js';
import type { ResourceRepository } from '../../domain/ports/resource.repository.js';

export class PrismaResourceRepository implements ResourceRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: string): Promise<Resource | null> {
    const row = await this.prisma.resource.findUnique({ where: { id } });
    return row ? toDomain(row) : null;
  }

  async save(resource: Resource): Promise<void> {
    const p = resource.snapshot();
    const data = {
      courseId: p.courseId,
      curriculumId: p.curriculumId,
      uploaderId: p.uploaderId || null,
      kind: p.kind,
      title: p.title,
      description: p.description,
      period: p.period,
      language: p.language,
      authorName: p.authorName,
      authorship: p.authorship,
      license: p.license,
      source: p.source,
      instructorName: p.instructorName,
      permissionEvidence: p.permissionEvidence,
      url: p.url,
      fileKey: p.file?.key ?? null,
      fileName: p.file?.name ?? null,
      fileType: p.file?.contentType ?? null,
      fileSize: p.file?.size ?? null,
      status: p.status,
      reviewerId: p.review?.reviewerId ?? null,
      reviewedAt: p.review?.at ?? null,
      reviewNote: p.review?.note ?? null,
    };
    await this.prisma.resource.upsert({
      where: { id: resource.id },
      create: { id: resource.id, createdAt: p.createdAt, ...data },
      update: data,
    });
  }

  async delete(id: string): Promise<void> {
    await this.prisma.resource.deleteMany({ where: { id } });
  }
}

function toDomain(row: ResourceRow): Resource {
  return Resource.restore(row.id, {
    courseId: row.courseId,
    curriculumId: row.curriculumId,
    uploaderId: row.uploaderId ?? '',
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
    permissionEvidence: row.permissionEvidence,
    url: row.url,
    file:
      row.fileKey && row.fileName && row.fileType && row.fileSize != null
        ? {
            key: row.fileKey,
            name: row.fileName,
            contentType: row.fileType,
            size: row.fileSize,
          }
        : null,
    status: row.status as ResourceStatus,
    review:
      row.reviewerId && row.reviewedAt
        ? {
            reviewerId: row.reviewerId,
            at: row.reviewedAt,
            note: row.reviewNote,
          }
        : null,
    createdAt: row.createdAt,
  });
}
