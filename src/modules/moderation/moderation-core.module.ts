import { Module } from '@nestjs/common';
import { Clock } from '../../shared/application/ports/clock.js';
import { IdGenerator } from '../../shared/domain/id-generator.js';
import { PrismaService } from '../../shared/infrastructure/prisma/prisma.service.js';
import { AcademicCoreModule, AcademicQueries } from '../academic/index.js';
import {
  ResourceQueries,
  ResourcesCoreModule,
  ReviewResource,
} from '../resources/index.js';
import {
  ReportTargets,
  ResourceDecisions,
} from './application/ports/external.js';
import { ModerationQueries } from './application/ports/moderation-queries.js';
import {
  GetModerationSummary,
  ModerateResource,
} from './application/use-cases/moderate-resource.js';
import {
  ResolveReport,
  SubmitReport,
} from './application/use-cases/reports.js';
import {
  ModerationLog,
  ReportRepository,
} from './domain/ports/moderation.ports.js';
import {
  AcademicResourceTargets,
  ResourceModuleDecisions,
} from './infrastructure/bridges/module-bridges.js';
import {
  PrismaModerationLog,
  PrismaModerationQueries,
  PrismaReportRepository,
} from './infrastructure/persistence/prisma-moderation.persistence.js';

/** Núcleo del módulo moderation: puertos → adaptadores y casos de uso. */
@Module({
  imports: [AcademicCoreModule, ResourcesCoreModule],
  providers: [
    // Puertos → adaptadores
    {
      provide: ReportRepository,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaReportRepository(prisma),
    },
    {
      provide: ModerationLog,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaModerationLog(prisma),
    },
    {
      provide: ModerationQueries,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) =>
        new PrismaModerationQueries(prisma),
    },
    {
      provide: ReportTargets,
      inject: [AcademicQueries, ResourceQueries],
      useFactory: (academic: AcademicQueries, resources: ResourceQueries) =>
        new AcademicResourceTargets(academic, resources),
    },
    {
      provide: ResourceDecisions,
      inject: [ReviewResource, ResourceQueries],
      useFactory: (review: ReviewResource, resources: ResourceQueries) =>
        new ResourceModuleDecisions(review, resources),
    },
    // Casos de uso
    {
      provide: SubmitReport,
      inject: [ReportRepository, ReportTargets, IdGenerator, Clock],
      useFactory: (
        reports: ReportRepository,
        targets: ReportTargets,
        ids: IdGenerator,
        clock: Clock,
      ) => new SubmitReport(reports, targets, ids, clock),
    },
    {
      provide: ResolveReport,
      inject: [
        ReportRepository,
        ResourceDecisions,
        ModerationLog,
        IdGenerator,
        Clock,
      ],
      useFactory: (
        reports: ReportRepository,
        decisions: ResourceDecisions,
        log: ModerationLog,
        ids: IdGenerator,
        clock: Clock,
      ) => new ResolveReport(reports, decisions, log, ids, clock),
    },
    {
      provide: ModerateResource,
      inject: [ResourceDecisions, ModerationLog, IdGenerator, Clock],
      useFactory: (
        decisions: ResourceDecisions,
        log: ModerationLog,
        ids: IdGenerator,
        clock: Clock,
      ) => new ModerateResource(decisions, log, ids, clock),
    },
    {
      provide: GetModerationSummary,
      inject: [ResourceDecisions, ModerationQueries, Clock],
      useFactory: (
        decisions: ResourceDecisions,
        queries: ModerationQueries,
        clock: Clock,
      ) => new GetModerationSummary(decisions, queries, clock),
    },
  ],
  exports: [
    // Re-exporta las consultas de recursos (cola de pendientes) para los controladores.
    ResourcesCoreModule,
    ModerationQueries,
    SubmitReport,
    ResolveReport,
    ModerateResource,
    GetModerationSummary,
  ],
})
export class ModerationCoreModule {}
