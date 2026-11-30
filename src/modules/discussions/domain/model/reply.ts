import { body, Post, type PostStatus, type Removal } from './post.js';

export interface ReplyProps {
  threadId: string;
  authorId: string;
  body: string;
  status: PostStatus;
  removal: Removal | null;
  createdAt: Date;
}

export interface NewReply {
  id: string;
  threadId: string;
  authorId: string;
  body: string;
  now: Date;
}

/** Respuesta a un tema. Las respuestas son planas: no se responde a una respuesta. */
export class Reply extends Post<ReplyProps> {
  static create(input: NewReply): Reply {
    return new Reply(input.id, {
      threadId: input.threadId,
      authorId: input.authorId,
      body: body(input.body),
      status: 'visible',
      removal: null,
      createdAt: input.now,
    });
  }

  static restore(id: string, props: ReplyProps): Reply {
    return new Reply(id, { ...props });
  }

  get threadId() {
    return this.props.threadId;
  }
}
