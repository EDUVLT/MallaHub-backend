import { describe, expect, it } from 'vitest';
import {
  DuplicateCourseInCurriculumError,
  InvalidAcademicDataError,
  InvalidPrerequisiteError,
  OfficialRequiresSourceError,
} from '../errors/academic.errors.js';
import { Curriculum } from './curriculum.js';
import { Slug } from './slug.js';

let n = 0;
const id = () => `e${++n}`;

function malla() {
  const c = Curriculum.create({
    id: 'c1',
    programId: 'p1',
    name: 'Malla 2021',
    validFrom: 2021,
  });
  const p1 = c.addEntry({
    id: id(),
    course: { id: 'prog1', name: 'Programación I' },
    kind: 'required',
    term: 1,
  });
  const p2 = c.addEntry({
    id: id(),
    course: { id: 'prog2', name: 'Programación II' },
    kind: 'required',
    term: 2,
  });
  const p3 = c.addEntry({
    id: id(),
    course: { id: 'prog3', name: 'Programación III' },
    kind: 'required',
    term: 3,
  });
  return { c, p1, p2, p3 };
}

describe('Slug', () => {
  it('se deriva del nombre sin tildes', () => {
    expect(Slug.fromName('Ciencia de la Computación').value).toBe(
      'ciencia-de-la-computacion',
    );
  });
  it('rechaza caracteres inválidos', () => {
    expect(() => Slug.create('hola mundo')).toThrow(InvalidAcademicDataError);
  });
});

describe('Curriculum', () => {
  it('nace como borrador comunitario con slug del año', () => {
    const { c } = malla();
    expect(c.status).toBe('draft');
    expect(c.origin).toBe('community');
    expect(c.slug.value).toBe('2021');
  });

  it('no admite el mismo curso dos veces', () => {
    const { c } = malla();
    expect(() =>
      c.addEntry({
        id: id(),
        course: { id: 'prog1', name: 'Programación I' },
        kind: 'required',
        term: 4,
      }),
    ).toThrow(DuplicateCourseInCurriculumError);
  });

  it('acepta espacios de electivo sin curso, pero no obligatorios sin curso', () => {
    const { c } = malla();
    const slot = c.addEntry({
      id: id(),
      course: null,
      label: 'Electivo 1',
      kind: 'elective',
      term: 7,
    });
    expect(slot.displayName).toBe('Electivo 1');
    expect(() =>
      c.addEntry({
        id: id(),
        course: null,
        label: 'X',
        kind: 'required',
        term: 7,
      }),
    ).toThrow(InvalidAcademicDataError);
  });

  it('valida ciclo y créditos', () => {
    const { c } = malla();
    const base = { id: id(), kind: 'required' as const };
    expect(() =>
      c.addEntry({ ...base, course: { id: 'a', name: 'A' }, term: 0 }),
    ).toThrow(InvalidAcademicDataError);
    expect(() =>
      c.addEntry({
        ...base,
        course: { id: 'b', name: 'B' },
        term: 1,
        credits: -1,
      }),
    ).toThrow(InvalidAcademicDataError);
  });

  it('prerrequisitos: solo de ciclos anteriores, nunca sí mismo', () => {
    const { c, p1, p2, p3 } = malla();
    c.setPrerequisites(p2.id, [p1.id, p1.id]);
    expect(c.entry(p2.id).prerequisites).toEqual([p1.id]);

    expect(() => c.setPrerequisites(p2.id, [p2.id])).toThrow(
      InvalidPrerequisiteError,
    );
    // Esto también evita ciclos: p1 → p2 → p1 es imposible.
    expect(() => c.setPrerequisites(p1.id, [p2.id])).toThrow(
      InvalidPrerequisiteError,
    );
    expect(() => c.setPrerequisites(p2.id, [p3.id])).toThrow(
      InvalidPrerequisiteError,
    );
    expect(() => c.setPrerequisites(p2.id, ['no-existe'])).toThrow();
  });

  it('no deja mover un curso si rompe sus prerrequisitos', () => {
    const { c, p1, p2, p3 } = malla();
    c.setPrerequisites(p2.id, [p1.id]);
    c.setPrerequisites(p3.id, [p2.id]);
    expect(() => c.updateEntry(p2.id, { term: 1 })).toThrow(
      InvalidPrerequisiteError,
    );
    expect(() => c.updateEntry(p2.id, { term: 3 })).toThrow(
      InvalidPrerequisiteError,
    );
    c.updateEntry(p3.id, { term: 5, credits: 4 });
    expect(c.entry(p3.id)).toMatchObject({ term: 5, credits: 4 });
  });

  it('créditos mínimos aprobados: opcional, entero positivo', () => {
    const { c, p3 } = malla();
    c.updateEntry(p3.id, { minCredits: 60 });
    expect(c.entry(p3.id).minCredits).toBe(60);
    c.updateEntry(p3.id, { minCredits: null });
    expect(c.entry(p3.id).minCredits).toBeNull();
    expect(() => c.updateEntry(p3.id, { minCredits: 0 })).toThrow(
      InvalidAcademicDataError,
    );
  });

  it('quitar un curso lo quita de los prerrequisitos de otros', () => {
    const { c, p1, p2 } = malla();
    c.setPrerequisites(p2.id, [p1.id]);
    c.removeEntry(p1.id);
    expect(c.entry(p2.id).prerequisites).toEqual([]);
    expect(c.dependentsOf(p1.id)).toEqual([]);
  });

  it('oficial solo con fuente; publicar exige cursos', () => {
    const empty = Curriculum.create({ id: 'x', programId: 'p', name: 'Vacía' });
    expect(() => empty.publish()).toThrow(InvalidAcademicDataError);
    expect(() => empty.setOrigin('official')).toThrow(
      OfficialRequiresSourceError,
    );
    empty.setOrigin('official', 'https://utec.edu.pe/malla.pdf');
    expect(empty.origin).toBe('official');

    const { c } = malla();
    c.publish();
    expect(c.status).toBe('published');
  });
});
