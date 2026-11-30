import { createAccessControl } from 'better-auth/plugins/access';
import { adminAc, defaultStatements } from 'better-auth/plugins/admin/access';
import type { RoleName } from '../../domain/model/role.js';

/**
 * Permisos de MallaHub. Los de `defaultStatements` (user, session) son los del plugin
 * admin de Better Auth; el resto son del dominio y se usan desde la Fase 4 (moderación).
 *
 * Los roles se asignan solo con el comando `user:role` o por un admin: nadie puede
 * dárselos a sí mismo (el campo `role` no se acepta como entrada en el registro).
 */
export const statement = {
  ...defaultStatements,
  contribution: ['review'],
  report: ['resolve'],
  content: ['moderate'],
} as const;

export const ac = createAccessControl(statement);

/** Cualquier cuenta registrada. */
export const user = ac.newRole({});
export const editor = ac.newRole({});

/** Revisa contribuciones, atiende reportes y modera contenido. */
export const moderator = ac.newRole({
  contribution: ['review'],
  report: ['resolve'],
  content: ['moderate'],
});

/** Todo lo anterior más la gestión de usuarios y sesiones. */
export const admin = ac.newRole({
  ...adminAc.statements,
  contribution: ['review'],
  report: ['resolve'],
  content: ['moderate'],
});

/** Un rol de Better Auth por cada rol del dominio (el compilador avisa si falta alguno). */
export const roles = { user, editor, moderator, admin } satisfies Record<
  RoleName,
  unknown
>;
