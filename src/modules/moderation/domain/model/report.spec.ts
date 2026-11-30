import {
  InvalidReportError,
  InvalidReportStateError,
} from '../errors/moderation.errors.js';
import { type NewReport, Report } from './report.js';

const now = new Date('2026-11-30T10:00:00Z');
const resource = {
  type: 'resource',
  id: 'r1',
  label: 'Apuntes',
  path: '/cursos/c1#recursos',
} as const;

function make(over: Partial<NewReport> = {}) {
  return Report.create({
    id: 'rep1',
    target: resource,
    reason: 'copyright',
    details: 'Son las diapositivas de mi curso, no autoricé compartirlas.',
    reporterId: null,
    now,
    ...over,
  });
}

describe('Report', () => {
  it('exige detalle suficiente para poder revisarlo', () => {
    expect(() => make({ details: 'mal' })).toThrow(/mínimo 10/);
    expect(make().status).toBe('open');
  });

  it('los motivos de archivo solo aplican a recursos', () => {
    const course = { ...resource, type: 'course' } as const;
    expect(() => make({ target: course })).toThrow(InvalidReportError);
    expect(make({ target: course, reason: 'wrong_info' }).status).toBe('open');
  });

  it('guarda el correo de contacto solo si se reporta sin cuenta', () => {
    expect(
      make({ contactEmail: ' Prof@Uni.edu ' }).snapshot().contactEmail,
    ).toBe('prof@uni.edu');
    expect(
      make({ reporterId: 'u1', contactEmail: 'a@b.co' }).snapshot()
        .contactEmail,
    ).toBeNull();
    expect(() => make({ contactEmail: 'no-es-correo' })).toThrow(/Correo/);
  });

  it('se resuelve una sola vez y solo se retiran recursos', () => {
    const report = make();
    report.resolve('mod', 'withdrawn', 'Retirado a pedido del docente', now);
    expect(report.status).toBe('resolved');
    expect(() => report.resolve('mod', 'dismissed', null, now)).toThrow(
      InvalidReportStateError,
    );

    const course = make({
      target: { ...resource, type: 'course' },
      reason: 'wrong_info',
    });
    expect(() => course.resolve('mod', 'withdrawn', null, now)).toThrow(
      /cursos y mallas se corrigen/,
    );
  });

  it('un mensaje de un debate se reporta con motivos de mensaje y se retira', () => {
    const message = (reason: NewReport['reason']) =>
      make({ target: { ...resource, type: 'reply' }, reason });
    expect(() => message('broken_file')).toThrow(/no aplica a un mensaje/);
    const report = message('inappropriate');
    report.resolve('mod', 'withdrawn', 'Insultos', now);
    expect(report.status).toBe('resolved');
  });
});
