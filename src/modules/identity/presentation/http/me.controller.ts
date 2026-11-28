import { Controller, Get } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import {
  GetMyProfile,
  type MyProfile,
} from '../../application/use-cases/get-my-profile.js';
import { myProfileResponse } from './me.response.js';

@ApiTags('identity')
@ApiCookieAuth()
@Controller('me')
export class MeController {
  constructor(private readonly getMyProfile: GetMyProfile) {}

  /** Perfil de quien tiene la sesión iniciada: rol y verificación de estudiante. */
  @Get()
  @ApiOkResponse({ standardSchema: myProfileResponse })
  @ApiUnauthorizedResponse({ description: 'Sin sesión iniciada' })
  me(@Session() session: UserSession): Promise<MyProfile> {
    return this.getMyProfile.execute(session.user.id);
  }
}
