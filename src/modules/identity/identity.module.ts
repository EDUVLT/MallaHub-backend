import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthModule } from '@thallesp/nestjs-better-auth';
import { MailSender } from '../../shared/application/ports/mail-sender.js';
import type { Env } from '../../shared/infrastructure/config/env.js';
import { PrismaService } from '../../shared/infrastructure/prisma/prisma.service.js';
import { VerifyStudentFromEmail } from './application/use-cases/verify-student-from-email.js';
import { TeamController } from './presentation/http/team.controller.js';
import { IdentityCoreModule } from './identity-core.module.js';
import { createAuth } from './infrastructure/auth/better-auth.config.js';
import { MeController } from './presentation/http/me.controller.js';

/**
 * Módulo identity: registro con código por correo, sesiones, roles y verificación
 * de estudiantes. Better Auth monta sus rutas en /api/auth/* y registra un guard global:
 * toda ruta exige sesión salvo las marcadas con @AllowAnonymous().
 */
@Module({
  imports: [
    IdentityCoreModule,
    AuthModule.forRootAsync({
      imports: [IdentityCoreModule],
      inject: [
        ConfigService,
        PrismaService,
        MailSender,
        VerifyStudentFromEmail,
      ],
      useFactory: (
        config: ConfigService<Env, true>,
        prisma: PrismaService,
        mail: MailSender,
        verifyStudent: VerifyStudentFromEmail,
      ) => ({
        auth: createAuth({
          prisma,
          mail,
          secret: config.get('BETTER_AUTH_SECRET', { infer: true }),
          baseURL: config.get('BETTER_AUTH_URL', { infer: true }),
          trustedOrigins: config.get('CORS_ORIGINS', { infer: true }),
          production: config.get('NODE_ENV', { infer: true }) === 'production',
          // Adaptador de entrada: el evento "correo confirmado" de Better Auth dispara el caso de uso.
          onEmailVerified: async ({ id, email }) => {
            await verifyStudent.execute({ userId: id, email });
          },
        }),
      }),
    }),
  ],
  controllers: [MeController, TeamController],
})
export class IdentityModule {}
