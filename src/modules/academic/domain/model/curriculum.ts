import { Entity } from '../../../../shared/domain/entity.js';
import {
  DuplicateCourseInCurriculumError,
  entryNotFound,
  InvalidAcademicDataError,
  InvalidPrerequisiteError,
  OfficialRequiresSourceError,
} from '../errors/academic.errors.js';
import { Slug } from './slug.js';
import { optionalText, optionalUrl, requiredText } from './text.js';

export const CURRICULUM_ORIGINS = ['official', 'community'] as const;
export type CurriculumOrigin = (typeof CURRICULUM_ORIGINS)[number];

export const CURRICULUM_STATUSES = ['draft', 'published'] as const;
export type CurriculumStatus = (typeof CURRICULUM_STATUSES)[number];

export const ENTRY_KINDS = ['required', 'elective'] as const;
export type EntryKind = (typeof ENTRY_KINDS)[number];

export const MAX_TERM = 14;
export const MAX_CREDITS = 30;
/** Tope del requisito de créditos aprobados (una carrera ronda los 200). */
export const MAX_MIN_CREDITS = 400;

/** Aparición de un curso (o de un espacio de electivo) en la malla. */
export interface CurriculumEntry {
  readonly id: string;
  /** null en un espacio de electivo sin curso fijo ("Electivo 1"). */
  readonly courseId: string | null;
  /** Nombre a mostrar: el del curso o el del espacio de electivo. */
  readonly displayName: string;
  readonly label: string | null;
  readonly kind: EntryKind;
  readonly term: number;
  readonly credits: number | null;
  /** Créditos aprobados mínimos para llevarlo (además de los prerrequisitos). */
  readonly minCredits: number | null;
  readonly position: number;
  /** Ids de las entradas de esta misma malla que hay que aprobar antes. */
  readonly prerequisites: readonly string[];
}

interface CurriculumProps {
  programId: string;
  slug: Slug;
  name: string;
  validFrom: number | null;
  origin: CurriculumOrigin;
  sourceUrl: string | null;
  status: CurriculumStatus;
  notes: string | null;
  entries: CurriculumEntry[];
}

export interface NewEntry {
  id: string;
  course: { id: string; name: string } | null;
  label?: string | null;
  kind: EntryKind;
  term: number;
  credits?: number | null;
  minCredits?: number | null;
}

/**
 * Malla curricular (agregado). Sus reglas:
 * - Un curso aparece una sola vez por malla.
 * - Un prerrequisito es otra entrada de la misma malla y de un ciclo **anterior**; esto
 *   también impide los ciclos de dependencias.
 * - Una malla comunitaria solo pasa a oficial por decisión explícita y con la URL del
 *   documento institucional; nunca por acumular aportes.
 */
export class Curriculum extends Entity<CurriculumProps> {
  static create(input: {
    id: string;
    programId: string;
    name: string;
    slug?: string | null;
    validFrom?: number | null;
    notes?: string | null;
  }): Curriculum {
    const name = requiredText(input.name, 'Nombre de la malla');
    const validFrom = Curriculum.checkYear(input.validFrom ?? null);
    return new Curriculum(input.id, {
      programId: input.programId,
      slug: input.slug
        ? Slug.create(input.slug)
        : Slug.fromName(validFrom ? String(validFrom) : name),
      name,
      validFrom,
      origin: 'community',
      sourceUrl: null,
      status: 'draft',
      notes: optionalText(input.notes, 'Notas', 2000),
      entries: [],
    });
  }

  static restore(id: string, props: CurriculumProps): Curriculum {
    return new Curriculum(id, props);
  }

  get programId(): string {
    return this.props.programId;
  }
  get slug(): Slug {
    return this.props.slug;
  }
  get name(): string {
    return this.props.name;
  }
  get validFrom(): number | null {
    return this.props.validFrom;
  }
  get origin(): CurriculumOrigin {
    return this.props.origin;
  }
  get sourceUrl(): string | null {
    return this.props.sourceUrl;
  }
  get status(): CurriculumStatus {
    return this.props.status;
  }
  get notes(): string | null {
    return this.props.notes;
  }
  get entries(): readonly CurriculumEntry[] {
    return this.props.entries;
  }

  entry(entryId: string): CurriculumEntry {
    const found = this.props.entries.find((e) => e.id === entryId);
    if (!found) throw entryNotFound(entryId);
    return found;
  }

  // ── Datos generales ────────────────────────────────────────────────

  updateDetails(patch: {
    name?: string;
    validFrom?: number | null;
    notes?: string | null;
  }): void {
    if (patch.name !== undefined) {
      this.props.name = requiredText(patch.name, 'Nombre de la malla');
    }
    if (patch.validFrom !== undefined) {
      this.props.validFrom = Curriculum.checkYear(patch.validFrom);
    }
    if (patch.notes !== undefined) {
      this.props.notes = optionalText(patch.notes, 'Notas', 2000);
    }
  }

  setOrigin(origin: CurriculumOrigin, sourceUrl?: string | null): void {
    const url = optionalUrl(sourceUrl ?? this.props.sourceUrl, 'Fuente');
    if (origin === 'official' && !url) throw new OfficialRequiresSourceError();
    this.props.origin = origin;
    this.props.sourceUrl = url;
  }

  publish(): void {
    if (this.props.entries.length === 0) {
      throw new InvalidAcademicDataError(
        'No se puede publicar una malla sin cursos',
      );
    }
    this.props.status = 'published';
  }

  unpublish(): void {
    this.props.status = 'draft';
  }

  // ── Cursos de la malla ─────────────────────────────────────────────

  addEntry(input: NewEntry): CurriculumEntry {
    const label = optionalText(input.label, 'Nombre del espacio', 80);
    if (!input.course && !label) {
      throw new InvalidAcademicDataError(
        'Indica el curso o, para un electivo sin curso fijo, el nombre del espacio',
      );
    }
    if (!input.course && input.kind === 'required') {
      throw new InvalidAcademicDataError(
        'Un curso obligatorio necesita un curso concreto',
      );
    }
    if (
      input.course &&
      this.props.entries.some((e) => e.courseId === input.course?.id)
    ) {
      throw new DuplicateCourseInCurriculumError(input.course.name);
    }

    const term = Curriculum.checkTerm(input.term);
    const entry: CurriculumEntry = {
      id: input.id,
      courseId: input.course?.id ?? null,
      displayName: input.course?.name ?? (label as string),
      label: input.course ? null : label,
      kind: input.kind,
      term,
      credits: Curriculum.checkCredits(input.credits ?? null),
      minCredits: Curriculum.checkMinCredits(input.minCredits ?? null),
      position: this.props.entries.filter((e) => e.term === term).length,
      prerequisites: [],
    };
    this.props.entries.push(entry);
    return entry;
  }

  updateEntry(
    entryId: string,
    patch: {
      term?: number;
      credits?: number | null;
      minCredits?: number | null;
      kind?: EntryKind;
    },
  ): void {
    const current = this.entry(entryId);
    const term =
      patch.term === undefined
        ? current.term
        : Curriculum.checkTerm(patch.term);
    const kind = patch.kind ?? current.kind;
    if (kind === 'required' && current.courseId === null) {
      throw new InvalidAcademicDataError(
        'Un espacio de electivo sin curso no puede ser obligatorio',
      );
    }

    if (term !== current.term) {
      for (const id of current.prerequisites) {
        const required = this.entry(id);
        if (required.term >= term) {
          throw new InvalidPrerequisiteError(
            `No se puede mover a ciclo ${term}: su prerrequisito "${required.displayName}" está en el ciclo ${required.term}`,
          );
        }
      }
      for (const dependent of this.dependentsOf(entryId)) {
        if (dependent.term <= term) {
          throw new InvalidPrerequisiteError(
            `No se puede mover a ciclo ${term}: "${dependent.displayName}" (ciclo ${dependent.term}) lo tiene como prerrequisito`,
          );
        }
      }
    }

    this.replaceEntry({
      ...current,
      term,
      kind,
      credits:
        patch.credits === undefined
          ? current.credits
          : Curriculum.checkCredits(patch.credits),
      minCredits:
        patch.minCredits === undefined
          ? current.minCredits
          : Curriculum.checkMinCredits(patch.minCredits),
    });
  }

  removeEntry(entryId: string): void {
    this.entry(entryId);
    this.props.entries = this.props.entries
      .filter((e) => e.id !== entryId)
      .map((e) =>
        e.prerequisites.includes(entryId)
          ? {
              ...e,
              prerequisites: e.prerequisites.filter((id) => id !== entryId),
            }
          : e,
      );
  }

  setPrerequisites(entryId: string, requiredIds: readonly string[]): void {
    const entry = this.entry(entryId);
    const unique = [...new Set(requiredIds)];
    for (const id of unique) {
      if (id === entryId) {
        throw new InvalidPrerequisiteError(
          `"${entry.displayName}" no puede ser prerrequisito de sí mismo`,
        );
      }
      const required = this.entry(id);
      if (required.term >= entry.term) {
        throw new InvalidPrerequisiteError(
          `"${required.displayName}" (ciclo ${required.term}) no puede ser prerrequisito de "${entry.displayName}" (ciclo ${entry.term}): debe estar en un ciclo anterior`,
        );
      }
    }
    this.replaceEntry({ ...entry, prerequisites: unique });
  }

  /** Entradas que tienen a `entryId` como prerrequisito. */
  dependentsOf(entryId: string): CurriculumEntry[] {
    return this.props.entries.filter((e) => e.prerequisites.includes(entryId));
  }

  // ── Internos ───────────────────────────────────────────────────────

  private replaceEntry(next: CurriculumEntry): void {
    this.props.entries = this.props.entries.map((e) =>
      e.id === next.id ? next : e,
    );
  }

  private static checkTerm(term: number): number {
    if (!Number.isInteger(term) || term < 1 || term > MAX_TERM) {
      throw new InvalidAcademicDataError(
        `El ciclo debe ser un número entre 1 y ${MAX_TERM}`,
      );
    }
    return term;
  }

  private static checkCredits(credits: number | null): number | null {
    if (credits === null) return null;
    if (!Number.isInteger(credits) || credits < 0 || credits > MAX_CREDITS) {
      throw new InvalidAcademicDataError(
        `Los créditos deben ser un número entre 0 y ${MAX_CREDITS}`,
      );
    }
    return credits;
  }

  private static checkMinCredits(value: number | null): number | null {
    if (value === null) return null;
    if (!Number.isInteger(value) || value < 1 || value > MAX_MIN_CREDITS) {
      throw new InvalidAcademicDataError(
        `Los créditos mínimos deben ser un número entre 1 y ${MAX_MIN_CREDITS}`,
      );
    }
    return value;
  }

  private static checkYear(year: number | null): number | null {
    if (year === null) return null;
    if (!Number.isInteger(year) || year < 1900 || year > 2100) {
      throw new InvalidAcademicDataError('El año de vigencia no es válido');
    }
    return year;
  }
}
