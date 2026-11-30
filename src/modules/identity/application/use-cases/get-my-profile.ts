import { UserAccountNotFoundError } from '../../domain/errors/identity.errors.js';
import type { RoleName } from '../../domain/model/role.js';
import type {
  StudentVerificationRepository,
  UserAccountRepository,
} from '../../domain/ports/repositories.js';

export interface MyProfile {
  id: string;
  name: string;
  username: string | null;
  email: string;
  emailVerified: boolean;
  role: RoleName;
  studentVerification: {
    institutionName: string;
    email: string;
    verifiedAt: string;
  } | null;
}

/** Perfil de la cuenta con sesión iniciada. */
export class GetMyProfile {
  constructor(
    private readonly accounts: UserAccountRepository,
    private readonly verifications: StudentVerificationRepository,
  ) {}

  async execute(userId: string): Promise<MyProfile> {
    const account = await this.accounts.findById(userId);
    if (!account) throw new UserAccountNotFoundError(userId);

    const verification = await this.verifications.findByUserId(userId);

    return {
      id: account.id,
      name: account.name,
      username: account.username?.value ?? null,
      email: account.email.value,
      emailVerified: account.emailVerified,
      role: account.role.value,
      studentVerification: verification
        ? {
            institutionName: verification.institution.name,
            email: verification.email.value,
            verifiedAt: verification.verifiedAt.toISOString(),
          }
        : null,
    };
  }
}
