import { randomBytes } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AssignRole } from '../src/modules/identity/application/use-cases/assign-role.js';
import { PrismaService } from '../src/shared/infrastructure/prisma/prisma.service.js';
import {
  type CapturingMailSender,
  createTestApp,
} from './helpers/create-test-app.js';

const ORIGIN = 'http://localhost:3000';
const PASSWORD = 'una-clave-segura-123';
const unique = () => randomBytes(5).toString('hex');
function cookiesFrom(res: request.Response) {
  const raw = res.headers['set-cookie'] as unknown as string[] | undefined;
  return (raw ?? []).map((c) => c.split(';')[0]).join('; ');
}

describe('Equipo (e2e)', () => {
  let app: NestExpressApplication;
  let mail: CapturingMailSender;
  let prisma: PrismaService;
  const ids: string[] = [];
  const cookies: Record<string, string> = {};
  const emails: Record<string, string> = {};
  const http = () => request(app.getHttpServer());

  async function account(key: string) {
    const email = `equipo-${unique()}@example.com`;
    emails[key] = email;
    await http()
      .post('/api/auth/sign-up/email')
      .set('Origin', ORIGIN)
      .send({
        name: `Persona ${key}`,
        username: `equipo_${unique()}`,
        email,
        password: PASSWORD,
      })
      .expect(200);
    const verified = await http()
      .post('/api/auth/email-otp/verify-email')
      .set('Origin', ORIGIN)
      .send({ email, otp: mail.lastCodeFor(email) })
      .expect(200);
    const row = await prisma.user.findUniqueOrThrow({ where: { email } });
    ids.push(row.id);
    cookies[key] = cookiesFrom(verified);
    return row.id;
  }

  async function signIn(key: string) {
    cookies[key] = cookiesFrom(
      await http()
        .post('/api/auth/sign-in/email')
        .set('Origin', ORIGIN)
        .send({ email: emails[key], password: PASSWORD })
        .expect(200),
    );
  }

  beforeAll(async () => {
    ({ app, mail } = await createTestApp());
    prisma = app.get(PrismaService);
    const first = await account('admin');
    await prisma.user.update({ where: { id: first }, data: { role: 'admin' } });
    await signIn('admin');
    await account('editor');
    await account('other');
  });

  afterAll(async () => {
    await prisma.roleChange.deleteMany({
      where: { OR: [{ userId: { in: ids } }, { actorId: { in: ids } }] },
    });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await app.close();
  });

  it('admin asigna editor; editor usa catálogo pero no moderación ni equipo', async () => {
    const editorId = ids[1];
    const res = await http()
      .put(`/api/admin/users/${editorId}/role`)
      .set('Cookie', cookies.admin)
      .send({ role: 'editor', note: 'Apoyo al catálogo' })
      .expect(200);
    expect(res.body).toEqual({
      id: editorId,
      previousRole: 'user',
      role: 'editor',
    });
    expect(
      (await http().get('/api/me').set('Cookie', cookies.editor)).status,
    ).toBe(401);
    await signIn('editor');
    await http()
      .get('/api/admin/academic/countries')
      .set('Cookie', cookies.editor)
      .expect(200);
    await http()
      .get('/api/moderation/summary')
      .set('Cookie', cookies.editor)
      .expect(403);
    await http()
      .get('/api/admin/team')
      .set('Cookie', cookies.editor)
      .expect(403);
    await http()
      .get('/api/admin/team/history')
      .set('Cookie', cookies.editor)
      .expect(403);
    await http()
      .get('/api/admin/users?query=equipo')
      .set('Cookie', cookies.editor)
      .expect(403);
    await http()
      .post('/api/auth/admin/set-role')
      .set('Origin', ORIGIN)
      .set('Cookie', cookies.editor)
      .send({ userId: ids[2], role: 'admin' })
      .expect(403);
  });

  it('admin busca cuentas, asigna y quita roles; no cambia el suyo', async () => {
    const search = await http()
      .get('/api/admin/users?query=equipo')
      .set('Cookie', cookies.admin)
      .expect(200);
    expect(search.body.length).toBeGreaterThanOrEqual(3);
    await http()
      .get('/api/admin/users?query=eq')
      .set('Cookie', cookies.admin)
      .expect(400);
    await http()
      .put(`/api/admin/users/${ids[0]}/role`)
      .set('Cookie', cookies.admin)
      .send({ role: 'moderator' })
      .expect(400);
    await http()
      .put(`/api/admin/users/${ids[2]}/role`)
      .set('Cookie', cookies.admin)
      .send({ role: 'moderator' })
      .expect(200);
    await http()
      .put(`/api/admin/users/${ids[2]}/role`)
      .set('Cookie', cookies.admin)
      .send({ role: 'user' })
      .expect(200);
    await http()
      .post('/api/auth/admin/set-role')
      .set('Origin', ORIGIN)
      .set('Cookie', cookies.admin)
      .send({ userId: ids[2], role: 'admin' })
      .expect(403);
    const staff = await http()
      .get('/api/admin/team')
      .set('Cookie', cookies.admin)
      .expect(200);
    expect(staff.body.some((m: { id: string }) => m.id === ids[1])).toBe(true);
    expect(staff.body.some((m: { id: string }) => m.id === ids[2])).toBe(false);
  });

  it('registra el historial HTTP y CLI; la CLI no puede quitar al último admin', async () => {
    const cli = app.get(AssignRole);
    await cli.execute({ email: emails.other, role: 'admin' });
    const history = await http()
      .get('/api/admin/team/history')
      .set('Cookie', cookies.admin)
      .expect(200);
    expect(
      history.body.some(
        (entry: { userId: string; actorId: string | null; role: string }) =>
          entry.userId === ids[2] &&
          entry.actorId === null &&
          entry.role === 'admin',
      ),
    ).toBe(true);
    expect(
      history.body.some(
        (entry: { userId: string; actorId: string | null; note: string }) =>
          entry.userId === ids[1] &&
          entry.actorId === ids[0] &&
          entry.note === 'Apoyo al catálogo',
      ),
    ).toBe(true);
    await cli.execute({ email: emails.other, role: 'user' });
    // En CI la base de pruebas empieza sin otros admins; en desarrollo puede haberlos.
    if ((await prisma.user.count({ where: { role: 'admin' } })) === 1)
      await expect(
        cli.execute({ email: emails.admin, role: 'user' }),
      ).rejects.toThrow('Debe quedar al menos un admin');
  });
});
