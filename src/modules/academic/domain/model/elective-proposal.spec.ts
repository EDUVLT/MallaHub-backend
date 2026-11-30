import { describe, expect, it } from 'vitest';
import { canPropose, ElectiveProposal } from './elective-proposal.js';

const now = new Date('2026-12-01T10:00:00Z');
const later = new Date('2026-12-02T10:00:00Z');

const proposal = () =>
  ElectiveProposal.propose(
    'p1',
    {
      curriculumId: 'c1',
      groupId: 'g1',
      courseId: null,
      courseName: '  Visión   Computacional ',
      courseCode: ' ',
      note: 'Se dictó en 2026-1',
      proposerId: 'u1',
    },
    now,
  );

describe('ElectiveProposal', () => {
  it('queda pendiente con el texto normalizado', () => {
    const p = proposal().snapshot();
    expect(p).toMatchObject({
      status: 'pending',
      courseName: 'Visión Computacional',
      courseCode: null,
      reviewedAt: null,
    });
  });

  it('exige nombre del curso', () => {
    expect(() =>
      ElectiveProposal.propose(
        'p2',
        {
          curriculumId: 'c1',
          groupId: 'g1',
          courseId: null,
          courseName: '   ',
          proposerId: 'u1',
        },
        now,
      ),
    ).toThrow(/Nombre del curso/);
  });

  it('al aceptarla guarda el curso que quedó como opción', () => {
    const p = proposal();
    p.accept('editor', 'course-9', later);
    expect(p.snapshot()).toMatchObject({
      status: 'accepted',
      courseId: 'course-9',
      reviewerId: 'editor',
      reviewedAt: later,
    });
  });

  it('rechazarla exige un motivo', () => {
    const p = proposal();
    expect(() => p.reject('editor', ' no ', later)).toThrow(/Motivo/);
    p.reject('editor', 'Ya no se dicta', later);
    expect(p.snapshot()).toMatchObject({
      status: 'rejected',
      reviewNote: 'Ya no se dicta',
    });
  });

  it('no se revisa dos veces', () => {
    const p = proposal();
    p.reject('editor', 'Duplicada', later);
    expect(() => p.accept('editor', 'course-9', later)).toThrow(
      /ya fue revisada/,
    );
  });

  it('proponen estudiantes verificados y el equipo', () => {
    expect(canPropose({ id: 'a', role: 'user', isVerifiedStudent: true })).toBe(
      true,
    );
    expect(
      canPropose({ id: 'b', role: 'editor', isVerifiedStudent: false }),
    ).toBe(true);
    expect(
      canPropose({ id: 'c', role: 'user', isVerifiedStudent: false }),
    ).toBe(false);
  });
});
