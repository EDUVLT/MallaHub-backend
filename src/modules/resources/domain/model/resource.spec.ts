import {
  InvalidResourceError,
  InvalidResourceStateError,
  LicenseNotAllowedError,
} from '../errors/resource.errors.js';
import { autoApproves, canContribute, canModerate } from './contributor.js';
import { fileSpec, matchesSignature } from './file-type.js';
import { type NewResource, Resource } from './resource.js';

const now = new Date('2026-11-29T12:00:00Z');
const pdf = { key: 'r1.pdf', spec: fileSpec('apuntes.pdf', 1000, 20e6) };

function make(overrides: Partial<NewResource> = {}) {
  return Resource.create({
    id: 'r1',
    courseId: 'c1',
    uploaderId: 'u1',
    kind: 'notes',
    title: 'Apuntes de recursión',
    authorship: 'own',
    license: 'cc-by-4.0',
    file: pdf,
    now,
    ...overrides,
  });
}

describe('Resource', () => {
  it('apuntes propios con licencia abierta: esperan el archivo y luego revisión', () => {
    const r = make();
    expect(r.status).toBe('uploading');
    r.confirmUpload();
    expect(r.status).toBe('pending');
    r.approve('mod', now);
    expect(r.status).toBe('approved');
  });

  it('la licencia es obligatoria y abierta para material propio o de terceros', () => {
    expect(() => make({ license: null })).toThrow(LicenseNotAllowedError);
    expect(() => make({ license: 'institutional' })).toThrow(
      LicenseNotAllowedError,
    );
    expect(() =>
      make({ authorship: 'third_party', license: 'cc-by-sa-4.0' }),
    ).toThrow(/autor y la fuente/);
    expect(
      make({
        authorship: 'third_party',
        license: 'cc-by-sa-4.0',
        authorName: 'Ana Pérez',
        source: 'https://ejemplo.org/libro',
      }).snapshot().license,
    ).toBe('cc-by-sa-4.0');
  });

  it('el sílabo es institucional (con fuente) y no material propio', () => {
    expect(() => make({ kind: 'syllabus' })).toThrow(LicenseNotAllowedError);
    expect(() => make({ kind: 'syllabus', authorship: 'institution' })).toThrow(
      /fuente/,
    );
    const syllabus = make({
      kind: 'syllabus',
      authorship: 'institution',
      source: 'Canvas UTEC 2025-1',
      license: 'cc-by-4.0',
    });
    // La licencia la decide la procedencia, no lo que mande el cliente.
    expect(syllabus.snapshot().license).toBe('institutional');
  });

  it('solo los sílabos pueden ser documento institucional (una PPT de clase no)', () => {
    expect(() =>
      make({ kind: 'slides', authorship: 'institution', source: 'Canvas' }),
    ).toThrow(/permiso/);
  });

  it('el material del docente exige su nombre y cómo dio permiso', () => {
    const base = { kind: 'slides', authorship: 'instructor' } as const;
    expect(() => make(base)).toThrow(LicenseNotAllowedError);
    expect(() =>
      make({ ...base, instructorName: 'Prof. Ruiz', permissionEvidence: 'sí' }),
    ).toThrow(/cómo consta/);
    const ok = make({
      ...base,
      instructorName: 'Prof. Ruiz',
      permissionEvidence: 'Correo del 12/03/2025 autorizando compartirlas',
    });
    expect(ok.snapshot().license).toBe('instructor-permission');
  });

  it('un enlace no lleva archivo ni licencia y queda pendiente de inmediato', () => {
    const link = (over: Parameters<typeof make>[0]) =>
      make({
        authorship: 'external',
        url: 'https://visualgo.net',
        file: null,
        license: null,
        ...over,
      });
    const tool = link({ kind: 'tool' });
    expect(tool.status).toBe('pending');
    expect(tool.snapshot()).toMatchObject({
      kind: 'tool',
      authorship: 'external',
      license: null,
      url: 'https://visualgo.net',
    });
    expect(() => link({ url: 'ftp://x' })).toThrow(InvalidResourceError);
    expect(() => link({ url: null })).toThrow(/Enlace/);
    expect(() => link({ file: pdf })).toThrow(/no lleva archivo/);
    expect(() => make({ file: null })).toThrow(/Falta el archivo/);
  });

  it('cualquier tipo puede ser un enlace: el tipo dice qué es', () => {
    for (const kind of ['video', 'slides', 'syllabus', 'bibliography']) {
      const r = make({
        kind,
        authorship: 'external',
        url: 'https://www.youtube.com/playlist?list=PL123',
        file: null,
      });
      expect(r.snapshot()).toMatchObject({ kind, file: null, license: null });
    }
    expect(() => make({ kind: 'link' })).toThrow(/Tipo de recurso/);
  });

  it('un archivo no guarda la URL aunque llegue', () => {
    expect(make({ url: 'https://a.b' }).snapshot().url).toBeNull();
  });

  it('valida período y título', () => {
    expect(() => make({ period: '2025/1' })).toThrow(/año-ciclo/);
    expect(make({ period: '2025-1' }).snapshot().period).toBe('2025-1');
    expect(() => make({ title: 'ab' })).toThrow(/mínimo 3/);
  });

  it('solo se revisa lo pendiente y el rechazo lleva motivo', () => {
    const r = make();
    expect(() => r.approve('mod', now)).toThrow(InvalidResourceStateError);
    r.confirmUpload();
    expect(() => r.reject('mod', '', now)).toThrow(/mínimo 5/);
    r.reject('mod', 'Falta indicar la fuente', now);
    expect(r.status).toBe('rejected');
    expect(r.review?.note).toBe('Falta indicar la fuente');
  });

  it('antes de aprobarse solo lo ven quien lo subió y quien modera', () => {
    const r = make();
    r.confirmUpload();
    expect(r.isVisibleTo(null)).toBe(false);
    expect(r.isVisibleTo({ id: 'otro', canModerate: false })).toBe(false);
    expect(r.isVisibleTo({ id: 'u1', canModerate: false })).toBe(true);
    expect(r.isVisibleTo({ id: 'mod', canModerate: true })).toBe(true);
    r.approve('mod', now);
    expect(r.isVisibleTo(null)).toBe(true);
  });
});

describe('archivos', () => {
  it('acepta solo formatos conocidos y hasta el tamaño máximo', () => {
    expect(fileSpec('Tarea 1.PDF', 10, 100).contentType).toBe(
      'application/pdf',
    );
    expect(() => fileSpec('virus.exe', 10, 100)).toThrow(/Formato/);
    expect(() => fileSpec('a.pdf', 0, 100)).toThrow(/vacío/);
    expect(() => fileSpec('a.pdf', 101, 100)).toThrow(/máximo/);
  });

  it('reconoce el formato real por sus primeros bytes', () => {
    const bytes = (s: string) => new Uint8Array(Buffer.from(s, 'latin1'));
    expect(matchesSignature('application/pdf', bytes('%PDF-1.7'))).toBe(true);
    expect(matchesSignature('application/pdf', bytes('MZ\x90\x00'))).toBe(
      false,
    );
    expect(
      matchesSignature(
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        bytes('PK\x03\x04'),
      ),
    ).toBe(true);
    expect(matchesSignature('image/webp', bytes('RIFF\0\0\0\0WEBP'))).toBe(
      true,
    );
  });
});

describe('política de aportes', () => {
  const user = { id: 'u', role: 'user', isVerifiedStudent: false } as const;
  it('aportan estudiantes verificados y moderación; revisan moderación', () => {
    expect(canContribute(user)).toBe(false);
    expect(canContribute({ ...user, isVerifiedStudent: true })).toBe(true);
    expect(canContribute({ ...user, role: 'moderator' })).toBe(true);
    expect(canModerate({ ...user, isVerifiedStudent: true })).toBe(false);
  });

  it('se autoaprueba solo quien es estudiante verificado y admin', () => {
    expect(autoApproves({ ...user, role: 'admin' })).toBe(false);
    expect(autoApproves({ ...user, isVerifiedStudent: true })).toBe(false);
    expect(
      autoApproves({ ...user, role: 'admin', isVerifiedStudent: true }),
    ).toBe(true);
  });
});
