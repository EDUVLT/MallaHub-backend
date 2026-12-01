import type { Prisma } from '../../../../generated/prisma/client.js';
import type { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service.js';
import type {
  AcademicQueries,
  CourseView,
  CurriculumRef,
  CurriculumView,
  SearchFilters,
  SearchResults,
  UniversitySummary,
} from '../../application/ports/academic-queries.js';
import { searchAcademic } from './prisma-academic.search.js';
import type {
  CurriculumOrigin,
  CurriculumStatus,
  EntryKind,
} from '../../domain/model/curriculum.js';

const published = (includeDrafts: boolean) =>
  includeDrafts ? {} : { status: 'published' };

/**
 * Electivos y concentraciones se cargan aparte (`withExtras`): en una sola consulta Prisma
 * lanza todas las subconsultas a la vez, y la base local de desarrollo (PGlite) se cae.
 */
const CURRICULUM_EXTRAS_INCLUDE = {
  electiveGroups: {
    include: {
      options: {
        include: {
          course: { select: { code: true, name: true } },
          prerequisites: { select: { entryId: true } },
        },
      },
    },
    orderBy: { position: 'asc' },
  },
  concentrations: {
    include: {
      courses: { include: { course: { select: { code: true, name: true } } } },
    },
  },
} satisfies Prisma.CurriculumInclude;

const CURRICULUM_VIEW_INCLUDE = {
  program: {
    select: {
      id: true,
      slug: true,
      name: true,
      university: {
        select: { id: true, slug: true, name: true, shortName: true },
      },
    },
  },
  entries: {
    include: {
      course: { select: { code: true, name: true } },
      prerequisites: { select: { requiresId: true } },
    },
    orderBy: [{ term: 'asc' }, { position: 'asc' }],
  },
} satisfies Prisma.CurriculumInclude;

export class PrismaAcademicQueries implements AcademicQueries {
  constructor(private readonly prisma: PrismaService) {}

  async curriculumContainsPublishedCourse(
    curriculumId: string,
    courseId: string,
  ): Promise<boolean> {
    return (
      (await this.prisma.curriculumCourse.count({
        where: { curriculumId, courseId, curriculum: { status: 'published' } },
      })) > 0
    );
  }

  async listUniversityCourseIds(universityId: string): Promise<string[]> {
    return (
      await this.prisma.course.findMany({
        where: { universityId },
        select: { id: true },
      })
    ).map((x) => x.id);
  }

  async searchUniversityCourses(
    university: string,
    query: string,
    includeDrafts: boolean,
  ) {
    return this.prisma.course
      .findMany({
        where: {
          university: { slug: university },
          AND: [
            {
              OR: [
                { name: { contains: query, mode: 'insensitive' } },
                { code: { contains: query, mode: 'insensitive' } },
                {
                  entries: {
                    some: {
                      code: { contains: query, mode: 'insensitive' },
                      ...(includeDrafts
                        ? {}
                        : { curriculum: { status: 'published' } }),
                    },
                  },
                },
              ],
            },
            ...(includeDrafts
              ? []
              : [
                  {
                    OR: [
                      {
                        entries: {
                          some: { curriculum: { status: 'published' } },
                        },
                      },
                      {
                        electiveOptions: {
                          some: {
                            group: { curriculum: { status: 'published' } },
                          },
                        },
                      },
                    ],
                  },
                ]),
          ],
        },
        select: {
          id: true,
          code: true,
          name: true,
          entries: {
            where: { curriculum: published(includeDrafts) },
            orderBy: [{ curriculum: { validFrom: 'desc' } }],
            select: { code: true },
          },
        },
        take: 20,
        orderBy: { name: 'asc' },
      })
      .then((rows) =>
        rows.map(({ entries, ...course }) => ({
          ...course,
          code: entries[0]?.code ?? course.code,
        })),
      );
  }

  search(filters: SearchFilters): Promise<SearchResults> {
    return searchAcademic(this.prisma, filters);
  }

  listCountries() {
    return this.prisma.country.findMany({ orderBy: { name: 'asc' } });
  }

  async listUniversities({
    includeDrafts,
  }: {
    includeDrafts: boolean;
  }): Promise<UniversitySummary[]> {
    const rows = await this.prisma.university.findMany({
      orderBy: { name: 'asc' },
      include: {
        country: true,
        programs: {
          orderBy: { name: 'asc' },
          include: {
            curricula: {
              where: published(includeDrafts),
              orderBy: [{ validFrom: 'desc' }, { name: 'asc' }],
            },
          },
        },
      },
    });

    return rows
      .map((u) => ({
        id: u.id,
        slug: u.slug,
        name: u.name,
        shortName: u.shortName,
        country: { code: u.country.code, name: u.country.name },
        website: u.website,
        programs: u.programs
          .filter((p) => includeDrafts || p.curricula.length > 0)
          .map((p) => ({
            id: p.id,
            slug: p.slug,
            name: p.name,
            curricula: p.curricula.map((c) => ({
              id: c.id,
              slug: c.slug,
              name: c.name,
              validFrom: c.validFrom,
              origin: c.origin as CurriculumOrigin,
              status: c.status as CurriculumStatus,
            })),
          })),
      }))
      .filter((u) => includeDrafts || u.programs.length > 0);
  }

  async getCurriculum(
    ref: CurriculumRef,
    { includeDrafts }: { includeDrafts: boolean },
  ): Promise<CurriculumView | null> {
    const row = await this.prisma.curriculum.findFirst({
      where: {
        slug: ref.curriculum,
        ...published(includeDrafts),
        program: { slug: ref.program, university: { slug: ref.university } },
      },
      include: CURRICULUM_VIEW_INCLUDE,
    });
    return row ? toView(await this.withExtras(row)) : null;
  }

  async getCurriculumById(id: string): Promise<CurriculumView | null> {
    const row = await this.prisma.curriculum.findUnique({
      where: { id },
      include: CURRICULUM_VIEW_INCLUDE,
    });
    return row ? toView(await this.withExtras(row)) : null;
  }

  /** Agrega grupos de electivos y concentraciones, en consultas secuenciales. */
  private async withExtras<T extends { id: string }>(row: T) {
    const electiveGroups = await this.prisma.electiveGroup.findMany({
      where: { curriculumId: row.id },
      ...CURRICULUM_EXTRAS_INCLUDE.electiveGroups,
    });
    const concentrations = await this.prisma.concentration.findMany({
      where: { curriculumId: row.id },
      ...CURRICULUM_EXTRAS_INCLUDE.concentrations,
    });
    return { ...row, electiveGroups, concentrations };
  }

  async getCourse(
    id: string,
    { includeDrafts }: { includeDrafts: boolean },
  ): Promise<CourseView | null> {
    const course = await this.prisma.course.findUnique({
      where: { id },
      include: {
        university: { select: { slug: true, name: true, shortName: true } },
        entries: {
          where: { curriculum: published(includeDrafts) },
          include: {
            curriculum: {
              select: {
                id: true,
                slug: true,
                name: true,
                status: true,
                origin: true,
                validFrom: true,
                program: { select: { slug: true, name: true } },
              },
            },
            prerequisites: {
              include: {
                requires: {
                  select: {
                    courseId: true,
                    label: true,
                    course: { select: { name: true } },
                  },
                },
              },
            },
            requiredBy: {
              include: {
                entry: {
                  select: {
                    courseId: true,
                    label: true,
                    course: { select: { name: true } },
                  },
                },
              },
            },
          },
        },
        electiveOptions: {
          where: { group: { curriculum: published(includeDrafts) } },
          include: {
            group: {
              include: {
                curriculum: {
                  include: { program: { select: { slug: true, name: true } } },
                },
              },
            },
            prerequisites: {
              include: {
                entry: { include: { course: { select: { name: true } } } },
              },
            },
          },
        },
      },
    });
    if (!course) return null;

    const ref = (e: {
      courseId: string | null;
      label: string | null;
      course: { name: string } | null;
    }) => ({ courseId: e.courseId, name: e.course?.name ?? e.label ?? '' });

    return {
      id: course.id,
      code:
        [...course.entries]
          .sort(
            (a, b) =>
              (b.curriculum.validFrom ?? 0) - (a.curriculum.validFrom ?? 0),
          )
          .find((entry) => entry.curriculum.status === 'published')?.code ??
        course.code,
      name: course.name,
      description: course.description,
      university: course.university,
      appearances: course.entries
        .sort(
          (a, b) =>
            (b.curriculum.validFrom ?? 0) - (a.curriculum.validFrom ?? 0),
        )
        .map((e) => ({
          code: e.code ?? course.code,
          curriculum: {
            id: e.curriculum.id,
            slug: e.curriculum.slug,
            name: e.curriculum.name,
            status: e.curriculum.status as CurriculumStatus,
            origin: e.curriculum.origin as CurriculumOrigin,
          },
          program: e.curriculum.program,
          term: e.term,
          credits: e.credits,
          minCredits: e.minCredits,
          kind: e.kind as EntryKind,
          prerequisites: e.prerequisites.map((p) => ref(p.requires)),
          unlocks: e.requiredBy.map((p) => ref(p.entry)),
        }))
        .concat(
          course.electiveOptions.map((o) => ({
            code: course.code,
            curriculum: {
              id: o.group.curriculum.id,
              slug: o.group.curriculum.slug,
              name: `Opción de ${o.group.name} · ${o.group.curriculum.name}`,
              status: o.group.curriculum.status as CurriculumStatus,
              origin: o.group.curriculum.origin as CurriculumOrigin,
            },
            program: o.group.curriculum.program,
            term: 0,
            credits: o.credits,
            minCredits: null,
            kind: 'elective' as EntryKind,
            electiveGroupName: o.group.name,
            prerequisites: o.prerequisites.map((p) =>
              ref({
                courseId: p.entry.courseId,
                label: p.entry.label,
                course: p.entry.course,
              }),
            ),
            unlocks: [],
          })),
        ),
    };
  }
}

type CurriculumRow = {
  id: string;
  slug: string;
  name: string;
  validFrom: number | null;
  origin: string;
  status: string;
  sourceUrl: string | null;
  notes: string | null;
  updatedAt: Date;
  program: {
    id: string;
    slug: string;
    name: string;
    university: {
      id: string;
      slug: string;
      name: string;
      shortName: string | null;
    };
  };
  entries: {
    id: string;
    code: string | null;
    courseId: string | null;
    label: string | null;
    kind: string;
    term: number;
    credits: number | null;
    minCredits: number | null;
    position: number;
    electiveGroupId: string | null;
    course: { code: string | null; name: string } | null;
    prerequisites: { requiresId: string }[];
  }[];
  electiveGroups: {
    id: string;
    name: string;
    kind: string;
    description: string | null;
    options: {
      id: string;
      courseId: string;
      credits: number | null;
      course: { code: string | null; name: string };
      prerequisites: { entryId: string }[];
    }[];
  }[];
  concentrations: {
    id: string;
    name: string;
    description: string | null;
    requiredCredits: number;
    courses: {
      courseId: string;
      course: { code: string | null; name: string };
    }[];
  }[];
};

function toView(row: CurriculumRow): CurriculumView {
  const entries = row.entries.map((e) => ({
    id: e.id,
    courseId: e.courseId,
    code: e.code ?? e.course?.code ?? null,
    name: e.course?.name ?? e.label ?? '',
    isSlot: e.courseId === null,
    kind: e.kind as EntryKind,
    term: e.term,
    credits: e.credits,
    minCredits: e.minCredits,
    position: e.position,
    electiveGroupId: e.electiveGroupId,
    prerequisites: e.prerequisites.map((p) => p.requiresId),
  }));
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    validFrom: row.validFrom,
    origin: row.origin as CurriculumOrigin,
    status: row.status as CurriculumStatus,
    sourceUrl: row.sourceUrl,
    notes: row.notes,
    updatedAt: row.updatedAt.toISOString(),
    university: row.program.university,
    program: {
      id: row.program.id,
      slug: row.program.slug,
      name: row.program.name,
    },
    terms: entries.reduce((max, e) => Math.max(max, e.term), 0),
    totalCredits: entries.reduce((sum, e) => sum + (e.credits ?? 0), 0),
    entries,
    electiveGroups: row.electiveGroups.map((g) => ({
      id: g.id,
      name: g.name,
      kind: g.kind as 'free' | 'restricted',
      description: g.description,
      options: g.options.map((o) => ({
        id: o.id,
        courseId: o.courseId,
        code: o.course.code,
        name: o.course.name,
        credits: o.credits,
        requires: o.prerequisites.map((p) => p.entryId),
      })),
    })),
    concentrations: row.concentrations.map((c) => ({
      id: c.id,
      name: c.name,
      description: c.description,
      requiredCredits: c.requiredCredits,
      courses: c.courses.map((x) => ({
        courseId: x.courseId,
        code: x.course.code,
        name: x.course.name,
      })),
    })),
  };
}
