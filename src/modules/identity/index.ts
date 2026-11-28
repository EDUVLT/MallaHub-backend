/**
 * API pública del módulo identity. Otros módulos importan solo desde aquí.
 */
export { IdentityModule } from './identity.module.js';
export type { RoleName } from './domain/model/role.js';

// Decoradores de autenticación para los controladores de otros módulos.
export {
  AllowAnonymous as Public,
  OptionalAuth,
  Roles,
  Session as CurrentSession,
  type UserSession as AuthSession,
} from '@thallesp/nestjs-better-auth';
