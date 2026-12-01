import type { Prisma } from '../../../../generated/prisma/client.js';
import type { IdGenerator } from '../../../../shared/domain/id-generator.js';
import type { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service.js';
import type { CourseMergePreview } from '../../application/ports/course-merge.js';
import { CourseMergeRepository } from '../../application/ports/course-merge.js';
import {
  courseNotFound,
  CourseMergeConflictError,
  InvalidAcademicDataError,
} from '../../domain/errors/academic.errors.js';
import { courseMergeConflicts } from '../../domain/model/course-merge.js';

type Database = Prisma.TransactionClient;

const OPTION_GROUP = {
  select: {
    name: true,
    curriculumId: true,
    curriculum: { select: { name: true, program: { select: { name: true } } } },
  },
} as const;

/** Coordinador de persistencia: las FK de recursos, debates y planes cambian juntas. */
export class PrismaCourseMergeRepository extends CourseMergeRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ids: IdGenerator,
  ) {
    super();
  }

  private async inspect(
    db: Database,
    sourceId: string,
    destinationId: string,
  ): Promise<CourseMergePreview> {
    if (sourceId === destinationId)
      throw new InvalidAcademicDataError('Elige dos cursos distintos');
    const source = await db.course.findUnique({
      where: { id: sourceId },
      include: {
        entries: { include: { curriculum: { include: { program: true } } } },
        electiveOptions: { include: { group: OPTION_GROUP } },
        concentrationCourses: true,
      },
    });
    const destination = await db.course.findUnique({
      where: { id: destinationId },
      include: {
        entries: { include: { curriculum: { include: { program: true } } } },
        electiveOptions: { include: { group: OPTION_GROUP } },
        concentrationCourses: true,
      },
    });
    if (!source) throw courseNotFound(sourceId);
    if (!destination) throw courseNotFound(destinationId);
    const sourceGroups = new Set(
      source.electiveOptions.map((item) => item.groupId),
    );
    const destinationGroups = new Set(
      destination.electiveOptions.map((item) => item.groupId),
    );
    const destinationConcentrations = new Set(
      destination.concentrationCourses.map((item) => item.concentrationId),
    );
    const sourceCurricula = source.entries.map((item) => ({
      id: item.curriculumId,
      name: `${item.curriculum.program.name} · ${item.curriculum.name}`,
    }));
    const conflicts = courseMergeConflicts(
      source.universityId,
      destination.universityId,
      sourceCurricula,
      destination.entries.map((item) => ({ id: item.curriculumId })),
    );
    // Un curso obligatorio no puede ser opción de electivo en la misma malla.
    const requiredIn = (entries: typeof source.entries) =>
      new Set(entries.map((item) => item.curriculumId));
    const sourceRequired = requiredIn(source.entries);
    const destinationRequired = requiredIn(destination.entries);
    for (const option of [
      ...source.electiveOptions.filter((o) =>
        destinationRequired.has(o.group.curriculumId),
      ),
      ...destination.electiveOptions.filter((o) =>
        sourceRequired.has(o.group.curriculumId),
      ),
    ]) {
      const c = option.group.curriculum;
      const label = `${c.program.name} · ${c.name} (en una es opción de «${option.group.name}» y en la otra está en la malla)`;
      if (!conflicts.includes(label)) conflicts.push(label);
    }
    // PGlite y los clientes de una transacción comparten conexión: consultas en serie.
    const proposals = await db.electiveProposal.count({
      where: { courseId: sourceId },
    });
    const resources = await db.resource.count({
      where: { courseId: sourceId },
    });
    const resourcesWithoutCurriculum = await db.resource.count({
      where: {
        courseId: sourceId,
        curriculumId: { not: null },
        curriculum: {
          entries: { none: { courseId: { in: [sourceId, destinationId] } } },
        },
      },
    });
    const resourceVotes = await db.resourceVote.count({
      where: { resource: { courseId: sourceId } },
    });
    const threads = await db.discussionThread.count({
      where: { courseId: sourceId },
    });
    const replies = await db.discussionReply.count({
      where: { thread: { courseId: sourceId } },
    });
    const chosenPlanEntries = await db.studyPlanEntry.count({
      where: { chosenCourseId: sourceId },
    });
    const reports = await db.report.count({
      where: { targetType: 'course', targetId: sourceId },
    });
    return {
      source: { id: source.id, code: source.code, name: source.name },
      destination: {
        id: destination.id,
        code: destination.code,
        name: destination.name,
      },
      curricula: sourceCurricula,
      electiveOptions: sourceGroups.size,
      duplicateOptions: [...sourceGroups].filter((id) =>
        destinationGroups.has(id),
      ).length,
      concentrationCourses: source.concentrationCourses.length,
      duplicateConcentrations: source.concentrationCourses.filter((item) =>
        destinationConcentrations.has(item.concentrationId),
      ).length,
      proposals,
      resources,
      resourcesWithoutCurriculum,
      resourceVotes,
      threads,
      replies,
      chosenPlanEntries,
      reports,
      conflicts,
    };
  }

  preview(sourceId: string, destinationId: string) {
    return this.inspect(this.prisma, sourceId, destinationId);
  }

  merge(sourceId: string, destinationId: string, actorId: string) {
    return this.prisma.$transaction(
      async (tx) => {
        const preview = await this.inspect(tx, sourceId, destinationId);
        if (preview.conflicts.length)
          throw new CourseMergeConflictError(preview.conflicts);
        const duplicateOptions = await tx.electiveOption.findMany({
          where: {
            courseId: sourceId,
            group: { options: { some: { courseId: destinationId } } },
          },
          select: { id: true },
        });
        if (duplicateOptions.length)
          await tx.electiveOption.deleteMany({
            where: { id: { in: duplicateOptions.map((item) => item.id) } },
          });
        await tx.electiveOption.updateMany({
          where: { courseId: sourceId },
          data: { courseId: destinationId },
        });
        const duplicates = await tx.concentrationCourse.findMany({
          where: {
            courseId: sourceId,
            concentration: { courses: { some: { courseId: destinationId } } },
          },
          select: { concentrationId: true },
        });
        if (duplicates.length)
          await tx.concentrationCourse.deleteMany({
            where: {
              courseId: sourceId,
              concentrationId: {
                in: duplicates.map((item) => item.concentrationId),
              },
            },
          });
        await tx.concentrationCourse.updateMany({
          where: { courseId: sourceId },
          data: { courseId: destinationId },
        });
        await tx.curriculumCourse.updateMany({
          where: { courseId: sourceId },
          data: { courseId: destinationId },
        });
        await tx.electiveProposal.updateMany({
          where: { courseId: sourceId },
          data: {
            courseId: destinationId,
            courseName: preview.destination.name,
            courseCode: preview.destination.code,
          },
        });
        await tx.resource.updateMany({
          where: {
            courseId: sourceId,
            curriculumId: { not: null },
            curriculum: { entries: { none: { courseId: destinationId } } },
          },
          data: { curriculumId: null },
        });
        await tx.resource.updateMany({
          where: { courseId: sourceId },
          data: { courseId: destinationId },
        });
        await tx.discussionThread.updateMany({
          where: { courseId: sourceId },
          data: { courseId: destinationId },
        });
        // Si un plan ya eligió el destino en otro espacio, el curso quedaría repetido y el
        // plan dejaría de validar: se quita la elección del origen (y la fila si queda vacía).
        const clashing = await tx.studyPlanEntry.findMany({
          where: {
            chosenCourseId: sourceId,
            plan: { entries: { some: { chosenCourseId: destinationId } } },
          },
          select: { planId: true, entryId: true, status: true, period: true },
        });
        for (const row of clashing) {
          const key = {
            planId_entryId: { planId: row.planId, entryId: row.entryId },
          };
          if (row.status === 'pending' && !row.period)
            await tx.studyPlanEntry.delete({ where: key });
          else
            await tx.studyPlanEntry.update({
              where: key,
              data: { chosenCourseId: null },
            });
        }
        await tx.studyPlanEntry.updateMany({
          where: { chosenCourseId: sourceId },
          data: { chosenCourseId: destinationId },
        });
        await tx.report.updateMany({
          where: { targetType: 'course', targetId: sourceId },
          data: {
            targetId: destinationId,
            targetLabel: preview.destination.name,
            targetPath: `/cursos/${destinationId}`,
          },
        });
        await tx.courseMerge.create({
          data: {
            id: this.ids.next(),
            sourceId,
            destinationId,
            sourceCode: preview.source.code,
            sourceName: preview.source.name,
            destinationCode: preview.destination.code,
            destinationName: preview.destination.name,
            actorId,
          },
        });
        await tx.course.delete({ where: { id: sourceId } });
        return preview;
      },
      { isolationLevel: 'Serializable', timeout: 20_000 },
    );
  }
}
