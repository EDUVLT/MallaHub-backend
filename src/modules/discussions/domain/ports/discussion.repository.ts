import type { Reply } from '../model/reply.js';
import type { Thread } from '../model/thread.js';

export abstract class ThreadRepository {
  abstract findById(id: string): Promise<Thread | null>;
  abstract save(thread: Thread): Promise<void>;
}

export abstract class ReplyRepository {
  abstract findById(id: string): Promise<Reply | null>;
  abstract save(reply: Reply): Promise<void>;
}
