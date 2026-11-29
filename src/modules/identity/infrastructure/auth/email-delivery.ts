import { APIError, createAuthMiddleware } from 'better-auth/api';

/** Rutas de Better Auth que envían un código por correo dentro de la misma petición. */
const PATHS_THAT_SEND_CODES = new Set([
  '/sign-up/email',
  '/email-otp/send-verification-otp',
  '/email-otp/request-password-reset',
]);

/**
 * Better Auth captura y solo registra los errores al enviar correos, así que la petición
 * respondería 200 aunque el código nunca saliera. Este registro anota los envíos fallidos
 * por correo y un hook `after` los convierte en un 503 con código estable.
 *
 * El envío ocurre antes de responder, en el mismo proceso, así que la marca y la
 * comprobación siempre ocurren dentro de la misma petición.
 */
export class EmailDeliveryFailures {
  private readonly failed = new Set<string>();

  markFailed(email: string): void {
    this.failed.add(email.trim().toLowerCase());
  }

  /** Devuelve si hubo un fallo para `email` y lo olvida. */
  consume(email: string): boolean {
    return this.failed.delete(email.trim().toLowerCase());
  }

  /** Hook `after` de Better Auth. */
  readonly afterHook = createAuthMiddleware(async (ctx) => {
    if (!ctx.path || !PATHS_THAT_SEND_CODES.has(ctx.path)) return;
    const email: unknown = ctx.body?.email;
    if (typeof email !== 'string' || !this.consume(email)) return;

    throw new APIError('SERVICE_UNAVAILABLE', {
      code: 'EMAIL_DELIVERY_FAILED',
      message: 'No pudimos enviar el código a tu correo. Inténtalo de nuevo.',
    });
  });
}
