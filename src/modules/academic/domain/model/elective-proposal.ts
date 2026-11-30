import { Entity } from '../../../../shared/domain/entity.js';
import {
  InvalidAcademicDataError,
  ProposalConflictError,
} from '../errors/academic.errors.js';
import { optionalText, requiredText } from './text.js';

/**
 * - pending: espera revisión.
 * - accepted: un editor o admin la aceptó; el curso ya es opción del grupo.
 * - rejected: no se agregó; `reviewNote` explica por qué.
 */
export const PROPOSAL_STATUSES = ['pending', 'accepted', 'rejected'] as const;
export type ProposalStatus = (typeof PROPOSAL_STATUSES)[number];

/** Propuestas pendientes que una cuenta puede tener a la vez. */
export const MAX_PENDING_PER_PROPOSER = 10;
export const PROPOSAL_NOTE_MAX = 500;
export const REVIEW_NOTE_MIN = 3;

/** Lo que el módulo necesita saber de una cuenta para aceptar propuestas suyas. */
export interface Proposer {
  id: string;
  role: 'user' | 'editor' | 'moderator' | 'admin';
  isVerifiedStudent: boolean;
}

/** Proponen los estudiantes verificados y el equipo (mismo criterio que aportar). */
export const canPropose = (p: Proposer) =>
  p.isVerifiedStudent || p.role !== 'user';

interface ProposalProps {
  curriculumId: string;
  groupId: string;
  /** Curso existente de la universidad; null si se propone solo por nombre. */
  courseId: string | null;
  courseName: string;
  courseCode: string | null;
  note: string | null;
  status: ProposalStatus;
  proposerId: string | null;
  reviewerId: string | null;
  reviewNote: string | null;
  reviewedAt: Date | null;
  createdAt: Date;
}

/** Curso propuesto por la comunidad como opción de un grupo de electivos. */
export class ElectiveProposal extends Entity<ProposalProps> {
  static propose(
    id: string,
    input: {
      curriculumId: string;
      groupId: string;
      courseId: string | null;
      courseName: string;
      courseCode?: string | null;
      note?: string | null;
      proposerId: string;
    },
    now: Date,
  ): ElectiveProposal {
    return new ElectiveProposal(id, {
      curriculumId: input.curriculumId,
      groupId: input.groupId,
      courseId: input.courseId,
      courseName: requiredText(input.courseName, 'Nombre del curso'),
      courseCode: optionalText(input.courseCode, 'Código', 20),
      note: optionalText(input.note, 'Comentario', PROPOSAL_NOTE_MAX),
      status: 'pending',
      proposerId: input.proposerId,
      reviewerId: null,
      reviewNote: null,
      reviewedAt: null,
      createdAt: now,
    });
  }

  static restore(id: string, props: ProposalProps): ElectiveProposal {
    return new ElectiveProposal(id, { ...props });
  }

  get curriculumId() {
    return this.props.curriculumId;
  }
  get groupId() {
    return this.props.groupId;
  }
  get courseId() {
    return this.props.courseId;
  }
  get courseName() {
    return this.props.courseName;
  }
  get courseCode() {
    return this.props.courseCode;
  }
  get status() {
    return this.props.status;
  }

  snapshot(): Readonly<ProposalProps> {
    return { ...this.props };
  }

  /** Marca la propuesta como aceptada; `courseId` es el curso que quedó como opción. */
  accept(reviewerId: string, courseId: string, now: Date): void {
    this.ensurePending();
    this.props.status = 'accepted';
    this.props.courseId = courseId;
    this.props.reviewerId = reviewerId;
    this.props.reviewedAt = now;
  }

  /** Rechazarla exige explicar por qué: quien la propuso lo verá. */
  reject(reviewerId: string, reason: string, now: Date): void {
    this.ensurePending();
    const note = requiredText(reason, 'Motivo', PROPOSAL_NOTE_MAX);
    if (note.length < REVIEW_NOTE_MIN) {
      throw new InvalidAcademicDataError(
        `Motivo: al menos ${REVIEW_NOTE_MIN} caracteres`,
      );
    }
    this.props.status = 'rejected';
    this.props.reviewerId = reviewerId;
    this.props.reviewNote = note;
    this.props.reviewedAt = now;
  }

  private ensurePending(): void {
    if (this.props.status !== 'pending') {
      throw new ProposalConflictError('Esta propuesta ya fue revisada');
    }
  }
}
