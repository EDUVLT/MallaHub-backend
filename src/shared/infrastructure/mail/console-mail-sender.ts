import { Injectable, Logger } from '@nestjs/common';
import {
  type MailMessage,
  MailSender,
} from '../../application/ports/mail-sender.js';

/** Implementación provisional: registra el correo en el log en lugar de enviarlo. */
@Injectable()
export class ConsoleMailSender extends MailSender {
  private readonly logger = new Logger(ConsoleMailSender.name);

  async send(message: MailMessage): Promise<void> {
    this.logger.log(
      { to: message.to, subject: message.subject, text: message.text },
      'Correo no enviado: no hay proveedor configurado',
    );
  }
}
