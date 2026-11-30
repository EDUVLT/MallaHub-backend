import { Role, type RoleName } from '../../domain/model/role.js';
import { RoleChangeError } from '../../domain/model/role-change.js';
import type {
  TeamRepository,
  UserAccountRepository,
} from '../../domain/ports/repositories.js';

export class ManageTeam {
  constructor(
    private readonly accounts: UserAccountRepository,
    private readonly team: TeamRepository,
  ) {}

  private async requireAdmin(actorId: string): Promise<void> {
    const actor = await this.accounts.findById(actorId);
    if (!actor?.role.isAdmin())
      throw new RoleChangeError(
        'Solo un admin puede gestionar el equipo',
        'forbidden',
      );
  }

  async list(actorId: string) {
    await this.requireAdmin(actorId);
    return this.team.listStaff();
  }

  async search(actorId: string, query: string) {
    await this.requireAdmin(actorId);
    return this.team.search(query);
  }

  async history(actorId: string) {
    await this.requireAdmin(actorId);
    return this.team.history();
  }

  async change(
    actorId: string,
    targetId: string,
    role: RoleName,
    note?: string,
  ) {
    await this.requireAdmin(actorId);
    return this.team.change({
      actorId,
      targetId,
      role: Role.parse(role).value,
      note,
    });
  }
}
