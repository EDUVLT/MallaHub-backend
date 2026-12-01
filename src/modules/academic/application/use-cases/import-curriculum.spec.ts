import type { IdGenerator } from '../../../../shared/domain/id-generator.js';
import { Course } from '../../domain/model/course.js';
import type {
  CountryRepository,
  CourseRepository,
  CurriculumRepository,
  ProgramRepository,
  UniversityRepository,
} from '../../domain/ports/repositories.js';
import { ImportCurriculum } from './import-curriculum.js';

describe('ImportCurriculum', () => {
  it('reutiliza por nombre un curso con código nuevo y guarda ese código en la aparición', async () => {
    const old = Course.create({
      id: 'old',
      universityId: 'u1',
      name: 'Análisis y Diseño de Algoritmos',
      code: 'CS3026',
    });
    let savedCourse: Course | undefined;
    const courses = {
      findByCode: vi.fn(async () => null),
      findByName: vi.fn(async () => old),
      save: vi.fn(async (course: Course) => {
        savedCourse = course;
      }),
    } as unknown as CourseRepository;
    let savedEntry:
      { courseId: string | null; code: string | null } | undefined;
    const curricula = {
      findBySlug: vi.fn(async () => null),
      save: vi.fn(
        async (curriculum: {
          entries: readonly { courseId: string | null; code: string | null }[];
        }) => {
          savedEntry = curriculum.entries[0];
        },
      ),
    } as unknown as CurriculumRepository;
    let next = 0;
    const importer = new ImportCurriculum(
      { exists: async () => true } as CountryRepository,
      {
        findBySlug: async () => null,
        save: async () => undefined,
      } as unknown as UniversityRepository,
      {
        findBySlug: async () => null,
        save: async () => undefined,
      } as unknown as ProgramRepository,
      curricula,
      courses,
      { next: () => `id${++next}` } as IdGenerator,
    );
    await importer.execute({
      university: { name: 'UTEC', countryCode: 'PE' },
      program: { name: 'Computación' },
      curriculum: { name: '2026' },
      courses: [
        { name: 'Análisis y Diseño de Algoritmos', code: 'cs6014', term: 1 },
      ],
    });
    expect(savedEntry).toMatchObject({ courseId: old.id, code: 'CS6014' });
    expect(savedCourse).toBeUndefined();
  });
});
