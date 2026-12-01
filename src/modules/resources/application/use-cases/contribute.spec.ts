import type { Clock } from '../../../../shared/application/ports/clock.js';
import type { IdGenerator } from '../../../../shared/domain/id-generator.js';
import { InvalidResourceError } from '../../domain/errors/resource.errors.js';
import type { ResourceRepository } from '../../domain/ports/resource.repository.js';
import type {
  ContributorDirectory,
  CourseCatalog,
  FileStore,
} from '../ports/external.js';
import { SubmitResource } from './contribute.js';

describe('SubmitResource', () => {
  it('exige que la malla esté publicada y contenga el curso', async () => {
    const save = vi.fn(async () => undefined);
    const contains = vi.fn(async () => false);
    const submit = new SubmitResource(
      { save } as unknown as ResourceRepository,
      {
        find: async () => ({
          id: 'user',
          role: 'user',
          isVerifiedStudent: true,
        }),
      } as ContributorDirectory,
      {
        exists: async () => true,
        curriculumContainsPublishedCourse: contains,
      } as CourseCatalog,
      {} as FileStore,
      { next: () => 'resource' } as IdGenerator,
      { now: () => new Date() } as Clock,
      20_000_000,
    );
    const input = {
      courseId: 'course',
      curriculumId: 'curriculum',
      kind: 'video',
      title: 'Una explicación',
      authorship: 'external',
      url: 'https://example.com',
    };
    await expect(submit.execute('user', input)).rejects.toThrow(
      InvalidResourceError,
    );
    expect(save).not.toHaveBeenCalled();
    contains.mockResolvedValue(true);
    await expect(submit.execute('user', input)).resolves.toMatchObject({
      id: 'resource',
    });
    expect(save.mock.calls).toHaveLength(1);
  });
});
