/**
 * Error de negocio. La capa de presentación lo traduce a una respuesta HTTP según `kind`;
 * el dominio no sabe nada de HTTP.
 */
export type DomainErrorKind =
  'validation' | 'not_found' | 'conflict' | 'forbidden';

export abstract class DomainError extends Error {
  abstract readonly code: string;
  abstract readonly kind: DomainErrorKind;

  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}
