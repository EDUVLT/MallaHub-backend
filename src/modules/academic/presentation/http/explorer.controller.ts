import { Controller, Get, Param, Query } from '@nestjs/common';
import type { z } from 'zod';
import { ApiNotFoundResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../../identity/index.js';
import { AcademicQueries } from '../../application/ports/academic-queries.js';
import {
  courseNotFound,
  curriculumNotFound,
} from '../../domain/errors/academic.errors.js';
import {
  courseView,
  courseSearchQuery,
  courseSearchResults,
  curriculumView,
  searchQuery,
  searchResults,
  universityList,
} from './academic.schemas.js';

/** Explorador académico público: solo muestra mallas publicadas. */
@ApiTags('academic')
@Public()
@Controller('academic')
export class ExplorerController {
  constructor(private readonly queries: AcademicQueries) {}

  /** Busca universidades, carreras y cursos de mallas publicadas (sin distinguir tildes). */
  @Get('search')
  @ApiOkResponse({ standardSchema: searchResults })
  search(@Query({ schema: searchQuery }) query: z.infer<typeof searchQuery>) {
    return this.queries.search(query);
  }

  /** Universidades con sus carreras y mallas publicadas. */
  @Get('universities')
  @ApiOkResponse({ standardSchema: universityList })
  universities() {
    return this.queries.listUniversities({ includeDrafts: false });
  }

  @Get('universities/:university/courses')
  @Throttle({ default: { limit: 60, ttl: 600_000 } })
  @ApiOkResponse({ standardSchema: courseSearchResults })
  searchCourses(
    @Param('university') university: string,
    @Query({ schema: courseSearchQuery })
    query: z.infer<typeof courseSearchQuery>,
  ) {
    return this.queries.searchUniversityCourses(university, query.query, false);
  }

  /** Malla publicada completa: cursos por ciclo y prerrequisitos. */
  @Get('universities/:university/programs/:program/curricula/:curriculum')
  @ApiOkResponse({ standardSchema: curriculumView })
  @ApiNotFoundResponse({ description: 'No existe o no está publicada' })
  async curriculum(
    @Param('university') university: string,
    @Param('program') program: string,
    @Param('curriculum') curriculum: string,
  ) {
    const view = await this.queries.getCurriculum(
      { university, program, curriculum },
      { includeDrafts: false },
    );
    if (!view)
      throw curriculumNotFound(`${university}/${program}/${curriculum}`);
    return view;
  }

  /** Ficha de un curso y las mallas publicadas en las que aparece. */
  @Get('courses/:id')
  @ApiOkResponse({ standardSchema: courseView })
  @ApiNotFoundResponse()
  async course(@Param('id') id: string) {
    const view = await this.queries.getCourse(id, { includeDrafts: false });
    if (!view) throw courseNotFound(id);
    return view;
  }
}
