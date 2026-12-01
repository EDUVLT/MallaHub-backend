import type { Prisma } from '../../../../generated/prisma/client.js';
import type { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service.js';
import { Course } from '../../domain/model/course.js';
import {
  Curriculum,
  type CurriculumOrigin,
  type CurriculumStatus,
  type EntryKind,
} from '../../domain/model/curriculum.js';
import { Program } from '../../domain/model/program.js';
import { Slug } from '../../domain/model/slug.js';
import { University } from '../../domain/model/university.js';
import type {
  CountryRepository,
  CourseRepository,
  CurriculumRepository,
  ProgramRepository,
  UniversityRepository,
} from '../../domain/ports/repositories.js';

export class PrismaCountryRepository implements CountryRepository {
  constructor(private readonly prisma: PrismaService) {}

  async exists(code: string): Promise<boolean> {
    return (await this.prisma.country.count({ where: { code } })) > 0;
  }
}

export class PrismaUniversityRepository implements UniversityRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: string): Promise<University | null> {
    const row = await this.prisma.university.findUnique({ where: { id } });
    return row ? toUniversity(row) : null;
  }

  async findBySlug(slug: string): Promise<University | null> {
    const row = await this.prisma.university.findUnique({ where: { slug } });
    return row ? toUniversity(row) : null;
  }

  async save(u: University): Promise<void> {
    const data = {
      slug: u.slug.value,
      name: u.name,
      shortName: u.shortName,
      countryCode: u.countryCode,
      website: u.website,
    };
    await this.prisma.university.upsert({
      where: { id: u.id },
      create: { id: u.id, ...data },
      update: data,
    });
  }
}

function toUniversity(row: {
  id: string;
  slug: string;
  name: string;
  shortName: string | null;
  countryCode: string;
  website: string | null;
}): University {
  return University.restore(row.id, {
    slug: Slug.create(row.slug),
    name: row.name,
    shortName: row.shortName,
    countryCode: row.countryCode,
    website: row.website,
  });
}

export class PrismaProgramRepository implements ProgramRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: string): Promise<Program | null> {
    const row = await this.prisma.program.findUnique({ where: { id } });
    return row ? toProgram(row) : null;
  }

  async findBySlug(
    universityId: string,
    slug: string,
  ): Promise<Program | null> {
    const row = await this.prisma.program.findUnique({
      where: { universityId_slug: { universityId, slug } },
    });
    return row ? toProgram(row) : null;
  }

  async save(p: Program): Promise<void> {
    const data = {
      universityId: p.universityId,
      slug: p.slug.value,
      name: p.name,
    };
    await this.prisma.program.upsert({
      where: { id: p.id },
      create: { id: p.id, ...data },
      update: data,
    });
  }
}

function toProgram(row: {
  id: string;
  universityId: string;
  slug: string;
  name: string;
}): Program {
  return Program.restore(row.id, {
    universityId: row.universityId,
    slug: Slug.create(row.slug),
    name: row.name,
  });
}

export class PrismaCourseRepository implements CourseRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: string): Promise<Course | null> {
    const row = await this.prisma.course.findUnique({ where: { id } });
    return row ? toCourse(row) : null;
  }

  async findByCode(universityId: string, code: string): Promise<Course | null> {
    const row = await this.prisma.course.findUnique({
      where: { universityId_code: { universityId, code } },
    });
    return row ? toCourse(row) : null;
  }

  async findByName(universityId: string, name: string): Promise<Course | null> {
    const row = await this.prisma.course.findFirst({
      where: { universityId, name: { equals: name, mode: 'insensitive' } },
      orderBy: { createdAt: 'asc' },
    });
    return row ? toCourse(row) : null;
  }

  async save(c: Course): Promise<void> {
    const data = {
      universityId: c.universityId,
      code: c.code,
      name: c.name,
      description: c.description,
    };
    await this.prisma.course.upsert({
      where: { id: c.id },
      create: { id: c.id, ...data },
      update: data,
    });
  }
}

function toCourse(row: {
  id: string;
  universityId: string;
  code: string | null;
  name: string;
  description: string | null;
}): Course {
  return Course.restore(row.id, {
    universityId: row.universityId,
    code: row.code,
    name: row.name,
    description: row.description,
  });
}

/** Ver `withExtras`: electivos y concentraciones van en consultas aparte. */
const GROUPS_INCLUDE = {
  include: { options: { include: { prerequisites: true } } },
  orderBy: { position: 'asc' },
} satisfies Prisma.ElectiveGroupFindManyArgs;
const CONCENTRATIONS_INCLUDE = {
  include: { courses: true },
} satisfies Prisma.ConcentrationFindManyArgs;

const CURRICULUM_INCLUDE = {
  entries: {
    include: {
      course: { select: { name: true } },
      prerequisites: { select: { requiresId: true } },
    },
    orderBy: [{ term: 'asc' }, { position: 'asc' }],
  },
} satisfies Prisma.CurriculumInclude;

export class PrismaCurriculumRepository implements CurriculumRepository {
  constructor(private readonly prisma: PrismaService) {}

  async listDraftIds(): Promise<string[]> {
    return (
      await this.prisma.curriculum.findMany({
        where: { status: 'draft' },
        select: { id: true },
      })
    ).map((x) => x.id);
  }

  async findById(id: string): Promise<Curriculum | null> {
    const row = await this.prisma.curriculum.findUnique({
      where: { id },
      include: CURRICULUM_INCLUDE,
    });
    return row ? toCurriculum(await this.withExtras(row)) : null;
  }

  /**
   * En una sola consulta Prisma lanza todas las subconsultas a la vez y la base local de
   * desarrollo (PGlite) se cae; en secuencia funciona igual en Postgres.
   */
  private async withExtras<T extends { id: string }>(row: T) {
    const electiveGroups = await this.prisma.electiveGroup.findMany({
      where: { curriculumId: row.id },
      ...GROUPS_INCLUDE,
    });
    const concentrations = await this.prisma.concentration.findMany({
      where: { curriculumId: row.id },
      ...CONCENTRATIONS_INCLUDE,
    });
    return { ...row, electiveGroups, concentrations };
  }

  async findBySlug(
    programId: string,
    slug: string,
  ): Promise<Curriculum | null> {
    const row = await this.prisma.curriculum.findUnique({
      where: { programId_slug: { programId, slug } },
      include: CURRICULUM_INCLUDE,
    });
    return row ? toCurriculum(await this.withExtras(row)) : null;
  }

  async save(c: Curriculum): Promise<void> {
    const data = {
      programId: c.programId,
      slug: c.slug.value,
      name: c.name,
      validFrom: c.validFrom,
      origin: c.origin,
      sourceUrl: c.sourceUrl,
      status: c.status,
      notes: c.notes,
    };
    const entryIds = c.entries.map((e) => e.id);

    await this.prisma.$transaction(
      async (tx) => {
        await tx.curriculum.upsert({
          where: { id: c.id },
          create: { id: c.id, ...data },
          update: data,
        });
        // Entradas que ya no están (sus prerrequisitos se borran en cascada).
        await tx.curriculumCourse.deleteMany({
          where: { curriculumId: c.id, id: { notIn: entryIds } },
        });
        for (const e of c.entries) {
          const entry = {
            code: e.code,
            courseId: e.courseId,
            label: e.label,
            kind: e.kind,
            term: e.term,
            credits: e.credits,
            minCredits: e.minCredits,
            position: e.position,
            electiveGroupId: null,
          };
          await tx.curriculumCourse.upsert({
            where: { id: e.id },
            create: { id: e.id, curriculumId: c.id, ...entry },
            update: entry,
          });
        }
        await tx.curriculumPrerequisite.deleteMany({
          where: { entryId: { in: entryIds } },
        });
        const links = c.entries.flatMap((e) =>
          e.prerequisites.map((requiresId) => ({ entryId: e.id, requiresId })),
        );
        if (links.length > 0) {
          await tx.curriculumPrerequisite.createMany({ data: links });
        }
        await tx.electiveGroup.deleteMany({
          where: {
            curriculumId: c.id,
            id: { notIn: c.electiveGroups.map((g) => g.id) },
          },
        });
        for (const g of c.electiveGroups) {
          await tx.electiveGroup.upsert({
            where: { id: g.id },
            create: {
              id: g.id,
              curriculumId: c.id,
              name: g.name,
              kind: g.kind,
              description: g.description,
              position: g.position,
            },
            update: {
              name: g.name,
              kind: g.kind,
              description: g.description,
              position: g.position,
            },
          });
          await tx.electiveOption.deleteMany({
            where: { groupId: g.id, id: { notIn: g.options.map((o) => o.id) } },
          });
          for (const o of g.options) {
            await tx.electiveOption.upsert({
              where: { id: o.id },
              create: {
                id: o.id,
                groupId: g.id,
                courseId: o.courseId,
                credits: o.credits,
              },
              update: { credits: o.credits },
            });
            await tx.electiveOptionPrerequisite.deleteMany({
              where: { optionId: o.id },
            });
            if (o.requires.length)
              await tx.electiveOptionPrerequisite.createMany({
                data: o.requires.map((entryId) => ({
                  optionId: o.id,
                  entryId,
                })),
              });
          }
        }
        for (const e of c.entries.filter((entry) => entry.electiveGroupId))
          await tx.curriculumCourse.update({
            where: { id: e.id },
            data: { electiveGroupId: e.electiveGroupId },
          });
        await tx.concentration.deleteMany({
          where: {
            curriculumId: c.id,
            id: { notIn: c.concentrations.map((x) => x.id) },
          },
        });
        for (const concentration of c.concentrations) {
          await tx.concentration.upsert({
            where: { id: concentration.id },
            create: {
              id: concentration.id,
              curriculumId: c.id,
              name: concentration.name,
              description: concentration.description,
              requiredCredits: concentration.requiredCredits,
            },
            update: {
              name: concentration.name,
              description: concentration.description,
              requiredCredits: concentration.requiredCredits,
            },
          });
          await tx.concentrationCourse.deleteMany({
            where: { concentrationId: concentration.id },
          });
          if (concentration.courseIds.length)
            await tx.concentrationCourse.createMany({
              data: concentration.courseIds.map((courseId) => ({
                concentrationId: concentration.id,
                courseId,
              })),
            });
        }
      },
      { timeout: 120_000 },
    );
  }
}

function toCurriculum(row: {
  id: string;
  programId: string;
  slug: string;
  name: string;
  validFrom: number | null;
  origin: string;
  sourceUrl: string | null;
  status: string;
  notes: string | null;
  electiveGroups: {
    id: string;
    name: string;
    kind: string;
    description: string | null;
    position: number;
    options: {
      id: string;
      courseId: string;
      credits: number | null;
      prerequisites: { entryId: string }[];
    }[];
  }[];
  concentrations: {
    id: string;
    name: string;
    description: string | null;
    requiredCredits: number;
    courses: { courseId: string }[];
  }[];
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
    course: { name: string } | null;
    prerequisites: { requiresId: string }[];
  }[];
}): Curriculum {
  return Curriculum.restore(row.id, {
    programId: row.programId,
    slug: Slug.create(row.slug),
    name: row.name,
    validFrom: row.validFrom,
    origin: row.origin as CurriculumOrigin,
    sourceUrl: row.sourceUrl,
    status: row.status as CurriculumStatus,
    notes: row.notes,
    electiveGroups: row.electiveGroups.map((g) => ({
      id: g.id,
      name: g.name,
      kind: g.kind as 'free' | 'restricted',
      description: g.description,
      position: g.position,
      options: g.options.map((o) => ({
        id: o.id,
        courseId: o.courseId,
        credits: o.credits,
        requires: o.prerequisites.map((p) => p.entryId),
      })),
    })),
    concentrations: row.concentrations.map((c) => ({
      id: c.id,
      name: c.name,
      description: c.description,
      requiredCredits: c.requiredCredits,
      courseIds: c.courses.map((x) => x.courseId),
    })),
    entries: row.entries.map((e) => ({
      id: e.id,
      code: e.code,
      courseId: e.courseId,
      displayName: e.course?.name ?? e.label ?? '',
      label: e.label,
      kind: e.kind as EntryKind,
      term: e.term,
      credits: e.credits,
      minCredits: e.minCredits,
      position: e.position,
      electiveGroupId: e.electiveGroupId,
      prerequisites: e.prerequisites.map((p) => p.requiresId),
    })),
  });
}
