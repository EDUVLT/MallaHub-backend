import type { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service.js';
import { PrismaResourceQueries } from './prisma-resource.queries.js';

describe('PrismaResourceQueries', () => {
  it('filtra la malla solicitada junto con los recursos generales', async () => {
    const findMany = vi.fn(async () => []);
    const queries = new PrismaResourceQueries({
      resource: { findMany },
    } as unknown as PrismaService);
    await queries.listForCourse('course', { curriculumId: 'curriculum' });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          courseId: 'course',
          status: 'approved',
          OR: [{ curriculumId: 'curriculum' }, { curriculumId: null }],
        }),
      }),
    );
  });
});
