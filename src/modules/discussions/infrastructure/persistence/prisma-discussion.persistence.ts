import type { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service.js';
import type {
  Author,
  DiscussionQueries,
  PostRef,
  ReplyView,
  ThreadSummary,
  ThreadView,
} from '../../application/ports/discussion-queries.js';
import type { PostStatus, Removal } from '../../domain/model/post.js';
import { Reply } from '../../domain/model/reply.js';
import { Thread } from '../../domain/model/thread.js';
import type {
  ReplyRepository,
  ThreadRepository,
} from '../../domain/ports/discussion.repository.js';

interface RemovalColumns {
  status: string;
  removedById: string | null;
  removedAt: Date | null;
  removalNote: string | null;
}

const removalOf = (row: RemovalColumns): Removal | null =>
  row.removedAt
    ? { moderatorId: row.removedById, note: row.removalNote, at: row.removedAt }
    : null;

const removalColumns = (removal: Removal | null) => ({
  removedById: removal?.moderatorId ?? null,
  removedAt: removal?.at ?? null,
  removalNote: removal?.note ?? null,
});

export class PrismaThreadRepository implements ThreadRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: string): Promise<Thread | null> {
    const row = await this.prisma.discussionThread.findUnique({
      where: { id },
    });
    if (!row) return null;
    return Thread.restore(row.id, {
      courseId: row.courseId,
      // Cuenta eliminada: nadie puede borrarlo como autor.
      authorId: row.authorId ?? '',
      title: row.title,
      body: row.body,
      status: row.status as PostStatus,
      removal: removalOf(row),
      lastActivityAt: row.lastActivityAt,
      createdAt: row.createdAt,
    });
  }

  async save(thread: Thread): Promise<void> {
    const p = thread.snapshot();
    const data = {
      title: p.title,
      body: p.body,
      status: p.status,
      lastActivityAt: p.lastActivityAt,
      ...removalColumns(p.removal),
    };
    await this.prisma.discussionThread.upsert({
      where: { id: thread.id },
      create: {
        id: thread.id,
        courseId: p.courseId,
        authorId: p.authorId || null,
        createdAt: p.createdAt,
        ...data,
      },
      update: data,
    });
  }
}

export class PrismaReplyRepository implements ReplyRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: string): Promise<Reply | null> {
    const row = await this.prisma.discussionReply.findUnique({
      where: { id },
    });
    if (!row) return null;
    return Reply.restore(row.id, {
      threadId: row.threadId,
      authorId: row.authorId ?? '',
      body: row.body,
      status: row.status as PostStatus,
      removal: removalOf(row),
      createdAt: row.createdAt,
    });
  }

  async save(reply: Reply): Promise<void> {
    const p = reply.snapshot();
    const data = {
      body: p.body,
      status: p.status,
      ...removalColumns(p.removal),
    };
    await this.prisma.discussionReply.upsert({
      where: { id: reply.id },
      create: {
        id: reply.id,
        threadId: p.threadId,
        authorId: p.authorId || null,
        createdAt: p.createdAt,
        ...data,
      },
      update: data,
    });
  }
}

const authorSelect = {
  select: { username: true, name: true, role: true },
} as const;

type AuthorRow = { username: string | null; name: string; role: string | null };

const author = (row: AuthorRow | null): Author =>
  row
    ? {
        name: row.username ? `@${row.username}` : row.name,
        isStaff: row.role === 'moderator' || row.role === 'admin',
      }
    : { name: 'Cuenta eliminada', isStaff: false };

const EXCERPT = 180;
const excerpt = (text: string) => {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > EXCERPT
    ? `${flat.slice(0, EXCERPT - 1).trimEnd()}…`
    : flat;
};

/** Temas por curso en la lista; más allá conviene paginar. */
const LIST_LIMIT = 100;

export class PrismaDiscussionQueries implements DiscussionQueries {
  constructor(private readonly prisma: PrismaService) {}

  async listForCourse(courseId: string): Promise<ThreadSummary[]> {
    const rows = await this.prisma.discussionThread.findMany({
      where: { courseId, status: 'visible' },
      orderBy: [{ lastActivityAt: 'desc' }, { id: 'asc' }],
      take: LIST_LIMIT,
      include: {
        author: authorSelect,
        _count: { select: { replies: { where: { status: 'visible' } } } },
      },
    });
    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      excerpt: excerpt(r.body),
      author: author(r.author),
      replyCount: r._count.replies,
      lastActivityAt: r.lastActivityAt.toISOString(),
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async getThread(
    id: string,
    viewerId: string | null,
  ): Promise<ThreadView | null> {
    const row = await this.prisma.discussionThread.findUnique({
      where: { id },
      include: {
        author: authorSelect,
        course: { select: { id: true, code: true, name: true } },
        replies: {
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          include: { author: authorSelect },
        },
      },
    });
    if (!row || row.status !== 'visible') return null;
    const replies: ReplyView[] = row.replies.map((r) => {
      const visible = r.status === 'visible';
      return {
        id: r.id,
        body: visible ? r.body : null,
        status: r.status as PostStatus,
        author: visible ? author(r.author) : null,
        isMine: visible && !!viewerId && r.authorId === viewerId,
        createdAt: r.createdAt.toISOString(),
      };
    });
    return {
      id: row.id,
      course: row.course,
      title: row.title,
      body: row.body,
      author: author(row.author),
      isMine: !!viewerId && row.authorId === viewerId,
      createdAt: row.createdAt.toISOString(),
      replies,
    };
  }

  async findThreadRef(id: string): Promise<PostRef | null> {
    const row = await this.prisma.discussionThread.findUnique({
      where: { id },
      select: { id: true, courseId: true, title: true, status: true },
    });
    return row
      ? {
          courseId: row.courseId,
          threadId: row.id,
          threadTitle: row.title,
          visible: row.status === 'visible',
        }
      : null;
  }

  async findReplyRef(id: string): Promise<PostRef | null> {
    const row = await this.prisma.discussionReply.findUnique({
      where: { id },
      select: {
        status: true,
        thread: {
          select: { id: true, courseId: true, title: true, status: true },
        },
      },
    });
    return row
      ? {
          courseId: row.thread.courseId,
          threadId: row.thread.id,
          threadTitle: row.thread.title,
          // Una respuesta de un tema retirado ya no está a la vista.
          visible: row.status === 'visible' && row.thread.status === 'visible',
        }
      : null;
  }
}
