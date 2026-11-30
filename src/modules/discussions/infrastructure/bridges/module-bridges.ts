import type { AcademicQueries } from '../../../academic/index.js';
import type { GetMyProfile } from '../../../identity/index.js';
import type {
  CourseCatalog,
  ParticipantDirectory,
} from '../../application/ports/external.js';
import type { Participant } from '../../domain/model/participant.js';

/** Adapta el perfil del módulo identity a lo que los debates necesitan saber. */
export class IdentityParticipantDirectory implements ParticipantDirectory {
  constructor(private readonly profiles: GetMyProfile) {}

  async find(userId: string): Promise<Participant | null> {
    try {
      const profile = await this.profiles.execute(userId);
      return {
        id: profile.id,
        role: profile.role,
        isVerifiedStudent: profile.studentVerification !== null,
      };
    } catch {
      return null;
    }
  }
}

/** Solo se debate sobre cursos publicados. */
export class AcademicCourseCatalog implements CourseCatalog {
  constructor(private readonly academic: AcademicQueries) {}

  async exists(courseId: string): Promise<boolean> {
    return (
      (await this.academic.getCourse(courseId, { includeDrafts: false })) !==
      null
    );
  }
}
