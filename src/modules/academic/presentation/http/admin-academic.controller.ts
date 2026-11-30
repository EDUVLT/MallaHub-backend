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
  Query,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { z } from 'zod';
import { Throttle } from '@nestjs/throttler';
import {
  type AuthSession,
  CurrentSession,
  Roles,
} from '../../../identity/index.js';
import { MergeCourses } from '../../application/use-cases/merge-courses.js';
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
  electiveGroupBody,
  electiveGroupPatch,
  assignElectiveGroupBody,
  electiveOptionBody,
  electiveOptionPatch,
  concentrationBody,
  concentrationPatch,
  courseSearchQuery,
  courseSearchResults,
  createdId,
  optionCreated,
  courseMergeInput,
  courseMergePreview,
} from './academic.schemas.js';

/** Gestión del catálogo académico. Editores y admins. */
@ApiTags('admin · academic')
@ApiCookieAuth()
@ApiForbiddenResponse({ description: 'Solo editores y admins' })
@Roles(['editor', 'admin'])
@Controller('admin/academic')
export class AdminAcademicController {
  constructor(
    private readonly queries: AcademicQueries,
    private readonly catalog: ManageCatalog,
    private readonly editor: EditCurriculum,
    private readonly courseMerger: MergeCourses,
  ) {}

  @Post('courses/merge/preview')
  @HttpCode(200)
  @ApiOkResponse({ standardSchema: courseMergePreview })
  previewCourseMerge(
    @Body({ schema: courseMergeInput }) body: z.infer<typeof courseMergeInput>,
  ) {
    return this.courseMerger.preview(body.sourceId, body.destinationId);
  }

  @Post('courses/merge')
  @HttpCode(200)
  @ApiOkResponse({ standardSchema: courseMergePreview })
  mergeCourses(
    @CurrentSession() session: AuthSession,
    @Body({ schema: courseMergeInput }) body: z.infer<typeof courseMergeInput>,
  ) {
    return this.courseMerger.execute(
      body.sourceId,
      body.destinationId,
      session.user.id,
    );
  }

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

  @Get('universities/:university/courses')
  @Throttle({ default: { limit: 60, ttl: 600_000 } })
  @ApiOkResponse({ standardSchema: courseSearchResults })
  searchCourses(
    @Param('university') university: string,
    @Query({ schema: courseSearchQuery })
    query: z.infer<typeof courseSearchQuery>,
  ) {
    return this.queries.searchUniversityCourses(university, query.query, true);
  }

  @Post('curricula/:id/elective-groups')
  @ApiOkResponse({ standardSchema: createdId })
  addGroup(
    @Param('id') id: string,
    @Body({ schema: electiveGroupBody })
    body: z.infer<typeof electiveGroupBody>,
  ) {
    return this.editor.addGroup(id, body);
  }
  @Patch('curricula/:id/elective-groups/:groupId')
  @HttpCode(204)
  @ApiNoContentResponse()
  updateGroup(
    @Param('id') id: string,
    @Param('groupId') groupId: string,
    @Body({ schema: electiveGroupPatch })
    body: z.infer<typeof electiveGroupPatch>,
  ) {
    return this.editor.updateGroup(id, groupId, body);
  }
  @Delete('curricula/:id/elective-groups/:groupId')
  @HttpCode(204)
  @ApiNoContentResponse()
  removeGroup(@Param('id') id: string, @Param('groupId') groupId: string) {
    return this.editor.removeGroup(id, groupId);
  }
  @Put('curricula/:id/entries/:entryId/elective-group')
  @HttpCode(204)
  @ApiNoContentResponse()
  assignGroup(
    @Param('id') id: string,
    @Param('entryId') entryId: string,
    @Body({ schema: assignElectiveGroupBody })
    body: z.infer<typeof assignElectiveGroupBody>,
  ) {
    return this.editor.assignGroup(id, entryId, body.electiveGroupId);
  }
  @Post('curricula/:id/elective-groups/:groupId/options')
  @ApiOkResponse({ standardSchema: optionCreated })
  addOption(
    @Param('id') id: string,
    @Param('groupId') groupId: string,
    @Body({ schema: electiveOptionBody })
    body: z.infer<typeof electiveOptionBody>,
  ) {
    return this.editor.addOption(id, groupId, body);
  }
  @Patch('curricula/:id/elective-groups/:groupId/options/:optionId')
  @HttpCode(204)
  @ApiNoContentResponse()
  updateOption(
    @Param('id') id: string,
    @Param('groupId') groupId: string,
    @Param('optionId') optionId: string,
    @Body({ schema: electiveOptionPatch })
    body: z.infer<typeof electiveOptionPatch>,
  ) {
    return this.editor.updateOption(id, groupId, optionId, body);
  }
  @Delete('curricula/:id/elective-groups/:groupId/options/:optionId')
  @HttpCode(204)
  @ApiNoContentResponse()
  removeOption(
    @Param('id') id: string,
    @Param('groupId') groupId: string,
    @Param('optionId') optionId: string,
  ) {
    return this.editor.removeOption(id, groupId, optionId);
  }
  @Post('curricula/:id/concentrations')
  @ApiOkResponse({ standardSchema: createdId })
  addConcentration(
    @Param('id') id: string,
    @Body({ schema: concentrationBody })
    body: z.infer<typeof concentrationBody>,
  ) {
    return this.editor.addConcentration(id, body);
  }
  @Patch('curricula/:id/concentrations/:concentrationId')
  @HttpCode(204)
  @ApiNoContentResponse()
  updateConcentration(
    @Param('id') id: string,
    @Param('concentrationId') concentrationId: string,
    @Body({ schema: concentrationPatch })
    body: z.infer<typeof concentrationPatch>,
  ) {
    return this.editor.updateConcentration(id, concentrationId, body);
  }
  @Delete('curricula/:id/concentrations/:concentrationId')
  @HttpCode(204)
  @ApiNoContentResponse()
  removeConcentration(
    @Param('id') id: string,
    @Param('concentrationId') concentrationId: string,
  ) {
    return this.editor.removeConcentration(id, concentrationId);
  }
}
