import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { envSchema } from './config/env.js';
import { CoreModule } from './core/core.module.js';
import { MailModule } from './mail/mail.module.js';
import { PrismaModule } from './prisma/prisma.module.js';

/**
 * Infraestructura compartida por la API y los comandos CLI: configuración validada,
 * base de datos, correo, reloj y generador de ids. Todos sus providers son globales.
 */
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validationSchema: envSchema }),
    CoreModule,
    PrismaModule,
    MailModule,
  ],
})
export class SharedInfrastructureModule {}
