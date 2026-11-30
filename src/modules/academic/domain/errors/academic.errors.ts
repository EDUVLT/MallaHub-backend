import { DomainError } from '../../../../shared/domain/domain-error.js';

export class InvalidAcademicDataError extends DomainError {
  readonly code = 'academic.invalid_data';
  readonly kind = 'validation';
}

export class NotFoundError extends DomainError {
  readonly kind = 'not_found';
  constructor(
    readonly code: string,
    what: string,
    reference: string,
  ) {
    super(`No existe ${what} "${reference}"`);
  }
}

export const universityNotFound = (ref: string) =>
  new NotFoundError('academic.university_not_found', 'la universidad', ref);
export const programNotFound = (ref: string) =>
  new NotFoundError('academic.program_not_found', 'la carrera', ref);
export const curriculumNotFound = (ref: string) =>
  new NotFoundError('academic.curriculum_not_found', 'la malla', ref);
export const courseNotFound = (ref: string) =>
  new NotFoundError('academic.course_not_found', 'el curso', ref);
export const entryNotFound = (ref: string) =>
  new NotFoundError('academic.entry_not_found', 'el curso en esta malla', ref);

export class SlugTakenError extends DomainError {
  readonly code = 'academic.slug_taken';
  readonly kind = 'conflict';
  constructor(slug: string) {
    super(`Ya existe un elemento con el identificador "${slug}"`);
  }
}

export class CourseCodeTakenError extends DomainError {
  readonly code = 'academic.course_code_taken';
  readonly kind = 'conflict';
  constructor(code: string) {
    super(`Ya existe otro curso con el código "${code}" en esta universidad`);
  }
}

export class DuplicateCourseInCurriculumError extends DomainError {
  readonly code = 'academic.duplicate_course';
  readonly kind = 'conflict';
  constructor(courseName: string) {
    super(`"${courseName}" ya está en esta malla`);
  }
}

export class CourseMergeConflictError extends DomainError {
  readonly code = 'academic.course_merge_conflict';
  readonly kind = 'conflict';
  constructor(readonly curricula: string[]) {
    super(
      curricula[0] === 'Los cursos pertenecen a universidades distintas'
        ? curricula[0]
        : `No se pueden unir: ambos cursos aparecen en ${curricula.join(', ')}`,
    );
  }
}

export class InvalidPrerequisiteError extends DomainError {
  readonly code = 'academic.invalid_prerequisite';
  readonly kind = 'validation';
}

export class OfficialRequiresSourceError extends DomainError {
  readonly code = 'academic.official_requires_source';
  readonly kind = 'validation';
  constructor() {
    super(
      'Una malla oficial necesita la URL del documento institucional que la respalda',
    );
  }
}

export class NotAllowedToProposeError extends DomainError {
  readonly code = 'academic.not_allowed_to_propose';
  readonly kind = 'forbidden';
}

export class ProposalConflictError extends DomainError {
  readonly code = 'academic.proposal_conflict';
  readonly kind = 'conflict';
}

export const proposalNotFound = (ref: string) =>
  new NotFoundError('academic.proposal_not_found', 'la propuesta', ref);
export const electiveGroupNotFound = (ref: string) =>
  new NotFoundError(
    'academic.elective_group_not_found',
    'el grupo de electivos',
    ref,
  );
