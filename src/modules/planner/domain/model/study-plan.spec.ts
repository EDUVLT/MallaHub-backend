import {
  InvalidPlanError,
  PlanConflictError,
} from '../errors/planner.errors.js';
import { type PlanEntry, StudyPlan } from './study-plan.js';

const now = new Date('2026-12-01T10:00:00Z');
const validEntryIds = new Set(['a', 'b', 'c']);
const fresh = () =>
  StudyPlan.create({ id: 'p1', userId: 'u1', curriculumId: 'm1', now });
const entry = (
  entryId: string,
  status: PlanEntry['status'],
  period: string | null = null,
  enrollment = 1,
): PlanEntry => ({ entryId, status, period, enrollment });

describe('StudyPlan', () => {
  it('valida elección de curso, grupo y duplicados', () => {
    const opts = {
      baseRevision: 0,
      validEntryIds,
      now,
      universityCourseIds: new Set(['u1', 'u2']),
      eligibility: new Map([
        ['a', new Set(['u1'])],
        ['b', new Set(['u1', 'u2'])],
      ]),
    };
    expect(() =>
      fresh().replace(
        [{ ...entry('c', 'pending'), chosenCourseId: 'u1' }],
        opts,
      ),
    ).toThrow(InvalidPlanError);
    expect(() =>
      fresh().replace(
        [{ ...entry('a', 'pending'), chosenCourseId: 'u2' }],
        opts,
      ),
    ).toThrow(InvalidPlanError);
    expect(() =>
      fresh().replace(
        [
          { ...entry('a', 'pending'), chosenCourseId: 'u1' },
          { ...entry('b', 'pending'), chosenCourseId: 'u1' },
        ],
        opts,
      ),
    ).toThrow(/dos espacios/);
    const plan = fresh();
    plan.replace([{ ...entry('a', 'pending'), chosenCourseId: 'u1' }], opts);
    expect(plan.snapshot().entries[0].chosenCourseId).toBe('u1');
  });
  it('guarda solo lo que no es el valor por defecto y sube la revisión', () => {
    const plan = fresh();
    plan.replace(
      [
        entry('a', 'completed', ' 2025-2 '),
        entry('b', 'pending', ''),
        entry('c', 'pending', '2026-1'),
      ],
      { baseRevision: 0, validEntryIds, now },
    );
    expect(plan.revision).toBe(1);
    expect(plan.snapshot().entries).toEqual([
      entry('a', 'completed', '2025-2'),
      entry('c', 'pending', '2026-1'),
    ]);
  });

  it('registra desaprobados y bicas/tricas', () => {
    const plan = fresh();
    plan.replace(
      [entry('a', 'failed', '2025-1', 1), entry('b', 'completed', '2026-0', 3)],
      { baseRevision: 0, validEntryIds, now },
    );
    expect(plan.snapshot().entries).toEqual([
      entry('a', 'failed', '2025-1', 1),
      entry('b', 'completed', '2026-0', 3),
    ]);
  });

  it('no pisa cambios hechos desde otro dispositivo', () => {
    const plan = fresh();
    plan.replace([], { baseRevision: 0, validEntryIds, now });
    expect(() =>
      plan.replace([], { baseRevision: 0, validEntryIds, now }),
    ).toThrow(PlanConflictError);
  });

  it('rechaza cursos ajenos, repetidos, períodos sin etapa válida o matrículas imposibles', () => {
    const opts = { baseRevision: 0, validEntryIds, now };
    expect(() => fresh().replace([entry('x', 'completed')], opts)).toThrow(
      InvalidPlanError,
    );
    expect(() =>
      fresh().replace(
        [entry('a', 'completed'), entry('a', 'in_progress')],
        opts,
      ),
    ).toThrow(/repite/);
    for (const period of ['Verano', '2026-3', '2026 - 1', '26-1']) {
      expect(() =>
        fresh().replace([entry('a', 'completed', period)], opts),
      ).toThrow(/año y etapa/);
    }
    expect(() =>
      fresh().replace([entry('a', 'completed', null, 0)], opts),
    ).toThrow(/matriculado/);
  });
});
