import { Prisma } from '../../../../generated/prisma/client.js';
import type { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service.js';
import type {
  SearchFilters,
  SearchResults,
} from '../../application/ports/academic-queries.js';
import type { CurriculumOrigin } from '../../domain/model/curriculum.js';

const SEARCH_LIMIT = 20;

/*
 * Búsqueda sin extensiones de Postgres (funciona igual en PGlite): se compara en minúsculas
 * y sin tildes con translate(). El texto del usuario se normaliza del mismo modo aquí.
 */
const ACCENTED = 'áàäâãéèëêíìïîóòöôõúùüûñç';
const PLAIN = 'aaaaaeeeeiiiiooooouuuunc';
const norm = (column: Prisma.Sql) =>
  Prisma.sql`translate(lower(${column}), ${ACCENTED}, ${PLAIN})`;

/** Patrón LIKE de "contiene": texto en minúsculas, sin tildes y con comodines escapados. */
export function searchPattern(q: string): string {
  const plain = q
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
  return `%${plain.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

const universityRef = {
  select: { slug: true, name: true, shortName: true },
} as const;

/** Universidades, carreras y cursos que aparecen en mallas publicadas. */
export async function searchAcademic(
  prisma: PrismaService,
  { q, country, university }: SearchFilters,
): Promise<SearchResults> {
  const pattern = searchPattern(q);
  const countryCode = country ?? null;
  const universitySlug = university ?? null;
  // Alcance común: universidades con alguna malla publicada y que pasan los filtros.
  const scope = Prisma.sql`
    EXISTS (SELECT 1 FROM program sp JOIN curriculum sc ON sc."programId" = sp.id
            WHERE sp."universityId" = u.id AND sc.status = 'published')
    AND (${countryCode}::text IS NULL OR u."countryCode" = ${countryCode})
    AND (${universitySlug}::text IS NULL OR u.slug = ${universitySlug})`;

  const [universityIds, programIds, courseIds] = await Promise.all([
    prisma.$queryRaw<{ id: string }[]>`
      SELECT u.id FROM university u
      WHERE ${scope}
        AND (${norm(Prisma.sql`u.name`)} LIKE ${pattern}
             OR ${norm(Prisma.sql`coalesce(u."shortName", '')`)} LIKE ${pattern})
      ORDER BY u.name LIMIT ${SEARCH_LIMIT}`,
    prisma.$queryRaw<{ id: string }[]>`
      SELECT p.id FROM program p JOIN university u ON u.id = p."universityId"
      WHERE ${scope}
        AND EXISTS (SELECT 1 FROM curriculum c
                    WHERE c."programId" = p.id AND c.status = 'published')
        AND ${norm(Prisma.sql`p.name`)} LIKE ${pattern}
      ORDER BY p.name LIMIT ${SEARCH_LIMIT}`,
    prisma.$queryRaw<{ id: string }[]>`
      SELECT co.id FROM course co JOIN university u ON u.id = co."universityId"
      WHERE ${scope}
        AND EXISTS (SELECT 1 FROM curriculum_course cc
                    JOIN curriculum c ON c.id = cc."curriculumId"
                    WHERE cc."courseId" = co.id AND c.status = 'published')
        AND (${norm(Prisma.sql`co.name`)} LIKE ${pattern}
             OR ${norm(Prisma.sql`coalesce(co.code, '')`)} LIKE ${pattern}
             OR EXISTS (SELECT 1 FROM curriculum_course cc2 JOIN curriculum c2 ON c2.id = cc2."curriculumId"
                        WHERE cc2."courseId" = co.id AND c2.status = 'published'
                          AND ${norm(Prisma.sql`coalesce(cc2.code, '')`)} LIKE ${pattern}))
      ORDER BY co.name LIMIT ${SEARCH_LIMIT}`,
  ]);
  const ids = (rows: { id: string }[]) => ({ in: rows.map((r) => r.id) });

  const [universities, programs, courses] = await Promise.all([
    prisma.university.findMany({
      where: { id: ids(universityIds) },
      orderBy: { name: 'asc' },
      select: { slug: true, name: true, shortName: true, country: true },
    }),
    prisma.program.findMany({
      where: { id: ids(programIds) },
      orderBy: { name: 'asc' },
      select: {
        slug: true,
        name: true,
        university: universityRef,
        curricula: {
          where: { status: 'published' },
          orderBy: [{ validFrom: 'desc' }, { name: 'asc' }],
          take: 1,
          select: { slug: true, name: true, origin: true },
        },
      },
    }),
    prisma.course.findMany({
      where: { id: ids(courseIds) },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        code: true,
        name: true,
        university: universityRef,
        entries: {
          where: { curriculum: { status: 'published' } },
          orderBy: [{ curriculum: { validFrom: 'desc' } }],
          select: { code: true },
        },
      },
    }),
  ]);

  return {
    universities,
    programs: programs.flatMap(({ curricula: [latest], ...program }) =>
      latest
        ? [
            {
              ...program,
              curriculum: {
                ...latest,
                origin: latest.origin as CurriculumOrigin,
              },
            },
          ]
        : [],
    ),
    courses: courses.map(({ entries, ...course }) => ({
      ...course,
      code: entries[0]?.code ?? course.code,
    })),
  };
}
