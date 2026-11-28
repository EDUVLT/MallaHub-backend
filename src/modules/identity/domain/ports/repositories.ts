import type { Email } from '../model/email.js';
import type { InstitutionalDomain } from '../model/institutional-domain.js';
import type { StudentVerification } from '../model/student-verification.js';
import type { UserAccount } from '../model/user-account.js';

/** Puertos de persistencia del módulo identity. Adaptadores Prisma en infrastructure/persistence. */

export abstract class UserAccountRepository {
  abstract findById(id: string): Promise<UserAccount | null>;
  abstract findByEmail(email: Email): Promise<UserAccount | null>;
  abstract save(account: UserAccount): Promise<void>;
}

export abstract class InstitutionalDomainRepository {
  abstract findByDomain(domain: string): Promise<InstitutionalDomain | null>;
}

export abstract class StudentVerificationRepository {
  abstract findByUserId(userId: string): Promise<StudentVerification | null>;
  abstract save(verification: StudentVerification): Promise<void>;
}
