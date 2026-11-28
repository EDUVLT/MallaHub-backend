import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module.js';
import type { Env } from './shared/infrastructure/config/env.js';
import { configureHttpApp } from './shared/infrastructure/http/configure-http-app.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
    // Better Auth lee el cuerpo crudo de /api/auth/*; el módulo de auth vuelve a
    // activar los parsers JSON/urlencoded para el resto de rutas.
    bodyParser: false,
  });
  app.useLogger(app.get(Logger));
  configureHttpApp(app);
  app.enableShutdownHooks();

  const config = app.get<ConfigService<Env, true>>(ConfigService);

  // La documentación OpenAPI es pública si se expone, así que solo se sirve fuera de producción.
  // El frontend genera sus tipos desde /api/docs-json.
  if (config.get('NODE_ENV', { infer: true }) !== 'production') {
    const document = new DocumentBuilder()
      .setTitle('MallaHub API')
      .setDescription('API de MallaHub, plataforma colaborativa de EDUVLT')
      .setVersion('0.1.0')
      .addCookieAuth('mallahub.session_token')
      .build();
    SwaggerModule.setup('api/docs', app, () =>
      SwaggerModule.createDocument(app, document),
    );
  }

  await app.listen(config.get('PORT', { infer: true }));
}
await bootstrap();
