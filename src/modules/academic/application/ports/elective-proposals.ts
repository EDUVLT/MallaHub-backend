import type {
  ProposalStatus,
  Proposer,
} from '../../domain/model/elective-proposal.js';

/** Rol y verificación de una cuenta. Lo resuelve el módulo identity. */
export abstract class ProposerDirectory {
  abstract find(userId: string): Promise<Proposer | null>;
}

export interface ProposalView {
  id: string;
  status: ProposalStatus;
  note: string | null;
  reviewNote: string | null;
  createdAt: string;
  reviewedAt: string | null;
  course: { id: string | null; code: string | null; name: string };
  group: { id: string; name: string };
  curriculum: {
    id: string;
    name: string;
    slug: string;
    program: { slug: string; name: string };
    university: { slug: string; name: string; shortName: string | null };
  };
  /** Solo en la lista de revisión; null si la cuenta ya no existe. */
  proposer: { name: string; username: string | null } | null;
}

export abstract class ElectiveProposalQueries {
  /** Para editores y admins; las más antiguas primero entre pendientes. */
  abstract listForReview(status: ProposalStatus): Promise<ProposalView[]>;
  /** Propuestas de una cuenta, las más recientes primero. */
  abstract listMine(userId: string): Promise<ProposalView[]>;
}
