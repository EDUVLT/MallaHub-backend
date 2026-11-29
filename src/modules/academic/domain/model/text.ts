import { InvalidAcademicDataError } from '../errors/academic.errors.js';

/** Texto obligatorio sin espacios sobrantes y con un largo máximo. */
export function requiredText(raw: string, field: string, max = 200): string {
  const value = raw.trim().replace(/\s+/g, ' ');
  if (value.length === 0) {
    throw new InvalidAcademicDataError(`${field}: no puede estar vacío`);
  }
  if (value.length > max) {
    throw new InvalidAcademicDataError(`${field}: máximo ${max} caracteres`);
  }
  return value;
}

/** Igual que requiredText, pero vacío → null. */
export function optionalText(
  raw: string | null | undefined,
  field: string,
  max = 200,
): string | null {
  if (raw == null || raw.trim() === '') return null;
  return requiredText(raw, field, max);
}

/** URL http(s) opcional. */
export function optionalUrl(
  raw: string | null | undefined,
  field: string,
): string | null {
  const value = optionalText(raw, field, 500);
  if (value === null) return null;
  try {
    const url = new URL(value);
    if (url.protocol === 'http:' || url.protocol === 'https:') return value;
  } catch {
    // se informa abajo
  }
  throw new InvalidAcademicDataError(`${field}: debe ser una URL http(s)`);
}
