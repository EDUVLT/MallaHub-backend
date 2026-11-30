import type { Clock } from '../../../../shared/application/ports/clock.js';
import type { IdGenerator } from '../../../../shared/domain/id-generator.js';
import {
  CourseNotFoundError,
  NotAllowedToPostError,
  ReplyNotFoundError,
  ThreadNotFoundError,
} from '../../domain/errors/discussion.errors.js';
import { canPost } from '../../domain/model/participant.js';
import { Reply } from '../../domain/model/reply.js';
import { Thread } from '../../domain/model/thread.js';
import type {
  ReplyRepository,
  ThreadRepository,
} from '../../domain/ports/discussion.repository.js';
import type { CourseCatalog, ParticipantDirectory } from '../ports/external.js';

async function ensureCanPost(directory: ParticipantDirectory, userId: string) {
  const participant = await directory.find(userId);
  if (!participant || !canPost(participant)) {
    throw new NotAllowedToPostError(
      'Solo los estudiantes verificados pueden escribir en los debates',
    );
  }
}

/** Abre un tema en un curso. Se publica al instante. */
export class StartThread {
  constructor(
    private readonly threads: ThreadRepository,
    private readonly directory: ParticipantDirectory,
    private readonly courses: CourseCatalog,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(
    userId: string,
    input: { courseId: string; title: string; body: string },
  ): Promise<{ id: string }> {
    await ensureCanPost(this.directory, userId);
    if (!(await this.courses.exists(input.courseId))) {
      throw new CourseNotFoundError();
    }
    const thread = Thread.create({
      id: this.ids.next(),
      authorId: userId,
      ...input,
      now: this.clock.now(),
    });
    await this.threads.save(thread);
    return { id: thread.id };
  }
}

/** Responde a un tema publicado. */
export class PostReply {
  constructor(
    private readonly threads: ThreadRepository,
    private readonly replies: ReplyRepository,
    private readonly directory: ParticipantDirectory,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(
    userId: string,
    threadId: string,
    text: string,
  ): Promise<{ id: string }> {
    await ensureCanPost(this.directory, userId);
    const thread = await this.threads.findById(threadId);
    if (!thread?.isVisible) throw new ThreadNotFoundError();
    const now = this.clock.now();
    const reply = Reply.create({
      id: this.ids.next(),
      threadId,
      authorId: userId,
      body: text,
      now,
    });
    thread.recordReply(now);
    await this.replies.save(reply);
    await this.threads.save(thread);
    return { id: reply.id };
  }
}

/** Quien escribió algo lo puede borrar. */
export class DeletePost {
  constructor(
    private readonly threads: ThreadRepository,
    private readonly replies: ReplyRepository,
    private readonly clock: Clock,
  ) {}

  async thread(userId: string, id: string): Promise<void> {
    const thread = await this.threads.findById(id);
    if (!thread) throw new ThreadNotFoundError();
    thread.deleteBy(userId, this.clock.now());
    await this.threads.save(thread);
  }

  async reply(userId: string, id: string): Promise<void> {
    const reply = await this.replies.findById(id);
    if (!reply) throw new ReplyNotFoundError();
    reply.deleteBy(userId, this.clock.now());
    await this.replies.save(reply);
  }
}

/** Lo que moderación necesita para el historial. */
export interface RemovedPost {
  label: string;
  courseId: string;
  threadId: string;
}

/**
 * Retiro por moderación (tras un reporte). Lo llama el módulo moderation, que deja la
 * decisión en su historial. Devuelve null si ya no estaba publicado.
 */
export class RemovePost {
  constructor(
    private readonly threads: ThreadRepository,
    private readonly replies: ReplyRepository,
    private readonly clock: Clock,
  ) {}

  async thread(
    moderatorId: string,
    id: string,
    note: string | null,
  ): Promise<RemovedPost | null> {
    const thread = await this.threads.findById(id);
    if (!thread) throw new ThreadNotFoundError();
    if (!thread.remove(moderatorId, note, this.clock.now())) return null;
    await this.threads.save(thread);
    return { label: thread.title, courseId: thread.courseId, threadId: id };
  }

  async reply(
    moderatorId: string,
    id: string,
    note: string | null,
  ): Promise<RemovedPost | null> {
    const reply = await this.replies.findById(id);
    if (!reply) throw new ReplyNotFoundError();
    const thread = await this.threads.findById(reply.threadId);
    if (!thread) throw new ThreadNotFoundError();
    if (!reply.remove(moderatorId, note, this.clock.now())) return null;
    await this.replies.save(reply);
    return {
      label: `Respuesta en «${thread.title}»`,
      courseId: thread.courseId,
      threadId: thread.id,
    };
  }
}
