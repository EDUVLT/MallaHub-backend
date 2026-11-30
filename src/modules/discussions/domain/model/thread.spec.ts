import {
  InvalidPostError,
  InvalidPostStateError,
} from '../errors/discussion.errors.js';
import { canPost } from './participant.js';
import { Reply } from './reply.js';
import { Thread } from './thread.js';

const now = new Date('2026-12-01T12:00:00Z');
const later = new Date('2026-12-01T13:00:00Z');

const thread = (over: Partial<Parameters<typeof Thread.create>[0]> = {}) =>
  Thread.create({
    id: 't1',
    courseId: 'c1',
    authorId: 'u1',
    title: '¿Con qué docente conviene llevarlo?',
    body: 'Hola, ¿alguien lo llevó el ciclo pasado?',
    now,
    ...over,
  });

describe('Debates', () => {
  it('publican estudiantes verificados y moderación; nadie más', () => {
    expect(canPost({ id: 'a', role: 'user', isVerifiedStudent: true })).toBe(
      true,
    );
    expect(
      canPost({ id: 'b', role: 'moderator', isVerifiedStudent: false }),
    ).toBe(true);
    expect(canPost({ id: 'c', role: 'user', isVerifiedStudent: false })).toBe(
      false,
    );
  });

  it('un tema se publica al instante, con título y mensaje limpios', () => {
    const t = thread({
      title: '  Dudas   del parcial ',
      body: 'Línea 1   \r\n\r\n\r\n\r\nLínea 2\n',
    });
    expect(t.status).toBe('visible');
    expect(t.snapshot()).toMatchObject({
      title: 'Dudas del parcial',
      body: 'Línea 1\n\nLínea 2',
      lastActivityAt: now,
    });
  });

  it('valida título y mensaje', () => {
    expect(() => thread({ title: 'Hey' })).toThrow(/mínimo 5/);
    expect(() => thread({ title: 'x'.repeat(141) })).toThrow(/máximo 140/);
    expect(() => thread({ body: '   \n ' })).toThrow(InvalidPostError);
    expect(() => thread({ body: 'x'.repeat(5001) })).toThrow(/máximo 5000/);
  });

  it('una respuesta sube el tema; un tema retirado no admite respuestas', () => {
    const t = thread();
    t.recordReply(later);
    expect(t.snapshot().lastActivityAt).toBe(later);
    expect(t.remove('mod', 'Spam', later)).toBe(true);
    expect(() => t.recordReply(later)).toThrow(InvalidPostStateError);
  });

  it('solo su autor borra un mensaje, una sola vez', () => {
    const r = Reply.create({
      id: 'r1',
      threadId: 't1',
      authorId: 'u2',
      body: 'Yo lo llevé',
      now,
    });
    expect(() => r.deleteBy('u1', later)).toThrow(/Solo su autor/);
    r.deleteBy('u2', later);
    expect(r.snapshot()).toMatchObject({
      status: 'deleted',
      removal: { moderatorId: null, at: later },
    });
    expect(() => r.deleteBy('u2', later)).toThrow(/Ya no está publicado/);
    // Moderación no retira lo que ya no está a la vista.
    expect(r.remove('mod', null, later)).toBe(false);
  });
});
