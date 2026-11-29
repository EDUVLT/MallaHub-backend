import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import {
  type MailMessage,
  MailSender,
} from '../../application/ports/mail-sender.js';

export interface SmtpOptions {
  host: string;
  port: number;
  user?: string;
  pass?: string;
  from: string;
}

/**
 * Envío por SMTP. Con Gmail (hoy eduvolt.org@gmail.com): host smtp.gmail.com, puerto 587
 * y una contraseña de aplicación de la cuenta.
 */
@Injectable()
export class SmtpMailSender extends MailSender implements OnModuleDestroy {
  private readonly logger = new Logger(SmtpMailSender.name);
  private readonly transporter: Transporter;

  constructor(private readonly options: SmtpOptions) {
    super();
    this.transporter = createTransport({
      host: options.host,
      port: options.port,
      // 465 usa TLS directo; 587 empieza en claro y sube a TLS con STARTTLS (obligatorio).
      secure: options.port === 465,
      requireTLS: options.port !== 465,
      auth: options.user
        ? { user: options.user, pass: options.pass }
        : undefined,
    });
  }

  async send(message: MailMessage): Promise<void> {
    try {
      await this.transporter.sendMail({
        from: this.options.from,
        to: message.to,
        subject: message.subject,
        text: message.text,
        html: message.html,
      });
    } catch (error) {
      this.logger.error(
        { to: message.to, subject: message.subject, err: error },
        'No se pudo enviar el correo',
      );
      throw error;
    }
    this.logger.log(
      { to: message.to, subject: message.subject },
      'Correo enviado',
    );
  }

  onModuleDestroy(): void {
    this.transporter.close();
  }
}
