import type { AcademicQueries } from '../../../academic/index.js';
import type {
  DiscussionQueries,
  RemovePost,
} from '../../../discussions/index.js';
import type {
  ResourceQueries,
  ReviewResource,
} from '../../../resources/index.js';
import type {
  DiscussionDecisions,
  PostTarget,
  ReportTargets,
  ResourceDecisions,
  TargetInfo,
} from '../../application/ports/external.js';
import type { ReportTarget } from '../../domain/model/report.js';

const resourcePath = (courseId: string) => `/cursos/${courseId}#recursos`;
const threadPath = (courseId: string, threadId: string, replyId?: string) =>
  `/cursos/${courseId}/debates/${threadId}${replyId ? `#r-${replyId}` : ''}`;

/**
 * Solo lo público es reportable: recursos publicados, cursos, mallas publicadas y
 * mensajes visibles de los debates.
 */
export class AcademicResourceTargets implements ReportTargets {
  constructor(
    private readonly academic: AcademicQueries,
    private readonly resources: ResourceQueries,
    private readonly discussions: DiscussionQueries,
  ) {}

  async find(type: ReportTarget, id: string): Promise<TargetInfo | null> {
    switch (type) {
      case 'resource': {
        const ref = await this.resources.findRef(id);
        return ref?.status === 'approved'
          ? { label: ref.title, path: resourcePath(ref.course.id) }
          : null;
      }
      case 'course': {
        const course = await this.academic.getCourse(id, {
          includeDrafts: false,
        });
        return course
          ? {
              label: course.code
                ? `${course.code} · ${course.name}`
                : course.name,
              path: `/cursos/${course.id}`,
            }
          : null;
      }
      case 'thread': {
        const ref = await this.discussions.findThreadRef(id);
        return ref?.visible
          ? { label: ref.threadTitle, path: threadPath(ref.courseId, id) }
          : null;
      }
      case 'reply': {
        const ref = await this.discussions.findReplyRef(id);
        return ref?.visible
          ? {
              label: `Respuesta en «${ref.threadTitle}»`,
              path: threadPath(ref.courseId, ref.threadId, id),
            }
          : null;
      }
      case 'curriculum': {
        const c = await this.academic.getCurriculumById(id);
        return c && c.status === 'published'
          ? {
              label: `${c.program.name} · ${c.name}`,
              path: `/universidades/${c.university.slug}/${c.program.slug}/${c.slug}`,
            }
          : null;
      }
    }
  }
}

/** Decisiones sobre recursos a través del módulo resources. */
export class ResourceModuleDecisions implements ResourceDecisions {
  constructor(
    private readonly review: ReviewResource,
    private readonly resources: ResourceQueries,
  ) {}

  async approve(moderatorId: string, id: string): Promise<TargetInfo> {
    return info(await this.review.approve(moderatorId, id));
  }

  async reject(
    moderatorId: string,
    id: string,
    note: string,
  ): Promise<TargetInfo> {
    return info(await this.review.reject(moderatorId, id, note));
  }

  async withdraw(
    moderatorId: string,
    id: string,
    note: string,
  ): Promise<TargetInfo | null> {
    const ref = await this.resources.findRef(id);
    if (ref?.status === 'withdrawn') return null;
    return info(await this.review.withdraw(moderatorId, id, note));
  }

  async restore(moderatorId: string, id: string): Promise<TargetInfo> {
    return info(await this.review.restore(moderatorId, id));
  }

  countPending() {
    return this.resources.countPending();
  }
}

/** Retiro de mensajes a través del módulo discussions. */
export class DiscussionModuleDecisions implements DiscussionDecisions {
  constructor(private readonly posts: RemovePost) {}

  async remove(
    moderatorId: string,
    type: PostTarget,
    id: string,
    note: string | null,
  ): Promise<TargetInfo | null> {
    const removed =
      type === 'thread'
        ? await this.posts.thread(moderatorId, id, note)
        : await this.posts.reply(moderatorId, id, note);
    return removed
      ? {
          label: removed.label,
          path: threadPath(removed.courseId, removed.threadId),
        }
      : null;
  }
}

const info = (r: { title: string; courseId: string }): TargetInfo => ({
  label: r.title,
  path: resourcePath(r.courseId),
});
