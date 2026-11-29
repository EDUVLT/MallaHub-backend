import { Entity } from '../../../../shared/domain/entity.js';
import { optionalText, requiredText } from './text.js';

interface CourseProps {
  universityId: string;
  code: string | null;
  name: string;
  description: string | null;
}

/**
 * Curso como concepto de una universidad ("Programación II"), separado de su aparición en
 * una malla: así el mismo curso se reutiliza entre versiones curriculares.
 */
export class Course extends Entity<CourseProps> {
  static create(input: {
    id: string;
    universityId: string;
    name: string;
    code?: string | null;
    description?: string | null;
  }): Course {
    return new Course(input.id, {
      universityId: input.universityId,
      name: requiredText(input.name, 'Nombre del curso'),
      code: Course.normalizeCode(input.code),
      description: optionalText(input.description, 'Descripción', 4000),
    });
  }

  static restore(id: string, props: CourseProps): Course {
    return new Course(id, props);
  }

  static normalizeCode(raw: string | null | undefined): string | null {
    const code = optionalText(raw, 'Código', 20);
    return code ? code.toUpperCase().replace(/\s+/g, '') : null;
  }

  get universityId(): string {
    return this.props.universityId;
  }
  get code(): string | null {
    return this.props.code;
  }
  get name(): string {
    return this.props.name;
  }
  get description(): string | null {
    return this.props.description;
  }

  update(patch: {
    name?: string;
    code?: string | null;
    description?: string | null;
  }): void {
    if (patch.name !== undefined) {
      this.props.name = requiredText(patch.name, 'Nombre del curso');
    }
    if (patch.code !== undefined) {
      this.props.code = Course.normalizeCode(patch.code);
    }
    if (patch.description !== undefined) {
      this.props.description = optionalText(
        patch.description,
        'Descripción',
        4000,
      );
    }
  }
}
