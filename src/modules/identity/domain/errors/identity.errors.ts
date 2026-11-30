import { DomainError } from '../../../../shared/domain/domain-error.js';

export class InvalidEmailError extends DomainError {
  readonly code = 'identity.invalid_email';
  readonly kind = 'validation';
  constructor(raw: string) {
    super(`"${raw}" no es un correo válido`);
  }
}

export class InvalidUsernameError extends DomainError {
  readonly code = 'identity.invalid_username';
  readonly kind = 'validation';
  constructor(raw: string) {
    super(
      `"${raw}" no es un nombre de usuario válido (3 a 30 caracteres: letras, números, "." o "_")`,
    );
  }
}

export class InvalidRoleError extends DomainError {
  readonly code = 'identity.invalid_role';
  readonly kind = 'validation';
  constructor(raw: string) {
    super(`"${raw}" no es un rol válido (user, editor, moderator, admin)`);
  }
}

export class EmailNotInstitutionalError extends DomainError {
  readonly code = 'identity.email_not_institutional';
  readonly kind = 'validation';
  constructor(email: string) {
    super(`${email} no pertenece a un dominio institucional activo`);
  }
}

export class UserAccountNotFoundError extends DomainError {
  readonly code = 'identity.user_not_found';
  readonly kind = 'not_found';
  constructor(reference: string) {
    super(`No existe una cuenta para ${reference}`);
  }
}

export class UnverifiedAccountError extends DomainError {
  readonly code = 'identity.account_not_verified';
  readonly kind = 'conflict';
  constructor(email: string) {
    super(
      `La cuenta ${email} aún no confirmó su correo; no se le pueden asignar roles`,
    );
  }
}
