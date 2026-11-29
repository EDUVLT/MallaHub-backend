import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { createTestApp } from './helpers/create-test-app.js';

const MONITOR_TOKEN = 'token-de-monitoreo-solo-para-pruebas-0123456789';

describe('Health (e2e)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    process.env.MONITOR_TOKEN = MONITOR_TOKEN;
    ({ app } = await createTestApp());
  });

  afterAll(async () => {
    delete process.env.MONITOR_TOKEN;
    await app.close();
  });

  it('GET /api/health/live responde ok y no exige sesión', () => {
    return request(app.getHttpServer())
      .get('/api/health/live')
      .expect(200)
      .expect((res) => {
        expect(res.body.status).toBe('ok');
      });
  });

  it('GET /api/health/ready confirma que la base de datos responde', () => {
    return request(app.getHttpServer())
      .get('/api/health/ready')
      .expect(200)
      .expect((res) => {
        expect(res.body.info.database.status).toBe('up');
      });
  });

  it('GET /api/health/ops sin el token del monitoreo responde 404', async () => {
    const ops = () => request(app.getHttpServer()).get('/api/health/ops');
    expect((await ops()).status).toBe(404);
    expect((await ops().set('X-Monitor-Token', 'otro')).status).toBe(404);
  });

  it('GET /api/health/ops revisa base de datos y disco', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/health/ops')
      .set('X-Monitor-Token', MONITOR_TOKEN);
    // El disco depende de la máquina que corre la prueba (503 si pasa del 90 %).
    expect([200, 503]).toContain(res.status);
    expect(res.body.details.database.status).toBe('up');
    expect(['up', 'down']).toContain(res.body.details.disk.status);
    expect(res.status === 200).toBe(res.body.details.disk.status === 'up');
  });
});
