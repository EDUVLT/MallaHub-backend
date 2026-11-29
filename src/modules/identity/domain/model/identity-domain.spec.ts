import {
  EmailNotInstitutionalError,
  InvalidEmailError,
  InvalidRoleError,
  InvalidUsernameError,
  UnverifiedAccountError,
} from '../errors/identity.errors.js';
import { Email } from './email.js';
import { InstitutionalDomain } from './institutional-domain.js';
import { Role } from './role.js';
import { StudentVerification } from './student-verification.js';
import { UserAccount } from './user-account.js';
import { Username } from './username.js';

const utec = InstitutionalDomain.restore('d1', {
  domain: 'UTEC.edu.pe',
  institutionName: 'UTEC',
  active: true,
});

describe('Email', () => {
  it('normaliza espacios y mayúsculas y expone el dominio', () => {
    const email = Email.create('  Ana.Perez@UTEC.edu.pe ');
    expect(email.value).toBe('ana.perez@utec.edu.pe');
    expect(email.domain).toBe('utec.edu.pe');
  });

  it('rechaza correos mal formados', () => {
    expect(() => Email.create('ana@')).toThrow(InvalidEmailError);
    expect(() => Email.create('sin-arroba.com')).toThrow(InvalidEmailError);
  });
});

describe('Role', () => {
  it('usa "user" cuando no hay rol y rechaza valores desconocidos', () => {
    expect(Role.parse(null).value).toBe('user');
    expect(Role.parse('ADMIN').isAdmin()).toBe(true);
    expect(() => Role.parse('superadmin')).toThrow(InvalidRoleError);
  });

  it('moderador y admin pueden moderar; user no', () => {
    expect(Role.MODERATOR.canModerate()).toBe(true);
    expect(Role.ADMIN.canModerate()).toBe(true);
    expect(Role.USER.canModerate()).toBe(false);
  });
});

describe('InstitutionalDomain', () => {
  it('acepta solo el dominio exacto', () => {
    expect(utec.accepts(Email.create('ana@utec.edu.pe'))).toBe(true);
    expect(utec.accepts(Email.create('ana@mail.utec.edu.pe'))).toBe(false);
    expect(utec.accepts(Email.create('ana@utec.edu.pe.com'))).toBe(false);
    expect(utec.accepts(Email.create('ana@gmail.com'))).toBe(false);
  });

  it('no acepta correos si el dominio está inactivo', () => {
    const inactive = InstitutionalDomain.restore('d2', {
      domain: 'utec.edu.pe',
      institutionName: 'UTEC',
      active: false,
    });
    expect(inactive.accepts(Email.create('ana@utec.edu.pe'))).toBe(false);
  });
});

describe('StudentVerification', () => {
  const now = new Date('2026-11-28T10:00:00Z');

  it('se crea con un correo del dominio institucional', () => {
    const v = StudentVerification.byInstitutionalEmail({
      id: 'v1',
      userId: 'u1',
      email: Email.create('ana@utec.edu.pe'),
      institutionalDomain: utec,
      now,
    });
    expect(v.institution).toEqual({ domainId: 'd1', name: 'UTEC' });
    expect(v.verifiedAt).toBe(now);
  });

  it('no se crea con un correo de otro dominio', () => {
    expect(() =>
      StudentVerification.byInstitutionalEmail({
        id: 'v1',
        userId: 'u1',
        email: Email.create('ana@gmail.com'),
        institutionalDomain: utec,
        now,
      }),
    ).toThrow(EmailNotInstitutionalError);
  });
});

describe('UserAccount', () => {
  const account = (emailVerified: boolean) =>
    UserAccount.restore('u1', {
      name: 'Ana',
      username: null,
      email: Email.create('ana@utec.edu.pe'),
      emailVerified,
      role: Role.USER,
    });

  it('recibe un rol si confirmó su correo', () => {
    const a = account(true);
    a.assignRole(Role.MODERATOR);
    expect(a.role.value).toBe('moderator');
  });

  it('no recibe roles si no confirmó su correo', () => {
    expect(() => account(false).assignRole(Role.ADMIN)).toThrow(
      UnverifiedAccountError,
    );
  });
});

describe('Username', () => {
  it('se guarda en minúsculas y sin espacios alrededor', () => {
    expect(Username.create('  Ana.Perez_99 ').value).toBe('ana.perez_99');
  });

  it.each(['ana', 'ana.perez', 'ana_perez', 'a1b2c3', 'x'.repeat(30)])(
    'acepta %s',
    (raw) => expect(Username.isValid(raw)).toBe(true),
  );

  it.each([
    ['muy corto', 'ab'],
    ['muy largo', 'x'.repeat(31)],
    ['espacios', 'ana perez'],
    ['acentos', 'josé'],
    ['guion', 'ana-perez'],
    ['empieza con separador', '.ana'],
    ['termina con separador', 'ana_'],
    ['separadores seguidos', 'ana..perez'],
    ['reservado', 'Admin'],
    ['reservado', 'mallahub'],
  ])('rechaza %s (%s)', (_, raw) => {
    expect(Username.isValid(raw)).toBe(false);
    expect(() => Username.create(raw)).toThrow(InvalidUsernameError);
  });
});
