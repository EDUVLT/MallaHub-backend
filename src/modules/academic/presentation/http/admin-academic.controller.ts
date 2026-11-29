import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { z } from 'zod';
import { Roles } from '../../../identity/index.js';
import { AcademicQueries } from '../../application/ports/academic-queries.js';
import { EditCurriculum } from '../../application/use-cases/edit-curriculum.js';
import { ManageCatalog } from '../../application/use-cases/manage-catalog.js';
import {
  courseNotFound,
  curriculumNotFound,
} from '../../domain/errors/academic.errors.js';
import {
  addEntryBody,
  countryList,
  courseView,
  created,
  createCurriculumBody,
  createProgramBody,
  createUniversityBody,
  curriculumView,
  entryCreated,
  setPrerequisitesBody,
  universityList,
  updateCourseBody,
  updateCurriculumBody,
  updateEntryBody,
} from './academic.schemas.js';

/** Gestión del catálogo académico. Solo admins. */
@ApiTags('admin · academic')
@ApiCookieAuth()
@ApiForbiddenResponse({ description: 'Solo admins' })
@Roles(['admin'])
@Controller('admin/academic')
export class AdminAcademicController {
  constructor(
    private readonly queries: AcademicQueries,
    private readonly catalog: ManageCatalog,
    private readonly editor: EditCurriculum,
  ) {}

  @Get('countries')
  @ApiOkResponse({ standardSchema: countryList })
  countries() {
    return this.queries.listCountries();
  }

  /** Árbol completo, incluidos los borradores. */
  @Get('universities')
  @ApiOkResponse({ standardSchema: universityList })
  universities() {
    return this.queries.listUniversities({ includeDrafts: true });
  }

  @Post('universities')
  @ApiOkResponse({ standardSchema: created })
  createUniversity(
    @Body({ schema: createUniversityBody })
    body: z.infer<typeof createUniversityBody>,
  ) {
    return this.catalog.createUniversity(body);
  }

  @Post('universities/:id/programs')
  @ApiOkResponse({ standardSchema: created })
  createProgram(
    @Param('id') universityId: string,
    @Body({ schema: createProgramBody })
    body: z.infer<typeof createProgramBody>,
  ) {
    return this.catalog.createProgram({ universityId, ...body });
  }

  @Post('programs/:id/curricula')
  @ApiOkResponse({ standardSchema: created })
  createCurriculum(
    @Param('id') programId: string,
    @Body({ schema: createCurriculumBody })
    body: z.infer<typeof createCurriculumBody>,
  ) {
    return this.catalog.createCurriculum({ programId, ...body });
  }

  /** Malla completa, también en borrador. */
  @Get('curricula/:id')
  @ApiOkResponse({ standardSchema: curriculumView })
  async curriculum(@Param('id') id: string) {
    const view = await this.queries.getCurriculumById(id);
    if (!view) throw curriculumNotFound(id);
    return view;
  }

  /** Datos generales, estado (borrador/publicada) y origen (oficial/comunitaria). */
  @Patch('curricula/:id')
  @HttpCode(204)
  @ApiNoContentResponse()
  async updateCurriculum(
    @Param('id') id: string,
    @Body({ schema: updateCurriculumBody })
    body: z.infer<typeof updateCurriculumBody>,
  ) {
    await this.editor.updateDetails(id, body);
  }

  @Post('curricula/:id/entries')
  @ApiOkResponse({ standardSchema: entryCreated })
  addEntry(
    @Param('id') id: string,
    @Body({ schema: addEntryBody }) body: z.infer<typeof addEntryBody>,
  ) {
    return this.editor.addEntry(id, body);
  }

  @Patch('curricula/:id/entries/:entryId')
  @HttpCode(204)
  @ApiNoContentResponse()
  async updateEntry(
    @Param('id') id: string,
    @Param('entryId') entryId: string,
    @Body({ schema: updateEntryBody }) body: z.infer<typeof updateEntryBody>,
  ) {
    await this.editor.updateEntry(id, entryId, body);
  }

  @Delete('curricula/:id/entries/:entryId')
  @HttpCode(204)
  @ApiNoContentResponse()
  async removeEntry(
    @Param('id') id: string,
    @Param('entryId') entryId: string,
  ) {
    await this.editor.removeEntry(id, entryId);
  }

  @Put('curricula/:id/entries/:entryId/prerequisites')
  @HttpCode(204)
  @ApiNoContentResponse()
  async setPrerequisites(
    @Param('id') id: string,
    @Param('entryId') entryId: string,
    @Body({ schema: setPrerequisitesBody })
    body: z.infer<typeof setPrerequisitesBody>,
  ) {
    await this.editor.setPrerequisites(id, entryId, body.requires);
  }

  /** Ficha del curso, incluidas sus apariciones en borradores. */
  @Get('courses/:id')
  @ApiOkResponse({ standardSchema: courseView })
  async course(@Param('id') id: string) {
    const view = await this.queries.getCourse(id, { includeDrafts: true });
    if (!view) throw courseNotFound(id);
    return view;
  }

  /** Nombre, código y descripción del curso (afecta a todas las mallas donde aparece). */
  @Patch('courses/:id')
  @HttpCode(204)
  @ApiNoContentResponse()
  async updateCourse(
    @Param('id') id: string,
    @Body({ schema: updateCourseBody }) body: z.infer<typeof updateCourseBody>,
  ) {
    await this.catalog.updateCourse(id, body);
  }
}
