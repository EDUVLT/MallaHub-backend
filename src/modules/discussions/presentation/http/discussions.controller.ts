import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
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
  Public,
} from '../../../identity/index.js';
import { DiscussionQueries } from '../../application/ports/discussion-queries.js';
import {
  DeletePost,
  PostReply,
  StartThread,
} from '../../application/use-cases/discussions.js';
import { ThreadNotFoundError } from '../../domain/errors/discussion.errors.js';
import {
  created,
  listQuery,
  replyBody,
  threadBody,
  threadList,
  threadView,
} from './discussions.schemas.js';

/** Límite de escritura: 20 mensajes cada 10 minutos (además del límite global). */
const WRITE_LIMIT = { default: { limit: 20, ttl: 600_000 } };

@ApiTags('discussions')
@Controller('discussions')
export class DiscussionsController {
  constructor(
    private readonly queries: DiscussionQueries,
    private readonly start: StartThread,
    private readonly reply: PostReply,
    private readonly remove: DeletePost,
  ) {}

  /** Temas publicados de un curso, los más activos primero. */
  @Public()
  @Get()
  @ApiOkResponse({ standardSchema: threadList })
  list(@Query({ schema: listQuery }) query: z.infer<typeof listQuery>) {
    return this.queries.listForCourse(query.courseId);
  }

  /** Abre un tema (estudiantes verificados y moderación). Se publica al instante. */
  @Throttle(WRITE_LIMIT)
  @Post()
  @ApiCreatedResponse({ standardSchema: created })
  create(
    @CurrentSession() session: AuthSession,
    @Body({ schema: threadBody }) body: z.infer<typeof threadBody>,
  ) {
    return this.start.execute(session.user.id, body);
  }

  /** Un tema con sus respuestas. `isMine` marca lo que quien mira puede borrar. */
  @OptionalAuth()
  @Get(':id')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ standardSchema: threadView })
  async show(
    @CurrentSession() session: AuthSession | null,
    @Param('id') id: string,
  ) {
    const thread = await this.queries.getThread(id, session?.user.id ?? null);
    if (!thread) throw new ThreadNotFoundError();
    return thread;
  }

  @Throttle(WRITE_LIMIT)
  @Post(':id/replies')
  @ApiCreatedResponse({ standardSchema: created })
  answer(
    @CurrentSession() session: AuthSession,
    @Param('id') id: string,
    @Body({ schema: replyBody }) body: z.infer<typeof replyBody>,
  ) {
    return this.reply.execute(session.user.id, id, body.body);
  }

  /** Borra un tema propio. */
  @Delete(':id')
  @HttpCode(204)
  @ApiNoContentResponse()
  async deleteThread(
    @CurrentSession() session: AuthSession,
    @Param('id') id: string,
  ) {
    await this.remove.thread(session.user.id, id);
  }

  /** Borra una respuesta propia. */
  @Delete('replies/:id')
  @HttpCode(204)
  @ApiNoContentResponse()
  async deleteReply(
    @CurrentSession() session: AuthSession,
    @Param('id') id: string,
  ) {
    await this.remove.reply(session.user.id, id);
  }
}
