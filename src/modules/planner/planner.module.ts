import { Module } from '@nestjs/common';
import { PlannerCoreModule } from './planner-core.module.js';
import { PlannerController } from './presentation/http/planner.controller.js';

/** Planificador: plan personal por malla, sincronizado solo si el estudiante lo activa. */
@Module({
  imports: [PlannerCoreModule],
  controllers: [PlannerController],
})
export class PlannerModule {}
