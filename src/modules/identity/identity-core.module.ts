import { Module } from '@nestjs/common';
import { Clock } from '../../shared/application/ports/clock.js';
import { IdGenerator } from '../../shared/domain/id-generator.js';
import { PrismaService } from '../../shared/infrastructure/prisma/prisma.service.js';
import { AssignRole } from './application/use-cases/assign-role.js';
import { GetMyProfile } from './application/use-cases/get-my-profile.js';
import { VerifyStudentFromEmail } from './application/use-cases/verify-student-from-email.js';
import {
  InstitutionalDomainRepository,
  StudentVerificationRepository,
  UserAccountRepository,
} from './domain/ports/repositories.js';
import { PrismaInstitutionalDomainRepository } from './infrastructure/persistence/prisma-institutional-domain.repository.js';
import { PrismaStudentVerificationRepository } from './infrastructure/persistence/prisma-student-verification.repository.js';
import { PrismaUserAccountRepository } from './infrastructure/persistence/prisma-user-account.repository.js';

/**
 * Núcleo del módulo identity: conecta cada puerto con su adaptador y construye los casos
 * de uso. No registra rutas; lo importan IdentityModule (HTTP + Better Auth) y el CLI.
 */
@Module({
  providers: [
    // Puertos → adaptadores
    {
      provide: UserAccountRepository,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) =>
        new PrismaUserAccountRepository(prisma),
    },
    {
      provide: InstitutionalDomainRepository,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) =>
        new PrismaInstitutionalDomainRepository(prisma),
    },
    {
      provide: StudentVerificationRepository,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) =>
        new PrismaStudentVerificationRepository(prisma),
    },
    // Casos de uso
    {
      provide: VerifyStudentFromEmail,
      inject: [
        InstitutionalDomainRepository,
        StudentVerificationRepository,
        IdGenerator,
        Clock,
      ],
      useFactory: (
        domains: InstitutionalDomainRepository,
        verifications: StudentVerificationRepository,
        ids: IdGenerator,
        clock: Clock,
      ) => new VerifyStudentFromEmail(domains, verifications, ids, clock),
    },
    {
      provide: GetMyProfile,
      inject: [UserAccountRepository, StudentVerificationRepository],
      useFactory: (
        accounts: UserAccountRepository,
        verifications: StudentVerificationRepository,
      ) => new GetMyProfile(accounts, verifications),
    },
    {
      provide: AssignRole,
      inject: [UserAccountRepository],
      useFactory: (accounts: UserAccountRepository) => new AssignRole(accounts),
    },
  ],
  exports: [VerifyStudentFromEmail, GetMyProfile, AssignRole],
})
export class IdentityCoreModule {}
