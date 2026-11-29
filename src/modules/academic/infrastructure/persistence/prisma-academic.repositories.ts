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

  async findById(id: string): Promise<Curriculum | null> {
    const row = await this.prisma.curriculum.findUnique({
      where: { id },
      include: CURRICULUM_INCLUDE,
    });
    return row ? toCurriculum(row) : null;
  }

  async findBySlug(
    programId: string,
    slug: string,
  ): Promise<Curriculum | null> {
    const row = await this.prisma.curriculum.findUnique({
      where: { programId_slug: { programId, slug } },
      include: CURRICULUM_INCLUDE,
    });
    return row ? toCurriculum(row) : null;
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

    await this.prisma.$transaction(async (tx) => {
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
          courseId: e.courseId,
          label: e.label,
          kind: e.kind,
          term: e.term,
          credits: e.credits,
          minCredits: e.minCredits,
          position: e.position,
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
    });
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
  entries: {
    id: string;
    courseId: string | null;
    label: string | null;
    kind: string;
    term: number;
    credits: number | null;
    minCredits: number | null;
    position: number;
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
    entries: row.entries.map((e) => ({
      id: e.id,
      courseId: e.courseId,
      displayName: e.course?.name ?? e.label ?? '',
      label: e.label,
      kind: e.kind as EntryKind,
      term: e.term,
      credits: e.credits,
      minCredits: e.minCredits,
      position: e.position,
      prerequisites: e.prerequisites.map((p) => p.requiresId),
    })),
  });
}
