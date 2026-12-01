import { z } from 'zod';
import type {
  CourseView,
  CurriculumView,
  SearchResults,
  UniversitySummary,
} from '../../application/ports/academic-queries.js';
import {
  CURRICULUM_ORIGINS,
  CURRICULUM_STATUSES,
  ENTRY_KINDS,
  MAX_CREDITS,
  MAX_MIN_CREDITS,
  MAX_TERM,
} from '../../domain/model/curriculum.js';

/* ── Respuestas (se publican en el OpenAPI que usa el frontend) ─────────── */

const curriculumSummary = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  validFrom: z.number().int().nullable(),
  origin: z.enum(CURRICULUM_ORIGINS),
  status: z.enum(CURRICULUM_STATUSES),
});

export const universityList = z
  .array(
    z.object({
      id: z.string(),
      slug: z.string(),
      name: z.string(),
      shortName: z.string().nullable(),
      country: z.object({ code: z.string(), name: z.string() }),
      website: z.string().nullable(),
      programs: z.array(
        z.object({
          id: z.string(),
          slug: z.string(),
          name: z.string(),
          curricula: z.array(curriculumSummary),
        }),
      ),
    }),
  )
  .meta({ id: 'UniversityList' });

export const curriculumView = curriculumSummary
  .extend({
    sourceUrl: z.string().nullable(),
    notes: z.string().nullable(),
    updatedAt: z.iso.datetime(),
    university: z.object({
      id: z.string(),
      slug: z.string(),
      name: z.string(),
      shortName: z.string().nullable(),
    }),
    program: z.object({ id: z.string(), slug: z.string(), name: z.string() }),
    terms: z.number().int(),
    totalCredits: z.number().int(),
    entries: z.array(
      z.object({
        id: z.string(),
        courseId: z.string().nullable(),
        code: z.string().nullable(),
        name: z.string(),
        isSlot: z.boolean(),
        kind: z.enum(ENTRY_KINDS),
        term: z.number().int(),
        credits: z.number().int().nullable(),
        minCredits: z.number().int().nullable(),
        position: z.number().int(),
        prerequisites: z.array(z.string()),
        electiveGroupId: z.string().nullable(),
      }),
    ),
    electiveGroups: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        kind: z.enum(['restricted', 'free']),
        description: z.string().nullable(),
        options: z.array(
          z.object({
            id: z.string(),
            courseId: z.string(),
            code: z.string().nullable(),
            name: z.string(),
            credits: z.number().int().nullable(),
            requires: z.array(z.string()),
          }),
        ),
      }),
    ),
    concentrations: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        description: z.string().nullable(),
        requiredCredits: z.number().int(),
        courses: z.array(
          z.object({
            courseId: z.string(),
            code: z.string().nullable(),
            name: z.string(),
          }),
        ),
      }),
    ),
  })
  .meta({ id: 'CurriculumView' });

const courseRef = z.object({
  courseId: z.string().nullable(),
  name: z.string(),
});

export const courseView = z
  .object({
    id: z.string(),
    code: z.string().nullable(),
    name: z.string(),
    description: z.string().nullable(),
    university: z.object({
      slug: z.string(),
      name: z.string(),
      shortName: z.string().nullable(),
    }),
    appearances: z.array(
      z.object({
        code: z.string().nullable(),
        curriculum: curriculumSummary.pick({
          id: true,
          slug: true,
          name: true,
          status: true,
          origin: true,
        }),
        program: z.object({ slug: z.string(), name: z.string() }),
        term: z.number().int(),
        credits: z.number().int().nullable(),
        minCredits: z.number().int().nullable(),
        kind: z.enum(ENTRY_KINDS),
        electiveGroupName: z.string().nullable().optional(),
        prerequisites: z.array(courseRef),
        unlocks: z.array(courseRef),
      }),
    ),
  })
  .meta({ id: 'CourseView' });

const universityRef = z.object({
  slug: z.string(),
  name: z.string(),
  shortName: z.string().nullable(),
});

export const searchResults = z
  .object({
    universities: z.array(
      universityRef.extend({
        country: z.object({ code: z.string(), name: z.string() }),
      }),
    ),
    programs: z.array(
      z.object({
        slug: z.string(),
        name: z.string(),
        university: universityRef,
        curriculum: z.object({
          slug: z.string(),
          name: z.string(),
          origin: z.enum(CURRICULUM_ORIGINS),
        }),
      }),
    ),
    courses: z.array(
      z.object({
        id: z.string(),
        code: z.string().nullable(),
        name: z.string(),
        university: universityRef,
      }),
    ),
  })
  .meta({ id: 'SearchResults' });

/** Parámetros de búsqueda: al menos 2 caracteres para no devolver todo el catálogo. */
export const searchQuery = z.object({
  q: z.string().trim().min(2).max(80),
  country: z.string().trim().length(2).toUpperCase().optional(),
  university: z.string().trim().min(1).max(80).optional(),
});

export const countryList = z
  .array(z.object({ code: z.string(), name: z.string() }))
  .meta({ id: 'CountryList' });

export const created = z
  .object({ id: z.string(), slug: z.string() })
  .meta({ id: 'Created' });

export const entryCreated = z
  .object({ entryId: z.string(), courseId: z.string().nullable() })
  .meta({ id: 'EntryCreated' });

// Si los modelos de lectura cambian, esto deja de compilar hasta actualizar los contratos.
type Assert<T extends true> = T;
export type _Contracts = [
  Assert<
    UniversitySummary[] extends z.infer<typeof universityList> ? true : false
  >,
  Assert<CurriculumView extends z.infer<typeof curriculumView> ? true : false>,
  Assert<CourseView extends z.infer<typeof courseView> ? true : false>,
  Assert<SearchResults extends z.infer<typeof searchResults> ? true : false>,
];

/* ── Peticiones (admin) ───────────────────────────────────────────────── */

const optionalString = z.string().max(4000).nullish();

export const createUniversityBody = z
  .object({
    name: z.string().min(1).max(200),
    shortName: z.string().max(20).nullish(),
    countryCode: z.string().length(2),
    website: z.string().max(500).nullish(),
  })
  .meta({ id: 'CreateUniversity' });

export const createProgramBody = z
  .object({ name: z.string().min(1).max(200) })
  .meta({ id: 'CreateProgram' });

export const createCurriculumBody = z
  .object({
    name: z.string().min(1).max(200),
    validFrom: z.number().int().min(1900).max(2100).nullish(),
    notes: optionalString,
  })
  .meta({ id: 'CreateCurriculum' });

export const updateCurriculumBody = z
  .object({
    name: z.string().min(1).max(200).optional(),
    validFrom: z.number().int().min(1900).max(2100).nullish(),
    notes: optionalString,
    status: z.enum(CURRICULUM_STATUSES).optional(),
    origin: z.enum(CURRICULUM_ORIGINS).optional(),
    sourceUrl: z.string().max(500).nullish(),
  })
  .meta({ id: 'UpdateCurriculum' });

export const addEntryBody = z
  .object({
    courseName: z.string().max(200).nullish(),
    courseCode: z.string().max(20).nullish(),
    label: z.string().max(80).nullish(),
    kind: z.enum(ENTRY_KINDS),
    term: z.number().int().min(1).max(MAX_TERM),
    credits: z.number().int().min(0).max(MAX_CREDITS).nullish(),
    minCredits: z.number().int().min(1).max(MAX_MIN_CREDITS).nullish(),
  })
  .meta({ id: 'AddCurriculumEntry' });

export const updateEntryBody = z
  .object({
    code: z.string().max(20).nullish(),
    term: z.number().int().min(1).max(MAX_TERM).optional(),
    credits: z.number().int().min(0).max(MAX_CREDITS).nullish(),
    minCredits: z.number().int().min(1).max(MAX_MIN_CREDITS).nullish(),
    kind: z.enum(ENTRY_KINDS).optional(),
  })
  .meta({ id: 'UpdateCurriculumEntry' });

export const setPrerequisitesBody = z
  .object({ requires: z.array(z.string()).max(30) })
  .meta({ id: 'SetPrerequisites' });

export const updateCourseBody = z
  .object({
    name: z.string().min(1).max(200).optional(),
    code: z.string().max(20).nullish(),
    description: optionalString,
  })
  .meta({ id: 'UpdateCourse' });

export const electiveGroupBody = z
  .object({
    name: z.string().trim().min(1).max(80),
    kind: z.enum(['restricted', 'free']),
    description: z.string().max(2000).nullish(),
  })
  .meta({ id: 'ElectiveGroupInput' });
export const electiveGroupPatch = electiveGroupBody
  .partial()
  .meta({ id: 'ElectiveGroupPatch' });
export const assignElectiveGroupBody = z
  .object({ electiveGroupId: z.string().nullable() })
  .meta({ id: 'AssignElectiveGroup' });
export const electiveOptionBody = z
  .object({
    courseId: z.string().optional(),
    code: z.string().max(20).nullish(),
    name: z.string().max(200).nullish(),
    credits: z.number().int().min(0).max(30).nullish(),
    requires: z.array(z.string()).max(30).default([]),
  })
  .meta({ id: 'ElectiveOptionInput' });
export const electiveOptionPatch = z
  .object({
    credits: z.number().int().min(0).max(30).nullish(),
    requires: z.array(z.string()).max(30).optional(),
  })
  .meta({ id: 'ElectiveOptionPatch' });
export const concentrationBody = z
  .object({
    name: z.string().trim().min(1).max(80),
    description: z.string().max(2000).nullish(),
    requiredCredits: z.number().int().min(1).max(400),
    courseIds: z.array(z.string()),
  })
  .meta({ id: 'ConcentrationInput' });
export const concentrationPatch = concentrationBody
  .partial()
  .meta({ id: 'ConcentrationPatch' });
export const courseSearchQuery = z.object({
  query: z.string().trim().min(2).max(20),
});
export const courseSearchResults = z
  .array(
    z.object({ id: z.string(), code: z.string().nullable(), name: z.string() }),
  )
  .meta({ id: 'UniversityCourseSearch' });
export const createdId = z.object({ id: z.string() }).meta({ id: 'CreatedId' });
export const optionCreated = z
  .object({ id: z.string(), courseId: z.string() })
  .meta({ id: 'ElectiveOptionCreated' });

export const courseMergeInput = z.object({
  sourceId: z.string().min(1),
  destinationId: z.string().min(1),
});
export const courseMergePreview = z
  .object({
    source: z.object({
      id: z.string(),
      code: z.string().nullable(),
      name: z.string(),
    }),
    destination: z.object({
      id: z.string(),
      code: z.string().nullable(),
      name: z.string(),
    }),
    curricula: z.array(z.object({ id: z.string(), name: z.string() })),
    electiveOptions: z.number(),
    duplicateOptions: z.number(),
    concentrationCourses: z.number(),
    duplicateConcentrations: z.number(),
    proposals: z.number(),
    resources: z.number(),
    resourceVotes: z.number(),
    threads: z.number(),
    replies: z.number(),
    chosenPlanEntries: z.number(),
    reports: z.number(),
    conflicts: z.array(z.string()),
  })
  .meta({ id: 'CourseMergePreview' });
