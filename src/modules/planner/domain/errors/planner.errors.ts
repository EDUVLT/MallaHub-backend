import { DomainError } from '../../../../shared/domain/domain-error.js';

export class InvalidPlanError extends DomainError {
  readonly code = 'planner.invalid_plan';
  readonly kind = 'validation';
}

/** No hay plan sincronizado de esa malla en la cuenta. */
export class PlanNotFoundError extends DomainError {
  readonly code = 'planner.plan_not_found';
  readonly kind = 'not_found';
  constructor() {
    super('No tienes un plan sincronizado de esta malla');
  }
}

/** La malla no existe o no está publicada. */
export class PlanCurriculumNotFoundError extends DomainError {
  readonly code = 'planner.curriculum_not_found';
  readonly kind = 'not_found';
  constructor() {
    super('No encontramos esta malla');
  }
}

/**
 * El plan cambió en otro dispositivo desde la versión que se editó. El cliente debe leer
 * la versión actual y decidir cuál conservar.
 */
export class PlanConflictError extends DomainError {
  readonly code = 'planner.conflict';
  readonly kind = 'conflict';
  constructor() {
    super('Tu plan cambió en otro dispositivo');
  }
}
