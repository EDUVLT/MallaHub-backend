import type { MailMessage } from '../../../../shared/application/ports/mail-sender.js';

export type OtpType =
  'email-verification' | 'forget-password' | 'sign-in' | 'change-email';

const COPY: Record<OtpType, { subject: string; intro: string }> = {
  'email-verification': {
    subject: 'Tu código para activar tu cuenta de MallaHub',
    intro: 'Usa este código para confirmar tu correo y activar tu cuenta:',
  },
  'forget-password': {
    subject: 'Tu código para restablecer tu contraseña de MallaHub',
    intro: 'Usa este código para crear una nueva contraseña:',
  },
  'sign-in': {
    subject: 'Tu código para ingresar a MallaHub',
    intro: 'Usa este código para ingresar:',
  },
  'change-email': {
    subject: 'Tu código para cambiar tu correo en MallaHub',
    intro: 'Usa este código para confirmar tu nuevo correo:',
  },
};

/** Correo con un código de un solo uso. Texto plano + HTML mínimo (sin datos del usuario sin escapar). */
export function otpEmail(
  to: string,
  otp: string,
  type: OtpType,
  minutes: number,
): MailMessage {
  const { subject, intro } = COPY[type];
  const footer = `El código vence en ${minutes} minutos. Si no lo pediste, ignora este correo.`;
  return {
    to,
    subject,
    text: `${intro}\n\n${otp}\n\n${footer}\n\n— MallaHub, un proyecto de EDUVLT`,
    html: `<div style="font-family:system-ui,sans-serif;max-width:480px;margin:auto;padding:24px;color:#111">
  <p style="font-size:14px;color:#555;margin:0">EDUVLT · MallaHub</p>
  <p style="font-size:16px">${intro}</p>
  <p style="font-size:32px;font-weight:700;letter-spacing:8px;margin:24px 0">${otp}</p>
  <p style="font-size:13px;color:#555">${footer}</p>
</div>`,
  };
}
