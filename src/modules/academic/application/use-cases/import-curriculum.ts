import type { IdGenerator } from '../../../../shared/domain/id-generator.js';
import {
  InvalidAcademicDataError,
  InvalidPrerequisiteError,
  SlugTakenError,
} from '../../domain/errors/academic.errors.js';
import {
  Curriculum,
  type CurriculumOrigin,
  type EntryKind,
} from '../../domain/model/curriculum.js';
import { Program } from '../../domain/model/program.js';
import { University } from '../../domain/model/university.js';
import type {
  CountryRepository,
  CourseRepository,
  CurriculumRepository,
  ProgramRepository,
  UniversityRepository,
} from '../../domain/ports/repositories.js';
import { resolveCourse } from './manage-catalog.js';

/** Formato del archivo de importación (ver data/curricula/*.json). */
export interface CurriculumImport {
  university: {
    name: string;
    shortName?: string | null;
    countryCode: string;
    website?: string | null;
  };
  program: { name: string; slug?: string | null };
  curriculum: {
    name: string;
    slug?: string | null;
    validFrom?: number | null;
    origin?: CurriculumOrigin;
    sourceUrl?: string | null;
    notes?: string | null;
    publish?: boolean;
  };
  courses: {
    /** Curso concreto. */
    name?: string | null;
    code?: string | null;
    /** Espacio de electivo sin curso fijo. */
    label?: string | null;
    kind?: EntryKind;
    term: number;
    credits?: number | null;
    /** Créditos aprobados mínimos para llevarlo. */
    minCredits?: number | null;
    /** Prerrequisitos por código, nombre o etiqueta de otra fila del archivo. */
    requires?: string[];
    group?: string;
  }[];
  electiveGroups?: {
    name: string;
    kind?: 'restricted' | 'free';
    description?: string | null;
    options?: {
      code?: string | null;
      name?: string | null;
      credits?: number | null;
      requires?: string[];
    }[];
  }[];
  concentrations?: {
    name: string;
    description?: string | null;
    requiredCredits: number;
    courses: string[];
  }[];
}

export interface ImportResult {
  universityCreated: boolean;
  programCreated: boolean;
  curriculumId: string;
  url: string;
  courses: number;
  prerequisites: number;
}

/**
 * Carga una malla completa desde un archivo. Crea la universidad y la carrera si no existen
 * (por su identificador) y reutiliza los cursos de la universidad. Falla si la malla ya existe.
 */
export class ImportCurriculum {
  constructor(
    private readonly countries: CountryRepository,
    private readonly universities: UniversityRepository,
    private readonly programs: ProgramRepository,
    private readonly curricula: CurriculumRepository,
    private readonly courses: CourseRepository,
    private readonly ids: IdGenerator,
  ) {}

  async execute(data: CurriculumImport): Promise<ImportResult> {
    // 1. Universidad
    const candidate = University.create({
      id: this.ids.next(),
      ...data.university,
    });
    let university = await this.universities.findBySlug(candidate.slug.value);
    const universityCreated = !university;
    if (!university) {
      if (!(await this.countries.exists(candidate.countryCode))) {
        throw new InvalidAcademicDataError(
          `El país ${candidate.countryCode} aún no está registrado`,
        );
      }
      await this.universities.save(candidate);
      university = candidate;
    }

    // 2. Carrera
    const programCandidate = Program.create({
      id: this.ids.next(),
      universityId: university.id,
      ...data.program,
    });
    let program = await this.programs.findBySlug(
      university.id,
      programCandidate.slug.value,
    );
    const programCreated = !program;
    if (!program) {
      await this.programs.save(programCandidate);
      program = programCandidate;
    }

    // 3. Malla
    const curriculum = Curriculum.create({
      id: this.ids.next(),
      programId: program.id,
      name: data.curriculum.name,
      slug: data.curriculum.slug,
      validFrom: data.curriculum.validFrom,
      notes: data.curriculum.notes,
    });
    if (await this.curricula.findBySlug(program.id, curriculum.slug.value)) {
      throw new SlugTakenError(curriculum.slug.value);
    }

    // 4. Cursos (primero todos, luego los prerrequisitos, que se refieren entre filas)
    const byKey = new Map<string, string>();
    const key = (s: string) => s.trim().toLowerCase();
    for (const row of data.courses) {
      const course = row.name?.trim()
        ? await resolveCourse(this.courses, this.ids, {
            universityId: university.id,
            name: row.name,
            code: row.code,
          })
        : null;
      const entry = curriculum.addEntry({
        id: this.ids.next(),
        code: row.code ?? course?.code,
        course: course ? { id: course.id, name: course.name } : null,
        label: row.label,
        kind: row.kind ?? 'required',
        term: row.term,
        credits: row.credits,
        minCredits: row.minCredits,
      });
      for (const k of [row.code, row.name, row.label]) {
        if (k?.trim()) byKey.set(key(k), entry.id);
      }
    }

    let prerequisites = 0;
    for (const [index, row] of data.courses.entries()) {
      if (!row.requires?.length) continue;
      const entryId = curriculum.entries[index].id;
      const required = row.requires.map((ref) => {
        const id = byKey.get(key(ref));
        if (!id) {
          throw new InvalidPrerequisiteError(
            `"${row.name ?? row.label}": el prerrequisito "${ref}" no está en el archivo`,
          );
        }
        return id;
      });
      curriculum.setPrerequisites(entryId, required);
      prerequisites += required.length;
    }

    for (const group of data.electiveGroups ?? []) {
      const id = this.ids.next();
      curriculum.addGroup({
        id,
        name: group.name,
        kind: group.kind ?? 'restricted',
        description: group.description,
      });
      for (const option of group.options ?? []) {
        if (!option.name && !option.code)
          throw new InvalidAcademicDataError(
            `La opción de ${group.name} necesita nombre o código`,
          );
        const existing = option.code
          ? await this.courses.findByCode(university.id, option.code)
          : null;
        const course =
          existing ??
          (await resolveCourse(this.courses, this.ids, {
            universityId: university.id,
            name: option.name ?? option.code ?? '',
            code: option.code,
          }));
        curriculum.addOption(id, {
          id: this.ids.next(),
          courseId: course.id,
          credits: option.credits,
          requires: (option.requires ?? []).map((ref) => {
            const entryId = byKey.get(key(ref));
            if (!entryId)
              throw new InvalidPrerequisiteError(
                `El prerrequisito ${ref} no está en la malla`,
              );
            return entryId;
          }),
        });
      }
    }
    for (const [index, row] of data.courses.entries()) {
      if (!row.group) continue;
      const group = curriculum.electiveGroups.find(
        (g) => key(g.name) === key(row.group!),
      );
      if (!group)
        throw new InvalidAcademicDataError(
          `El grupo ${row.group} no está definido`,
        );
      curriculum.assignGroup(curriculum.entries[index].id, group.id);
    }
    for (const concentration of data.concentrations ?? []) {
      const courseIds: string[] = [];
      for (const ref of concentration.courses) {
        const entry = curriculum.entries.find(
          (item) => item.id === byKey.get(key(ref)),
        );
        const existing =
          (entry?.courseId
            ? await this.courses.findById(entry.courseId)
            : null) ??
          (await this.courses.findByCode(university.id, ref)) ??
          (await this.courses.findByName(university.id, ref));
        if (!existing)
          throw new InvalidAcademicDataError(`El curso ${ref} no existe`);
        courseIds.push(existing.id);
      }
      curriculum.addConcentration({
        id: this.ids.next(),
        name: concentration.name,
        description: concentration.description ?? null,
        requiredCredits: concentration.requiredCredits,
        courseIds,
      });
    }

    if (data.curriculum.origin) {
      curriculum.setOrigin(data.curriculum.origin, data.curriculum.sourceUrl);
    }
    if (data.curriculum.publish) curriculum.publish();

    await this.curricula.save(curriculum);
    return {
      universityCreated,
      programCreated,
      curriculumId: curriculum.id,
      url: `/universidades/${university.slug.value}/${program.slug.value}/${curriculum.slug.value}`,
      courses: curriculum.entries.length,
      prerequisites,
    };
  }
}
