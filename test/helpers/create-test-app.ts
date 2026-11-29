import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  InMemoryDisk,
  STORAGE_MODULE_OPTIONS,
  type StorageModuleOptions,
} from '@nestjs/storage';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../src/app.module.js';
import {
  type MailMessage,
  MailSender,
} from '../../src/shared/application/ports/mail-sender.js';
import { configureHttpApp } from '../../src/shared/infrastructure/http/configure-http-app.js';

/** Guarda los correos en memoria para que los tests lean los códigos enviados. */
export class CapturingMailSender extends MailSender {
  readonly sent: MailMessage[] = [];
  /** Destinatarios para los que el próximo envío falla (simula un SMTP caído). */
  readonly failNextFor = new Set<string>();

  async send(message: MailMessage): Promise<void> {
    if (this.failNextFor.delete(message.to)) {
      throw new Error('SMTP no disponible (simulado)');
    }
    this.sent.push(message);
  }

  /** Último código de 6 dígitos enviado a `to`. */
  lastCodeFor(to: string): string {
    const mail = this.sent.findLast((m) => m.to === to);
    const code = mail?.text.match(/\b\d{6}\b/)?.[0];
    if (!code) throw new Error(`No se envió ningún código a ${to}`);
    return code;
  }
}

/** Base de los enlaces firmados en los tests (solo importa la ruta). */
export const TEST_FILES_URL = 'http://localhost:4000/api/files';

/**
 * La app completa (AppModule) con la misma configuración HTTP que producción. Los archivos
 * van a un disco en memoria: los tests no tocan el sistema de archivos.
 */
export async function createTestApp() {
  const mail = new CapturingMailSender();
  const disk = new InMemoryDisk({
    signedUrls: {
      baseUrl: TEST_FILES_URL,
      keys: ['clave-de-prueba-para-firmar-enlaces-0123456789'],
    },
  });
  const storage: StorageModuleOptions = {
    default: 'resources',
    disks: { resources: disk },
  };
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(MailSender)
    .useValue(mail)
    .overrideProvider(STORAGE_MODULE_OPTIONS)
    .useValue(storage)
    .compile();

  const app = moduleRef.createNestApplication<NestExpressApplication>({
    bodyParser: false,
    logger: false,
  });
  configureHttpApp(app);
  await app.init();
  return { app, mail, disk };
}
