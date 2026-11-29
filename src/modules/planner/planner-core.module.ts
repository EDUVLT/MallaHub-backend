import { Module } from '@nestjs/common';
import { Clock } from '../../shared/application/ports/clock.js';
import { IdGenerator } from '../../shared/domain/id-generator.js';
import { PrismaService } from '../../shared/infrastructure/prisma/prisma.service.js';
import { AcademicCoreModule, AcademicQueries } from '../academic/index.js';
import { CurriculumCatalog } from './application/ports/external.js';
import { PlannerQueries } from './application/ports/planner-queries.js';
import {
  GetMyPlan,
  SaveMyPlan,
  StopSyncingPlan,
} from './application/use-cases/study-plans.js';
import { StudyPlanRepository } from './domain/ports/study-plan.repository.js';
import { AcademicCurriculumCatalog } from './infrastructure/bridges/academic-curricula.js';
import {
  PrismaPlannerQueries,
  PrismaStudyPlanRepository,
} from './infrastructure/persistence/prisma-planner.persistence.js';

/** Núcleo del módulo planner: puertos → adaptadores y casos de uso. */
@Module({
  imports: [AcademicCoreModule],
  providers: [
    // Puertos → adaptadores
    {
      provide: StudyPlanRepository,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) =>
        new PrismaStudyPlanRepository(prisma),
    },
    {
      provide: PlannerQueries,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaPlannerQueries(prisma),
    },
    {
      provide: CurriculumCatalog,
      inject: [AcademicQueries],
      useFactory: (academic: AcademicQueries) =>
        new AcademicCurriculumCatalog(academic),
    },
    // Casos de uso
    {
      provide: GetMyPlan,
      inject: [StudyPlanRepository],
      useFactory: (plans: StudyPlanRepository) => new GetMyPlan(plans),
    },
    {
      provide: SaveMyPlan,
      inject: [StudyPlanRepository, CurriculumCatalog, IdGenerator, Clock],
      useFactory: (
        plans: StudyPlanRepository,
        curricula: CurriculumCatalog,
        ids: IdGenerator,
        clock: Clock,
      ) => new SaveMyPlan(plans, curricula, ids, clock),
    },
    {
      provide: StopSyncingPlan,
      inject: [StudyPlanRepository],
      useFactory: (plans: StudyPlanRepository) => new StopSyncingPlan(plans),
    },
  ],
  exports: [PlannerQueries, GetMyPlan, SaveMyPlan, StopSyncingPlan],
})
export class PlannerCoreModule {}
