import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Put,
} from '@nestjs/common';
import { ApiNoContentResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import type { z } from 'zod';
import { type AuthSession, CurrentSession } from '../../../identity/index.js';
import { PlannerQueries } from '../../application/ports/planner-queries.js';
import {
  GetMyPlan,
  SaveMyPlan,
  StopSyncingPlan,
} from '../../application/use-cases/study-plans.js';
import { myPlans, planView, savePlanBody } from './planner.schemas.js';

/**
 * Planes sincronizados con la cuenta. Sin sincronización, el plan vive solo en el
 * dispositivo y la API no sabe nada de él.
 */
@ApiTags('planner')
@Controller('planner/plans')
export class PlannerController {
  constructor(
    private readonly queries: PlannerQueries,
    private readonly getPlan: GetMyPlan,
    private readonly savePlan: SaveMyPlan,
    private readonly stopSyncing: StopSyncingPlan,
  ) {}

  /** Mis planes sincronizados. */
  @Get()
  @ApiOkResponse({ standardSchema: myPlans })
  list(@CurrentSession() session: AuthSession) {
    return this.queries.listMine(session.user.id);
  }

  /** Mi plan de una malla (404 si no lo sincronizo). */
  @Get(':curriculumId')
  @ApiOkResponse({ standardSchema: planView })
  get(
    @CurrentSession() session: AuthSession,
    @Param('curriculumId') curriculumId: string,
  ) {
    return this.getPlan.execute(session.user.id, curriculumId);
  }

  /**
   * Guarda el plan completo. `baseRevision: null` activa la sincronización. 409 si cambió
   * en otro dispositivo: leerlo de nuevo y decidir cuál conservar.
   */
  @Put(':curriculumId')
  @ApiOkResponse({ standardSchema: planView })
  save(
    @CurrentSession() session: AuthSession,
    @Param('curriculumId') curriculumId: string,
    @Body({ schema: savePlanBody }) body: z.infer<typeof savePlanBody>,
  ) {
    return this.savePlan.execute(session.user.id, curriculumId, body);
  }

  /** Deja de sincronizar y borra el plan de la cuenta. */
  @Delete(':curriculumId')
  @HttpCode(204)
  @ApiNoContentResponse()
  async remove(
    @CurrentSession() session: AuthSession,
    @Param('curriculumId') curriculumId: string,
  ) {
    await this.stopSyncing.execute(session.user.id, curriculumId);
  }
}
