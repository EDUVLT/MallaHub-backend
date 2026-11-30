import {
  InvalidReportError,
  InvalidReportStateError,
} from '../errors/moderation.errors.js';

/** Qué se puede reportar: un recurso, información académica incorrecta o un mensaje. */
export const REPORT_TARGETS = [
  'resource',
  'course',
  'curriculum',
  /** Tema de debate de un curso. */
  'thread',
  /** Respuesta en un debate. */
  'reply',
] as const;
export type ReportTarget = (typeof REPORT_TARGETS)[number];

export const REPORT_REASONS = [
  /** Infringe derechos de autor (p. ej. lo pide el docente o la editorial). */
  'copyright',
  /** Incluye datos personales: notas, DNI, correos, fotos. */
  'personal_data',
  /** Información incorrecta o desactualizada. */
  'wrong_info',
  /** El archivo no abre o no corresponde. */
  'broken_file',
  /** Contenido inapropiado o spam. */
  'inappropriate',
  'other',
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

/** Motivos válidos por tipo: un curso o una malla solo pueden tener datos incorrectos. */
const REASONS_FOR: Record<ReportTarget, ReadonlySet<ReportReason>> = {
  resource: new Set(REPORT_REASONS),
  course: new Set(['wrong_info', 'other']),
  curriculum: new Set(['wrong_info', 'other']),
  thread: new Set([
    'inappropriate',
    'personal_data',
    'copyright',
    'wrong_info',
    'other',
  ]),
  reply: new Set([
    'inappropriate',
    'personal_data',
    'copyright',
    'wrong_info',
    'other',
  ]),
};

/** Lo que se puede retirar tras un reporte (cursos y mallas se corrigen, no se retiran). */
const WITHDRAWABLE: ReadonlySet<ReportTarget> = new Set([
  'resource',
  'thread',
  'reply',
]);

export const REPORT_OUTCOMES = [
  /** Se retiró el recurso. */
  'withdrawn',
  /** Se corrigió la información (cursos, mallas o datos del recurso). */
  'corrected',
  /** No procede. */
  'dismissed',
] as const;
export type ReportOutcome = (typeof REPORT_OUTCOMES)[number];

export type ReportStatus = 'open' | 'resolved';

export interface ReportProps {
  targetType: ReportTarget;
  targetId: string;
  /** Instantánea de lo reportado (nombre y ruta en la web) para la cola y el historial. */
  targetLabel: string;
  targetPath: string;
  reason: ReportReason;
  details: string;
  /** null si quien reporta no tiene cuenta (p. ej. un docente que pide un retiro). */
  reporterId: string | null;
  /** Solo para reportes sin cuenta: cómo responderle. Lo ve solo moderación. */
  contactEmail: string | null;
  status: ReportStatus;
  resolution: {
    moderatorId: string;
    outcome: ReportOutcome;
    note: string | null;
    at: Date;
  } | null;
  createdAt: Date;
}

export interface NewReport {
  id: string;
  target: { type: ReportTarget; id: string; label: string; path: string };
  reason: ReportReason;
  details: string;
  reporterId: string | null;
  contactEmail?: string | null;
  now: Date;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class Report {
  private constructor(
    readonly id: string,
    private props: ReportProps,
  ) {}

  static create(input: NewReport): Report {
    if (!REPORT_REASONS.includes(input.reason)) {
      throw new InvalidReportError('Motivo no válido');
    }
    if (!REASONS_FOR[input.target.type].has(input.reason)) {
      throw new InvalidReportError(
        input.target.type === 'course' || input.target.type === 'curriculum'
          ? 'Ese motivo solo aplica a recursos; para cursos y mallas usa «información incorrecta»'
          : 'Ese motivo no aplica a un mensaje',
      );
    }
    const details = (input.details ?? '').trim().replace(/\s+/g, ' ');
    if (details.length < 10) {
      throw new InvalidReportError(
        'Cuéntanos qué pasa (mínimo 10 caracteres) para poder revisarlo',
      );
    }
    if (details.length > 1000) {
      throw new InvalidReportError('Detalle: máximo 1000 caracteres');
    }

    // El contacto solo se guarda si no hay cuenta: con cuenta ya hay cómo responder.
    let contactEmail: string | null = null;
    const email = input.contactEmail?.trim().toLowerCase();
    if (!input.reporterId && email) {
      if (!EMAIL.test(email) || email.length > 254) {
        throw new InvalidReportError('Correo de contacto no válido');
      }
      contactEmail = email;
    }

    return new Report(input.id, {
      targetType: input.target.type,
      targetId: input.target.id,
      targetLabel: input.target.label,
      targetPath: input.target.path,
      reason: input.reason,
      details,
      reporterId: input.reporterId,
      contactEmail,
      status: 'open',
      resolution: null,
      createdAt: input.now,
    });
  }

  static restore(id: string, props: ReportProps): Report {
    return new Report(id, { ...props });
  }

  get status(): ReportStatus {
    return this.props.status;
  }
  get targetType(): ReportTarget {
    return this.props.targetType;
  }
  get targetId(): string {
    return this.props.targetId;
  }
  get targetLabel(): string {
    return this.props.targetLabel;
  }

  snapshot(): ReportProps {
    return { ...this.props };
  }

  resolve(
    moderatorId: string,
    outcome: ReportOutcome,
    note: string | null,
    now: Date,
  ): void {
    if (this.props.status !== 'open') {
      throw new InvalidReportStateError('Este reporte ya se resolvió');
    }
    if (!REPORT_OUTCOMES.includes(outcome)) {
      throw new InvalidReportError('Resultado no válido');
    }
    if (outcome === 'withdrawn' && !WITHDRAWABLE.has(this.props.targetType)) {
      throw new InvalidReportError(
        'Solo se retiran recursos y mensajes; cursos y mallas se corrigen',
      );
    }
    const clean = note?.trim().replace(/\s+/g, ' ') || null;
    if (clean && clean.length > 1000) {
      throw new InvalidReportError('Nota: máximo 1000 caracteres');
    }
    this.props.status = 'resolved';
    this.props.resolution = { moderatorId, outcome, note: clean, at: now };
  }
}
