import type { Course } from '../model/course.js';
import type { Curriculum } from '../model/curriculum.js';
import type { Program } from '../model/program.js';
import type { University } from '../model/university.js';

export abstract class CountryRepository {
  abstract exists(code: string): Promise<boolean>;
}

export abstract class UniversityRepository {
  abstract findById(id: string): Promise<University | null>;
  abstract findBySlug(slug: string): Promise<University | null>;
  abstract save(university: University): Promise<void>;
}

export abstract class ProgramRepository {
  abstract findById(id: string): Promise<Program | null>;
  abstract findBySlug(
    universityId: string,
    slug: string,
  ): Promise<Program | null>;
  abstract save(program: Program): Promise<void>;
}

export abstract class CourseRepository {
  abstract findById(id: string): Promise<Course | null>;
  abstract findByCode(
    universityId: string,
    code: string,
  ): Promise<Course | null>;
  /** Búsqueda exacta sin distinguir mayúsculas (para reutilizar cursos sin código). */
  abstract findByName(
    universityId: string,
    name: string,
  ): Promise<Course | null>;
  abstract save(course: Course): Promise<void>;
}

export abstract class CurriculumRepository {
  abstract listDraftIds(): Promise<string[]>;
  abstract findById(id: string): Promise<Curriculum | null>;
  abstract findBySlug(
    programId: string,
    slug: string,
  ): Promise<Curriculum | null>;
  /** Guarda la malla completa (datos, entradas y prerrequisitos) de forma atómica. */
  abstract save(curriculum: Curriculum): Promise<void>;
}
