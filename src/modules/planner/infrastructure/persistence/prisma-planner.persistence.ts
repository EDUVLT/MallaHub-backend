import type { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service.js';
import type {
  MyPlanSummary,
  PlannerQueries,
} from '../../application/ports/planner-queries.js';
import { PlanConflictError } from '../../domain/errors/planner.errors.js';
import { type PlanStatus, StudyPlan } from '../../domain/model/study-plan.js';
import type { StudyPlanRepository } from '../../domain/ports/study-plan.repository.js';

export class PrismaStudyPlanRepository implements StudyPlanRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findFor(userId: string, curriculumId: string) {
    const row = await this.prisma.studyPlan.findUnique({
      where: { userId_curriculumId: { userId, curriculumId } },
      include: { entries: true },
    });
    if (!row) return null;
    return StudyPlan.restore({
      id: row.id,
      userId: row.userId,
      curriculumId: row.curriculumId,
      revision: row.revision,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      entries: row.entries.map((e) => ({
        entryId: e.entryId,
        status: e.status as PlanStatus,
        period: e.period,
        enrollment: e.enrollment,
        chosenCourseId: e.chosenCourseId,
      })),
    });
  }

  async save(plan: StudyPlan, expectedRevision: number | null): Promise<void> {
    const p = plan.snapshot();
    await this.prisma.$transaction(async (tx) => {
      if (expectedRevision === null) {
        // Dos dispositivos activando a la vez: el segundo choca con la clave única.
        const { count } = await tx.studyPlan.createMany({
          data: [
            {
              id: p.id,
              userId: p.userId,
              curriculumId: p.curriculumId,
              revision: p.revision,
              createdAt: p.createdAt,
              updatedAt: p.updatedAt,
            },
          ],
          skipDuplicates: true,
        });
        if (count === 0) throw new PlanConflictError();
      } else {
        // Bloqueo optimista: solo si nadie lo cambió desde que se leyó.
        const { count } = await tx.studyPlan.updateMany({
          where: { id: p.id, revision: expectedRevision },
          data: { revision: p.revision, updatedAt: p.updatedAt },
        });
        if (count === 0) throw new PlanConflictError();
        await tx.studyPlanEntry.deleteMany({ where: { planId: p.id } });
      }
      if (p.entries.length) {
        await tx.studyPlanEntry.createMany({
          data: p.entries.map((e) => ({ planId: p.id, ...e })),
        });
      }
    });
  }

  async delete(userId: string, curriculumId: string): Promise<boolean> {
    const { count } = await this.prisma.studyPlan.deleteMany({
      where: { userId, curriculumId },
    });
    return count > 0;
  }
}

export class PrismaPlannerQueries implements PlannerQueries {
  constructor(private readonly prisma: PrismaService) {}

  async listMine(userId: string): Promise<MyPlanSummary[]> {
    const rows = await this.prisma.studyPlan.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
      include: {
        entries: { select: { status: true } },
        curriculum: {
          select: {
            slug: true,
            name: true,
            _count: { select: { entries: true } },
            program: {
              select: {
                slug: true,
                name: true,
                university: {
                  select: { slug: true, name: true, shortName: true },
                },
              },
            },
          },
        },
      },
    });
    return rows.map((r) => {
      const c = r.curriculum;
      const u = c.program.university;
      return {
        curriculumId: r.curriculumId,
        label: `${c.program.name} · ${c.name} · ${u.shortName ?? u.name}`,
        path: `/universidades/${u.slug}/${c.program.slug}/${c.slug}`,
        revision: r.revision,
        updatedAt: r.updatedAt.toISOString(),
        completed: r.entries.filter((e) => e.status === 'completed').length,
        inProgress: r.entries.filter((e) => e.status === 'in_progress').length,
        failed: r.entries.filter((e) => e.status === 'failed').length,
        total: c._count.entries,
      };
    });
  }
}
