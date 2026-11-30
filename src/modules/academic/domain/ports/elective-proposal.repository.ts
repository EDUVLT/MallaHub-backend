import type { ElectiveProposal } from '../model/elective-proposal.js';

export abstract class ElectiveProposalRepository {
  abstract findById(id: string): Promise<ElectiveProposal | null>;
  abstract save(proposal: ElectiveProposal): Promise<void>;
  abstract countPendingBy(proposerId: string): Promise<number>;
  /** ¿Ya hay una pendiente del mismo curso (por id o por nombre) para el grupo? */
  abstract hasPending(
    groupId: string,
    course: { courseId: string | null; courseName: string },
  ): Promise<boolean>;
}
