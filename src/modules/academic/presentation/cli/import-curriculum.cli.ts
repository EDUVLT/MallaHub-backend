/**
 * Importa una malla completa desde un archivo JSON (formato: CurriculumImport).
 *
 *   pnpm academic:import data/curricula/utec-ciencia-de-la-computacion-2021.json
 *
 * En producción, el archivo entra por la entrada estándar ("-"):
 *   docker compose -f docker-compose.prod.yml run --rm -T api \
 *     node dist/modules/academic/presentation/cli/import-curriculum.cli.js - < archivo.json
 */
import { readFileSync } from 'node:fs';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DomainError } from '../../../../shared/domain/domain-error.js';
import { SharedInfrastructureModule } from '../../../../shared/infrastructure/shared-infrastructure.module.js';
import { AcademicCoreModule } from '../../academic-core.module.js';
import {
  type CurriculumImport,
  ImportCurriculum,
} from '../../application/use-cases/import-curriculum.js';

@Module({ imports: [SharedInfrastructureModule, AcademicCoreModule] })
class ImportCurriculumCliModule {}

async function main(): Promise<number> {
  const [file] = process.argv.slice(2);
  if (!file) {
    console.error('Uso: academic:import <archivo.json | ->');
    return 2;
  }

  let data: CurriculumImport;
  try {
    data = JSON.parse(readFileSync(file === '-' ? 0 : file, 'utf8'));
  } catch (error) {
    console.error(`✖ No se pudo leer el archivo: ${(error as Error).message}`);
    return 2;
  }

  const app = await NestFactory.createApplicationContext(
    ImportCurriculumCliModule,
    {
      logger: ['error', 'warn'],
    },
  );
  try {
    const r = await app.get(ImportCurriculum).execute(data);
    console.log(
      [
        `✔ Malla importada: ${r.courses} cursos, ${r.prerequisites} prerrequisitos`,
        `  universidad ${r.universityCreated ? 'creada' : 'existente'}, carrera ${r.programCreated ? 'creada' : 'existente'}`,
        `  ${r.url}  (id ${r.curriculumId})`,
      ].join('\n'),
    );
    return 0;
  } catch (error) {
    if (error instanceof DomainError) {
      console.error(`✖ ${error.message}`);
      return 1;
    }
    throw error;
  } finally {
    await app.close();
  }
}

process.exitCode = await main();
