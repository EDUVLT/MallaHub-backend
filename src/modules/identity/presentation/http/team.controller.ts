import { Body, Controller, Get, Param, Put, Query } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Session, type UserSession, Roles } from '@thallesp/nestjs-better-auth';
import type { z } from 'zod';
import { ManageTeam } from '../../application/use-cases/manage-team.js';
import {
  roleBody,
  roleResult,
  searchQuery,
  teamHistory,
  teamList,
  userSearch,
} from './team.schemas.js';

@ApiTags('admin · team')
@ApiCookieAuth()
@ApiForbiddenResponse({ description: 'Solo admins' })
@Roles(['admin'])
@Controller('admin')
export class TeamController {
  constructor(private readonly team: ManageTeam) {}

  @Get('team')
  @ApiOkResponse({ standardSchema: teamList })
  list(@Session() session: UserSession) {
    return this.team.list(session.user.id);
  }

  @Get('team/history')
  @ApiOkResponse({ standardSchema: teamHistory })
  history(@Session() session: UserSession) {
    return this.team.history(session.user.id);
  }

  @Get('users')
  @ApiQuery({
    name: 'query',
    type: String,
    required: true,
    description: 'Correo, usuario o nombre (mínimo 3 caracteres)',
  })
  @ApiOkResponse({ standardSchema: userSearch })
  search(
    @Session() session: UserSession,
    @Query({ schema: searchQuery }) query: z.infer<typeof searchQuery>,
  ) {
    return this.team.search(session.user.id, query.query);
  }

  @Put('users/:id/role')
  @Throttle({ default: { limit: 30, ttl: 600_000 } })
  @ApiOkResponse({ standardSchema: roleResult })
  change(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body({ schema: roleBody }) body: z.infer<typeof roleBody>,
  ) {
    return this.team.change(session.user.id, id, body.role, body.note);
  }
}
