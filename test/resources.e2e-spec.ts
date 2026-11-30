/**
 * Módulo resources contra una base de datos real (archivos en memoria): quién aporta,
 * subida con enlace firmado, comprobación del contenido, revisión y descarga.
 */
import { randomBytes } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { PurgeAbandonedUploads } from '../src/modules/resources/application/use-cases/purge-abandoned-uploads.js';
import { ImportCurriculum } from '../src/modules/academic/application/use-cases/import-curriculum.js';
import { PrismaService } from '../src/shared/infrastructure/prisma/prisma.service.js';
import {
  type CapturingMailSender,
  createTestApp,
} from './helpers/create-test-app.js';

const ORIGIN = 'http://localhost:3000';
const PASSWORD = 'una-clave-segura-123';
const unique = () => randomBytes(4).toString('hex');
const PDF = Buffer.from('%PDF-1.7\n% apuntes de prueba\n%%EOF\n');

function cookiesFrom(res: request.Response): string {
  const raw = res.headers['set-cookie'] as unknown as string[] | undefined;
  return (raw ?? []).map((c) => c.split(';')[0]).join('; ');
}

/** Ruta y query de una URL absoluta (supertest habla con la app, no con el host). */
const pathOf = (url: string) => {
  const u = new URL(url);
  return u.pathname + u.search;
};

describe('Resources (e2e)', () => {
  let app: NestExpressApplication;
  let mail: CapturingMailSender;
  let prisma: PrismaService;
  let courseId: string;
  const universityName = `Universidad u${unique()}`;
  const cookies: Record<
    'student' | 'user' | 'moderator' | 'studentAdmin',
    string
  > = { student: '', user: '', moderator: '', studentAdmin: '' };
  const http = () => request(app.getHttpServer());

  /** Cuenta confirmada. Un correo @utec.edu.pe la deja como estudiante verificado. */
  async function account(domain: string, role?: 'admin' | 'moderator') {
    const email = `res-${unique()}@${domain}`;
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
    put: (url: string) =>
      http().put(url).set('Origin', ORIGIN).set('Cookie', cookies[who]),
  });

  const notes = (over: Record<string, unknown> = {}) => ({
    courseId,
    kind: 'notes',
    title: 'Apuntes de recursión',
    authorship: 'own',
    license: 'cc-by-4.0',
    period: '2025-1',
    file: { name: 'apuntes.pdf', size: PDF.length },
    ...over,
  });

  /** Aporta, sube los bytes con el enlace firmado y confirma la subida. */
  async function contribute(
    who: keyof typeof cookies,
    body: Buffer = PDF,
    over: Record<string, unknown> = {},
  ) {
    const created = await as(who)
      .post('/api/resources')
      .send(
        notes({ file: { name: 'apuntes.pdf', size: body.length }, ...over }),
      )
      .expect(201);
    expect(created.body.status).toBe('uploading');
    const { url, headers } = created.body.upload;
    await http().put(pathOf(url)).set(headers).send(body).expect(204);
    const done = await as(who).post(
      `/api/resources/${created.body.id}/complete`,
    );
    return { id: created.body.id as string, done };
  }

  beforeAll(async () => {
    ({ app, mail } = await createTestApp());
    prisma = app.get(PrismaService);
    await app.get(ImportCurriculum).execute({
      university: { name: universityName, countryCode: 'PE' },
      program: { name: 'Ciencia de la Computación' },
      curriculum: { name: 'Malla 2021', publish: true },
      courses: [{ name: 'Programación II', code: 'CS1112', term: 1 }],
    });
    courseId = (
      await prisma.course.findFirstOrThrow({
        where: { university: { name: universityName } },
      })
    ).id;
    cookies.student = await account('utec.edu.pe');
    cookies.user = await account('example.com');
    cookies.moderator = await account('example.com', 'moderator');
    cookies.studentAdmin = await account('utec.edu.pe', 'admin');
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

  it('solo estudiantes verificados y moderación aportan', async () => {
    const res = await as('user').post('/api/resources').send(notes());
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('resources.not_allowed');
    await http()
      .post('/api/resources')
      .set('Origin', ORIGIN)
      .send(notes())
      .expect(401);
  });

  it('vota, retira, cambia y muestra los conteos públicos', async () => {
    const { id, done } = await contribute('studentAdmin');
    expect(done.body.status).toBe('approved');
    const url = `/api/resources/${id}/vote`;
    await http().put(url).send({ value: 'up' }).expect(401);
    const up = await as('user').put(url).send({ value: 'up' }).expect(200);
    expect(up.body).toEqual({ likes: 1, dislikes: 0, myVote: 'up' });
    const mine = await as('user')
      .get('/api/resources/my-votes')
      .query({ courseId })
      .expect(200);
    expect(mine.body.votes[id]).toBe('up');
    const off = await as('user').put(url).send({ value: 'up' }).expect(200);
    expect(off.body).toEqual({ likes: 0, dislikes: 0, myVote: null });
    await as('user').put(url).send({ value: 'up' }).expect(200);
    const down = await as('user').put(url).send({ value: 'down' }).expect(200);
    expect(down.body).toEqual({ likes: 0, dislikes: 1, myVote: 'down' });
    const own = await as('studentAdmin')
      .put(url)
      .send({ value: 'up' })
      .expect(403);
    expect(own.body.message).toBe('No puedes votar tu propio recurso');
    const listed = await http()
      .get('/api/resources')
      .query({ courseId })
      .expect(200);
    expect(listed.body.find((r: { id: string }) => r.id === id)).toMatchObject({
      likes: 0,
      dislikes: 1,
    });
  });

  it('un estudiante sube apuntes: quedan en revisión hasta que se aprueban', async () => {
    const { id, done } = await contribute('student');
    expect(done.status).toBe(200);
    expect(done.body.status).toBe('pending');

    const publicList = () =>
      http().get('/api/resources').query({ courseId }).expect(200);
    expect(
      (await publicList()).body.filter((r: { id: string }) => r.id === id),
    ).toEqual([]);

    const mine = await as('student').get('/api/resources/mine').expect(200);
    expect(mine.body[0]).toMatchObject({
      id,
      status: 'pending',
      course: { id: courseId },
    });

    // Antes de aprobarse, nadie más puede descargarlo ni verlo.
    await http().get(`/api/resources/${id}/preview`).expect(404);
    await http().get(`/api/resources/${id}/download`).expect(404);
    await as('student').get(`/api/resources/${id}/download`).expect(302);

    await as('student').get('/api/moderation/resources').expect(403);
    const queue = await as('moderator')
      .get('/api/moderation/resources')
      .expect(200);
    const item = queue.body.find((r: { id: string }) => r.id === id);
    expect(item.uploader.isVerifiedStudent).toBe(true);
    expect(JSON.stringify(item)).not.toContain('@utec.edu.pe');

    await as('moderator')
      .post(`/api/moderation/resources/${id}/approve`)
      .expect(204);
    const listed = (await publicList()).body.filter(
      (r: { id: string }) => r.id === id,
    );
    expect(listed).toHaveLength(1);
    expect(listed[0]).toMatchObject({
      id,
      license: 'cc-by-4.0',
      file: {
        name: 'apuntes.pdf',
        contentType: 'application/pdf',
        size: PDF.length,
      },
    });
    expect(JSON.stringify(listed[0])).not.toContain('fileKey');

    // Descarga: redirección a un enlace firmado que sirve el archivo.
    const redirect = await http()
      .get(`/api/resources/${id}/download`)
      .expect(302);
    expect(redirect.headers['cache-control']).toContain('no-store');
    const file = await http()
      .get(pathOf(redirect.headers.location as string))
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect(Buffer.compare(file.body as Buffer, PDF)).toBe(0);

    // Vista previa: enlace firmado en JSON, legible desde el dominio del frontend.
    const preview = await http()
      .get(`/api/resources/${id}/preview`)
      .expect(200);
    expect(preview.body.contentType).toBe('application/pdf');
    const shown = await http()
      .get(pathOf(preview.body.url))
      .set('Origin', ORIGIN)
      .expect(200);
    expect(shown.headers['cross-origin-resource-policy']).toBe('cross-origin');
    expect(shown.headers['access-control-allow-origin']).toBe(ORIGIN);
    expect(shown.headers['content-disposition']).toMatch(/^inline/);

    // Un enlace alterado no sirve (el último carácter siempre cambia).
    const signed = pathOf(redirect.headers.location as string);
    const tampered = signed.slice(0, -1) + (signed.endsWith('x') ? 'y' : 'x');
    await http().get(tampered).expect(403);
  });

  it('descarta el archivo si su contenido no es del formato declarado', async () => {
    const fake = Buffer.from(
      'MZ\x90\x00 esto es un ejecutable renombrado',
      'latin1',
    );
    const { id, done } = await contribute('student', fake);
    expect(done.status).toBe(400);
    expect(done.body.code).toBe('resources.file_not_allowed');
    expect(await prisma.resource.findUnique({ where: { id } })).toBeNull();
  });

  it('rechaza formatos no permitidos y archivos demasiado grandes', async () => {
    const exe = await as('student')
      .post('/api/resources')
      .send(notes({ file: { name: 'programa.exe', size: 10 } }));
    expect(exe.status).toBe(400);
    const big = await as('student')
      .post('/api/resources')
      .send(notes({ file: { name: 'a.pdf', size: 21 * 1024 * 1024 } }));
    expect(big.status).toBe(400);
    expect(big.body.message).toMatch(/20 MB/);
  });

  it('el material del docente solo se acepta con su permiso', async () => {
    const slides = {
      kind: 'slides',
      authorship: 'instructor',
      title: 'Diapositivas semana 3',
      license: null,
    };
    const without = await as('student')
      .post('/api/resources')
      .send(notes(slides));
    expect(without.status).toBe(400);
    expect(without.body.code).toBe('resources.license_not_allowed');

    const { id, done } = await contribute('student', PDF, {
      ...slides,
      instructorName: 'Prof. Ruiz',
      permissionEvidence:
        'Correo del 12/03/2025 autorizando compartir las diapositivas',
    });
    expect(done.body.status).toBe('pending');
    const queue = await as('moderator')
      .get('/api/moderation/resources')
      .expect(200);
    expect(queue.body.find((r: { id: string }) => r.id === id)).toMatchObject({
      license: 'instructor-permission',
      permissionEvidence: expect.stringContaining('Correo del 12/03/2025'),
    });

    await as('moderator')
      .post(`/api/moderation/resources/${id}/reject`)
      .send({ note: 'Adjunta el correo del docente' })
      .expect(204);
    const mine = await as('student').get('/api/resources/mine').expect(200);
    expect(mine.body.find((r: { id: string }) => r.id === id)).toMatchObject({
      status: 'rejected',
      reviewNote: 'Adjunta el correo del docente',
    });
  });

  it('quien es estudiante verificado y admin publica sin revisión', async () => {
    const link = await as('studentAdmin')
      .post('/api/resources')
      .send({
        courseId,
        kind: 'tool',
        title: 'Visualizador de algoritmos',
        authorship: 'external',
        url: 'https://visualgo.net',
      })
      .expect(201);
    expect(link.body).toMatchObject({ status: 'approved', upload: null });

    const { done } = await contribute('studentAdmin');
    expect(done.body.status).toBe('approved');

    const listed = await http()
      .get('/api/resources')
      .query({ courseId, kind: 'tool' })
      .expect(200);
    expect(listed.body.map((r: { title: string }) => r.title)).toEqual([
      'Visualizador de algoritmos',
    ]);
  });

  it('la limpieza borra las subidas que nunca se confirmaron', async () => {
    const created = await as('student')
      .post('/api/resources')
      .send(notes())
      .expect(201);
    const id = created.body.id as string;
    const old = new Date(Date.now() - 3 * 60 * 60 * 1000);
    await prisma.resource.update({ where: { id }, data: { createdAt: old } });

    const report = await app.get(PurgeAbandonedUploads).execute();
    expect(report.abandoned).toBeGreaterThanOrEqual(1);
    expect(await prisma.resource.findUnique({ where: { id } })).toBeNull();
  });
});
