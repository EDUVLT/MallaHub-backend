/** Lo que el módulo de recursos necesita saber de una cuenta para decidir permisos. */
export interface Contributor {
  id: string;
  role: 'user' | 'editor' | 'moderator' | 'admin';
  isVerifiedStudent: boolean;
}

/**
 * Quién aporta y quién revisa:
 * - Suben recursos los estudiantes verificados y quienes moderan.
 * - Revisan (aprueban o rechazan) moderadores y admins.
 * - Lo que sube alguien que es a la vez estudiante verificado y admin se publica sin
 *   pasar por revisión.
 */
export const canContribute = (c: Contributor) =>
  c.isVerifiedStudent || canModerate(c);

export const canModerate = (c: Contributor) =>
  c.role === 'moderator' || c.role === 'admin';

export const autoApproves = (c: Contributor) =>
  c.isVerifiedStudent && c.role === 'admin';
