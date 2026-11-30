import type { VoteValue } from '../model/vote.js';

export interface VoteResult {
  likes: number;
  dislikes: number;
  myVote: VoteValue | null;
}

export abstract class ResourceVoteRepository {
  abstract toggle(
    resourceId: string,
    voterId: string,
    value: VoteValue,
  ): Promise<VoteResult>;
  abstract listMine(
    courseId: string,
    voterId: string,
  ): Promise<Record<string, VoteValue>>;
}
