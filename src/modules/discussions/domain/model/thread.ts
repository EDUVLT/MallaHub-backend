import { InvalidPostStateError } from '../errors/discussion.errors.js';
import { body, Post, type PostStatus, type Removal, title } from './post.js';

export interface ThreadProps {
  courseId: string;
  authorId: string;
  title: string;
  body: string;
  status: PostStatus;
  removal: Removal | null;
  /** Fecha del último mensaje (tema o respuesta): ordena la lista. */
  lastActivityAt: Date;
  createdAt: Date;
}

export interface NewThread {
  id: string;
  courseId: string;
  authorId: string;
  title: string;
  body: string;
  now: Date;
}

/** Tema de debate de un curso: título y mensaje inicial; las respuestas cuelgan de él. */
export class Thread extends Post<ThreadProps> {
  static create(input: NewThread): Thread {
    return new Thread(input.id, {
      courseId: input.courseId,
      authorId: input.authorId,
      title: title(input.title),
      body: body(input.body),
      status: 'visible',
      removal: null,
      lastActivityAt: input.now,
      createdAt: input.now,
    });
  }

  static restore(id: string, props: ThreadProps): Thread {
    return new Thread(id, { ...props });
  }

  get courseId() {
    return this.props.courseId;
  }
  get title() {
    return this.props.title;
  }

  /** Se responde solo a un tema publicado; la respuesta lo sube en la lista. */
  recordReply(now: Date): void {
    if (!this.isVisible) {
      throw new InvalidPostStateError('Este tema ya no admite respuestas');
    }
    this.props.lastActivityAt = now;
  }
}
