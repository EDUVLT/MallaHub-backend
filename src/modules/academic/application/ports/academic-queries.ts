import type {
  CurriculumOrigin,
  CurriculumStatus,
  EntryKind,
} from '../../domain/model/curriculum.js';

/*
 * Modelos de lectura del explorador académico. Las consultas no pasan por los agregados:
 * las resuelve infraestructura directamente (CQRS ligero), porque solo leen.
 */

export interface CurriculumSummary {
  id: string;
  slug: string;
  name: string;
  validFrom: number | null;
  origin: CurriculumOrigin;
  status: CurriculumStatus;
}

export interface ProgramSummary {
  id: string;
  slug: string;
  name: string;
  curricula: CurriculumSummary[];
}

export interface UniversitySummary {
  id: string;
  slug: string;
  name: string;
  shortName: string | null;
  country: { code: string; name: string };
  website: string | null;
  programs: ProgramSummary[];
}

export interface CurriculumEntryView {
  id: string;
  courseId: string | null;
  code: string | null;
  name: string;
  /** true si es un espacio de electivo sin curso fijo. */
  isSlot: boolean;
  kind: EntryKind;
  term: number;
  credits: number | null;
  minCredits: number | null;
  position: number;
  /** Ids de entradas de esta malla. */
  prerequisites: string[];
  electiveGroupId: string | null;
}

export interface ElectiveGroupView {
  id: string;
  name: string;
  kind: 'restricted' | 'free';
  description: string | null;
  options: {
    id: string;
    courseId: string;
    code: string | null;
    name: string;
    credits: number | null;
    requires: string[];
  }[];
}

export interface ConcentrationView {
  id: string;
  name: string;
  description: string | null;
  requiredCredits: number;
  courses: { courseId: string; code: string | null; name: string }[];
}

export interface CurriculumView extends CurriculumSummary {
  sourceUrl: string | null;
  notes: string | null;
  updatedAt: string;
  university: {
    id: string;
    slug: string;
    name: string;
    shortName: string | null;
  };
  program: { id: string; slug: string; name: string };
  terms: number;
  totalCredits: number;
  entries: CurriculumEntryView[];
  electiveGroups: ElectiveGroupView[];
  concentrations: ConcentrationView[];
}

export interface CourseAppearance {
  code: string | null;
  curriculum: {
    id: string;
    slug: string;
    name: string;
    status: CurriculumStatus;
    origin: CurriculumOrigin;
  };
  program: { slug: string; name: string };
  term: number;
  credits: number | null;
  minCredits: number | null;
  kind: EntryKind;
  electiveGroupName?: string | null;
  prerequisites: { courseId: string | null; name: string }[];
  unlocks: { courseId: string | null; name: string }[];
}

export interface CourseView {
  id: string;
  code: string | null;
  name: string;
  description: string | null;
  university: { slug: string; name: string; shortName: string | null };
  appearances: CourseAppearance[];
}

export interface CurriculumRef {
  university: string;
  program: string;
  curriculum: string;
}

export interface SearchFilters {
  /** Texto libre: nombre o sigla de universidad, nombre de carrera, nombre o código de curso. */
  q: string;
  /** Código ISO del país (PE). */
  country?: string;
  /** Slug de la universidad. */
  university?: string;
}

type UniversityRef = { slug: string; name: string; shortName: string | null };

/** Resultados agrupados; solo incluye lo que aparece en mallas publicadas. */
export interface SearchResults {
  universities: (UniversityRef & { country: { code: string; name: string } })[];
  programs: {
    slug: string;
    name: string;
    university: UniversityRef;
    /** Malla publicada más reciente de la carrera. */
    curriculum: { slug: string; name: string; origin: CurriculumOrigin };
  }[];
  courses: {
    id: string;
    code: string | null;
    name: string;
    university: UniversityRef;
  }[];
}

export abstract class AcademicQueries {
  abstract curriculumContainsPublishedCourse(
    curriculumId: string,
    courseId: string,
  ): Promise<boolean>;
  abstract listUniversityCourseIds(universityId: string): Promise<string[]>;
  abstract searchUniversityCourses(
    university: string,
    query: string,
    includeDrafts: boolean,
  ): Promise<{ id: string; code: string | null; name: string }[]>;
  /** Búsqueda pública; ignora mayúsculas y tildes. */
  abstract search(filters: SearchFilters): Promise<SearchResults>;
  abstract listCountries(): Promise<{ code: string; name: string }[]>;
  /** Público: solo mallas publicadas. Admin: también borradores. */
  abstract listUniversities(opts: {
    includeDrafts: boolean;
  }): Promise<UniversitySummary[]>;
  abstract getCurriculum(
    ref: CurriculumRef,
    opts: { includeDrafts: boolean },
  ): Promise<CurriculumView | null>;
  abstract getCurriculumById(id: string): Promise<CurriculumView | null>;
  abstract getCourse(
    id: string,
    opts: { includeDrafts: boolean },
  ): Promise<CourseView | null>;
}
