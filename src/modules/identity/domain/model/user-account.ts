import { Entity } from '../../../../shared/domain/entity.js';
import { UnverifiedAccountError } from '../errors/identity.errors.js';
import type { Email } from './email.js';
import type { Role } from './role.js';
import type { Username } from './username.js';

interface UserAccountProps {
  name: string;
  /** null solo en cuentas creadas antes de que existieran los nombres de usuario. */
  username: Username | null;
  email: Email;
  emailVerified: boolean;
  role: Role;
}

/**
 * Cuenta de usuario. El registro, la contraseña y las sesiones los gestiona Better Auth
 * (infraestructura); aquí solo viven las reglas de negocio sobre la cuenta.
 */
export class UserAccount extends Entity<UserAccountProps> {
  static restore(id: string, props: UserAccountProps): UserAccount {
    return new UserAccount(id, props);
  }

  get name(): string {
    return this.props.name;
  }
  get username(): Username | null {
    return this.props.username;
  }
  get email(): Email {
    return this.props.email;
  }
  get emailVerified(): boolean {
    return this.props.emailVerified;
  }
  get role(): Role {
    return this.props.role;
  }

  /** Solo una cuenta que demostró ser dueña de su correo puede recibir un rol. */
  assignRole(role: Role): void {
    if (!this.props.emailVerified) {
      throw new UnverifiedAccountError(this.props.email.value);
    }
    this.props.role = role;
  }
}
