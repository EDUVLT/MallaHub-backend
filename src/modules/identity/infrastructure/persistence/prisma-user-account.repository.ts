import type { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service.js';
import { Email } from '../../domain/model/email.js';
import { Role } from '../../domain/model/role.js';
import { UserAccount } from '../../domain/model/user-account.js';
import { Username } from '../../domain/model/username.js';
import type { UserAccountRepository } from '../../domain/ports/repositories.js';

type UserRow = {
  id: string;
  name: string;
  username: string | null;
  email: string;
  emailVerified: boolean;
  role: string | null;
};

const SELECT = {
  id: true,
  name: true,
  username: true,
  email: true,
  emailVerified: true,
  role: true,
} as const;

/** Lee y escribe sobre la tabla `user` de Better Auth (solo los campos que el dominio usa). */
export class PrismaUserAccountRepository implements UserAccountRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: string): Promise<UserAccount | null> {
    const row = await this.prisma.user.findUnique({
      where: { id },
      select: SELECT,
    });
    return row ? toDomain(row) : null;
  }

  async findByEmail(email: Email): Promise<UserAccount | null> {
    const row = await this.prisma.user.findUnique({
      where: { email: email.value },
      select: SELECT,
    });
    return row ? toDomain(row) : null;
  }

  async save(account: UserAccount): Promise<void> {
    // Las demás columnas (nombre, correo, contraseña) son de Better Auth.
    await this.prisma.user.update({
      where: { id: account.id },
      data: { role: account.role.value },
    });
  }
}

function toDomain(row: UserRow): UserAccount {
  return UserAccount.restore(row.id, {
    name: row.name,
    username: row.username ? Username.create(row.username) : null,
    email: Email.create(row.email),
    emailVerified: row.emailVerified,
    role: Role.parse(row.role),
  });
}
