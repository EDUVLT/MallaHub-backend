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
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { z } from 'zod';
import {
  type AuthSession,
  CurrentSession,
  Roles,
} from '../../../identity/index.js';
import { ElectiveProposalQueries } from '../../application/ports/elective-proposals.js';
import {
  ProposeElectiveOption,
  ReviewElectiveProposal,
} from '../../application/use-cases/elective-proposals.js';
import { createdId } from './academic.schemas.js';
import {
  proposalList,
  proposeBody,
  rejectBody,
  reviewListQuery,
} from './elective-proposals.schemas.js';

/** Propuestas de cursos electivos hechas por la comunidad. */
@ApiTags('academic')
@ApiCookieAuth()
@Controller('academic/elective-proposals')
export class ElectiveProposalsController {
  constructor(
    private readonly propose: ProposeElectiveOption,
    private readonly queries: ElectiveProposalQueries,
  ) {}

  /** Propone un curso como opción de un grupo de electivos (estudiantes verificados). */
  @Throttle({ default: { limit: 20, ttl: 600_000 } })
  @Post()
  @ApiCreatedResponse({ standardSchema: createdId })
  create(
    @CurrentSession() session: AuthSession,
    @Body({ schema: proposeBody }) body: z.infer<typeof proposeBody>,
  ) {
    return this.propose.execute(session.user.id, body);
  }

  /** Mis propuestas y en qué quedaron. */
  @Get('mine')
  @ApiOkResponse({ standardSchema: proposalList })
  mine(@CurrentSession() session: AuthSession) {
    return this.queries.listMine(session.user.id);
  }
}

/** Revisión de propuestas por editores y admins. */
@ApiTags('admin')
@ApiCookieAuth()
@ApiForbiddenResponse({ description: 'Requiere rol editor o admin' })
@Roles(['editor', 'admin'])
@Controller('admin/academic/elective-proposals')
export class ElectiveProposalReviewController {
  constructor(
    private readonly review: ReviewElectiveProposal,
    private readonly queries: ElectiveProposalQueries,
  ) {}

  @Get()
  @ApiOkResponse({ standardSchema: proposalList })
  list(@Query({ schema: reviewListQuery }) q: z.infer<typeof reviewListQuery>) {
    return this.queries.listForReview(q.status);
  }

  /** Acepta: el curso queda como opción del grupo (se crea si no existía). */
  @Post(':id/accept')
  @HttpCode(204)
  @ApiNoContentResponse()
  async accept(
    @CurrentSession() session: AuthSession,
    @Param('id') id: string,
  ) {
    await this.review.accept(session.user.id, id);
  }

  @Post(':id/reject')
  @HttpCode(204)
  @ApiNoContentResponse()
  async reject(
    @CurrentSession() session: AuthSession,
    @Param('id') id: string,
    @Body({ schema: rejectBody }) body: z.infer<typeof rejectBody>,
  ) {
    await this.review.reject(session.user.id, id, body.reason);
  }
}
