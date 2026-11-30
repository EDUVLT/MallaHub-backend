import {
  ResourceNotFoundError,
  UnverifiedVoterError,
} from '../../domain/errors/resource.errors.js';
import { assertCanVote, type VoteValue } from '../../domain/model/vote.js';
import type { ResourceVoteRepository } from '../../domain/ports/resource-vote.repository.js';
import type { ResourceRepository } from '../../domain/ports/resource.repository.js';
import type { VoterDirectory } from '../ports/external.js';

export class VoteResource {
  constructor(
    private readonly resources: ResourceRepository,
    private readonly votes: ResourceVoteRepository,
    private readonly voters: VoterDirectory,
  ) {}

  async execute(resourceId: string, voterId: string, value: VoteValue) {
    const voter = await this.voters.isEmailVerified(voterId);
    if (!voter) throw new UnverifiedVoterError();
    const resource = await this.resources.findById(resourceId);
    if (!resource || resource.snapshot().status !== 'approved') {
      throw new ResourceNotFoundError(resourceId);
    }
    assertCanVote(resource.snapshot().uploaderId, voterId);
    return this.votes.toggle(resourceId, voterId, value);
  }
}
