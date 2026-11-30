import { DomainError } from '../../../../shared/domain/domain-error.js';

export class InvalidPostError extends DomainError {
  readonly code = 'discussions.invalid';
  readonly kind = 'validation';
}

export class ThreadNotFoundError extends DomainError {
  readonly code = 'discussions.thread_not_found';
  readonly kind = 'not_found';
  constructor() {
    super('Este tema no existe o fue retirado');
  }
}

export class ReplyNotFoundError extends DomainError {
  readonly code = 'discussions.reply_not_found';
  readonly kind = 'not_found';
  constructor() {
    super('Esta respuesta no existe');
  }
}

export class NotAllowedToPostError extends DomainError {
  readonly code = 'discussions.not_allowed';
  readonly kind = 'forbidden';
}

export class InvalidPostStateError extends DomainError {
  readonly code = 'discussions.invalid_state';
  readonly kind = 'conflict';
}

export class CourseNotFoundError extends DomainError {
  readonly code = 'discussions.course_not_found';
  readonly kind = 'not_found';
  constructor() {
    super('No existe el curso');
  }
}
