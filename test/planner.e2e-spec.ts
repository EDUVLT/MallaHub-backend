/**
 * Planificador contra una base de datos real: activar la sincronización, guardar desde dos
 * dispositivos (conflictos), privacidad entre cuentas y dejar de sincronizar.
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

describe('Planner (e2e)', () => {
  let app: NestExpressApplication;
  let mail: CapturingMailSender;
  let prisma: PrismaService;
  let curriculumId: string;
  let draftId: string;
  let entries: { id: string; name: string }[];
  const universityName = `Universidad p${unique()}`;
  const cookies = { ana: '', beto: '' };
  const http = () => request(app.getHttpServer());
  const as = (who: keyof typeof cookies) => ({
    get: (url: string) => http().get(url).set('Cookie', cookies[who]),
    put: (url: string) =>
      http().put(url).set('Origin', ORIGIN).set('Cookie', cookies[who]),
    delete: (url: string) =>
      http().delete(url).set('Origin', ORIGIN).set('Cookie', cookies[who]),
  });

  async function account() {
    const email = `plan-${unique()}@example.com`;
    await http()
      .post('/api/auth/sign-up/email')
      .set('Origin', ORIGIN)
      .send({
        name: 'Ana',
        username: `ana_${unique()}`,
        email,
        password: PASSWORD,
      })
      .expect(200);
    return cookiesFrom(
      await http()
        .post('/api/auth/email-otp/verify-email')
        .set('Origin', ORIGIN)
        .send({ email, otp: mail.lastCodeFor(email) }),
    );
  }

  const url = (id = curriculumId) => `/api/planner/plans/${id}`;
  const entry = (i: number, status: string, period: string | null = null) => ({
    entryId: entries[i].id,
    status,
    period,
  });

  beforeAll(async () => {
    ({ app, mail } = await createTestApp());
    prisma = app.get(PrismaService);
    const importer = app.get(ImportCurriculum);
    const university = { name: universityName, countryCode: 'PE' };
    await importer.execute({
      university,
      program: { name: 'Ingeniería Industrial' },
      curriculum: { name: 'Malla 2024', publish: true },
      courses: [
        { name: 'Cálculo I', code: 'MA1', term: 1, credits: 4 },
        {
          name: 'Cálculo II',
          code: 'MA2',
          term: 2,
          credits: 4,
          requires: ['MA1'],
        },
        { name: 'Física I', code: 'FI1', term: 2, credits: 3 },
      ],
    });
    await importer.execute({
      university,
      program: { name: 'Ingeniería Industrial' },
      curriculum: { name: 'Malla 2027', publish: false },
      courses: [{ name: 'Cálculo I', code: 'MA1', term: 1 }],
    });
    const curricula = await prisma.curriculum.findMany({
      where: { program: { university: { name: universityName } } },
      include: {
        entries: { include: { course: true }, orderBy: { term: 'asc' } },
      },
    });
    const published = curricula.find((c) => c.status === 'published');
    curriculumId = published?.id ?? '';
    draftId = curricula.find((c) => c.status === 'draft')?.id ?? '';
    entries = (published?.entries ?? [])
      .map((e) => ({ id: e.id, name: e.course?.name ?? '' }))
      .sort((a, b) => a.name.localeCompare(b.name));
    // [0] Cálculo I, [1] Cálculo II, [2] Física I
    cookies.ana = await account();
    cookies.beto = await account();
  });

  afterAll(async () => {
    await prisma.university.deleteMany({ where: { name: universityName } });
    await app.close();
  });

  it('sin sesión no hay planes en la API (viven en el dispositivo)', async () => {
    await http().get('/api/planner/plans').expect(401);
    await as('ana').get(url()).expect(404);
  });

  it('activar la sincronización guarda el plan; un segundo dispositivo choca', async () => {
    const res = await as('ana')
      .put(url())
      .send({
        baseRevision: null,
        entries: [
          entry(0, 'completed', '2025-2'),
          entry(1, 'in_progress', '2026-1'),
          entry(2, 'pending'),
        ],
      })
      .expect(200);
    expect(res.body.revision).toBe(1);
    // Física I (pendiente, sin período) es el valor por defecto: no se guarda.
    expect(res.body.entries).toHaveLength(2);

    // Otro dispositivo con avance local intenta activarla también: debe preguntar.
    const second = await as('ana')
      .put(url())
      .send({ baseRevision: null, entries: [entry(2, 'completed')] });
    expect(second.status).toBe(409);
    expect(second.body.code).toBe('planner.conflict');
  });

  it('guardar desde una versión vieja es un conflicto; desde la actual, no', async () => {
    const ok = await as('ana')
      .put(url())
      .send({
        baseRevision: 1,
        entries: [entry(0, 'completed'), entry(1, 'completed')],
      })
      .expect(200);
    expect(ok.body.revision).toBe(2);

    const stale = await as('ana')
      .put(url())
      .send({ baseRevision: 1, entries: [] });
    expect(stale.status).toBe(409);

    const current = await as('ana').get(url()).expect(200);
    expect(current.body).toMatchObject({ revision: 2, curriculumId });
  });

  it('valida cursos y solo admite mallas publicadas', async () => {
    const foreign = await as('ana')
      .put(url())
      .send({
        baseRevision: 2,
        entries: [{ entryId: 'otro', status: 'completed', period: null }],
      });
    expect(foreign.status).toBe(400);
    const draft = await as('ana')
      .put(url(draftId))
      .send({ baseRevision: null, entries: [] });
    expect(draft.status).toBe(404);
  });

  it('registra bicas, desaprobados y períodos con etapa', async () => {
    const res = await as('ana')
      .put(url())
      .send({
        baseRevision: 2,
        entries: [
          entry(0, 'completed', '2025-1'),
          { ...entry(1, 'completed', '2026-0'), enrollment: 2 },
          { ...entry(2, 'failed', '2026-1'), enrollment: 1 },
        ],
      })
      .expect(200);
    expect(res.body.entries).toEqual(
      expect.arrayContaining([
        {
          entryId: entries[1].id,
          status: 'completed',
          period: '2026-0',
          enrollment: 2,
        },
        {
          entryId: entries[2].id,
          status: 'failed',
          period: '2026-1',
          enrollment: 1,
        },
      ]),
    );
    const badPeriod = await as('ana')
      .put(url())
      .send({ baseRevision: 3, entries: [entry(0, 'completed', 'Verano')] });
    expect(badPeriod.status).toBe(400);
  });

  it('cada cuenta ve solo su plan; el perfil lo resume', async () => {
    await as('beto').get(url()).expect(404);
    const list = await as('ana').get('/api/planner/plans').expect(200);
    expect(list.body).toEqual([
      expect.objectContaining({
        curriculumId,
        label: expect.stringContaining('Ingeniería Industrial · Malla 2024'),
        path: expect.stringMatching(
          /^\/universidades\/.+\/ingenieria-industrial\/malla-2024$/,
        ),
        completed: 2,
        inProgress: 0,
        failed: 1,
        total: 3,
      }),
    ]);
  });

  it('dejar de sincronizar borra el plan de la cuenta', async () => {
    await as('ana').delete(url()).expect(204);
    await as('ana').get(url()).expect(404);
    expect(await prisma.studyPlan.count({ where: { curriculumId } })).toBe(0);
    // Un dispositivo que aún creía estar sincronizado se entera.
    const late = await as('ana')
      .put(url())
      .send({ baseRevision: 3, entries: [] });
    expect(late.status).toBe(404);
  });
});
