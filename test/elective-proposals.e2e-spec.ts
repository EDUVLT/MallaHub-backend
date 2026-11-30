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
const PASSWORD = 'clave-de-prueba-123';
const suffix = randomBytes(4).toString('hex');
const universityName = `Universidad propuestas ${suffix}`;
const unique = () => randomBytes(4).toString('hex');

describe('Propuestas de electivos (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let mail: CapturingMailSender;
  const emails: string[] = [];
  const cookies: Record<'student' | 'guest' | 'editor', string> = {
    student: '',
    guest: '',
    editor: '',
  };
  let curriculumId: string;
  let groupId: string;
  let freeGroupId: string;
  const http = () => request(app.getHttpServer());

  const cookiesFrom = (res: request.Response) =>
    ((res.headers['set-cookie'] as unknown as string[]) ?? [])
      .map((c) => c.split(';')[0])
      .join('; ');

  /** Cuenta confirmada. Un correo @utec.edu.pe la deja como estudiante verificado. */
  async function account(domain: string, role?: 'editor') {
    const email = `prop-${unique()}@${domain}`;
    emails.push(email);
    await http()
      .post('/api/auth/sign-up/email')
      .set('Origin', ORIGIN)
      .send({
        name: 'Rosa',
        username: `rosa_${unique()}`,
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

  const propose = (cookie: string, body: object) =>
    http()
      .post('/api/academic/elective-proposals')
      .set('Cookie', cookie)
      .send({ curriculumId, groupId, ...body });

  beforeAll(async () => {
    ({ app, mail } = await createTestApp());
    prisma = app.get(PrismaService);
    cookies.student = await account('utec.edu.pe');
    cookies.guest = await account('example.com');
    cookies.editor = await account('example.com', 'editor');

    const imported = await app.get(ImportCurriculum).execute({
      university: { name: universityName, countryCode: 'PE' },
      program: { name: 'Computación' },
      curriculum: { name: 'Malla 2026', publish: true },
      courses: [
        { name: 'Bases de datos', code: 'BD1', term: 1, credits: 4 },
        {
          label: 'Electivo de Carrera I',
          kind: 'elective',
          term: 2,
          credits: 4,
        },
      ],
    });
    curriculumId = imported.curriculumId;
    const admin = (path: string, body: object) =>
      http()
        .post(`/api/admin/academic${path}`)
        .set('Cookie', cookies.editor)
        .send(body);
    groupId = (
      await admin(`/curricula/${curriculumId}/elective-groups`, {
        name: 'Electivo de Carrera',
        kind: 'restricted',
      }).expect(201)
    ).body.id;
    freeGroupId = (
      await admin(`/curricula/${curriculumId}/elective-groups`, {
        name: 'Electivo libre',
        kind: 'free',
      }).expect(201)
    ).body.id;
  });

  afterAll(async () => {
    if (prisma) {
      await prisma.university.deleteMany({ where: { name: universityName } });
      await prisma.user.deleteMany({ where: { email: { in: emails } } });
    }
    if (app) await app.close();
  });

  it('solo proponen estudiantes verificados, en grupos restringidos', async () => {
    expect((await propose(cookies.guest, { name: 'Robótica' })).status).toBe(
      403,
    );
    expect(
      (
        await propose(cookies.student, {
          groupId: freeGroupId,
          name: 'Robótica',
        })
      ).status,
    ).toBe(400);
    const obligatorio = await propose(cookies.student, {
      name: 'bases de datos',
    });
    expect(obligatorio.status).toBe(409);
    expect(obligatorio.body.message).toMatch(/ya está en esta malla/);
  });

  it('el editor acepta: el curso queda como opción del grupo', async () => {
    const created = await propose(cookies.student, {
      name: 'Visión Computacional',
      code: 'CS4099',
      note: 'Se dictó en 2026-1',
    });
    expect(created.status).toBe(201);
    expect(
      (await propose(cookies.student, { name: 'visión computacional' })).status,
    ).toBe(409);

    const pending = await http()
      .get('/api/admin/academic/elective-proposals')
      .set('Cookie', cookies.editor)
      .expect(200);
    const mineInQueue = pending.body.find(
      (p: { id: string }) => p.id === created.body.id,
    );
    expect(mineInQueue).toMatchObject({
      status: 'pending',
      course: { id: null, code: 'CS4099', name: 'Visión Computacional' },
      group: { name: 'Electivo de Carrera' },
      proposer: { name: 'Rosa' },
    });
    expect(
      (
        await http()
          .get('/api/admin/academic/elective-proposals')
          .set('Cookie', cookies.student)
      ).status,
    ).toBe(403);

    await http()
      .post(`/api/admin/academic/elective-proposals/${created.body.id}/accept`)
      .set('Cookie', cookies.editor)
      .expect(204);
    expect(
      (
        await http()
          .post(
            `/api/admin/academic/elective-proposals/${created.body.id}/accept`,
          )
          .set('Cookie', cookies.editor)
      ).status,
    ).toBe(409);

    const view = await http()
      .get(`/api/admin/academic/curricula/${curriculumId}`)
      .set('Cookie', cookies.editor)
      .expect(200);
    const group = view.body.electiveGroups.find(
      (g: { id: string }) => g.id === groupId,
    );
    expect(group.options).toHaveLength(1);
    expect(group.options[0]).toMatchObject({ code: 'CS4099' });

    const mine = await http()
      .get('/api/academic/elective-proposals/mine')
      .set('Cookie', cookies.student)
      .expect(200);
    expect(mine.body[0]).toMatchObject({
      status: 'accepted',
      course: { id: group.options[0].courseId },
      proposer: null,
    });
    expect(
      (await propose(cookies.student, { name: 'Visión Computacional' })).status,
    ).toBe(409);
  });

  it('rechazar exige motivo y lo ve quien propuso', async () => {
    const created = await propose(cookies.student, { name: 'Bioinformática' });
    expect(created.status).toBe(201);
    const reject = (reason: string) =>
      http()
        .post(
          `/api/admin/academic/elective-proposals/${created.body.id}/reject`,
        )
        .set('Cookie', cookies.editor)
        .send({ reason });
    expect((await reject('no')).status).toBe(400);
    expect((await reject('No se dicta en esta carrera')).status).toBe(204);

    const mine = await http()
      .get('/api/academic/elective-proposals/mine')
      .set('Cookie', cookies.student)
      .expect(200);
    expect(
      mine.body.find((p: { id: string }) => p.id === created.body.id),
    ).toMatchObject({
      status: 'rejected',
      reviewNote: 'No se dicta en esta carrera',
    });
    const rejected = await http()
      .get('/api/admin/academic/elective-proposals?status=rejected')
      .set('Cookie', cookies.editor)
      .expect(200);
    expect(
      rejected.body.some((p: { id: string }) => p.id === created.body.id),
    ).toBe(true);
  });
});
