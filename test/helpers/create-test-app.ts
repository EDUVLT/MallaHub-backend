import type { NestExpressApplication } from '@nestjs/platform-express';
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

/** La app completa (AppModule) con la misma configuración HTTP que producción. */
export async function createTestApp() {
  const mail = new CapturingMailSender();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(MailSender)
    .useValue(mail)
    .compile();

  const app = moduleRef.createNestApplication<NestExpressApplication>({
    bodyParser: false,
    logger: false,
  });
  configureHttpApp(app);
  await app.init();
  return { app, mail };
}
