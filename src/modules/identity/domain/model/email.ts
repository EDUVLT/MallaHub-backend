import { ValueObject } from '../../../../shared/domain/value-object.js';
import { InvalidEmailError } from '../errors/identity.errors.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Correo normalizado (sin espacios, en minúsculas). */
export class Email extends ValueObject<string> {
  static create(raw: string): Email {
    const normalized = raw.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(normalized)) throw new InvalidEmailError(raw);
    return new Email(normalized);
  }

  /** Parte después de la @, p. ej. "utec.edu.pe". */
  get domain(): string {
    return this.value.slice(this.value.lastIndexOf('@') + 1);
  }
}
