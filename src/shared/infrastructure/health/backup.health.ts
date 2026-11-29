import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { Injectable } from '@nestjs/common';
import { HealthIndicatorService } from '@nestjs/terminus';

/** Un backup diario: se da por atrasado si el último tiene más de 26 horas. */
export const BACKUP_MAX_AGE_HOURS = 26;

/** El backup diario (infra/backup/backup.sh) dejó una copia reciente de la base de datos. */
@Injectable()
export class BackupHealthIndicator {
  constructor(private readonly indicator: HealthIndicatorService) {}

  async check(key: string, dir: string, now = Date.now()) {
    const session = this.indicator.check(key);
    let newest = 0;
    try {
      for (const name of await readdir(dir)) {
        if (!/^db-.*\.dump$/.test(name)) continue;
        const info = await stat(join(dir, name));
        // Un dump vacío es un backup fallido.
        if (info.size > 0) newest = Math.max(newest, info.mtimeMs);
      }
    } catch {
      return session.down({ message: 'No se puede leer la carpeta de backups' });
    }
    if (!newest) return session.down({ message: 'No hay backups' });
    const hours = Math.round(((now - newest) / 3_600_000) * 10) / 10;
    return hours <= BACKUP_MAX_AGE_HOURS
      ? session.up({ lastBackupHoursAgo: hours })
      : session.down({ lastBackupHoursAgo: hours });
  }
}
