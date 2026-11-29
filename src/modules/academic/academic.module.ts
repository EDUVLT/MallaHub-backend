import { Module } from '@nestjs/common';
import { AcademicCoreModule } from './academic-core.module.js';
import { AdminAcademicController } from './presentation/http/admin-academic.controller.js';
import { ExplorerController } from './presentation/http/explorer.controller.js';

/** Dominio académico: explorador público y gestión del catálogo por admins. */
@Module({
  imports: [AcademicCoreModule],
  controllers: [ExplorerController, AdminAcademicController],
})
export class AcademicModule {}
