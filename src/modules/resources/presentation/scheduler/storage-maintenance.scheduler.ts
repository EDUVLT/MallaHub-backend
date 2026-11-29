import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PurgeAbandonedUploads } from '../../application/use-cases/purge-abandoned-uploads.js';

/** Adaptador entrante: cada hora limpia subidas abandonadas y archivos huérfanos. */
@Injectable()
export class StorageMaintenanceScheduler {
  private readonly logger = new Logger(StorageMaintenanceScheduler.name);

  constructor(private readonly purge: PurgeAbandonedUploads) {}

  @Cron(CronExpression.EVERY_HOUR, {
    name: 'resources.purge-abandoned-uploads',
  })
  async run(): Promise<void> {
    try {
      const report = await this.purge.execute();
      if (report.abandoned || report.orphanFiles) {
        this.logger.log(
          `Limpieza: ${report.abandoned} subidas abandonadas, ${report.orphanFiles} archivos huérfanos`,
        );
      }
    } catch (error) {
      this.logger.error('Falló la limpieza de archivos', error as Error);
    }
  }
}
