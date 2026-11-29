import { ValueObject } from '../../../../shared/domain/value-object.js';
import { InvalidAcademicDataError } from '../errors/academic.errors.js';

const PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Identificador legible para URLs: `ciencia-de-la-computacion`, `2021`. */
export class Slug extends ValueObject<string> {
  static create(raw: string): Slug {
    const value = raw.trim().toLowerCase();
    if (value.length === 0 || value.length > 80 || !PATTERN.test(value)) {
      throw new InvalidAcademicDataError(
        `"${raw}" no es un identificador válido (minúsculas, números y guiones)`,
      );
    }
    return new Slug(value);
  }

  /** "Ciencia de la Computación" → "ciencia-de-la-computacion". */
  static fromName(name: string): Slug {
    const value = name
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80)
      .replace(/-+$/g, '');
    return Slug.create(value);
  }
}
