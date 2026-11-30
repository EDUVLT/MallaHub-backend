import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  Redirect,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiFoundResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { z } from 'zod';
import { Throttle } from '@nestjs/throttler';
import {
  type AuthSession,
  CurrentSession,
  OptionalAuth,
  Public,
} from '../../../identity/index.js';
import { ResourceQueries } from '../../application/ports/resource-queries.js';
import {
  CompleteUpload,
  SubmitResource,
} from '../../application/use-cases/contribute.js';
import { GetDownloadUrl } from '../../application/use-cases/review.js';
import { VoteResource } from '../../application/use-cases/vote-resource.js';
import { ResourceVoteRepository } from '../../domain/ports/resource-vote.repository.js';
import {
  listQuery,
  myResourceList,
  myVotesResult,
  previewResult,
  resourceList,
  statusResult,
  submitBody,
  submitResult,
  voteBody,
  voteResult,
} from './resources.schemas.js';

@ApiTags('resources')
@Controller('resources')
export class ResourcesController {
  constructor(
    private readonly queries: ResourceQueries,
    private readonly submit: SubmitResource,
    private readonly complete: CompleteUpload,
    private readonly download: GetDownloadUrl,
    private readonly voteResource: VoteResource,
    private readonly votes: ResourceVoteRepository,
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

  @Get('my-votes')
  @ApiOkResponse({ standardSchema: myVotesResult })
  async myVotes(
    @CurrentSession() session: AuthSession,
    @Query({ schema: listQuery }) query: z.infer<typeof listQuery>,
  ) {
    return {
      votes: await this.votes.listMine(query.courseId, session.user.id),
    };
  }

  @Throttle({ default: { limit: 60, ttl: 600_000 } })
  @Put(':id/vote')
  @ApiOkResponse({ standardSchema: voteResult })
  vote(
    @CurrentSession() session: AuthSession,
    @Param('id') id: string,
    @Body({ schema: voteBody }) body: z.infer<typeof voteBody>,
  ) {
    return this.voteResource.execute(id, session.user.id, body.value);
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

  /**
   * Enlace firmado para mostrar el archivo en la página (PDF e imágenes). Se pide al abrir
   * la vista previa; vence en minutos.
   */
  @OptionalAuth()
  @Get(':id/preview')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ standardSchema: previewResult })
  preview(
    @CurrentSession() session: AuthSession | null,
    @Param('id') id: string,
  ) {
    return this.download.preview(session?.user.id ?? null, id);
  }
}
