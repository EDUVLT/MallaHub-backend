import { z } from 'zod';
import type {
  MyResource,
  ResourceSummary,
  ReviewItem,
} from '../../application/ports/resource-queries.js';
import {
  AUTHORSHIPS,
  LICENSES,
  RESOURCE_KINDS,
  RESOURCE_STATUSES,
} from '../../domain/model/resource.js';

/* ── Respuestas ─────────────────────────────────────────────────────────── */

const resourceSummary = z.object({
  curriculum: z
    .object({ id: z.string(), name: z.string(), slug: z.string() })
    .nullable(),
  likes: z.number().int().nonnegative(),
  dislikes: z.number().int().nonnegative(),
  id: z.string(),
  kind: z.enum(RESOURCE_KINDS),
  title: z.string(),
  description: z.string().nullable(),
  period: z.string().nullable(),
  language: z.string().nullable(),
  authorName: z.string().nullable(),
  authorship: z.enum(AUTHORSHIPS),
  license: z.enum(LICENSES).nullable(),
  source: z.string().nullable(),
  instructorName: z.string().nullable(),
  url: z.string().nullable(),
  file: z
    .object({ name: z.string(), contentType: z.string(), size: z.number() })
    .nullable(),
  uploadedBy: z.string(),
  createdAt: z.iso.datetime(),
});

const courseRef = z.object({
  id: z.string(),
  code: z.string().nullable(),
  name: z.string(),
});

export const resourceList = z
  .array(resourceSummary)
  .meta({ id: 'ResourceList' });

export const myResourceList = z
  .array(
    resourceSummary.extend({
      status: z.enum(RESOURCE_STATUSES),
      reviewNote: z.string().nullable(),
      course: courseRef,
    }),
  )
  .meta({ id: 'MyResourceList' });

export const reviewQueue = z
  .array(
    resourceSummary.extend({
      course: courseRef.extend({ university: z.string() }),
      permissionEvidence: z.string().nullable(),
      uploader: z.object({
        id: z.string(),
        name: z.string(),
        isVerifiedStudent: z.boolean(),
      }),
    }),
  )
  .meta({ id: 'ReviewQueue' });

export const submitResult = z
  .object({
    id: z.string(),
    status: z.enum(RESOURCE_STATUSES),
    upload: z
      .object({
        url: z.string(),
        method: z.literal('PUT'),
        headers: z.record(z.string(), z.string()),
        expiresAt: z.iso.datetime(),
      })
      .nullable(),
  })
  .meta({ id: 'SubmitResourceResult' });

export const previewResult = z
  .object({ url: z.string(), contentType: z.string() })
  .meta({ id: 'ResourcePreview' });

export const statusResult = z
  .object({ status: z.enum(RESOURCE_STATUSES) })
  .meta({ id: 'ResourceStatusResult' });

export const voteBody = z
  .object({ value: z.enum(['up', 'down']) })
  .meta({ id: 'ResourceVoteBody' });
export const voteResult = z
  .object({
    likes: z.number().int().nonnegative(),
    dislikes: z.number().int().nonnegative(),
    myVote: z.enum(['up', 'down']).nullable(),
  })
  .meta({ id: 'ResourceVoteResult' });
export const myVotesResult = z
  .object({
    votes: z.record(z.string(), z.enum(['up', 'down'])),
  })
  .meta({ id: 'MyResourceVotesResult' });

type Assert<T extends true> = T;
export type _Contracts = [
  Assert<ResourceSummary[] extends z.infer<typeof resourceList> ? true : false>,
  Assert<MyResource[] extends z.infer<typeof myResourceList> ? true : false>,
  Assert<ReviewItem[] extends z.infer<typeof reviewQueue> ? true : false>,
];

/* ── Peticiones ─────────────────────────────────────────────────────────── */

const text = (max: number) => z.string().max(max).nullish();

export const submitBody = z.object({
  courseId: z.string().min(1).max(64),
  curriculumId: z.string().min(1).max(64).nullish(),
  kind: z.enum(RESOURCE_KINDS),
  title: z.string().max(160),
  description: text(2000),
  period: text(10),
  language: text(20),
  authorName: text(120),
  authorship: z.enum(AUTHORSHIPS),
  license: z.enum(LICENSES).nullish(),
  source: text(300),
  instructorName: text(120),
  permissionEvidence: text(1000),
  url: text(500),
  file: z
    .object({
      name: z.string().min(1).max(255),
      size: z.number().int().positive(),
    })
    .nullish(),
});

export const listQuery = z.object({
  courseId: z.string().min(1).max(64),
  curriculumId: z.string().min(1).max(64).optional(),
  kind: z.enum(RESOURCE_KINDS).optional(),
  period: z.string().max(10).optional(),
});

export const rejectBody = z.object({ note: z.string().min(5).max(1000) });
