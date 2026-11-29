import { mkdtemp, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { HealthIndicatorService } from '@nestjs/terminus';
import { BackupHealthIndicator } from './backup.health.js';

describe('BackupHealthIndicator', () => {
  let dir: string;
  const indicator = new BackupHealthIndicator(new HealthIndicatorService());
  const now = Date.now();
  const hoursAgo = (h: number) => new Date(now - h * 3_600_000);

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'backups-'));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  async function dump(name: string, hours: number, content = 'PGDMP') {
    const path = join(dir, name);
    await writeFile(path, content);
    await utimes(path, hoursAgo(hours), hoursAgo(hours));
  }

  it('está bien si el último dump tiene menos de un día', async () => {
    await dump('db-viejo.dump', 50);
    await dump('db-nuevo.dump', 3);
    const res = await indicator.check('backup', dir, now);
    expect(res.backup).toEqual({ status: 'up', lastBackupHoursAgo: 3 });
  });

  it('avisa si el último backup es de hace más de 26 horas', async () => {
    await dump('db-viejo.dump', 30);
    await dump('storage-nuevo.tar.gz', 1);
    const res = await indicator.check('backup', dir, now);
    expect(res.backup.status).toBe('down');
  });

  it('un dump vacío no cuenta como backup', async () => {
    await dump('db-roto.dump', 1, '');
    const res = await indicator.check('backup', dir, now);
    expect(res.backup).toMatchObject({ status: 'down', message: 'No hay backups' });
  });

  it('avisa si la carpeta no existe', async () => {
    const res = await indicator.check('backup', join(dir, 'no-existe'), now);
    expect(res.backup.status).toBe('down');
  });
});
