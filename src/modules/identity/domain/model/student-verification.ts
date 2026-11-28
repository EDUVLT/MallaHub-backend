import { Entity } from '../../../../shared/domain/entity.js';
import { EmailNotInstitutionalError } from '../errors/identity.errors.js';
import type { Email } from './email.js';
import type { InstitutionalDomain } from './institutional-domain.js';

export type VerificationMethod = 'institutional_email';

interface StudentVerificationProps {
  userId: string;
  email: Email;
  institution: { domainId: string; name: string };
  method: VerificationMethod;
  verifiedAt: Date;
}

/**
 * Constancia de que una cuenta pertenece a un estudiante de una institución.
 * Habilita contribuir; no otorga permisos de moderación.
 */
export class StudentVerification extends Entity<StudentVerificationProps> {
  /**
   * Regla: solo se verifica con un correo ya confirmado (la persona demostró ser su dueña)
   * que pertenezca a un dominio institucional activo.
   */
  static byInstitutionalEmail(params: {
    id: string;
    userId: string;
    email: Email;
    institutionalDomain: InstitutionalDomain;
    now: Date;
  }): StudentVerification {
    const { id, userId, email, institutionalDomain, now } = params;
    if (!institutionalDomain.accepts(email)) {
      throw new EmailNotInstitutionalError(email.value);
    }
    return new StudentVerification(id, {
      userId,
      email,
      institution: {
        domainId: institutionalDomain.id,
        name: institutionalDomain.institutionName,
      },
      method: 'institutional_email',
      verifiedAt: now,
    });
  }

  static restore(
    id: string,
    props: StudentVerificationProps,
  ): StudentVerification {
    return new StudentVerification(id, props);
  }

  get userId(): string {
    return this.props.userId;
  }
  get email(): Email {
    return this.props.email;
  }
  get institution(): { domainId: string; name: string } {
    return this.props.institution;
  }
  get method(): VerificationMethod {
    return this.props.method;
  }
  get verifiedAt(): Date {
    return this.props.verifiedAt;
  }
}
