import type { IdGenerator } from '../../../../shared/domain/id-generator.js';
import {
  curriculumNotFound,
  programNotFound,
} from '../../domain/errors/academic.errors.js';
import type {
  Curriculum,
  CurriculumOrigin,
  CurriculumStatus,
  EntryKind,
} from '../../domain/model/curriculum.js';
import type {
  CourseRepository,
  CurriculumRepository,
  ProgramRepository,
} from '../../domain/ports/repositories.js';
import { resolveCourse } from './manage-catalog.js';

/** Edición de una malla por un admin: cursos, ciclos, prerrequisitos, estado y origen. */
export class EditCurriculum {
  constructor(
    private readonly curricula: CurriculumRepository,
    private readonly programs: ProgramRepository,
    private readonly courses: CourseRepository,
    private readonly ids: IdGenerator,
  ) {}

  async updateDetails(
    curriculumId: string,
    patch: {
      name?: string;
      validFrom?: number | null;
      notes?: string | null;
      status?: CurriculumStatus;
      origin?: CurriculumOrigin;
      sourceUrl?: string | null;
    },
  ): Promise<void> {
    await this.change(curriculumId, (curriculum) => {
      curriculum.updateDetails(patch);
      if (patch.origin !== undefined || patch.sourceUrl !== undefined) {
        curriculum.setOrigin(
          patch.origin ?? curriculum.origin,
          patch.sourceUrl,
        );
      }
      if (patch.status === 'published') curriculum.publish();
      if (patch.status === 'draft') curriculum.unpublish();
    });
  }

  /**
   * Agrega un curso a la malla. Si se indica nombre (y opcionalmente código), se reutiliza
   * el curso existente de la universidad o se crea uno; sin curso, `label` crea un espacio
   * de electivo ("Electivo 1").
   */
  async addEntry(
    curriculumId: string,
    input: {
      courseName?: string | null;
      courseCode?: string | null;
      label?: string | null;
      kind: EntryKind;
      term: number;
      credits?: number | null;
      minCredits?: number | null;
    },
  ): Promise<{ entryId: string; courseId: string | null }> {
    const curriculum = await this.load(curriculumId);
    const universityId = await this.universityOf(curriculum);

    const course = input.courseName?.trim()
      ? await resolveCourse(this.courses, this.ids, {
          universityId,
          name: input.courseName,
          code: input.courseCode,
        })
      : null;

    const entry = curriculum.addEntry({
      id: this.ids.next(),
      course: course ? { id: course.id, name: course.name } : null,
      label: input.label,
      kind: input.kind,
      term: input.term,
      credits: input.credits,
      minCredits: input.minCredits,
    });
    await this.curricula.save(curriculum);
    return { entryId: entry.id, courseId: entry.courseId };
  }

  async updateEntry(
    curriculumId: string,
    entryId: string,
    patch: {
      term?: number;
      credits?: number | null;
      minCredits?: number | null;
      kind?: EntryKind;
    },
  ): Promise<void> {
    await this.change(curriculumId, (c) => c.updateEntry(entryId, patch));
  }

  async removeEntry(curriculumId: string, entryId: string): Promise<void> {
    await this.change(curriculumId, (c) => c.removeEntry(entryId));
  }

  async setPrerequisites(
    curriculumId: string,
    entryId: string,
    requires: string[],
  ): Promise<void> {
    await this.change(curriculumId, (c) =>
      c.setPrerequisites(entryId, requires),
    );
  }

  private async change(
    curriculumId: string,
    mutate: (curriculum: Curriculum) => void,
  ): Promise<void> {
    const curriculum = await this.load(curriculumId);
    mutate(curriculum);
    await this.curricula.save(curriculum);
  }

  private async load(curriculumId: string): Promise<Curriculum> {
    const curriculum = await this.curricula.findById(curriculumId);
    if (!curriculum) throw curriculumNotFound(curriculumId);
    return curriculum;
  }

  private async universityOf(curriculum: Curriculum): Promise<string> {
    const program = await this.programs.findById(curriculum.programId);
    if (!program) throw programNotFound(curriculum.programId);
    return program.universityId;
  }
}
