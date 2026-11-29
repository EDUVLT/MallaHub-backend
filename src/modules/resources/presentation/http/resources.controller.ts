import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  Post,
  Query,
  Redirect,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiFoundResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { z } from 'zod';
import {
  type AuthSession,
  CurrentSession,
  OptionalAuth,
  Public,
  Roles,
} from '../../../identity/index.js';
import { ResourceQueries } from '../../application/ports/resource-queries.js';
import {
  CompleteUpload,
  SubmitResource,
} from '../../application/use-cases/contribute.js';
import {
  GetDownloadUrl,
  ReviewResource,
} from '../../application/use-cases/review.js';
import {
  listQuery,
  myResourceList,
  rejectBody,
  resourceList,
  reviewQueue,
  statusResult,
  submitBody,
  submitResult,
} from './resources.schemas.js';

@ApiTags('resources')
@Controller('resources')
export class ResourcesController {
  constructor(
    private readonly queries: ResourceQueries,
    private readonly submit: SubmitResource,
    private readonly complete: CompleteUpload,
    private readonly download: GetDownloadUrl,
  ) {}

  /** Recursos aprobados de un curso. */
  @Public()
  @Get()
  @ApiOkResponse({ standardSchema: resourceList })
  list(@Query({ schema: listQuery }) query: z.infer<typeof listQuery>) {
    const { courseId, ...filters } = query;
    return this.queries.listForCourse(courseId, filters);
  }

  /** Mis aportes, con su estado de revisión. */
  @Get('mine')
  @ApiOkResponse({ standardSchema: myResourceList })
  mine(@CurrentSession() session: AuthSession) {
    return this.queries.listMine(session.user.id);
  }

  /**
   * Aporta un recurso (estudiantes verificados y moderación). Si lleva archivo, devuelve un
   * enlace firmado: subirlo con `PUT` y luego llamar a `POST /resources/:id/complete`.
   */
  @Post()
  @ApiCreatedResponse({ standardSchema: submitResult })
  create(
    @CurrentSession() session: AuthSession,
    @Body({ schema: submitBody }) body: z.infer<typeof submitBody>,
  ) {
    return this.submit.execute(session.user.id, body);
  }

  /** Confirma que el archivo terminó de subir; el servidor comprueba tamaño y formato. */
  @Post(':id/complete')
  @HttpCode(200)
  @ApiOkResponse({ standardSchema: statusResult })
  finish(@CurrentSession() session: AuthSession, @Param('id') id: string) {
    return this.complete.execute(session.user.id, id);
  }

  /** Redirige a un enlace firmado de descarga, válido por unos minutos. */
  @OptionalAuth()
  @Get(':id/download')
  @Redirect()
  @Header('Cache-Control', 'no-store')
  @ApiFoundResponse({ description: 'Location: enlace firmado de descarga' })
  async file(
    @CurrentSession() session: AuthSession | null,
    @Param('id') id: string,
  ) {
    const url = await this.download.execute(session?.user.id ?? null, id);
    return { url, statusCode: 302 };
  }
}

/** Cola de revisión de recursos (moderadores y admins). */
@ApiTags('moderation')
@Roles(['moderator', 'admin'])
@Controller('moderation/resources')
export class ResourceModerationController {
  constructor(
    private readonly queries: ResourceQueries,
    private readonly review: ReviewResource,
  ) {}

  @Get()
  @ApiOkResponse({ standardSchema: reviewQueue })
  pending() {
    return this.queries.listPending();
  }

  @Post(':id/approve')
  @HttpCode(204)
  @ApiNoContentResponse()
  approve(@CurrentSession() session: AuthSession, @Param('id') id: string) {
    return this.review.approve(session.user.id, id);
  }

  @Post(':id/reject')
  @HttpCode(204)
  @ApiNoContentResponse()
  reject(
    @CurrentSession() session: AuthSession,
    @Param('id') id: string,
    @Body({ schema: rejectBody }) body: z.infer<typeof rejectBody>,
  ) {
    return this.review.reject(session.user.id, id, body.note);
  }
}
