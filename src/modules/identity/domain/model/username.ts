import { ValueObject } from '../../../../shared/domain/value-object.js';
import { InvalidUsernameError } from '../errors/identity.errors.js';

export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 30;

/**
 * Minúsculas, números, punto y guion bajo; empieza y termina con letra o número y no
 * repite separadores (evita `a..b`, `_a`, `a._b`).
 */
const PATTERN = /^[a-z0-9]+(?:[._][a-z0-9]+)*$/;

/** Nombres que podrían confundirse con el equipo o con rutas del sitio. */
const RESERVED = new Set([
  'admin',
  'administrador',
  'administrator',
  'api',
  'auth',
  'eduvlt',
  'eduvolt',
  'mallahub',
  'mod',
  'moderador',
  'moderator',
  'root',
  'soporte',
  'support',
  'sistema',
  'system',
  'staff',
  'perfil',
  'registro',
  'ingresar',
  'verificar',
  'recuperar',
]);

/**
 * Nombre de usuario público y único (p. ej. `ana.perez`). Se guarda en minúsculas; se puede
 * cambiar, a diferencia del correo, que identifica la cuenta.
 */
export class Username extends ValueObject<string> {
  static normalize(raw: string): string {
    return raw.trim().toLowerCase();
  }

  static isValid(raw: string): boolean {
    const value = Username.normalize(raw);
    return (
      value.length >= USERNAME_MIN_LENGTH &&
      value.length <= USERNAME_MAX_LENGTH &&
      PATTERN.test(value) &&
      !RESERVED.has(value)
    );
  }

  static create(raw: string): Username {
    if (!Username.isValid(raw)) throw new InvalidUsernameError(raw);
    return new Username(Username.normalize(raw));
  }
}
