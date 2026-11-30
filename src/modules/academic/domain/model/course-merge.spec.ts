import { describe, expect, it } from 'vitest';
import { courseMergeConflicts } from './course-merge.js';

describe('courseMergeConflicts', () => {
  it('impide unir cursos de universidades distintas', () => {
    expect(courseMergeConflicts('u1', 'u2', [], [])).toEqual([
      'Los cursos pertenecen a universidades distintas',
    ]);
  });
  it('nombra las mallas con ambas apariciones', () => {
    expect(
      courseMergeConflicts(
        'u',
        'u',
        [{ id: 'a', name: 'Malla 2025' }],
        [{ id: 'a' }],
      ),
    ).toEqual(['Malla 2025']);
  });
});
