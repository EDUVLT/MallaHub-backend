/**
 * API pública del módulo resources. Otros módulos importan solo desde aquí.
 */
export { ResourcesModule } from './resources.module.js';
export { ResourcesCoreModule } from './resources-core.module.js';
export {
  ReviewResource,
  type ReviewedResource,
} from './application/use-cases/review.js';
export {
  ResourceQueries,
  type ResourceRef,
  type ReviewItem,
  type ReviewStats,
} from './application/ports/resource-queries.js';
export { reviewQueue } from './presentation/http/resources.schemas.js';
