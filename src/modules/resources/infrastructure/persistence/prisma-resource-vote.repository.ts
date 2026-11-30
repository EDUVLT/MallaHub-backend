import type { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service.js';
import type { IdGenerator } from '../../../../shared/domain/id-generator.js';
import { ResourceNotFoundError } from '../../domain/errors/resource.errors.js';
import { toggleVote, type VoteValue } from '../../domain/model/vote.js';
import type {
  ResourceVoteRepository,
  VoteResult,
} from '../../domain/ports/resource-vote.repository.js';

export class PrismaResourceVoteRepository implements ResourceVoteRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ids: IdGenerator,
  ) {}

  async toggle(
    resourceId: string,
    voterId: string,
    value: VoteValue,
  ): Promise<VoteResult> {
    return this.prisma.$transaction(async (tx) => {
      // Serialize votes on this resource, so concurrent toggles and counts stay coherent.
      const resource = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM resource WHERE id = ${resourceId} AND status = 'approved' FOR UPDATE`;
      if (resource.length === 0) throw new ResourceNotFoundError(resourceId);
      const current = await tx.resourceVote.findUnique({
        where: { resourceId_userId: { resourceId, userId: voterId } },
      });
      const myVote = toggleVote(
        (current?.value as VoteValue | undefined) ?? null,
        value,
      );
      if (myVote === null && current) {
        await tx.resourceVote.delete({ where: { id: current.id } });
      } else if (current && myVote) {
        await tx.resourceVote.update({
          where: { id: current.id },
          data: { value: myVote },
        });
      } else if (myVote) {
        await tx.resourceVote.create({
          data: {
            id: this.ids.next(),
            resourceId,
            userId: voterId,
            value: myVote,
          },
        });
      }
      const counts = await tx.resourceVote.groupBy({
        by: ['value'],
        where: { resourceId },
        _count: { _all: true },
      });
      return {
        likes: counts.find((c) => c.value === 'up')?._count._all ?? 0,
        dislikes: counts.find((c) => c.value === 'down')?._count._all ?? 0,
        myVote,
      };
    });
  }

  async listMine(
    courseId: string,
    voterId: string,
  ): Promise<Record<string, VoteValue>> {
    const rows = await this.prisma.resourceVote.findMany({
      where: { userId: voterId, resource: { courseId, status: 'approved' } },
      select: { resourceId: true, value: true },
    });
    return Object.fromEntries(
      rows.map((r) => [r.resourceId, r.value as VoteValue]),
    );
  }
}
