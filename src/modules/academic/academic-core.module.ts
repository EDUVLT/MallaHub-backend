import { Module } from '@nestjs/common';
import { GroupElectives } from './application/use-cases/group-electives.js';
import { IdGenerator } from '../../shared/domain/id-generator.js';
import { PrismaService } from '../../shared/infrastructure/prisma/prisma.service.js';
import { AcademicQueries } from './application/ports/academic-queries.js';
import { EditCurriculum } from './application/use-cases/edit-curriculum.js';
import { ImportCurriculum } from './application/use-cases/import-curriculum.js';
import { ManageCatalog } from './application/use-cases/manage-catalog.js';
import {
  CountryRepository,
  CourseRepository,
  CurriculumRepository,
  ProgramRepository,
  UniversityRepository,
} from './domain/ports/repositories.js';
import { PrismaAcademicQueries } from './infrastructure/persistence/prisma-academic.queries.js';
import {
  PrismaCountryRepository,
  PrismaCourseRepository,
  PrismaCurriculumRepository,
  PrismaProgramRepository,
  PrismaUniversityRepository,
} from './infrastructure/persistence/prisma-academic.repositories.js';

const prismaAdapter = <T>(
  port: abstract new (...args: never[]) => T,
  Adapter: new (prisma: PrismaService) => T,
) => ({
  provide: port,
  inject: [PrismaService],
  useFactory: (prisma: PrismaService) => new Adapter(prisma),
});

const CATALOG_DEPS = [
  CountryRepository,
  UniversityRepository,
  ProgramRepository,
  CurriculumRepository,
  CourseRepository,
  IdGenerator,
];

/**
 * Núcleo del módulo academic: puertos → adaptadores y casos de uso. Lo importan
 * AcademicModule (HTTP) y el CLI de importación.
 */
@Module({
  providers: [
    {
      provide: GroupElectives,
      inject: [CurriculumRepository, IdGenerator],
      useFactory: (curricula: CurriculumRepository, ids: IdGenerator) =>
        new GroupElectives(curricula, ids),
    },
    prismaAdapter(CountryRepository, PrismaCountryRepository),
    prismaAdapter(UniversityRepository, PrismaUniversityRepository),
    prismaAdapter(ProgramRepository, PrismaProgramRepository),
    prismaAdapter(CourseRepository, PrismaCourseRepository),
    prismaAdapter(CurriculumRepository, PrismaCurriculumRepository),
    prismaAdapter(AcademicQueries, PrismaAcademicQueries),
    {
      provide: ManageCatalog,
      inject: CATALOG_DEPS,
      useFactory: (
        countries: CountryRepository,
        universities: UniversityRepository,
        programs: ProgramRepository,
        curricula: CurriculumRepository,
        courses: CourseRepository,
        ids: IdGenerator,
      ) =>
        new ManageCatalog(
          countries,
          universities,
          programs,
          curricula,
          courses,
          ids,
        ),
    },
    {
      provide: ImportCurriculum,
      inject: CATALOG_DEPS,
      useFactory: (
        countries: CountryRepository,
        universities: UniversityRepository,
        programs: ProgramRepository,
        curricula: CurriculumRepository,
        courses: CourseRepository,
        ids: IdGenerator,
      ) =>
        new ImportCurriculum(
          countries,
          universities,
          programs,
          curricula,
          courses,
          ids,
        ),
    },
    {
      provide: EditCurriculum,
      inject: [
        CurriculumRepository,
        ProgramRepository,
        CourseRepository,
        IdGenerator,
      ],
      useFactory: (
        curricula: CurriculumRepository,
        programs: ProgramRepository,
        courses: CourseRepository,
        ids: IdGenerator,
      ) => new EditCurriculum(curricula, programs, courses, ids),
    },
  ],
  exports: [
    AcademicQueries,
    ManageCatalog,
    EditCurriculum,
    ImportCurriculum,
    GroupElectives,
    CurriculumRepository,
    ProgramRepository,
    CourseRepository,
  ],
})
export class AcademicCoreModule {}
