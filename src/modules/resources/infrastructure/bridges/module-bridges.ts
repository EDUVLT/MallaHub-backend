import type { AcademicQueries } from '../../../academic/index.js';
import type { GetMyProfile } from '../../../identity/index.js';
import type {
  ContributorDirectory,
  CourseCatalog,
  VoterDirectory,
} from '../../application/ports/external.js';
import type { Contributor } from '../../domain/model/contributor.js';

/** Adapta el perfil del módulo identity a lo que recursos necesita saber. */
export class IdentityContributorDirectory implements ContributorDirectory {
  constructor(private readonly profiles: GetMyProfile) {}

  async find(userId: string): Promise<Contributor | null> {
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

export class IdentityVoterDirectory implements VoterDirectory {
  constructor(private readonly profiles: GetMyProfile) {}
  async isEmailVerified(userId: string): Promise<boolean> {
    try {
      return (await this.profiles.execute(userId)).emailVerified;
    } catch {
      return false;
    }
  }
}

/** Comprueba cursos contra el catálogo del módulo academic. */
export class AcademicCourseCatalog implements CourseCatalog {
  constructor(private readonly academic: AcademicQueries) {}

  async exists(courseId: string): Promise<boolean> {
    return (
      (await this.academic.getCourse(courseId, { includeDrafts: true })) !==
      null
    );
  }
  curriculumContainsPublishedCourse(
    curriculumId: string,
    courseId: string,
  ): Promise<boolean> {
    return this.academic.curriculumContainsPublishedCourse(
      curriculumId,
      courseId,
    );
  }
}
