import { OwnResourceVoteError } from '../errors/resource.errors.js';

export const VOTE_VALUES = ['up', 'down'] as const;
export type VoteValue = (typeof VOTE_VALUES)[number];

/** Un voto repetido se retira; el valor contrario lo reemplaza. */
export function toggleVote(
  current: VoteValue | null,
  next: VoteValue,
): VoteValue | null {
  return current === next ? null : next;
}

export function assertCanVote(authorId: string | null, voterId: string): void {
  if (authorId === voterId) throw new OwnResourceVoteError();
}
