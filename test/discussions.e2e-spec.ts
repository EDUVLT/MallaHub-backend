/**
 * Debates contra una base de datos real: quién escribe, temas y respuestas, borrado por el
 * autor y retiro por moderación tras un reporte.
 */
import { randomBytes } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { ImportCurriculum } from '../src/modules/academic/application/use-cases/import-curriculum.js';
import { PrismaService } from '../src/shared/infrastructure/prisma/prisma.service.js';
import {
  type CapturingMailSender,
  createTestApp,
} from './helpers/create-test-app.js';

const ORIGIN = 'http://localhost:3000';
const PASSWORD = 'una-clave-segura-123';
const unique = () => randomBytes(4).toString('hex');

function cookiesFrom(res: request.Response): string {
  const raw = res.headers['set-cookie'] as unknown as string[] | undefined;
  return (raw ?? []).map((c) => c.split(';')[0]).join('; ');
}

describe('Discussions (e2e)', () => {
  let app: NestExpressApplication;
  let mail: CapturingMailSender;
  let prisma: PrismaService;
  let courseId: string;
  const universityName = `Universidad d${unique()}`;
  const cookies: Record<'student' | 'other' | 'user' | 'moderator', string> = {
    student: '',
    other: '',
    user: '',
    moderator: '',
  };
  const http = () => request(app.getHttpServer());

  /** Cuenta confirmada. Un correo @utec.edu.pe la deja como estudiante verificado. */
  async function account(domain: string, role?: 'moderator') {
    const email = `deb-${unique()}@${domain}`;
    await http()
      .post('/api/auth/sign-up/email')
      .set('Origin', ORIGIN)
      .send({
        name: 'Luz',
        username: `luz_${unique()}`,
        email,
        password: PASSWORD,
      })
      .expect(200);
    const verified = await http()
      .post('/api/auth/email-otp/verify-email')
      .set('Origin', ORIGIN)
      .send({ email, otp: mail.lastCodeFor(email) });
    if (!role) return cookiesFrom(verified);
    await prisma.user.update({ where: { email }, data: { role } });
    const signIn = await http()
      .post('/api/auth/sign-in/email')
      .set('Origin', ORIGIN)
      .send({ email, password: PASSWORD })
      .expect(200);
    return cookiesFrom(signIn);
  }

  const as = (who: keyof typeof cookies) => ({
    get: (url: string) => http().get(url).set('Cookie', cookies[who]),
    post: (url: string) =>
      http().post(url).set('Origin', ORIGIN).set('Cookie', cookies[who]),
    delete: (url: string) =>
      http().delete(url).set('Origin', ORIGIN).set('Cookie', cookies[who]),
  });

  const list = async () =>
    (await http().get('/api/discussions').query({ courseId }).expect(200))
      .body as { id: string; title: string; replyCount: number }[];

  beforeAll(async () => {
    ({ app, mail } = await createTestApp());
    prisma = app.get(PrismaService);
    await app.get(ImportCurriculum).execute({
      university: { name: universityName, countryCode: 'PE' },
      program: { name: 'Ingeniería Civil' },
      curriculum: { name: 'Malla 2024', publish: true },
      courses: [{ name: 'Estática', code: 'CI2001', term: 1 }],
    });
    courseId = (
      await prisma.course.findFirstOrThrow({
        where: { university: { name: universityName } },
      })
    ).id;
    cookies.student = await account('utec.edu.pe');
    cookies.other = await account('utec.edu.pe');
    cookies.user = await account('example.com');
    cookies.moderator = await account('example.com', 'moderator');
  });

  afterAll(async () => {
    const threads = await prisma.discussionThread.findMany({
      where: { courseId },
      select: { id: true, replies: { select: { id: true } } },
    });
    const targets = threads.flatMap((t) => [
      t.id,
      ...t.replies.map((r) => r.id),
    ]);
    await prisma.moderationEntry.deleteMany({
      where: { targetId: { in: targets } },
    });
    await prisma.report.deleteMany({ where: { targetId: { in: targets } } });
    await prisma.university.deleteMany({ where: { name: universityName } });
    await app.close();
  });

  it('leer es público; escriben solo estudiantes verificados', async () => {
    expect(await list()).toEqual([]);
    const thread = {
      courseId,
      title: '¿Qué entra en el primer parcial?',
      body: 'Hola, ¿alguien sabe qué temas entran?',
    };
    await http()
      .post('/api/discussions')
      .set('Origin', ORIGIN)
      .send(thread)
      .expect(401);
    await as('user').post('/api/discussions').send(thread).expect(403);
    await as('student')
      .post('/api/discussions')
      .send({ ...thread, courseId: 'no-existe' })
      .expect(404);
    await as('student')
      .post('/api/discussions')
      .send({ ...thread, title: 'Ey' })
      .expect(400);

    const created = await as('student')
      .post('/api/discussions')
      .send(thread)
      .expect(201);
    expect(await list()).toMatchObject([
      { id: created.body.id, title: thread.title, replyCount: 0 },
    ]);
  });

  it('las respuestas suben el tema; el autor borra lo suyo y deja su lugar', async () => {
    const older = await as('student')
      .post('/api/discussions')
      .send({ courseId, title: 'Libros recomendados', body: 'Busco libros.' })
      .expect(201);
    expect((await list())[0].id).toBe(older.body.id);

    const target = (await list()).find((t) => t.title.startsWith('¿Qué'))!;
    const reply = await as('other')
      .post(`/api/discussions/${target.id}/replies`)
      .send({ body: 'Hasta equilibrio de cuerpos rígidos.' })
      .expect(201);
    await as('user')
      .post(`/api/discussions/${target.id}/replies`)
      .send({ body: 'Yo también quiero saber' })
      .expect(403);
    // Responder sube el tema al primer lugar.
    expect((await list())[0]).toMatchObject({ id: target.id, replyCount: 1 });

    const asOther = await as('other')
      .get(`/api/discussions/${target.id}`)
      .expect(200);
    expect(asOther.body).toMatchObject({
      isMine: false,
      replies: [{ id: reply.body.id, isMine: true, status: 'visible' }],
    });

    await as('student')
      .delete(`/api/discussions/replies/${reply.body.id}`)
      .expect(403);
    await as('other')
      .delete(`/api/discussions/replies/${reply.body.id}`)
      .expect(204);
    const after = await http().get(`/api/discussions/${target.id}`).expect(200);
    expect(after.body.replies).toEqual([
      expect.objectContaining({ status: 'deleted', body: null, author: null }),
    ]);
    expect((await list()).find((t) => t.id === target.id)?.replyCount).toBe(0);

    await as('student').delete(`/api/discussions/${older.body.id}`).expect(204);
    await http().get(`/api/discussions/${older.body.id}`).expect(404);
    expect((await list()).map((t) => t.id)).not.toContain(older.body.id);
  });

  it('se reporta un mensaje y moderación lo retira, con historial', async () => {
    const thread = await as('student')
      .post('/api/discussions')
      .send({
        courseId,
        title: 'Vendo resolución del examen',
        body: 'Escríbeme',
      })
      .expect(201);
    const id = thread.body.id as string;

    await http()
      .post('/api/reports')
      .set('Origin', ORIGIN)
      .send({
        targetType: 'thread',
        targetId: id,
        reason: 'broken_file',
        details: 'No tiene sentido este motivo',
      })
      .expect(400);
    await as('other')
      .post('/api/reports')
      .send({
        targetType: 'thread',
        targetId: id,
        reason: 'inappropriate',
        details: 'Ofrece vender exámenes resueltos',
      })
      .expect(201);

    const reports = await as('moderator')
      .get('/api/moderation/reports')
      .expect(200);
    const report = (
      reports.body as { id: string; target: { id: string; path: string } }[]
    ).find((r) => r.target.id === id)!;
    expect(report.target.path).toBe(`/cursos/${courseId}/debates/${id}`);

    await as('moderator')
      .post(`/api/moderation/reports/${report.id}/resolve`)
      .send({ outcome: 'withdrawn', note: 'Venta de exámenes' })
      .expect(200);
    await http().get(`/api/discussions/${id}`).expect(404);
    expect((await list()).map((t) => t.id)).not.toContain(id);
    // Ya no es público: no se puede volver a reportar ni responder.
    await as('other')
      .post(`/api/discussions/${id}/replies`)
      .send({ body: 'Hola' })
      .expect(404);

    const history = await prisma.moderationEntry.findMany({
      where: { targetId: id },
      orderBy: { seq: 'asc' },
    });
    expect(history.map((h) => h.action)).toEqual([
      'thread.removed',
      'report.resolved',
    ]);
  });
});
