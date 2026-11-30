import type { IdGenerator } from '../../../../shared/domain/id-generator.js';
import { curriculumNotFound } from '../../domain/errors/academic.errors.js';
import type { CurriculumRepository } from '../../domain/ports/repositories.js';

const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es')
    .trim();
export const electiveGroupName = (label: string) =>
  label
    .trim()
    .replace(/\s+(?:X|IX|VIII|VII|VI|V|IV|III|II|I|\d+)$/i, '')
    .trim();

export class GroupElectives {
  constructor(
    private readonly curricula: CurriculumRepository,
    private readonly ids: IdGenerator,
  ) {}

  async execute(
    curriculumId: string,
  ): Promise<{ name: string; kind: 'restricted' | 'free'; slots: number }[]> {
    const curriculum = await this.curricula.findById(curriculumId);
    if (!curriculum) throw curriculumNotFound(curriculumId);
    const created: {
      name: string;
      kind: 'restricted' | 'free';
      slots: number;
    }[] = [];
    for (const slot of curriculum.entries.filter(
      (e) => e.kind === 'elective' && e.courseId === null && e.label,
    )) {
      const name = electiveGroupName(slot.label!);
      const key = normalize(name);
      let group = curriculum.electiveGroups.find(
        (g) => normalize(g.name) === key,
      );
      if (!group) {
        const kind = key.includes('libre') ? 'free' : 'restricted';
        curriculum.addGroup({ id: this.ids.next(), name, kind });
        group = curriculum.electiveGroups.at(-1)!;
        created.push({ name, kind, slots: 0 });
      }
      if (slot.electiveGroupId !== group.id) {
        curriculum.assignGroup(slot.id, group.id);
        const item = created.find((x) => normalize(x.name) === key);
        if (item) item.slots++;
      }
    }
    await this.curricula.save(curriculum);
    return created;
  }

  async allDrafts(): Promise<
    {
      curriculumId: string;
      groups: Awaited<ReturnType<GroupElectives['execute']>>;
    }[]
  > {
    const result = [];
    for (const curriculumId of await this.curricula.listDraftIds())
      result.push({ curriculumId, groups: await this.execute(curriculumId) });
    return result;
  }
}
