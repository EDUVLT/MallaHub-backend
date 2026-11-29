import { Module } from '@nestjs/common';
import { FilesController } from './presentation/http/files.controller.js';
import { ResourcesController } from './presentation/http/resources.controller.js';
import { StorageMaintenanceScheduler } from './presentation/scheduler/storage-maintenance.scheduler.js';
import { ResourcesCoreModule } from './resources-core.module.js';

/** Repositorio de materiales: recursos por curso, subida, descarga y revisión básica. */
@Module({
  imports: [ResourcesCoreModule],
  controllers: [ResourcesController, FilesController],
  providers: [StorageMaintenanceScheduler],
})
export class ResourcesModule {}
