import { DomainError } from '../../../../shared/domain/domain-error.js';

export class InvalidResourceError extends DomainError {
  readonly code = 'resources.invalid';
  readonly kind = 'validation';
}

/** El material no se puede publicar con la procedencia o licencia indicada. */
export class LicenseNotAllowedError extends DomainError {
  readonly code = 'resources.license_not_allowed';
  readonly kind = 'validation';
}

export class FileNotAllowedError extends DomainError {
  readonly code = 'resources.file_not_allowed';
  readonly kind = 'validation';
}

export class ResourceNotFoundError extends DomainError {
  readonly code = 'resources.not_found';
  readonly kind = 'not_found';
  constructor(ref: string) {
    super(`No existe el recurso "${ref}"`);
  }
}

export class InvalidResourceStateError extends DomainError {
  readonly code = 'resources.invalid_state';
  readonly kind = 'conflict';
}

export class NotAllowedToContributeError extends DomainError {
  readonly code = 'resources.not_allowed';
  readonly kind = 'forbidden';
}

export class OwnResourceVoteError extends DomainError {
  readonly code = 'resources.own_vote';
  readonly kind = 'forbidden';
  constructor() {
    super('No puedes votar tu propio recurso');
  }
}

export class UnverifiedVoterError extends DomainError {
  readonly code = 'resources.unverified_voter';
  readonly kind = 'forbidden';
  constructor() {
    super('Confirma tu correo para votar');
  }
}
