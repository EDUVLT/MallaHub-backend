import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { admin as adminPlugin, emailOTP } from 'better-auth/plugins';
import type { PrismaClient } from '../../../../generated/prisma/client.js';
import type { MailSender } from '../../../../shared/application/ports/mail-sender.js';
import { otpEmail } from './auth-emails.js';
import { EmailDeliveryFailures } from './email-delivery.js';
import { requireUsernameOnSignUp, usernamePlugin } from './username.js';
import { ac, roles } from './roles.js';

export const OTP_MINUTES = 10;

export interface AuthDeps {
  prisma: PrismaClient;
  mail: MailSender;
  secret: string;
  baseURL: string;
  trustedOrigins: string[];
  production: boolean;
  /** Se llama cuando una cuenta confirma su correo (marca estudiantes verificados). */
  onEmailVerified: (user: { id: string; email: string }) => Promise<void>;
}

/**
 * Configuración de Better Auth para MallaHub:
 * - Registro con correo y contraseña; la cuenta no puede iniciar sesión hasta confirmar
 *   el correo con un código de 6 dígitos (plugin emailOTP).
 * - Recuperación de contraseña también por código.
 * - Nombre de usuario único y obligatorio, que se puede cambiar (plugin username).
 * - Roles user / editor / moderator / admin (plugin admin).
 * - El usuario puede eliminar su cuenta confirmando su contraseña.
 */
export function createAuth(deps: AuthDeps) {
  const deliveryFailures = new EmailDeliveryFailures();

  return betterAuth({
    appName: 'MallaHub',
    baseURL: deps.baseURL,
    basePath: '/api/auth',
    secret: deps.secret,
    trustedOrigins: deps.trustedOrigins,
    database: prismaAdapter(deps.prisma, { provider: 'postgresql' }),

    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      revokeSessionsOnPasswordReset: true,
    },

    // «Eliminar mi cuenta» (derecho de cancelación). La contraseña es obligatoria (ver
    // requireUsernameOnSignUp). En cascada se borran sesiones, verificación y planes; los
    // recursos publicados y los reportes quedan sin autor (onDelete: SetNull).
    user: {
      deleteUser: { enabled: true },
    },

    emailVerification: {
      // Tras confirmar el código, la persona queda con sesión iniciada.
      autoSignInAfterVerification: true,
    },

    plugins: [
      usernamePlugin(),
      emailOTP({
        otpLength: 6,
        expiresIn: OTP_MINUTES * 60,
        allowedAttempts: 5,
        storeOTP: 'hashed',
        sendVerificationOnSignUp: true,
        overrideDefaultEmailVerification: true,
        // El plugin no debe crear cuentas al pedir un código de ingreso.
        disableSignUp: true,
        async sendVerificationOTP({ email, otp, type }) {
          try {
            await deps.mail.send(otpEmail(email, otp, type, OTP_MINUTES));
          } catch {
            // El adaptador de correo ya registró el error; aquí solo se marca para
            // que la respuesta lo refleje (ver EmailDeliveryFailures).
            deliveryFailures.markFailed(email);
          }
        },
      }),
      adminPlugin({
        ac,
        roles,
        defaultRole: 'user',
        adminRoles: ['admin'],
      }),
    ],

    hooks: {
      before: requireUsernameOnSignUp,
      after: deliveryFailures.afterHook,
    },

    databaseHooks: {
      user: {
        update: {
          after: async (user) => {
            if (user.emailVerified) {
              await deps.onEmailVerified({ id: user.id, email: user.email });
            }
          },
        },
      },
    },

    rateLimit: {
      enabled: deps.production,
      window: 60,
      max: 100,
      customRules: {
        '/sign-in/email': { window: 60, max: 5 },
        '/sign-in/username': { window: 60, max: 5 },
        '/is-username-available': { window: 60, max: 30 },
        '/sign-up/email': { window: 60, max: 3 },
        '/email-otp/send-verification-otp': { window: 60, max: 3 },
        '/email-otp/request-password-reset': { window: 60, max: 3 },
        '/email-otp/verify-email': { window: 60, max: 10 },
        '/email-otp/reset-password': { window: 60, max: 10 },
      },
    },

    advanced: {
      // Nginx reescribe X-Forwarded-For con la IP real del usuario (infra/nginx), también
      // cuando la petición llega reenviada desde Vercel. Los límites de intentos usan esa IP.
      ipAddress: { ipAddressHeaders: ['x-forwarded-for'] },
      cookiePrefix: 'mallahub',
      useSecureCookies: deps.production,
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
