import { Entity } from '../../../../shared/domain/entity.js';
import {
  InvalidPostError,
  InvalidPostStateError,
  NotAllowedToPostError,
} from '../errors/discussion.errors.js';

/**
 * - visible: publicado (se publica al instante; moderación actúa después, por reportes).
 * - deleted: lo borró su autor.
 * - removed: lo retiró moderación tras un reporte.
 */
export const POST_STATUSES = ['visible', 'deleted', 'removed'] as const;
export type PostStatus = (typeof POST_STATUSES)[number];

export interface Removal {
  /** Quien lo retiró; null si lo borró su autor. */
  moderatorId: string | null;
  note: string | null;
  at: Date;
}

export const BODY_MAX = 5000;
export const TITLE_MIN = 5;
export const TITLE_MAX = 140;

interface PostProps {
  authorId: string;
  body: string;
  status: PostStatus;
  removal: Removal | null;
  createdAt: Date;
}

/** Reglas comunes a un tema y a una respuesta: texto, borrado por su autor y retiro. */
export abstract class Post<P extends PostProps> extends Entity<P> {
  get authorId() {
    return this.props.authorId;
  }
  get status() {
    return this.props.status;
  }
  get isVisible() {
    return this.props.status === 'visible';
  }

  snapshot(): Readonly<P> {
    return { ...this.props };
  }

  /** Solo su autor lo borra; no se puede deshacer. */
  deleteBy(userId: string, now: Date): void {
    if (userId !== this.props.authorId) {
      throw new NotAllowedToPostError('Solo su autor puede borrarlo');
    }
    if (!this.isVisible) {
      throw new InvalidPostStateError('Ya no está publicado');
    }
    this.props.status = 'deleted';
    this.props.removal = { moderatorId: null, note: null, at: now };
  }

  /** Moderación lo retira (tras un reporte). Devuelve false si ya no estaba publicado. */
  remove(moderatorId: string, note: string | null, now: Date): boolean {
    if (!this.isVisible) return false;
    this.props.status = 'removed';
    this.props.removal = { moderatorId, note, at: now };
    return true;
  }
}

/**
 * Texto de un mensaje: conserva los saltos de línea (párrafos, listas, código corto),
 * pero quita espacios sobrantes y no deja más de una línea en blanco seguida.
 */
export function body(raw: string): string {
  const value = (raw ?? '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (!value) throw new InvalidPostError('El mensaje no puede estar vacío');
  if (value.length > BODY_MAX) {
    throw new InvalidPostError(`El mensaje: máximo ${BODY_MAX} caracteres`);
  }
  return value;
}

export function title(raw: string): string {
  const value = (raw ?? '').trim().replace(/\s+/g, ' ');
  if (value.length < TITLE_MIN) {
    throw new InvalidPostError(`Título: mínimo ${TITLE_MIN} caracteres`);
  }
  if (value.length > TITLE_MAX) {
    throw new InvalidPostError(`Título: máximo ${TITLE_MAX} caracteres`);
  }
  return value;
}
