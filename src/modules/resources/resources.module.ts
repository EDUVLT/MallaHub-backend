import { Module } from '@nestjs/common';
import { FilesController } from './presentation/http/files.controller.js';
import {
  ResourceModerationController,
  ResourcesController,
} from './presentation/http/resources.controller.js';
import { ResourcesCoreModule } from './resources-core.module.js';

/** Repositorio de materiales: recursos por curso, subida, descarga y revisión básica. */
@Module({
  imports: [ResourcesCoreModule],
  controllers: [
    ResourcesController,
    ResourceModerationController,
    FilesController,
  ],
})
export class ResourcesModule {}
