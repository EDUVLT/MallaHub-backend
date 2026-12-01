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
  it('normaliza y reserva el código por malla al crear o editar entradas', () => {
    const { c, p1, p2 } = malla();
    c.updateEntry(p1.id, { code: ' cs 3026 ' });
    expect(c.entries.find((entry) => entry.id === p1.id)?.code).toBe('CS3026');
    expect(() => c.updateEntry(p2.id, { code: 'cs3026' })).toThrow(
      InvalidAcademicDataError,
    );
    expect(() =>
      c.addEntry({
        id: id(),
        course: { id: 'otro', name: 'Otro' },
        code: 'CS 3026',
        kind: 'required',
        term: 3,
      }),
    ).toThrow(InvalidAcademicDataError);
    c.updateEntry(p1.id, { code: null });
    c.updateEntry(p2.id, { code: 'cs3026' });
    expect(c.entries.find((entry) => entry.id === p2.id)?.code).toBe('CS3026');
  });
  it('mantiene nombres de grupos únicos y desagrupa al borrarlos', () => {
    const { c } = malla();
    const slot = c.addEntry({
      id: id(),
      course: null,
      label: 'Electivo libre I',
      kind: 'elective',
      term: 4,
    });
    c.addGroup({ id: 'g1', name: 'Electivo libre', kind: 'free' });
    expect(() =>
      c.addGroup({ id: 'g2', name: 'ELECTIVO LIBRE', kind: 'free' }),
    ).toThrow(InvalidAcademicDataError);
    c.assignGroup(slot.id, 'g1');
    expect(c.entry(slot.id).electiveGroupId).toBe('g1');
    c.removeGroup('g1');
    expect(c.entry(slot.id).electiveGroupId).toBeNull();
  });

  it('valida curso, prerrequisitos y pertenencia de espacios electivos', () => {
    const { c, p1 } = malla();
    const slot = c.addEntry({
      id: id(),
      course: null,
      label: 'Electivo de Carrera I',
      kind: 'elective',
      term: 4,
    });
    c.addGroup({ id: 'g1', name: 'Electivo de Carrera', kind: 'restricted' });
    expect(() => c.assignGroup(slot.id, 'grupo-ajeno')).toThrow(
      InvalidAcademicDataError,
    );
    expect(() => c.assignGroup(p1.id, 'g1')).toThrow(InvalidAcademicDataError);
    expect(() => c.addOption('g1', { id: 'o1', courseId: 'prog1' })).toThrow(
      InvalidAcademicDataError,
    );
    expect(() =>
      c.addOption('g1', {
        id: 'o1',
        courseId: 'nuevo',
        requires: ['fila-ajena'],
      }),
    ).toThrow();
    c.addOption('g1', { id: 'o1', courseId: 'nuevo', requires: [p1.id] });
    expect(() => c.addOption('g1', { id: 'o2', courseId: 'nuevo' })).toThrow(
      InvalidAcademicDataError,
    );
  });

  it('solo admite cursos de la malla o sus opciones en concentraciones', () => {
    const { c, p1 } = malla();
    expect(() =>
      c.addConcentration({
        id: 'x',
        name: 'Datos',
        description: null,
        requiredCredits: 12,
        courseIds: ['ajeno'],
      }),
    ).toThrow(InvalidAcademicDataError);
    c.addConcentration({
      id: 'x',
      name: 'Datos',
      description: null,
      requiredCredits: 12,
      courseIds: [p1.courseId!],
    });
    expect(c.concentrations[0].name).toBe('Datos');
  });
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
