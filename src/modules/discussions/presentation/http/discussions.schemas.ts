import { z } from 'zod';
import type {
  ThreadSummary,
  ThreadView,
} from '../../application/ports/discussion-queries.js';
import { BODY_MAX, POST_STATUSES, TITLE_MAX } from '../../domain/model/post.js';

/* ── Respuestas ─────────────────────────────────────────────────────────── */

const author = z.object({ name: z.string(), isStaff: z.boolean() });

export const threadList = z
  .array(
    z.object({
      id: z.string(),
      title: z.string(),
      excerpt: z.string(),
      author,
      replyCount: z.number().int(),
      lastActivityAt: z.iso.datetime(),
      createdAt: z.iso.datetime(),
    }),
  )
  .meta({ id: 'ThreadList' });

export const threadView = z
  .object({
    id: z.string(),
    course: z.object({
      id: z.string(),
      code: z.string().nullable(),
      name: z.string(),
    }),
    title: z.string(),
    body: z.string(),
    author,
    isMine: z.boolean(),
    createdAt: z.iso.datetime(),
    replies: z.array(
      z.object({
        id: z.string(),
        body: z.string().nullable(),
        status: z.enum(POST_STATUSES),
        author: author.nullable(),
        isMine: z.boolean(),
        createdAt: z.iso.datetime(),
      }),
    ),
  })
  .meta({ id: 'ThreadView' });

export const created = z.object({ id: z.string() }).meta({ id: 'CreatedPost' });

type Assert<T extends true> = T;
export type _Contracts = [
  Assert<ThreadSummary[] extends z.infer<typeof threadList> ? true : false>,
  Assert<ThreadView extends z.infer<typeof threadView> ? true : false>,
];

/* ── Peticiones ─────────────────────────────────────────────────────────── */

export const listQuery = z.object({ courseId: z.string().min(1).max(64) });

export const threadBody = z.object({
  courseId: z.string().min(1).max(64),
  title: z.string().max(TITLE_MAX * 2),
  body: z.string().max(BODY_MAX * 2),
});

export const replyBody = z.object({ body: z.string().max(BODY_MAX * 2) });
