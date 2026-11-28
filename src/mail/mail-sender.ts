export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

/**
 * Envío de correos (verificación institucional, recuperación de contraseña...).
 * El proveedor real (Resend, Brevo, SMTP) se decidirá más adelante; mientras tanto
 * se usa `ConsoleMailSender`, que solo escribe el correo en el log.
 */
export abstract class MailSender {
  abstract send(message: MailMessage): Promise<void>;
}
