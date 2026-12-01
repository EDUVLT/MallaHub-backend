import { z } from 'zod';
import type { ModerationSummary } from '../../application/use-cases/moderate-resource.js';
import type {
  HistoryEntry,
  OpenReport,
} from '../../application/ports/moderation-queries.js';
import { MODERATION_ACTIONS } from '../../domain/model/moderation-entry.js';
import {
  REPORT_OUTCOMES,
  REPORT_REASONS,
  REPORT_TARGETS,
} from '../../domain/model/report.js';

/* ── Peticiones ─────────────────────────────────────────────────────── */

export const reportBody = z.object({
  targetType: z.enum(REPORT_TARGETS),
  targetId: z.string().min(1).max(64),
  reason: z.enum(REPORT_REASONS),
  details: z.string().max(1000),
  /** Solo si no hay sesión: cómo responder. */
  contactEmail: z.string().max(254).nullish(),
});

export const noteBody = z.object({ note: z.string().min(5).max(1000) });

export const resolveBody = z.object({
  outcome: z.enum(REPORT_OUTCOMES),
  note: z.string().max(1000).nullish(),
});

export const historyQuery = z.object({
  targetId: z.string().max(64).optional(),
});

/* ── Respuestas ─────────────────────────────────────────────────────── */

export const reportCreated = z
  .object({ id: z.string() })
  .meta({ id: 'ReportCreated' });

export const openReports = z
  .array(
    z.object({
      id: z.string(),
      target: z.object({
        type: z.enum(REPORT_TARGETS),
        id: z.string(),
        label: z.string(),
        path: z.string(),
      }),
      reason: z.enum(REPORT_REASONS),
      details: z.string(),
      reporter: z.string().nullable(),
      contactEmail: z.string().nullable(),
      openOnTarget: z.number(),
      createdAt: z.iso.datetime(),
    }),
  )
  .meta({ id: 'OpenReports' });

export const resolveResult = z
  .object({ resolved: z.number() })
  .meta({ id: 'ResolveReportResult' });

export const moderationHistory = z
  .array(
    z.object({
      id: z.string(),
      curriculum: z
        .object({ id: z.string(), name: z.string(), slug: z.string() })
        .nullable(),
      action: z.enum(MODERATION_ACTIONS),
      actor: z.string(),
      target: z.object({
        type: z.enum(REPORT_TARGETS),
        id: z.string(),
        label: z.string(),
      }),
      note: z.string().nullable(),
      at: z.iso.datetime(),
    }),
  )
  .meta({ id: 'ModerationHistory' });

export const moderationSummary = z
  .object({
    pendingResources: z.number(),
    openReports: z.number(),
    reviewed: z.number(),
    avgReviewHours: z.number().nullable(),
    resolvedReports: z.number(),
    avgResolutionHours: z.number().nullable(),
  })
  .meta({ id: 'ModerationSummary' });

type Assert<T extends true> = T;
export type _Contracts = [
  Assert<OpenReport[] extends z.infer<typeof openReports> ? true : false>,
  Assert<
    HistoryEntry[] extends z.infer<typeof moderationHistory> ? true : false
  >,
  Assert<
    ModerationSummary extends z.infer<typeof moderationSummary> ? true : false
  >,
];
