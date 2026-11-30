import type { Prisma } from '../../../../generated/prisma/client.js';
import type { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service.js';
import type {
  ElectiveProposalQueries,
  ProposalView,
} from '../../application/ports/elective-proposals.js';
import {
  ElectiveProposal,
  type ProposalStatus,
} from '../../domain/model/elective-proposal.js';
import type { ElectiveProposalRepository } from '../../domain/ports/elective-proposal.repository.js';

export class PrismaElectiveProposalRepository implements ElectiveProposalRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: string): Promise<ElectiveProposal | null> {
    const row = await this.prisma.electiveProposal.findUnique({
      where: { id },
    });
    return row
      ? ElectiveProposal.restore(row.id, {
          curriculumId: row.curriculumId,
          groupId: row.groupId,
          courseId: row.courseId,
          courseName: row.courseName,
          courseCode: row.courseCode,
          note: row.note,
          status: row.status as ProposalStatus,
          proposerId: row.proposerId,
          reviewerId: row.reviewerId,
          reviewNote: row.reviewNote,
          reviewedAt: row.reviewedAt,
          createdAt: row.createdAt,
        })
      : null;
  }

  async save(p: ElectiveProposal): Promise<void> {
    const { proposerId, ...data } = p.snapshot();
    await this.prisma.electiveProposal.upsert({
      where: { id: p.id },
      create: { id: p.id, proposerId, ...data },
      update: data,
    });
  }

  countPendingBy(proposerId: string): Promise<number> {
    return this.prisma.electiveProposal.count({
      where: { proposerId, status: 'pending' },
    });
  }

  async hasPending(
    groupId: string,
    course: { courseId: string | null; courseName: string },
  ): Promise<boolean> {
    const found = await this.prisma.electiveProposal.findFirst({
      where: {
        groupId,
        status: 'pending',
        OR: [
          ...(course.courseId ? [{ courseId: course.courseId }] : []),
          { courseName: { equals: course.courseName, mode: 'insensitive' } },
        ],
      },
      select: { id: true },
    });
    return found !== null;
  }
}

const VIEW_SELECT = {
  id: true,
  status: true,
  note: true,
  reviewNote: true,
  createdAt: true,
  reviewedAt: true,
  courseId: true,
  courseName: true,
  courseCode: true,
  group: {
    select: {
      id: true,
      name: true,
      curriculum: {
        select: {
          id: true,
          name: true,
          slug: true,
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
  },
  proposer: { select: { name: true, username: true } },
} satisfies Prisma.ElectiveProposalSelect;

type ViewRow = Prisma.ElectiveProposalGetPayload<{
  select: typeof VIEW_SELECT;
}>;

export class PrismaElectiveProposalQueries implements ElectiveProposalQueries {
  constructor(private readonly prisma: PrismaService) {}

  async listForReview(status: ProposalStatus): Promise<ProposalView[]> {
    const rows = await this.prisma.electiveProposal.findMany({
      where: { status },
      select: VIEW_SELECT,
      orderBy: {
        [status === 'pending' ? 'createdAt' : 'reviewedAt']:
          status === 'pending' ? 'asc' : 'desc',
      },
      take: 200,
    });
    return rows.map((r) => toView(r, true));
  }

  async listMine(userId: string): Promise<ProposalView[]> {
    const rows = await this.prisma.electiveProposal.findMany({
      where: { proposerId: userId },
      select: VIEW_SELECT,
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return rows.map((r) => toView(r, false));
  }
}

function toView(r: ViewRow, withProposer: boolean): ProposalView {
  const c = r.group.curriculum;
  return {
    id: r.id,
    status: r.status as ProposalStatus,
    note: r.note,
    reviewNote: r.reviewNote,
    createdAt: r.createdAt.toISOString(),
    reviewedAt: r.reviewedAt?.toISOString() ?? null,
    course: { id: r.courseId, code: r.courseCode, name: r.courseName },
    group: { id: r.group.id, name: r.group.name },
    curriculum: {
      id: c.id,
      name: c.name,
      slug: c.slug,
      program: { slug: c.program.slug, name: c.program.name },
      university: c.program.university,
    },
    proposer: withProposer && r.proposer ? r.proposer : null,
  };
}
