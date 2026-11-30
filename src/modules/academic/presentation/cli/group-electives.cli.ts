import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { SharedInfrastructureModule } from '../../../../shared/infrastructure/shared-infrastructure.module.js';
import { AcademicCoreModule } from '../../academic-core.module.js';
import { GroupElectives } from '../../application/use-cases/group-electives.js';

@Module({ imports: [SharedInfrastructureModule, AcademicCoreModule] })
class GroupElectivesCliModule {}

const arg = process.argv[2];
if (!arg || (arg === '--all-drafts' && process.argv.length > 3)) {
  console.error('Uso: academic:group-electives <curriculumId|--all-drafts>');
  process.exitCode = 2;
} else {
  const app = await NestFactory.createApplicationContext(
    GroupElectivesCliModule,
    { logger: ['error', 'warn'] },
  );
  try {
    const useCase = app.get(GroupElectives);
    const result =
      arg === '--all-drafts'
        ? await useCase.allDrafts()
        : [{ curriculumId: arg, groups: await useCase.execute(arg) }];
    for (const row of result)
      console.log(
        `${row.curriculumId}: ${row.groups.length ? row.groups.map((g) => `${g.name} (${g.kind}, ${g.slots} espacios)`).join(', ') : 'sin grupos nuevos'}`,
      );
  } finally {
    await app.close();
  }
}
