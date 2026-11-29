import { DomainError } from '../../../../shared/domain/domain-error.js';

export class InvalidReportError extends DomainError {
  readonly code = 'moderation.invalid_report';
  readonly kind = 'validation';
}

export class ReportNotFoundError extends DomainError {
  readonly code = 'moderation.report_not_found';
  readonly kind = 'not_found';
  constructor(ref: string) {
    super(`No existe el reporte "${ref}"`);
  }
}

/** Lo reportado no existe o no es público. */
export class ReportTargetNotFoundError extends DomainError {
  readonly code = 'moderation.target_not_found';
  readonly kind = 'not_found';
  constructor() {
    super('No encontramos lo que quieres reportar');
  }
}

export class DuplicateReportError extends DomainError {
  readonly code = 'moderation.duplicate_report';
  readonly kind = 'conflict';
  constructor() {
    super('Ya reportaste esto y lo estamos revisando');
  }
}

export class InvalidReportStateError extends DomainError {
  readonly code = 'moderation.invalid_state';
  readonly kind = 'conflict';
}
