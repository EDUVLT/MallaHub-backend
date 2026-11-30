import { Module } from '@nestjs/common';
import { Clock } from '../../shared/application/ports/clock.js';
import { IdGenerator } from '../../shared/domain/id-generator.js';
import { PrismaService } from '../../shared/infrastructure/prisma/prisma.service.js';
import { GetMyProfile, IdentityCoreModule } from '../identity/index.js';
import { AcademicCoreModule } from './academic-core.module.js';
import { MergeCourses } from './application/use-cases/merge-courses.js';
import { CourseMergeRepository } from './application/ports/course-merge.js';
import { PrismaCourseMergeRepository } from './infrastructure/persistence/prisma-course-merge.js';
import {
  ElectiveProposalQueries,
  ProposerDirectory,
} from './application/ports/elective-proposals.js';
import { EditCurriculum } from './application/use-cases/edit-curriculum.js';
import {
  ProposeElectiveOption,
  ReviewElectiveProposal,
} from './application/use-cases/elective-proposals.js';
import { ElectiveProposalRepository } from './domain/ports/elective-proposal.repository.js';
import {
  CourseRepository,
  CurriculumRepository,
  ProgramRepository,
} from './domain/ports/repositories.js';
import { IdentityProposerDirectory } from './infrastructure/bridges/identity-proposers.js';
import {
  PrismaElectiveProposalQueries,
  PrismaElectiveProposalRepository,
} from './infrastructure/persistence/prisma-elective-proposals.js';
import { AdminAcademicController } from './presentation/http/admin-academic.controller.js';
import {
  ElectiveProposalReviewController,
  ElectiveProposalsController,
} from './presentation/http/elective-proposals.controller.js';
import { ExplorerController } from './presentation/http/explorer.controller.js';

/**
 * Dominio académico: explorador público, gestión del catálogo por editores y admins y
 * propuestas de electivos de la comunidad. Las propuestas viven aquí y no en el núcleo
 * porque necesitan identity (quién propone); así los CLI no cargan autenticación.
 */
@Module({
  imports: [AcademicCoreModule, IdentityCoreModule],
  controllers: [
    ExplorerController,
    AdminAcademicController,
    ElectiveProposalsController,
    ElectiveProposalReviewController,
  ],
  providers: [
    {
      provide: CourseMergeRepository,
      inject: [PrismaService, IdGenerator],
      useFactory: (prisma: PrismaService, ids: IdGenerator) =>
        new PrismaCourseMergeRepository(prisma, ids),
    },
    {
      provide: MergeCourses,
      inject: [CourseMergeRepository],
      useFactory: (repository: CourseMergeRepository) =>
        new MergeCourses(repository),
    },
    {
      provide: ElectiveProposalRepository,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) =>
        new PrismaElectiveProposalRepository(prisma),
    },
    {
      provide: ElectiveProposalQueries,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) =>
        new PrismaElectiveProposalQueries(prisma),
    },
    {
      provide: ProposerDirectory,
      inject: [GetMyProfile],
      useFactory: (profiles: GetMyProfile) =>
        new IdentityProposerDirectory(profiles),
    },
    {
      provide: ProposeElectiveOption,
      inject: [
        ElectiveProposalRepository,
        ProposerDirectory,
        CurriculumRepository,
        ProgramRepository,
        CourseRepository,
        IdGenerator,
        Clock,
      ],
      useFactory: (
        proposals: ElectiveProposalRepository,
        directory: ProposerDirectory,
        curricula: CurriculumRepository,
        programs: ProgramRepository,
        courses: CourseRepository,
        ids: IdGenerator,
        clock: Clock,
      ) =>
        new ProposeElectiveOption(
          proposals,
          directory,
          curricula,
          programs,
          courses,
          ids,
          clock,
        ),
    },
    {
      provide: ReviewElectiveProposal,
      inject: [ElectiveProposalRepository, EditCurriculum, Clock],
      useFactory: (
        proposals: ElectiveProposalRepository,
        editor: EditCurriculum,
        clock: Clock,
      ) => new ReviewElectiveProposal(proposals, editor, clock),
    },
  ],
})
export class AcademicModule {}
