import { DomainError } from '../../../../shared/domain/domain-error.js';
import type { RoleName } from './role.js';

export class RoleChangeError extends DomainError {
  readonly code = 'identity.role_change';
  constructor(
    message: string,
    readonly kind: 'validation' | 'forbidden' | 'conflict',
  ) {
    super(message);
  }
}

export function validateRoleChange(input: {
  actorRole: RoleName | null;
  actorId: string | null;
  targetId: string;
  previousRole: RoleName;
  role: RoleName;
  adminCount: number;
}): void {
  if (input.actorId !== null && input.actorRole !== 'admin')
    throw new RoleChangeError('Solo un admin puede cambiar roles', 'forbidden');
  if (input.actorId === input.targetId)
    throw new RoleChangeError('No puedes cambiar tu propio rol', 'validation');
  if (input.previousRole === input.role)
    throw new RoleChangeError('La cuenta ya tiene ese rol', 'validation');
  if (
    input.previousRole === 'admin' &&
    input.role !== 'admin' &&
    input.adminCount <= 1
  )
    throw new RoleChangeError('Debe quedar al menos un admin', 'conflict');
}
