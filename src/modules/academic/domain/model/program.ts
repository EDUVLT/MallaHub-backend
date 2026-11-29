import { Entity } from '../../../../shared/domain/entity.js';
import { Slug } from './slug.js';
import { requiredText } from './text.js';

interface ProgramProps {
  universityId: string;
  slug: Slug;
  name: string;
}

/** Carrera de una universidad. */
export class Program extends Entity<ProgramProps> {
  static create(input: {
    id: string;
    universityId: string;
    name: string;
    slug?: string | null;
  }): Program {
    const name = requiredText(input.name, 'Nombre de la carrera');
    return new Program(input.id, {
      universityId: input.universityId,
      slug: input.slug ? Slug.create(input.slug) : Slug.fromName(name),
      name,
    });
  }

  static restore(id: string, props: ProgramProps): Program {
    return new Program(id, props);
  }

  get universityId(): string {
    return this.props.universityId;
  }
  get slug(): Slug {
    return this.props.slug;
  }
  get name(): string {
    return this.props.name;
  }
}
