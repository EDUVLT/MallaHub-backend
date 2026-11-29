/**
 * Módulo academic contra una base de datos real: importación, explorador público
 * (solo publicadas) y gestión por admins.
 */
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import {
  type CurriculumImport,
  ImportCurriculum,
} from '../src/modules/academic/application/use-cases/import-curriculum.js';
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

describe('Academic (e2e)', () => {
  let app: NestExpressApplication;
  let mail: CapturingMailSender;
  let prisma: PrismaService;
  let adminCookie: string;
  let userCookie: string;
  const http = () => request(app.getHttpServer());

  /** Cuenta confirmada; con `role`, se le asigna en la base y vuelve a iniciar sesión. */
  async function account(role?: 'admin') {
    const email = `acad-${unique()}@example.com`;
    const signUp = await http()
      .post('/api/auth/sign-up/email')
      .set('Origin', ORIGIN)
      .send({
        name: 'Ana',
        username: `ana_${unique()}`,
        email,
        password: PASSWORD,
      });
    expect(signUp.status).toBe(200);
    const verified = await http()
      .post('/api/auth/email-otp/verify-email')
      .set('Origin', ORIGIN)
      .send({ email, otp: mail.lastCodeFor(email) });
    if (!role) return cookiesFrom(verified);

    await prisma.user.update({ where: { email }, data: { role } });
    const signIn = await http()
      .post('/api/auth/sign-in/email')
      .set('Origin', ORIGIN)
      .send({ email, password: PASSWORD });
    expect(signIn.status).toBe(200);
    return cookiesFrom(signIn);
  }

  /** Universidad propia de cada ejecución, para no chocar con datos previos. */
  function sample(slug: string): CurriculumImport {
    return {
      university: {
        name: `Universidad ${slug}`,
        shortName: slug,
        countryCode: 'PE',
      },
      program: { name: 'Ciencia de la Computación' },
      curriculum: { name: 'Malla 2021', validFrom: 2021 },
      courses: [
        { name: 'Programación I', code: 'CS1111', term: 1, credits: 4 },
        { name: 'Programación II', term: 2, credits: 4, requires: ['cs1111'] },
        { label: 'Electivo 1', kind: 'elective', term: 3 },
      ],
    };
  }

  beforeAll(async () => {
    ({ app, mail } = await createTestApp());
    prisma = app.get(PrismaService);
    adminCookie = await account('admin');
    userCookie = await account();
  });

  afterAll(async () => {
    // Las universidades de prueba se llevan en cascada carreras, mallas y cursos.
    await prisma.university.deleteMany({
      where: {
        OR: [
          { name: { startsWith: 'Universidad u' } },
          { name: { startsWith: 'Universidad Admin ' } },
        ],
      },
    });
    await app.close();
  });

  it('el seed de UTEC CS 2021 es un archivo de importación válido', () => {
    const seed = JSON.parse(
      readFileSync(
        'data/curricula/utec-ciencia-de-la-computacion-2021.json',
        'utf8',
      ),
    ) as CurriculumImport;
    expect(seed.courses).toHaveLength(55);
    expect(seed.courses.some((c) => 'nota' in c || 'grade' in c)).toBe(false);
  });

  it('importa; el borrador no es público hasta publicarlo', async () => {
    const slug = `u${unique()}`;
    const result = await app.get(ImportCurriculum).execute(sample(slug));
    expect(result).toMatchObject({
      universityCreated: true,
      programCreated: true,
      courses: 3,
      prerequisites: 1,
      url: `/universidades/${slug}/ciencia-de-la-computacion/2021`,
    });

    const path = `/api/academic/universities/${slug}/programs/ciencia-de-la-computacion/curricula/2021`;
    expect((await http().get(path)).status).toBe(404);
    const listed = await http().get('/api/academic/universities');
    expect(listed.body.some((u: { slug: string }) => u.slug === slug)).toBe(
      false,
    );

    const publish = await http()
      .patch(`/api/admin/academic/curricula/${result.curriculumId}`)
      .set('Cookie', adminCookie)
      .send({ status: 'published' });
    expect(publish.status).toBe(204);

    const view = await http().get(path);
    expect(view.status).toBe(200);
    expect(view.body).toMatchObject({
      status: 'published',
      terms: 3,
      totalCredits: 8,
    });
    const [p1, p2, slot] = view.body.entries;
    expect(p1).toMatchObject({ code: 'CS1111', term: 1 });
    expect(p2.prerequisites).toEqual([p1.id]);
    expect(slot).toMatchObject({
      isSlot: true,
      name: 'Electivo 1',
      kind: 'elective',
    });

    const course = await http().get(`/api/academic/courses/${p1.courseId}`);
    expect(course.body.appearances[0].unlocks).toEqual([
      { courseId: p2.courseId, name: 'Programación II' },
    ]);

    // Importar la misma malla otra vez falla; la universidad se reutiliza.
    await expect(
      app.get(ImportCurriculum).execute(sample(slug)),
    ).rejects.toThrow();
  });

  it('solo admins gestionan el catálogo', async () => {
    const anon = await http().get('/api/admin/academic/universities');
    expect([401, 403]).toContain(anon.status);
    const user = await http()
      .get('/api/admin/academic/universities')
      .set('Cookie', userCookie);
    expect(user.status).toBe(403);
  });

  it('un admin crea universidad, carrera, malla y cursos con reglas de prerrequisitos', async () => {
    const admin = (method: 'post' | 'patch' | 'put' | 'delete', url: string) =>
      http()[method](`/api/admin/academic${url}`).set('Cookie', adminCookie);

    const uni = await admin('post', '/universities').send({
      name: `Universidad Admin ${unique()}`,
      countryCode: 'PE',
    });
    expect(uni.status).toBe(201);
    const prog = await admin(
      'post',
      `/universities/${uni.body.id}/programs`,
    ).send({
      name: 'Ingeniería de Software',
    });
    expect(prog.body.slug).toBe('ingenieria-de-software');
    const cur = await admin('post', `/programs/${prog.body.id}/curricula`).send(
      {
        name: 'Malla 2025',
        validFrom: 2025,
      },
    );
    expect(cur.status).toBe(201);
    const id = cur.body.id as string;

    // Publicar vacía no se puede; oficial sin fuente tampoco.
    expect(
      (await admin('patch', `/curricula/${id}`).send({ status: 'published' }))
        .status,
    ).toBe(400);
    expect(
      (await admin('patch', `/curricula/${id}`).send({ origin: 'official' }))
        .status,
    ).toBe(400);

    const a = await admin('post', `/curricula/${id}/entries`).send({
      courseName: 'Cálculo I',
      kind: 'required',
      term: 1,
    });
    const b = await admin('post', `/curricula/${id}/entries`).send({
      courseName: 'Cálculo II',
      kind: 'required',
      term: 2,
    });
    expect(a.status).toBe(201);
    const dup = await admin('post', `/curricula/${id}/entries`).send({
      courseName: 'cálculo i',
      kind: 'required',
      term: 3,
    });
    expect(dup.status).toBe(409);

    // Prerrequisito hacia un ciclo posterior: inválido.
    const backwards = await admin(
      'put',
      `/curricula/${id}/entries/${a.body.entryId}/prerequisites`,
    ).send({ requires: [b.body.entryId] });
    expect(backwards.status).toBe(400);
    const ok = await admin(
      'put',
      `/curricula/${id}/entries/${b.body.entryId}/prerequisites`,
    ).send({ requires: [a.body.entryId] });
    expect(ok.status).toBe(204);

    // Mover Cálculo II al ciclo 1 rompería su prerrequisito.
    const move = await admin(
      'patch',
      `/curricula/${id}/entries/${b.body.entryId}`,
    ).send({
      term: 1,
    });
    expect(move.status).toBe(400);

    expect(
      (await admin('delete', `/curricula/${id}/entries/${a.body.entryId}`))
        .status,
    ).toBe(204);
    const view = await http()
      .get(`/api/admin/academic/curricula/${id}`)
      .set('Cookie', adminCookie);
    expect(view.body.entries).toHaveLength(1);
    expect(view.body.entries[0].prerequisites).toEqual([]);
  });

  it('busca universidades, carreras y cursos publicados sin distinguir tildes', async () => {
    const slug = `u${unique()}`;
    const data = sample(slug);
    data.curriculum.publish = true;
    data.courses.push({ name: 'Teoría de Grafos', code: 'MA2001', term: 3 });
    await app.get(ImportCurriculum).execute(data);
    // Una malla en borrador de otra universidad no debe aparecer.
    const draft = sample(`u${unique()}`);
    draft.courses.push({ name: 'Teoría Oculta', term: 3 });
    await app.get(ImportCurriculum).execute(draft);

    const search = (query: Record<string, string>) =>
      http().get('/api/academic/search').query(query);

    const byName = await search({ q: 'teoria', university: slug });
    expect(byName.status).toBe(200);
    expect(byName.body.courses.map((c: { name: string }) => c.name)).toEqual([
      'Teoría de Grafos',
    ]);
    expect(byName.body.courses[0].university.slug).toBe(slug);

    const byCode = await search({ q: 'ma2001', university: slug });
    expect(byCode.body.courses).toHaveLength(1);

    const program = await search({ q: 'COMPUTACION', university: slug });
    expect(program.body.programs).toEqual([
      expect.objectContaining({
        name: 'Ciencia de la Computación',
        curriculum: expect.objectContaining({ slug: '2021' }),
      }),
    ]);

    const uni = await search({ q: slug, country: 'pe' });
    expect(uni.body.universities.map((u: { slug: string }) => u.slug)).toEqual([
      slug,
    ]);

    const hidden = await search({ q: 'teoria oculta' });
    expect(hidden.body.courses).toEqual([]);

    // Los comodines de LIKE se tratan como texto.
    const wildcard = await search({ q: '%%', university: slug });
    expect(wildcard.body.courses).toEqual([]);

    expect((await search({ q: 'a' })).status).toBe(400);
  });
});
