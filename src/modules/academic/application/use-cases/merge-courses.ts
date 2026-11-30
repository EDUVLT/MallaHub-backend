import { CourseMergeRepository } from '../ports/course-merge.js';

export class MergeCourses {
  constructor(private readonly repository: CourseMergeRepository) {}

  preview(sourceId: string, destinationId: string) {
    return this.repository.preview(sourceId, destinationId);
  }

  execute(sourceId: string, destinationId: string, actorId: string) {
    return this.repository.merge(sourceId, destinationId, actorId);
  }
}
