import { Module } from '@nestjs/common';
import { ModerationCoreModule } from './moderation-core.module.js';
import {
  ModerationController,
  ReportsController,
} from './presentation/http/moderation.controller.js';

/** Moderación: revisión de aportes, reportes, retiros e historial. */
@Module({
  imports: [ModerationCoreModule],
  controllers: [ReportsController, ModerationController],
})
export class ModerationModule {}
