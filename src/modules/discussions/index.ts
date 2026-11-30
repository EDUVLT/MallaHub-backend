/**
 * API pública del módulo discussions. Otros módulos importan solo desde aquí.
 */
export { DiscussionsModule } from './discussions.module.js';
export { DiscussionsCoreModule } from './discussions-core.module.js';
export {
  DiscussionQueries,
  type PostRef,
} from './application/ports/discussion-queries.js';
export {
  RemovePost,
  type RemovedPost,
} from './application/use-cases/discussions.js';
