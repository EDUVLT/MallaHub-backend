import { Entity } from '../../../../shared/domain/entity.js';
import type { Email } from './email.js';

interface InstitutionalDomainProps {
  domain: string;
  institutionName: string;
  active: boolean;
}

/** Dominio de correo reconocido como institucional (p. ej. utec.edu.pe → UTEC). */
export class InstitutionalDomain extends Entity<InstitutionalDomainProps> {
  static restore(
    id: string,
    props: InstitutionalDomainProps,
  ): InstitutionalDomain {
    return new InstitutionalDomain(id, {
      ...props,
      domain: props.domain.toLowerCase(),
    });
  }

  get domain(): string {
    return this.props.domain;
  }
  get institutionName(): string {
    return this.props.institutionName;
  }
  get active(): boolean {
    return this.props.active;
  }

  /** Coincidencia exacta: `alumno@utec.edu.pe` sí; `x@mail.utec.edu.pe` o `x@utec.edu.pe.com` no. */
  accepts(email: Email): boolean {
    return this.props.active && email.domain === this.props.domain;
  }
}
