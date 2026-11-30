import type { ReportTarget } from './report.js';

/** Decisiones que quedan en el historial de moderación. */
export const MODERATION_ACTIONS = [
  'resource.approved',
  'resource.rejected',
  'resource.withdrawn',
  'resource.restored',
  /** Tema o respuesta de un debate retirado tras un reporte. */
  'thread.removed',
  'reply.removed',
  'report.resolved',
] as const;
export type ModerationAction = (typeof MODERATION_ACTIONS)[number];

/** Una línea del historial: quién hizo qué, sobre qué y por qué. Solo se agrega. */
export interface ModerationEntry {
  id: string;
  actorId: string;
  action: ModerationAction;
  targetType: ReportTarget;
  targetId: string;
  targetLabel: string;
  note: string | null;
  at: Date;
}
