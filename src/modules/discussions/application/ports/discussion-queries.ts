import type { PostStatus } from '../../domain/model/post.js';

/** Cómo se muestra quien escribe: `@usuario`, su nombre o «Cuenta eliminada». */
export interface Author {
  name: string;
  /** Modera o administra MallaHub (se indica junto al nombre). */
  isStaff: boolean;
}

export interface ThreadSummary {
  id: string;
  title: string;
  /** Inicio del mensaje, para la lista. */
  excerpt: string;
  author: Author;
  replyCount: number;
  lastActivityAt: string;
  createdAt: string;
}

export interface ReplyView {
  id: string;
  /** null si ya no está publicada (el lugar se conserva para no romper la conversación). */
  body: string | null;
  status: PostStatus;
  author: Author | null;
  isMine: boolean;
  createdAt: string;
}

export interface ThreadView {
  id: string;
  course: { id: string; code: string | null; name: string };
  title: string;
  body: string;
  author: Author;
  isMine: boolean;
  createdAt: string;
  replies: ReplyView[];
}

/** Referencia mínima para reportes: qué es, dónde está y si sigue publicado. */
export interface PostRef {
  courseId: string;
  threadId: string;
  threadTitle: string;
  visible: boolean;
}

/** Lecturas de debates (sin pasar por los agregados). */
export abstract class DiscussionQueries {
  /** Temas publicados de un curso, los más activos primero. */
  abstract listForCourse(courseId: string): Promise<ThreadSummary[]>;
  /** Un tema publicado con sus respuestas, o null. */
  abstract getThread(
    id: string,
    viewerId: string | null,
  ): Promise<ThreadView | null>;
  abstract findThreadRef(id: string): Promise<PostRef | null>;
  abstract findReplyRef(id: string): Promise<PostRef | null>;
}
