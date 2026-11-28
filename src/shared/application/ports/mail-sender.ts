export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

/**
 * Puerto de envío de correos. Adaptadores en shared/infrastructure/mail:
 * SMTP (Gmail, eduvolt.org@gmail.com) o consola (desarrollo, sin proveedor configurado).
 */
export abstract class MailSender {
  abstract send(message: MailMessage): Promise<void>;
}
