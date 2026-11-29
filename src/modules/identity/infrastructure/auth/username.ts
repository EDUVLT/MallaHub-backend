import { APIError, createAuthMiddleware } from 'better-auth/api';
import { username } from 'better-auth/plugins';
import {
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
  Username,
} from '../../domain/model/username.js';

/**
 * Plugin username de Better Auth con las reglas del dominio (`Username`). Valida y guarda el
 * nombre de usuario en el registro y al cambiarlo (`/update-user`), garantiza que sea único
 * y expone `/is-username-available` y `/sign-in/username`.
 */
export const usernamePlugin = () =>
  username({
    minUsernameLength: USERNAME_MIN_LENGTH,
    maxUsernameLength: USERNAME_MAX_LENGTH,
    usernameValidator: (value) => Username.isValid(value),
    usernameNormalization: (value) => Username.normalize(value),
    // Se valida ya normalizado: "Ana.Perez" es válido y se guarda como "ana.perez".
    validationOrder: { username: 'post-normalization' },
    displayUsername: false,
  });

/** El plugin deja el nombre de usuario como opcional; en MallaHub es obligatorio al registrarse. */
export const requireUsernameOnSignUp = createAuthMiddleware(async (ctx) => {
  if (ctx.path !== '/sign-up/email') return;
  const value: unknown = ctx.body?.username;
  if (typeof value !== 'string' || value.trim() === '') {
    throw new APIError('BAD_REQUEST', {
      code: 'USERNAME_REQUIRED',
      message: 'Elige un nombre de usuario.',
    });
  }
});
