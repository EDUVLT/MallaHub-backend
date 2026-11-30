import { z } from 'zod';
import {
  PROPOSAL_NOTE_MAX,
  PROPOSAL_STATUSES,
} from '../../domain/model/elective-proposal.js';

export const proposeBody = z
  .object({
    curriculumId: z.string().min(1),
    groupId: z.string().min(1),
    courseId: z.string().min(1).optional(),
    name: z.string().max(200).nullish(),
    code: z.string().max(20).nullish(),
    note: z.string().max(PROPOSAL_NOTE_MAX).nullish(),
  })
  .refine((b) => b.courseId || b.name?.trim(), {
    message: 'Indica el curso que propones',
  })
  .meta({ id: 'ElectiveProposalInput' });

export const reviewListQuery = z.object({
  status: z.enum(PROPOSAL_STATUSES).default('pending'),
});

export const rejectBody = z
  .object({ reason: z.string().min(1).max(PROPOSAL_NOTE_MAX) })
  .meta({ id: 'ElectiveProposalRejection' });

export const proposalView = z
  .object({
    id: z.string(),
    status: z.enum(PROPOSAL_STATUSES),
    note: z.string().nullable(),
    reviewNote: z.string().nullable(),
    createdAt: z.string(),
    reviewedAt: z.string().nullable(),
    course: z.object({
      id: z.string().nullable(),
      code: z.string().nullable(),
      name: z.string(),
    }),
    group: z.object({ id: z.string(), name: z.string() }),
    curriculum: z.object({
      id: z.string(),
      name: z.string(),
      slug: z.string(),
      program: z.object({ slug: z.string(), name: z.string() }),
      university: z.object({
        slug: z.string(),
        name: z.string(),
        shortName: z.string().nullable(),
      }),
    }),
    proposer: z
      .object({ name: z.string(), username: z.string().nullable() })
      .nullable(),
  })
  .meta({ id: 'ElectiveProposal' });

export const proposalList = z.array(proposalView);
