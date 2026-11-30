import type { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service.js';
import type { IdGenerator } from '../../../../shared/domain/id-generator.js';
import {
  UserAccountNotFoundError,
  UnverifiedAccountError,
} from '../../domain/errors/identity.errors.js';
import { Role, type RoleName } from '../../domain/model/role.js';
import { validateRoleChange } from '../../domain/model/role-change.js';
import type {
  RoleHistoryEntry,
  TeamMember,
  TeamRepository,
} from '../../domain/ports/repositories.js';

const memberSelect = {
  id: true,
  name: true,
  username: true,
  email: true,
  role: true,
  createdAt: true,
  studentVerification: { select: { id: true } },
} as const;

type MemberRow = {
  id: string;
  name: string;
  username: string | null;
  email: string;
  role: string | null;
  createdAt: Date;
  studentVerification: { id: string } | null;
};

function member(row: MemberRow): TeamMember {
  return {
    id: row.id,
    name: row.name,
    username: row.username,
    email: row.email,
    role: Role.parse(row.role).value,
    studentVerified: row.studentVerification !== null,
    createdAt: row.createdAt.toISOString(),
  };
}

export class PrismaTeamRepository implements TeamRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ids: IdGenerator,
  ) {}

  async listStaff(): Promise<TeamMember[]> {
    const rows = await this.prisma.user.findMany({
      where: { role: { in: ['editor', 'moderator', 'admin'] } },
      select: memberSelect,
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(member);
  }

  async search(query: string): Promise<TeamMember[]> {
    const rows = await this.prisma.user.findMany({
      where: {
        emailVerified: true,
        OR: [
          { email: { contains: query, mode: 'insensitive' } },
          { username: { contains: query, mode: 'insensitive' } },
          { name: { contains: query, mode: 'insensitive' } },
        ],
      },
      select: memberSelect,
      take: 20,
      orderBy: { name: 'asc' },
    });
    return rows.map(member);
  }

  async history(): Promise<RoleHistoryEntry[]> {
    const rows = await this.prisma.roleChange.findMany({
      take: 100,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: {
        user: { select: { name: true, username: true } },
        actor: { select: { name: true, username: true } },
      },
    });
    return rows.map((row) => ({
      id: row.id,
      userId: row.userId,
      targetName: row.user?.name ?? null,
      targetUsername: row.user?.username ?? null,
      actorId: row.actorId,
      actorName: row.actor?.name ?? 'Consola del servidor',
      actorUsername: row.actor?.username ?? null,
      previousRole: Role.parse(row.previousRole).value,
      role: Role.parse(row.role).value,
      note: row.note,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  async change(input: {
    targetId: string;
    actorId: string | null;
    role: RoleName;
    note?: string | null;
  }) {
    return this.prisma.$transaction(async (tx) => {
      // Serializa todos los cambios de roles, incluso los de distintos admins.
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(93271421)::text`;
      const target = await tx.user.findUnique({
        where: { id: input.targetId },
      });
      if (!target) throw new UserAccountNotFoundError(input.targetId);
      if (!target.emailVerified) throw new UnverifiedAccountError(target.email);
      const actor = input.actorId
        ? await tx.user.findUnique({ where: { id: input.actorId } })
        : null;
      const previousRole = Role.parse(target.role).value;
      const adminCount = await tx.user.count({ where: { role: 'admin' } });
      validateRoleChange({
        actorId: input.actorId,
        actorRole: actor ? Role.parse(actor.role).value : null,
        targetId: target.id,
        previousRole,
        role: input.role,
        adminCount,
      });
      await tx.user.update({
        where: { id: target.id },
        data: { role: input.role },
      });
      await tx.roleChange.create({
        data: {
          id: this.ids.next(),
          userId: target.id,
          actorId: input.actorId,
          previousRole,
          role: input.role,
          note: input.note ?? null,
        },
      });
      // Better Auth puede tener la sesión en caché. Revocarla obliga a iniciar de nuevo
      // con el rol actualizado en la siguiente petición.
      await tx.session.deleteMany({ where: { userId: target.id } });
      return { id: target.id, role: input.role, previousRole };
    });
  }
}
