import { Module } from '@nestjs/common';
import { Clock } from '../../shared/application/ports/clock.js';
import { IdGenerator } from '../../shared/domain/id-generator.js';
import { PrismaService } from '../../shared/infrastructure/prisma/prisma.service.js';
import { AcademicCoreModule, AcademicQueries } from '../academic/index.js';
import { GetMyProfile, IdentityCoreModule } from '../identity/index.js';
import { DiscussionQueries } from './application/ports/discussion-queries.js';
import {
  CourseCatalog,
  ParticipantDirectory,
} from './application/ports/external.js';
import {
  DeletePost,
  PostReply,
  RemovePost,
  StartThread,
} from './application/use-cases/discussions.js';
import {
  ReplyRepository,
  ThreadRepository,
} from './domain/ports/discussion.repository.js';
import {
  AcademicCourseCatalog,
  IdentityParticipantDirectory,
} from './infrastructure/bridges/module-bridges.js';
import {
  PrismaDiscussionQueries,
  PrismaReplyRepository,
  PrismaThreadRepository,
} from './infrastructure/persistence/prisma-discussion.persistence.js';

/** Núcleo del módulo discussions: puertos → adaptadores y casos de uso. */
@Module({
  imports: [IdentityCoreModule, AcademicCoreModule],
  providers: [
    // Puertos → adaptadores
    {
      provide: ThreadRepository,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaThreadRepository(prisma),
    },
    {
      provide: ReplyRepository,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => new PrismaReplyRepository(prisma),
    },
    {
      provide: DiscussionQueries,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) =>
        new PrismaDiscussionQueries(prisma),
    },
    {
      provide: ParticipantDirectory,
      inject: [GetMyProfile],
      useFactory: (profiles: GetMyProfile) =>
        new IdentityParticipantDirectory(profiles),
    },
    {
      provide: CourseCatalog,
      inject: [AcademicQueries],
      useFactory: (academic: AcademicQueries) =>
        new AcademicCourseCatalog(academic),
    },
    // Casos de uso
    {
      provide: StartThread,
      inject: [
        ThreadRepository,
        ParticipantDirectory,
        CourseCatalog,
        IdGenerator,
        Clock,
      ],
      useFactory: (
        threads: ThreadRepository,
        directory: ParticipantDirectory,
        courses: CourseCatalog,
        ids: IdGenerator,
        clock: Clock,
      ) => new StartThread(threads, directory, courses, ids, clock),
    },
    {
      provide: PostReply,
      inject: [
        ThreadRepository,
        ReplyRepository,
        ParticipantDirectory,
        IdGenerator,
        Clock,
      ],
      useFactory: (
        threads: ThreadRepository,
        replies: ReplyRepository,
        directory: ParticipantDirectory,
        ids: IdGenerator,
        clock: Clock,
      ) => new PostReply(threads, replies, directory, ids, clock),
    },
    {
      provide: DeletePost,
      inject: [ThreadRepository, ReplyRepository, Clock],
      useFactory: (
        threads: ThreadRepository,
        replies: ReplyRepository,
        clock: Clock,
      ) => new DeletePost(threads, replies, clock),
    },
    {
      provide: RemovePost,
      inject: [ThreadRepository, ReplyRepository, Clock],
      useFactory: (
        threads: ThreadRepository,
        replies: ReplyRepository,
        clock: Clock,
      ) => new RemovePost(threads, replies, clock),
    },
  ],
  exports: [DiscussionQueries, StartThread, PostReply, DeletePost, RemovePost],
})
export class DiscussionsCoreModule {}
