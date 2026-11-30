import type { AcademicQueries } from '../../../academic/index.js';
import type {
  CurriculumCatalog,
  PlannableCurriculum,
} from '../../application/ports/external.js';

/** Mallas a través del módulo academic: solo las publicadas se pueden planificar. */
export class AcademicCurriculumCatalog implements CurriculumCatalog {
  constructor(private readonly academic: AcademicQueries) {}

  async findPublished(id: string): Promise<PlannableCurriculum | null> {
    const c = await this.academic.getCurriculumById(id);
    if (!c || c.status !== 'published') return null;
    const courseIds = await this.academic.listUniversityCourseIds(
      c.university.id,
    );
    return {
      id: c.id,
      entryIds: new Set(c.entries.map((e) => e.id)),
      entries: c.entries.map((e) => ({
        id: e.id,
        kind: e.kind,
        isSlot: e.isSlot,
        electiveGroupId: e.electiveGroupId,
      })),
      groups: c.electiveGroups.map((g) => ({
        id: g.id,
        kind: g.kind,
        courseIds: g.options.map((o) => o.courseId),
      })),
      universityCourseIds: new Set(courseIds),
    };
  }
}
