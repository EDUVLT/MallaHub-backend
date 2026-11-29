/**
 * Flujo completo de identidad contra una base de datos real (requiere DATABASE_URL
 * con las migraciones aplicadas; en CI lo provee un servicio de PostgreSQL).
 */
import { randomBytes } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import {
  type CapturingMailSender,
  createTestApp,
} from './helpers/create-test-app.js';

const ORIGIN = 'http://localhost:3000';
const PASSWORD = 'una-clave-segura-123';
const unique = () => randomBytes(4).toString('hex');

/** Convierte los Set-Cookie de una respuesta en un header Cookie. */
function cookiesFrom(res: request.Response): string {
  const raw = res.headers['set-cookie'] as unknown as string[] | undefined;
  return (raw ?? []).map((c) => c.split(';')[0]).join('; ');
}

describe('Identity (e2e)', () => {
  let app: NestExpressApplication;
  let mail: CapturingMailSender;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    ({ app, mail } = await createTestApp());
  });

  afterAll(async () => {
    await app.close();
  });

  async function signUp(email: string, extra: object = {}) {
    return http()
      .post('/api/auth/sign-up/email')
      .set('Origin', ORIGIN)
      .send({
        name: 'Ana Pérez',
        username: `ana_${unique()}`,
        email,
        password: PASSWORD,
        ...extra,
      });
  }

  /** Cuenta registrada y confirmada; devuelve su cookie de sesión. */
  async function activeAccount(email: string, extra: object = {}) {
    expect((await signUp(email, extra)).status).toBe(200);
    return cookiesFrom(await verify(email));
  }

  async function verify(email: string) {
    return http()
      .post('/api/auth/email-otp/verify-email')
      .set('Origin', ORIGIN)
      .send({ email, otp: mail.lastCodeFor(email) });
  }

  it('registro @utec.edu.pe → código por correo → cuenta activa y estudiante verificado', async () => {
    const email = `ana-${unique()}@utec.edu.pe`;

    const signUpRes = await signUp(email);
    expect(signUpRes.status).toBe(200);
    expect(mail.lastCodeFor(email)).toMatch(/^\d{6}$/);

    // Sin confirmar el correo no se puede iniciar sesión.
    const blocked = await http()
      .post('/api/auth/sign-in/email')
      .set('Origin', ORIGIN)
      .send({ email, password: PASSWORD });
    expect(blocked.status).toBe(403);

    // Con el código, la cuenta se activa y queda con sesión iniciada.
    const verified = await verify(email);
    expect(verified.status).toBe(200);
    const cookie = cookiesFrom(verified);
    expect(cookie).toContain('mallahub.session_token');

    const me = await http().get('/api/me').set('Cookie', cookie);
    expect(me.status).toBe(200);
    expect(me.body).toMatchObject({
      email,
      role: 'user',
      studentVerification: {
        institutionName: expect.stringContaining('UTEC'),
        email,
      },
    });

    // Luego, el inicio de sesión es solo correo + contraseña.
    const signIn = await http()
      .post('/api/auth/sign-in/email')
      .set('Origin', ORIGIN)
      .send({ email, password: PASSWORD });
    expect(signIn.status).toBe(200);
  });

  it('un correo no institucional también se registra, pero no queda como estudiante', async () => {
    const email = `luis-${unique()}@gmail.com`;
    await signUp(email);
    const cookie = cookiesFrom(await verify(email));

    const me = await http().get('/api/me').set('Cookie', cookie);
    expect(me.status).toBe(200);
    expect(me.body.studentVerification).toBeNull();
  });

  it('un código incorrecto no activa la cuenta', async () => {
    const email = `eva-${unique()}@utec.edu.pe`;
    await signUp(email);
    const wrong = mail.lastCodeFor(email) === '000000' ? '111111' : '000000';

    const res = await http()
      .post('/api/auth/email-otp/verify-email')
      .set('Origin', ORIGIN)
      .send({ email, otp: wrong });
    expect(res.status).toBeGreaterThanOrEqual(400);
  });

  it('nadie puede darse el rol admin al registrarse: el registro se rechaza', async () => {
    const email = `mal-${unique()}@utec.edu.pe`;
    const res = await signUp(email, { role: 'admin' });

    expect(res.status).toBe(400);
    expect(mail.sent.some((m) => m.to === email)).toBe(false);

    // Tampoco quedó una cuenta creada: registrarse luego sin el campo funciona normal.
    expect((await signUp(email)).status).toBe(200);
    const me = await http()
      .get('/api/me')
      .set('Cookie', cookiesFrom(await verify(email)));
    expect(me.body.role).toBe('user');
  });

  it('si el correo no sale, el registro lo dice (503) y reenviar el código funciona', async () => {
    const email = `sol-${unique()}@utec.edu.pe`;
    mail.failNextFor.add(email);

    const res = await signUp(email);
    expect(res.status).toBe(503);
    expect(res.body.code).toBe('EMAIL_DELIVERY_FAILED');
    expect(mail.sent.some((m) => m.to === email)).toBe(false);

    // La cuenta quedó creada: basta pedir el código otra vez.
    const resend = await http()
      .post('/api/auth/email-otp/send-verification-otp')
      .set('Origin', ORIGIN)
      .send({ email, type: 'email-verification' });
    expect(resend.status).toBe(200);
    expect((await verify(email)).status).toBe(200);
  });

  it('reenviar el código también avisa si el correo no sale', async () => {
    const email = `leo-${unique()}@utec.edu.pe`;
    await signUp(email);
    mail.failNextFor.add(email);

    const resend = await http()
      .post('/api/auth/email-otp/send-verification-otp')
      .set('Origin', ORIGIN)
      .send({ email, type: 'email-verification' });
    expect(resend.status).toBe(503);
    expect(resend.body.code).toBe('EMAIL_DELIVERY_FAILED');
  });

  describe('nombre de usuario', () => {
    it('es obligatorio al registrarse', async () => {
      const email = `sin-${unique()}@utec.edu.pe`;
      const res = await signUp(email, { username: undefined });
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('USERNAME_REQUIRED');
    });

    it('se guarda en minúsculas y aparece en el perfil', async () => {
      const name = `Ana.Perez${unique()}`;
      const cookie = await activeAccount(`may-${unique()}@utec.edu.pe`, {
        username: name,
      });
      const me = await http().get('/api/me').set('Cookie', cookie);
      expect(me.body.username).toBe(name.toLowerCase());
    });

    it('no se repite, aunque cambien las mayúsculas', async () => {
      const name = `unico_${unique()}`;
      expect(
        (await signUp(`u1-${unique()}@utec.edu.pe`, { username: name })).status,
      ).toBe(200);
      const dup = await signUp(`u2-${unique()}@utec.edu.pe`, {
        username: name.toUpperCase(),
      });
      expect(dup.status).toBe(400);
      expect(dup.body.code).toBe('USERNAME_IS_ALREADY_TAKEN');
    });

    it.each(['ab', 'ana perez', 'josé', 'admin', '.ana'])(
      'rechaza %s',
      async (bad) => {
        const res = await signUp(`bad-${unique()}@utec.edu.pe`, {
          username: bad,
        });
        expect(res.status).toBe(400);
      },
    );

    it('se puede cambiar y el anterior queda libre', async () => {
      const before = `antes_${unique()}`;
      const after = `despues_${unique()}`;
      const cookie = await activeAccount(`cambio-${unique()}@utec.edu.pe`, {
        username: before,
      });

      const update = await http()
        .post('/api/auth/update-user')
        .set('Origin', ORIGIN)
        .set('Cookie', cookie)
        .send({ username: after });
      expect(update.status).toBe(200);

      const me = await http().get('/api/me').set('Cookie', cookie);
      expect(me.body.username).toBe(after);

      const available = await http()
        .post('/api/auth/is-username-available')
        .set('Origin', ORIGIN)
        .send({ username: before });
      expect(available.body.available).toBe(true);
    });

    it('no se puede cambiar a uno ocupado ni a uno inválido', async () => {
      const taken = `ocupado_${unique()}`;
      await activeAccount(`dueno-${unique()}@utec.edu.pe`, { username: taken });
      const cookie = await activeAccount(`otro-${unique()}@utec.edu.pe`);

      for (const username of [taken, 'admin', 'no vale']) {
        const res = await http()
          .post('/api/auth/update-user')
          .set('Origin', ORIGIN)
          .set('Cookie', cookie)
          .send({ username });
        expect(res.status).toBe(400);
      }
    });
  });

  it('eliminar la cuenta exige la contraseña y borra la cuenta', async () => {
    const email = `borrar_${unique()}@utec.edu.pe`;
    const cookie = await activeAccount(email);
    const del = (body: object) =>
      http()
        .post('/api/auth/delete-user')
        .set('Origin', ORIGIN)
        .set('Cookie', cookie)
        .send(body);

    // Sin contraseña no basta con tener una sesión reciente.
    const missing = await del({});
    expect(missing.status).toBe(400);
    expect(missing.body.code).toBe('PASSWORD_REQUIRED');
    expect((await del({ password: 'otra-clave-123' })).status).toBe(400);
    expect(
      (await http().get('/api/me').set('Cookie', cookie)).status,
    ).toBe(200);

    expect((await del({ password: PASSWORD })).status).toBe(200);
    expect(
      (await http().get('/api/me').set('Cookie', cookie)).status,
    ).toBe(401);
    const signIn = await http()
      .post('/api/auth/sign-in/email')
      .set('Origin', ORIGIN)
      .send({ email, password: PASSWORD });
    expect(signIn.status).toBe(401);
    // El correo queda libre para volver a registrarse.
    expect((await signUp(email)).status).toBe(200);
  });

  it('/api/me exige sesión', async () => {
    const res = await http().get('/api/me');
    expect(res.status).toBe(401);
  });
});
