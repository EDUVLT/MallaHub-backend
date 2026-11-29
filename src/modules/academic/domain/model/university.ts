import { Entity } from '../../../../shared/domain/entity.js';
import { InvalidAcademicDataError } from '../errors/academic.errors.js';
import { Slug } from './slug.js';
import { optionalText, optionalUrl, requiredText } from './text.js';

interface UniversityProps {
  slug: Slug;
  name: string;
  shortName: string | null;
  countryCode: string;
  website: string | null;
}

export class University extends Entity<UniversityProps> {
  static create(input: {
    id: string;
    name: string;
    shortName?: string | null;
    countryCode: string;
    website?: string | null;
    slug?: string | null;
  }): University {
    const name = requiredText(input.name, 'Nombre');
    const shortName = optionalText(input.shortName, 'Siglas', 20);
    const countryCode = input.countryCode.trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(countryCode)) {
      throw new InvalidAcademicDataError(
        `"${input.countryCode}" no es un código de país ISO de 2 letras`,
      );
    }
    return new University(input.id, {
      // Las siglas dan URLs más cortas: /universidades/utec
      slug: input.slug
        ? Slug.create(input.slug)
        : Slug.fromName(shortName ?? name),
      name,
      shortName,
      countryCode,
      website: optionalUrl(input.website, 'Sitio web'),
    });
  }

  static restore(id: string, props: UniversityProps): University {
    return new University(id, props);
  }

  get slug(): Slug {
    return this.props.slug;
  }
  get name(): string {
    return this.props.name;
  }
  get shortName(): string | null {
    return this.props.shortName;
  }
  get countryCode(): string {
    return this.props.countryCode;
  }
  get website(): string | null {
    return this.props.website;
  }
}
