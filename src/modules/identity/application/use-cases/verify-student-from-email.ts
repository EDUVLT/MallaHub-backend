import type { Clock } from '../../../../shared/application/ports/clock.js';
import type { IdGenerator } from '../../../../shared/domain/id-generator.js';
import { Email } from '../../domain/model/email.js';
import { StudentVerification } from '../../domain/model/student-verification.js';
import type {
  InstitutionalDomainRepository,
  StudentVerificationRepository,
} from '../../domain/ports/repositories.js';

export interface VerifyStudentFromEmailInput {
  userId: string;
  /** Correo que la persona acaba de confirmar con el código. */
  email: string;
}

export type VerifyStudentFromEmailResult =
  { verified: true; institutionName: string } | { verified: false };

/**
 * Se ejecuta cuando una cuenta confirma su correo. Si el dominio es institucional
 * (p. ej. @utec.edu.pe), la cuenta queda como estudiante verificado. Es idempotente.
 */
export class VerifyStudentFromEmail {
  constructor(
    private readonly domains: InstitutionalDomainRepository,
    private readonly verifications: StudentVerificationRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(
    input: VerifyStudentFromEmailInput,
  ): Promise<VerifyStudentFromEmailResult> {
    const email = Email.create(input.email);

    const existing = await this.verifications.findByUserId(input.userId);
    if (existing?.email.equals(email)) {
      return { verified: true, institutionName: existing.institution.name };
    }

    const institutionalDomain = await this.domains.findByDomain(email.domain);
    if (!institutionalDomain?.accepts(email)) {
      return { verified: false };
    }

    const verification = StudentVerification.byInstitutionalEmail({
      id: existing?.id ?? this.ids.next(),
      userId: input.userId,
      email,
      institutionalDomain,
      now: this.clock.now(),
    });
    await this.verifications.save(verification);

    return {
      verified: true,
      institutionName: institutionalDomain.institutionName,
    };
  }
}
