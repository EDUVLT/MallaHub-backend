import { z } from 'zod';
import type { MyProfile } from '../../application/use-cases/get-my-profile.js';
import { ROLE_NAMES } from '../../domain/model/role.js';

/** Contrato HTTP de GET /api/me (se publica en el OpenAPI que usa el frontend). */
export const myProfileResponse = z
  .object({
    id: z.string(),
    name: z.string(),
    username: z.string().nullable(),
    email: z.email(),
    emailVerified: z.boolean(),
    role: z.enum(ROLE_NAMES),
    studentVerification: z
      .object({
        institutionName: z.string(),
        email: z.email(),
        verifiedAt: z.iso.datetime(),
      })
      .nullable(),
  })
  .meta({ id: 'MyProfile' });

// Si el caso de uso cambia su salida, esto deja de compilar hasta actualizar el contrato.
type Assert<T extends true> = T;
export type _ContractMatchesUseCase = Assert<
  MyProfile extends z.infer<typeof myProfileResponse> ? true : false
>;
