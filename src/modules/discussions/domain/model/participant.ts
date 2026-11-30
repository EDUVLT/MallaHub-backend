/** Lo que el módulo de debates necesita saber de una cuenta para decidir permisos. */
export interface Participant {
  id: string;
  role: 'user' | 'editor' | 'moderator' | 'admin';
  isVerifiedStudent: boolean;
}

/**
 * Leer es público. Publican y responden los estudiantes verificados y quienes moderan:
 * mismo criterio que para aportar recursos.
 */
export const canPost = (p: Participant) =>
  p.isVerifiedStudent || p.role === 'moderator' || p.role === 'admin';
