import type { GetMyProfile } from '../../../identity/index.js';
import type { ProposerDirectory } from '../../application/ports/elective-proposals.js';
import type { Proposer } from '../../domain/model/elective-proposal.js';

/** Adapta el perfil del módulo identity a lo que las propuestas necesitan saber. */
export class IdentityProposerDirectory implements ProposerDirectory {
  constructor(private readonly profiles: GetMyProfile) {}

  async find(userId: string): Promise<Proposer | null> {
    try {
      const profile = await this.profiles.execute(userId);
      return {
        id: profile.id,
        role: profile.role,
        isVerifiedStudent: profile.studentVerification !== null,
      };
    } catch {
      return null;
    }
  }
}
