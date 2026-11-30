import type { Clock } from '../../../../shared/application/ports/clock.js';
import type { IdGenerator } from '../../../../shared/domain/id-generator.js';
import {
  courseNotFound,
  curriculumNotFound,
  electiveGroupNotFound,
  InvalidAcademicDataError,
  NotAllowedToProposeError,
  ProposalConflictError,
  programNotFound,
  proposalNotFound,
} from '../../domain/errors/academic.errors.js';
import type { Course } from '../../domain/model/course.js';
import {
  canPropose,
  ElectiveProposal,
  MAX_PENDING_PER_PROPOSER,
} from '../../domain/model/elective-proposal.js';
import type { ElectiveProposalRepository } from '../../domain/ports/elective-proposal.repository.js';
import type {
  CourseRepository,
  CurriculumRepository,
  ProgramRepository,
} from '../../domain/ports/repositories.js';
import type { ProposerDirectory } from '../ports/elective-proposals.js';
import type { EditCurriculum } from './edit-curriculum.js';

export interface ProposeInput {
  curriculumId: string;
  groupId: string;
  /** Curso existente de la universidad; si no, `name` (y opcionalmente `code`). */
  courseId?: string;
  name?: string | null;
  code?: string | null;
  note?: string | null;
}

/**
 * Un estudiante verificado propone un curso como opción de un grupo de electivos
 * restringido de una malla publicada. Queda pendiente hasta que un editor lo revise.
 */
export class ProposeElectiveOption {
  constructor(
    private readonly proposals: ElectiveProposalRepository,
    private readonly directory: ProposerDirectory,
    private readonly curricula: CurriculumRepository,
    private readonly programs: ProgramRepository,
    private readonly courses: CourseRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(userId: string, input: ProposeInput): Promise<{ id: string }> {
    const who = await this.directory.find(userId);
    if (!who || !canPropose(who)) {
      throw new NotAllowedToProposeError(
        'Solo los estudiantes verificados pueden proponer cursos',
      );
    }

    const curriculum = await this.curricula.findById(input.curriculumId);
    if (!curriculum || curriculum.status !== 'published') {
      throw curriculumNotFound(input.curriculumId);
    }
    const group = curriculum.electiveGroups.find((g) => g.id === input.groupId);
    if (!group) throw electiveGroupNotFound(input.groupId);
    if (group.kind !== 'restricted') {
      throw new InvalidAcademicDataError(
        'Este grupo acepta cualquier curso de la universidad; no hace falta proponerlo',
      );
    }
    const program = await this.programs.findById(curriculum.programId);
    if (!program) throw programNotFound(curriculum.programId);
    const universityId = program.universityId;

    let course: Course | null = null;
    const name = input.name?.trim() ?? '';
    const code = input.code?.trim() || null;
    if (input.courseId) {
      course = await this.courses.findById(input.courseId);
      if (!course || course.universityId !== universityId) {
        throw courseNotFound(input.courseId);
      }
    } else if (name) {
      course =
        (code ? await this.courses.findByCode(universityId, code) : null) ??
        (await this.courses.findByName(universityId, name));
    } else {
      throw new InvalidAcademicDataError('Indica el curso que propones');
    }

    if (course) {
      const id = course.id;
      if (curriculum.entries.some((e) => e.courseId === id)) {
        throw new ProposalConflictError('Ese curso ya está en esta malla');
      }
      if (group.options.some((o) => o.courseId === id)) {
        throw new ProposalConflictError('Ese curso ya es opción de este grupo');
      }
    }

    const courseName = course?.name ?? name;
    if (
      await this.proposals.hasPending(group.id, {
        courseId: course?.id ?? null,
        courseName,
      })
    ) {
      throw new ProposalConflictError(
        'Ya hay una propuesta pendiente de ese curso para este grupo',
      );
    }
    if (
      (await this.proposals.countPendingBy(userId)) >= MAX_PENDING_PER_PROPOSER
    ) {
      throw new ProposalConflictError(
        `Tienes ${MAX_PENDING_PER_PROPOSER} propuestas pendientes; espera a que se revisen`,
      );
    }

    const proposal = ElectiveProposal.propose(
      this.ids.next(),
      {
        curriculumId: curriculum.id,
        groupId: group.id,
        courseId: course?.id ?? null,
        courseName,
        courseCode: course ? course.code : code,
        note: input.note,
        proposerId: userId,
      },
      this.clock.now(),
    );
    await this.proposals.save(proposal);
    return { id: proposal.id };
  }
}

/** Un editor o admin acepta (agrega la opción al grupo) o rechaza con motivo. */
export class ReviewElectiveProposal {
  constructor(
    private readonly proposals: ElectiveProposalRepository,
    private readonly editor: EditCurriculum,
    private readonly clock: Clock,
  ) {}

  async accept(reviewerId: string, id: string): Promise<void> {
    const proposal = await this.load(id);
    if (proposal.status !== 'pending') {
      throw new ProposalConflictError('Esta propuesta ya fue revisada');
    }
    const added = await this.editor.addOption(
      proposal.curriculumId,
      proposal.groupId,
      proposal.courseId
        ? { courseId: proposal.courseId }
        : { name: proposal.courseName, code: proposal.courseCode },
    );
    proposal.accept(reviewerId, added.courseId, this.clock.now());
    await this.proposals.save(proposal);
  }

  async reject(reviewerId: string, id: string, reason: string): Promise<void> {
    const proposal = await this.load(id);
    proposal.reject(reviewerId, reason, this.clock.now());
    await this.proposals.save(proposal);
  }

  private async load(id: string): Promise<ElectiveProposal> {
    const proposal = await this.proposals.findById(id);
    if (!proposal) throw proposalNotFound(id);
    return proposal;
  }
}
