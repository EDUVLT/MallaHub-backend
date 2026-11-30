import { z } from 'zod';
import type {
  RoleHistoryEntry,
  TeamMember,
} from '../../domain/ports/repositories.js';
import { ROLE_NAMES } from '../../domain/model/role.js';

const member = z.object({
  id: z.string(),
  name: z.string(),
  username: z.string().nullable(),
  email: z.email(),
  role: z.enum(ROLE_NAMES),
  studentVerified: z.boolean(),
  createdAt: z.iso.datetime(),
});
export const teamList = z.array(member).meta({ id: 'TeamList' });
export const userSearch = z.array(member).meta({ id: 'UserSearch' });
export const searchQuery = z
  .object({ query: z.string().trim().min(3).max(100) })
  .meta({ id: 'TeamSearchQuery' });
export const roleBody = z
  .object({
    role: z.enum(ROLE_NAMES),
    note: z.string().trim().max(500).optional(),
  })
  .meta({ id: 'RoleChangeBody' });
export const roleResult = z
  .object({
    id: z.string(),
    role: z.enum(ROLE_NAMES),
    previousRole: z.enum(ROLE_NAMES),
  })
  .meta({ id: 'RoleChangeResult' });
export const teamHistory = z
  .array(
    z.object({
      id: z.string(),
      userId: z.string().nullable(),
      targetName: z.string().nullable(),
      targetUsername: z.string().nullable(),
      actorId: z.string().nullable(),
      actorName: z.string(),
      actorUsername: z.string().nullable(),
      previousRole: z.enum(ROLE_NAMES),
      role: z.enum(ROLE_NAMES),
      note: z.string().nullable(),
      createdAt: z.iso.datetime(),
    }),
  )
  .meta({ id: 'TeamHistory' });

type Assert<T extends true> = T;
export type _TeamContract = Assert<
  TeamMember extends z.infer<typeof member> ? true : false
>;
export type _HistoryContract = Assert<
  RoleHistoryEntry extends z.infer<typeof teamHistory>[number] ? true : false
>;
