/**
 * Módulo moderation contra una base de datos real (archivos en memoria): reportes con y
 * sin cuenta, retiro y restauración de recursos, historial e indicadores.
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
const PDF = Buffer.from('%PDF-1.7\n% material\n%%EOF\n');

function cookiesFrom(res: request.Response): string {
  const raw = res.headers['set-cookie'] as unknown as string[] | undefined;
  return (raw ?? []).map((c) => c.split(';')[0]).join('; ');
}
const pathOf = (url: string) => {
  const u = new URL(url);
  return u.pathname + u.search;
};

describe('Moderation (e2e)', () => {
  let app: NestExpressApplication;
  let mail: CapturingMailSender;
  let prisma: PrismaService;
  let courseId: string;
  let approvedId: string;
  let pendingId: string;
  const universityName = `Universidad m${unique()}`;
  const cookies = { student: '', moderator: '' };
  const http = () => request(app.getHttpServer());
  const as = (who: keyof typeof cookies) => ({
    get: (url: string) => http().get(url).set('Cookie', cookies[who]),
    post: (url: string) =>
      http().post(url).set('Origin', ORIGIN).set('Cookie', cookies[who]),
  });

  async function account(domain: string, role?: 'moderator') {
    const email = `mod-${unique()}@${domain}`;
    await http()
      .post('/api/auth/sign-up/email')
      .set('Origin', ORIGIN)
      .send({
        name: 'Luis',
        username: `luis_${unique()}`,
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
    return cookiesFrom(
      await http()
        .post('/api/auth/sign-in/email')
        .set('Origin', ORIGIN)
        .send({ email, password: PASSWORD })
        .expect(200),
    );
  }

  async function contribute(title: string) {
    const created = await as('student')
      .post('/api/resources')
      .send({
        courseId,
        kind: 'slides',
        title,
        authorship: 'instructor',
        instructorName: 'Prof. Ríos',
        permissionEvidence:
          'Lo dijo en clase el 10/04/2025, según el estudiante',
        file: { name: 'clase.pdf', size: PDF.length },
      })
      .expect(201);
    const { url, headers } = created.body.upload;
    await http().put(pathOf(url)).set(headers).send(PDF).expect(204);
    await as('student')
      .post(`/api/resources/${created.body.id}/complete`)
      .expect(200);
    return created.body.id as string;
  }

  const publicTitles = async () =>
    (
      await http().get('/api/resources').query({ courseId }).expect(200)
    ).body.map((r: { title: string }) => r.title);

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
    cookies.moderator = await account('example.com', 'moderator');

    approvedId = await contribute('Diapositivas semana 4');
    pendingId = await contribute('Diapositivas semana 5');
    await as('moderator')
      .post(`/api/moderation/resources/${approvedId}/approve`)
      .expect(204);
  });

  afterAll(async () => {
    // Historial y reportes no tienen FK a su objetivo (puede ser de varios tipos): se
    // borran aparte para no dejar entradas huérfanas en la base local.
    const resources = await prisma.resource.findMany({
      where: { course: { university: { name: universityName } } },
      select: { id: true },
    });
    const targets = [courseId, ...resources.map((r) => r.id)];
    await prisma.moderationEntry.deleteMany({
      where: { targetId: { in: targets } },
    });
    await prisma.report.deleteMany({ where: { targetId: { in: targets } } });
    await prisma.university.deleteMany({ where: { name: universityName } });
    await app.close();
  });

  it('cualquiera reporta lo público; lo no público o con motivo incoherente no', async () => {
    // Sin cuenta (p. ej. el docente): con correo de contacto.
    await http()
      .post('/api/reports')
      .set('Origin', ORIGIN)
      .send({
        targetType: 'resource',
        targetId: approvedId,
        reason: 'copyright',
        details: 'Soy el docente y no autoricé publicar estas diapositivas.',
        contactEmail: 'docente@universidad.edu',
      })
      .expect(201);

    // Un recurso en revisión no es público: no se puede reportar.
    const hidden = await http()
      .post('/api/reports')
      .set('Origin', ORIGIN)
      .send({
        targetType: 'resource',
        targetId: pendingId,
        reason: 'other',
        details: 'Algo raro con este archivo',
      });
    expect(hidden.status).toBe(404);

    // Un curso solo admite «información incorrecta» (u otro).
    const wrong = await http().post('/api/reports').set('Origin', ORIGIN).send({
      targetType: 'course',
      targetId: courseId,
      reason: 'copyright',
      details: 'No aplica a un curso',
    });
    expect(wrong.status).toBe(400);

    // Con cuenta: no se duplica el mismo reporte abierto.
    const body = {
      targetType: 'resource',
      targetId: approvedId,
      reason: 'broken_file',
      details: 'El PDF parece incompleto, faltan páginas.',
    };
    await as('student').post('/api/reports').send(body).expect(201);
    const again = await as('student').post('/api/reports').send(body);
    expect(again.status).toBe(409);
  });

  it('moderación ve los reportes agrupados; el público no', async () => {
    await as('student').get('/api/moderation/reports').expect(403);
    const res = await as('moderator')
      .get('/api/moderation/reports')
      .expect(200);
    const mine = res.body.filter(
      (r: { target: { id: string } }) => r.target.id === approvedId,
    );
    expect(mine).toHaveLength(2);
    expect(mine[0]).toMatchObject({
      target: {
        type: 'resource',
        label: 'Diapositivas semana 4',
        path: `/cursos/${courseId}#recursos`,
      },
      openOnTarget: 2,
      contactEmail: 'docente@universidad.edu',
      reporter: null,
    });
    expect(mine[1].contactEmail).toBeNull();
    expect(mine[1].reporter).toMatch(/^@luis_/);
  });

  it('retirar por un reporte resuelve los demás, oculta el recurso y queda en el historial', async () => {
    const reports = await as('moderator')
      .get('/api/moderation/reports')
      .expect(200);
    const first = reports.body.find(
      (r: { target: { id: string } }) => r.target.id === approvedId,
    );

    const resolved = await as('moderator')
      .post(`/api/moderation/reports/${first.id}/resolve`)
      .send({
        outcome: 'withdrawn',
        note: 'El docente no autorizó la publicación',
      })
      .expect(200);
    expect(resolved.body.resolved).toBe(2);

    expect(await publicTitles()).not.toContain('Diapositivas semana 4');
    await http().get(`/api/resources/${approvedId}/download`).expect(404);
    const mine = await as('student').get('/api/resources/mine').expect(200);
    expect(
      mine.body.find((r: { id: string }) => r.id === approvedId),
    ).toMatchObject({
      status: 'withdrawn',
      reviewNote: 'El docente no autorizó la publicación',
    });

    const left = await as('moderator')
      .get('/api/moderation/reports')
      .expect(200);
    expect(
      left.body.some(
        (r: { target: { id: string } }) => r.target.id === approvedId,
      ),
    ).toBe(false);

    const history = await as('moderator')
      .get('/api/moderation/history')
      .query({ targetId: approvedId })
      .expect(200);
    expect(history.body.map((h: { action: string }) => h.action)).toEqual([
      'report.resolved',
      'resource.withdrawn',
      'resource.approved',
    ]);
    expect(history.body[0].note).toMatch(/Retirado · \(2 reportes\)/);
  });

  it('un retiro se puede deshacer', async () => {
    await as('moderator')
      .post(`/api/moderation/resources/${approvedId}/restore`)
      .expect(204);
    expect(await publicTitles()).toContain('Diapositivas semana 4');
    const again = await as('moderator').post(
      `/api/moderation/resources/${approvedId}/restore`,
    );
    expect(again.status).toBe(409);

    // Retiro directo, sin reporte.
    await as('moderator')
      .post(`/api/moderation/resources/${approvedId}/withdraw`)
      .send({ note: 'Contiene notas de alumnos' })
      .expect(204);
    expect(await publicTitles()).not.toContain('Diapositivas semana 4');
  });

  it('indicadores: pendientes, reportes y tiempos', async () => {
    const res = await as('moderator')
      .get('/api/moderation/summary')
      .expect(200);
    expect(res.body.pendingResources).toBeGreaterThanOrEqual(1);
    expect(res.body.resolvedReports).toBeGreaterThanOrEqual(2);
    expect(res.body.avgResolutionHours).toBeGreaterThanOrEqual(0);
    expect(res.body.reviewed).toBeGreaterThanOrEqual(1);
  });
});
