import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { StorageModule } from '@nestjs/storage';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { LoggerModule } from 'nestjs-pino';
import { AcademicModule } from './modules/academic/index.js';
import { DiscussionsModule } from './modules/discussions/index.js';
import { IdentityModule } from './modules/identity/index.js';
import { ModerationModule } from './modules/moderation/index.js';
import { PlannerModule } from './modules/planner/index.js';
import { ResourcesModule } from './modules/resources/index.js';
import type { Env } from './shared/infrastructure/config/env.js';
import { HealthModule } from './shared/infrastructure/health/health.module.js';
import { SharedInfrastructureModule } from './shared/infrastructure/shared-infrastructure.module.js';
import { createStorageOptions } from './shared/infrastructure/storage/storage.config.js';

@Module({
  imports: [
    // Infraestructura transversal
    SharedInfrastructureModule,
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        pinoHttp: {
          level: config.get('LOG_LEVEL', { infer: true }),
          transport:
            config.get('NODE_ENV', { infer: true }) === 'development'
              ? { target: 'pino-pretty', options: { singleLine: true } }
              : undefined,
          redact: [
            'req.headers.cookie',
            'req.headers.authorization',
            'res.headers["set-cookie"]',
          ],
          autoLogging: {
            ignore: (req) => req.url?.startsWith('/api/health') ?? false,
          },
        },
      }),
    }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
    StorageModule.forRootAsync({
      inject: [ConfigService],
      useFactory: createStorageOptions,
    }),
    // Tareas periódicas (limpieza de archivos). Una sola instancia de la API: sin bloqueo.
    ScheduleModule.forRoot(),
    HealthModule,

    // Módulos de dominio (bounded contexts)
    IdentityModule,
    AcademicModule,
    ResourcesModule,
    DiscussionsModule,
    ModerationModule,
    PlannerModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
