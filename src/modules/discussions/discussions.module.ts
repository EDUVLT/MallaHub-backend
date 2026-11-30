import { Module } from '@nestjs/common';
import { DiscussionsCoreModule } from './discussions-core.module.js';
import { DiscussionsController } from './presentation/http/discussions.controller.js';

/** Debates por curso: temas con respuestas planas, publicados al instante. */
@Module({
  imports: [DiscussionsCoreModule],
  controllers: [DiscussionsController],
})
export class DiscussionsModule {}
