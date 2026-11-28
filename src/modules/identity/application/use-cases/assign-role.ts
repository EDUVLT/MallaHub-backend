import { UserAccountNotFoundError } from '../../domain/errors/identity.errors.js';
import { Email } from '../../domain/model/email.js';
import { Role, type RoleName } from '../../domain/model/role.js';
import type { UserAccountRepository } from '../../domain/ports/repositories.js';

export interface AssignRoleInput {
  email: string;
  role: string;
}

export interface AssignRoleResult {
  userId: string;
  email: string;
  previousRole: RoleName;
  role: RoleName;
}

/**
 * Asigna un rol de plataforma (user, moderator, admin) a una cuenta existente y confirmada.
 * Se usa desde el comando `user:role` en el servidor; no hay ruta web que permita
 * a alguien darse permisos a sí mismo.
 */
export class AssignRole {
  constructor(private readonly accounts: UserAccountRepository) {}

  async execute(input: AssignRoleInput): Promise<AssignRoleResult> {
    const email = Email.create(input.email);
    const role = Role.parse(input.role);

    const account = await this.accounts.findByEmail(email);
    if (!account) throw new UserAccountNotFoundError(email.value);

    const previousRole = account.role.value;
    account.assignRole(role);
    await this.accounts.save(account);

    return {
      userId: account.id,
      email: account.email.value,
      previousRole,
      role: account.role.value,
    };
  }
}
