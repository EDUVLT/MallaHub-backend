import { ValueObject } from '../../../../shared/domain/value-object.js';
import { InvalidRoleError } from '../errors/identity.errors.js';

export const ROLE_NAMES = ['user', 'editor', 'moderator', 'admin'] as const;
export type RoleName = (typeof ROLE_NAMES)[number];

/**
 * Rol de plataforma. Es independiente de ser estudiante verificado:
 * un moderador no necesita ser estudiante, y un estudiante verificado no modera.
 */
export class Role extends ValueObject<RoleName> {
  static readonly USER = new Role('user');
  static readonly EDITOR = new Role('editor');
  static readonly MODERATOR = new Role('moderator');
  static readonly ADMIN = new Role('admin');

  static parse(raw: string | null | undefined): Role {
    const value = (raw ?? 'user').trim().toLowerCase();
    if (!ROLE_NAMES.includes(value as RoleName))
      throw new InvalidRoleError(value);
    return new Role(value as RoleName);
  }

  canModerate(): boolean {
    return this.value === 'moderator' || this.value === 'admin';
  }

  isAdmin(): boolean {
    return this.value === 'admin';
  }
}
