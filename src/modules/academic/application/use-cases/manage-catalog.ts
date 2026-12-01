import type { IdGenerator } from '../../../../shared/domain/id-generator.js';
import {
  CourseCodeTakenError,
  courseNotFound,
  InvalidAcademicDataError,
  programNotFound,
  SlugTakenError,
  universityNotFound,
} from '../../domain/errors/academic.errors.js';
import { Course } from '../../domain/model/course.js';
import { Curriculum } from '../../domain/model/curriculum.js';
import { Program } from '../../domain/model/program.js';
import { University } from '../../domain/model/university.js';
import type {
  CountryRepository,
  CourseRepository,
  CurriculumRepository,
  ProgramRepository,
  UniversityRepository,
} from '../../domain/ports/repositories.js';

/** Alta de universidades, carreras y mallas, y edición de la ficha de un curso (admins). */
export class ManageCatalog {
  constructor(
    private readonly countries: CountryRepository,
    private readonly universities: UniversityRepository,
    private readonly programs: ProgramRepository,
    private readonly curricula: CurriculumRepository,
    private readonly courses: CourseRepository,
    private readonly ids: IdGenerator,
  ) {}

  async createUniversity(input: {
    name: string;
    shortName?: string | null;
    countryCode: string;
    website?: string | null;
    slug?: string | null;
  }): Promise<{ id: string; slug: string }> {
    const university = University.create({ id: this.ids.next(), ...input });
    if (!(await this.countries.exists(university.countryCode))) {
      throw new InvalidAcademicDataError(
        `El país ${university.countryCode} aún no está registrado`,
      );
    }
    if (await this.universities.findBySlug(university.slug.value)) {
      throw new SlugTakenError(university.slug.value);
    }
    await this.universities.save(university);
    return { id: university.id, slug: university.slug.value };
  }

  async createProgram(input: {
    universityId: string;
    name: string;
    slug?: string | null;
  }): Promise<{ id: string; slug: string }> {
    if (!(await this.universities.findById(input.universityId))) {
      throw universityNotFound(input.universityId);
    }
    const program = Program.create({ id: this.ids.next(), ...input });
    if (
      await this.programs.findBySlug(input.universityId, program.slug.value)
    ) {
      throw new SlugTakenError(program.slug.value);
    }
    await this.programs.save(program);
    return { id: program.id, slug: program.slug.value };
  }

  async createCurriculum(input: {
    programId: string;
    name: string;
    slug?: string | null;
    validFrom?: number | null;
    notes?: string | null;
  }): Promise<{ id: string; slug: string }> {
    if (!(await this.programs.findById(input.programId))) {
      throw programNotFound(input.programId);
    }
    const curriculum = Curriculum.create({ id: this.ids.next(), ...input });
    if (
      await this.curricula.findBySlug(input.programId, curriculum.slug.value)
    ) {
      throw new SlugTakenError(curriculum.slug.value);
    }
    await this.curricula.save(curriculum);
    return { id: curriculum.id, slug: curriculum.slug.value };
  }

  async updateCourse(
    courseId: string,
    patch: { name?: string; code?: string | null; description?: string | null },
  ): Promise<void> {
    const course = await this.courses.findById(courseId);
    if (!course) throw courseNotFound(courseId);
    course.update(patch);
    if (course.code) {
      const other = await this.courses.findByCode(
        course.universityId,
        course.code,
      );
      if (other && other.id !== course.id) {
        throw new CourseCodeTakenError(course.code);
      }
    }
    await this.courses.save(course);
  }
}

/**
 * Busca el curso de la universidad por código o, si no tiene, por nombre; si no existe,
 * lo crea. Así la misma asignatura se reutiliza entre versiones de malla.
 */
export async function resolveCourse(
  courses: CourseRepository,
  ids: IdGenerator,
  input: { universityId: string; name: string; code?: string | null },
): Promise<Course> {
  const code = Course.normalizeCode(input.code);
  const existing =
    (code ? await courses.findByCode(input.universityId, code) : null) ??
    (await courses.findByName(input.universityId, input.name.trim()));
  if (existing) return existing;

  const course = Course.create({
    id: ids.next(),
    universityId: input.universityId,
    name: input.name,
    code,
  });
  await courses.save(course);
  return course;
}
