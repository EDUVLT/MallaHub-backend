import type { Resource } from '../model/resource.js';

export abstract class ResourceRepository {
  abstract findById(id: string): Promise<Resource | null>;
  abstract save(resource: Resource): Promise<void>;
  abstract delete(id: string): Promise<void>;
}
