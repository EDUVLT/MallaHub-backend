import type { Email } from '../model/email.js';
import type { InstitutionalDomain } from '../model/institutional-domain.js';
import type { StudentVerification } from '../model/student-verification.js';
import type { UserAccount } from '../model/user-account.js';
import type { RoleName } from '../model/role.js';

/** Puertos de persistencia del módulo identity. Adaptadores Prisma en infrastructure/persistence. */

export abstract class UserAccountRepository {
  abstract findById(id: string): Promise<UserAccount | null>;
  abstract findByEmail(email: Email): Promise<UserAccount | null>;
  abstract save(account: UserAccount): Promise<void>;
}

export interface TeamMember {
  id: string;
  name: string;
  username: string | null;
  email: string;
  role: RoleName;
  studentVerified: boolean;
  createdAt: string;
}

export interface RoleHistoryEntry {
  id: string;
  userId: string | null;
  targetName: string | null;
  targetUsername: string | null;
  actorId: string | null;
  actorName: string;
  actorUsername: string | null;
  previousRole: RoleName;
  role: RoleName;
  note: string | null;
  createdAt: string;
}

export abstract class TeamRepository {
  abstract listStaff(): Promise<TeamMember[]>;
  abstract search(query: string): Promise<TeamMember[]>;
  abstract history(): Promise<RoleHistoryEntry[]>;
  abstract change(input: {
    targetId: string;
    actorId: string | null;
    role: RoleName;
    note?: string | null;
  }): Promise<{ id: string; role: RoleName; previousRole: RoleName }>;
}

export abstract class InstitutionalDomainRepository {
  abstract findByDomain(domain: string): Promise<InstitutionalDomain | null>;
}

export abstract class StudentVerificationRepository {
  abstract findByUserId(userId: string): Promise<StudentVerification | null>;
  abstract save(verification: StudentVerification): Promise<void>;
}
