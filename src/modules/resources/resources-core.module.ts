import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { StorageDisk } from '@nestjs/storage';
import { Clock } from '../../shared/application/ports/clock.js';
import { IdGenerator } from '../../shared/domain/id-generator.js';
import type { Env } from '../../shared/infrastructure/config/env.js';
import { PrismaService } from '../../shared/infrastructure/prisma/prisma.service.js';
import { AcademicCoreModule, AcademicQueries } from '../academic/index.js';
import { GetMyProfile, IdentityCoreModule } from '../identity/index.js';
import {
  ContributorDirectory,
  CourseCatalog,
  FileStore,
  VoterDirectory,
} from './application/ports/external.js';
import { ResourceQueries } from './application/ports/resource-queries.js';
import {
  CompleteUpload,
  SubmitResource,
} from './application/use-cases/contribute.js';
import { PurgeAbandonedUploads } from './application/use-cases/purge-abandoned-uploads.js';
import { VoteResource } from './application/use-cases/vote-resource.js';
import { ResourceVoteRepository } from './domain/ports/resource-vote.repository.js';
import {
  GetDownloadUrl,
  ReviewResource,
} from './application/use-cases/review.js';
import { ResourceRepository } from './domain/ports/resource.repository.js';
import {
  AcademicCourseCatalog,
  IdentityContributorDirectory,
  IdentityVoterDirectory,
} from './infrastructure/bridges/module-bridges.js';
import { PrismaResourceQueries } from './infrastructure/persistence/prisma-resource.queries.js';
import { PrismaResourceRepository } from './infrastructure/persistence/prisma-resource.repository.js';
import { PrismaResourceVoteRepository } from './infrastructure/persistence/prisma-resource-vote.repository.js';
import { DiskFileStore } from './infrastructure/storage/disk-file-store.js';

/** Núcleo del módulo resources: puertos → adaptadores y casos de uso. */
@Module({
  imports: [IdentityCoreModule, AcademicCoreModule],
  providers: [
    // Puertos → adaptadores
    {
      provide: ResourceRepository,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) =>
        new PrismaResourceRepository(prisma),
    },
    {
      provide: ResourceQueries,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaResourceQueries(prisma),
    },
    {
      provide: ResourceVoteRepository,
      inject: [PrismaService, IdGenerator],
      useFactory: (prisma: PrismaService, ids: IdGenerator) =>
        new PrismaResourceVoteRepository(prisma, ids),
    },
    {
      provide: VoterDirectory,
      inject: [GetMyProfile],
      useFactory: (profiles: GetMyProfile) =>
        new IdentityVoterDirectory(profiles),
    },
    {
      provide: VoteResource,
      inject: [ResourceRepository, ResourceVoteRepository, VoterDirectory],
      useFactory: (
        resources: ResourceRepository,
        votes: ResourceVoteRepository,
        voters: VoterDirectory,
      ) => new VoteResource(resources, votes, voters),
    },
    {
      provide: ContributorDirectory,
      inject: [GetMyProfile],
      useFactory: (profiles: GetMyProfile) =>
        new IdentityContributorDirectory(profiles),
    },
    {
      provide: CourseCatalog,
      inject: [AcademicQueries],
      useFactory: (academic: AcademicQueries) =>
        new AcademicCourseCatalog(academic),
    },
    {
      provide: FileStore,
      inject: [StorageDisk],
      useFactory: (disk: StorageDisk) => new DiskFileStore(disk),
    },
    // Casos de uso
    {
      provide: SubmitResource,
      inject: [
        ResourceRepository,
        ContributorDirectory,
        CourseCatalog,
        FileStore,
        IdGenerator,
        Clock,
        ConfigService,
      ],
      useFactory: (
        resources: ResourceRepository,
        directory: ContributorDirectory,
        courses: CourseCatalog,
        files: FileStore,
        ids: IdGenerator,
        clock: Clock,
        config: ConfigService<Env, true>,
      ) =>
        new SubmitResource(
          resources,
          directory,
          courses,
          files,
          ids,
          clock,
          config.get('UPLOAD_MAX_MB', { infer: true }) * 1024 * 1024,
        ),
    },
    {
      provide: CompleteUpload,
      inject: [ResourceRepository, ContributorDirectory, FileStore, Clock],
      useFactory: (
        resources: ResourceRepository,
        directory: ContributorDirectory,
        files: FileStore,
        clock: Clock,
      ) => new CompleteUpload(resources, directory, files, clock),
    },
    {
      provide: ReviewResource,
      inject: [ResourceRepository, ContributorDirectory, Clock],
      useFactory: (
        resources: ResourceRepository,
        directory: ContributorDirectory,
        clock: Clock,
      ) => new ReviewResource(resources, directory, clock),
    },
    {
      provide: GetDownloadUrl,
      inject: [ResourceRepository, ContributorDirectory, FileStore],
      useFactory: (
        resources: ResourceRepository,
        directory: ContributorDirectory,
        files: FileStore,
      ) => new GetDownloadUrl(resources, directory, files),
    },
    {
      provide: PurgeAbandonedUploads,
      inject: [ResourceRepository, ResourceQueries, FileStore, Clock],
      useFactory: (
        resources: ResourceRepository,
        queries: ResourceQueries,
        files: FileStore,
        clock: Clock,
      ) => new PurgeAbandonedUploads(resources, queries, files, clock),
    },
  ],
  exports: [
    PurgeAbandonedUploads,
    ResourceQueries,
    SubmitResource,
    CompleteUpload,
    ReviewResource,
    GetDownloadUrl,
    VoteResource,
    ResourceVoteRepository,
  ],
})
export class ResourcesCoreModule {}
