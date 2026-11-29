import {
  InvalidPlanError,
  PlanConflictError,
} from '../errors/planner.errors.js';
import { StudyPlan } from './study-plan.js';

const now = new Date('2026-12-01T10:00:00Z');
const validEntryIds = new Set(['a', 'b', 'c']);
const fresh = () =>
  StudyPlan.create({ id: 'p1', userId: 'u1', curriculumId: 'm1', now });

describe('StudyPlan', () => {
  it('guarda solo lo que no es el valor por defecto y sube la revisión', () => {
    const plan = fresh();
    plan.replace(
      [
        { entryId: 'a', status: 'completed', period: ' 2025-2 ' },
        { entryId: 'b', status: 'pending', period: '' },
        { entryId: 'c', status: 'pending', period: '2026-1' },
      ],
      { baseRevision: 0, validEntryIds, now },
    );
    expect(plan.revision).toBe(1);
    expect(plan.snapshot().entries).toEqual([
      { entryId: 'a', status: 'completed', period: '2025-2' },
      { entryId: 'c', status: 'pending', period: '2026-1' },
    ]);
  });

  it('no pisa cambios hechos desde otro dispositivo', () => {
    const plan = fresh();
    plan.replace([], { baseRevision: 0, validEntryIds, now });
    expect(() =>
      plan.replace([], { baseRevision: 0, validEntryIds, now }),
    ).toThrow(PlanConflictError);
  });

  it('rechaza cursos ajenos a la malla, repetidos o períodos largos', () => {
    const opts = { baseRevision: 0, validEntryIds, now };
    expect(() =>
      fresh().replace(
        [{ entryId: 'x', status: 'completed', period: null }],
        opts,
      ),
    ).toThrow(InvalidPlanError);
    expect(() =>
      fresh().replace(
        [
          { entryId: 'a', status: 'completed', period: null },
          { entryId: 'a', status: 'in_progress', period: null },
        ],
        opts,
      ),
    ).toThrow(/repite/);
    expect(() =>
      fresh().replace(
        [{ entryId: 'a', status: 'completed', period: 'x'.repeat(21) }],
        opts,
      ),
    ).toThrow(/20 caracteres/);
  });
});
