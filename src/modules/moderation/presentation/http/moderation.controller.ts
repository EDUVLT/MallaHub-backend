import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { z } from 'zod';
import {
  type AuthSession,
  CurrentSession,
  OptionalAuth,
  Roles,
} from '../../../identity/index.js';
import { ResourceQueries, reviewQueue } from '../../../resources/index.js';
import { ModerationQueries } from '../../application/ports/moderation-queries.js';
import {
  GetModerationSummary,
  ModerateResource,
} from '../../application/use-cases/moderate-resource.js';
import {
  ResolveReport,
  SubmitReport,
} from '../../application/use-cases/reports.js';
import {
  historyQuery,
  moderationHistory,
  moderationSummary,
  noteBody,
  openReports,
  reportBody,
  reportCreated,
  resolveBody,
  resolveResult,
} from './moderation.schemas.js';

/** Reportes del público: con o sin cuenta. */
@ApiTags('moderation')
@Controller('reports')
export class ReportsController {
  constructor(private readonly submit: SubmitReport) {}

  /** Reportar un recurso o información incorrecta de un curso o malla. */
  @OptionalAuth()
  // Sin cuenta también se puede reportar: límite propio, más estricto (5 por hora y IP).
  @Throttle({ default: { limit: 5, ttl: 3_600_000 } })
  @Post()
  @ApiCreatedResponse({ standardSchema: reportCreated })
  create(
    @CurrentSession() session: AuthSession | null,
    @Body({ schema: reportBody }) body: z.infer<typeof reportBody>,
  ) {
    return this.submit.execute(session?.user.id ?? null, body);
  }
}

/** Panel de moderación (moderadores y admins). */
@ApiTags('moderation')
@Roles(['moderator', 'admin'])
@Controller('moderation')
export class ModerationController {
  constructor(
    private readonly resources: ResourceQueries,
    private readonly queries: ModerationQueries,
    private readonly moderate: ModerateResource,
    private readonly resolve: ResolveReport,
    private readonly summary: GetModerationSummary,
  ) {}

  @Get('summary')
  @ApiOkResponse({ standardSchema: moderationSummary })
  stats() {
    return this.summary.execute();
  }

  /** Recursos pendientes, los más antiguos primero. */
  @Get('resources')
  @ApiOkResponse({ standardSchema: reviewQueue })
  pending() {
    return this.resources.listPending();
  }

  @Post('resources/:id/approve')
  @HttpCode(204)
  @ApiNoContentResponse()
  approve(@CurrentSession() session: AuthSession, @Param('id') id: string) {
    return this.moderate.approve(session.user.id, id);
  }

  @Post('resources/:id/reject')
  @HttpCode(204)
  @ApiNoContentResponse()
  reject(
    @CurrentSession() session: AuthSession,
    @Param('id') id: string,
    @Body({ schema: noteBody }) body: z.infer<typeof noteBody>,
  ) {
    return this.moderate.reject(session.user.id, id, body.note);
  }

  /** Retirar un recurso publicado (se conserva el archivo por si se restaura). */
  @Post('resources/:id/withdraw')
  @HttpCode(204)
  @ApiNoContentResponse()
  withdraw(
    @CurrentSession() session: AuthSession,
    @Param('id') id: string,
    @Body({ schema: noteBody }) body: z.infer<typeof noteBody>,
  ) {
    return this.moderate.withdraw(session.user.id, id, body.note);
  }

  @Post('resources/:id/restore')
  @HttpCode(204)
  @ApiNoContentResponse()
  restore(@CurrentSession() session: AuthSession, @Param('id') id: string) {
    return this.moderate.restore(session.user.id, id);
  }

  /** Reportes abiertos, los más antiguos primero. */
  @Get('reports')
  @ApiOkResponse({ standardSchema: openReports })
  reports() {
    return this.queries.openReports();
  }

  /** Resuelve el reporte y los demás abiertos sobre lo mismo. */
  @Post('reports/:id/resolve')
  @HttpCode(200)
  @ApiOkResponse({ standardSchema: resolveResult })
  resolveReport(
    @CurrentSession() session: AuthSession,
    @Param('id') id: string,
    @Body({ schema: resolveBody }) body: z.infer<typeof resolveBody>,
  ) {
    return this.resolve.execute(
      session.user.id,
      id,
      body.outcome,
      body.note ?? null,
    );
  }

  /** Historial de decisiones (las 100 más recientes, o las de un objetivo). */
  @Get('history')
  @ApiOkResponse({ standardSchema: moderationHistory })
  history(
    @Query({ schema: historyQuery }) query: z.infer<typeof historyQuery>,
  ) {
    return this.queries.history({ targetId: query.targetId, limit: 100 });
  }
}
