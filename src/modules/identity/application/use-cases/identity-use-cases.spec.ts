import type { Clock } from '../../../../shared/application/ports/clock.js';
import type { IdGenerator } from '../../../../shared/domain/id-generator.js';
import {
  UnverifiedAccountError,
  UserAccountNotFoundError,
} from '../../domain/errors/identity.errors.js';
import { Email } from '../../domain/model/email.js';
import { InstitutionalDomain } from '../../domain/model/institutional-domain.js';
import { Role } from '../../domain/model/role.js';
import type { StudentVerification } from '../../domain/model/student-verification.js';
import { UserAccount } from '../../domain/model/user-account.js';
import { Username } from '../../domain/model/username.js';
import type {
  InstitutionalDomainRepository,
  StudentVerificationRepository,
  TeamRepository,
  UserAccountRepository,
} from '../../domain/ports/repositories.js';
import { AssignRole } from './assign-role.js';
import { GetMyProfile } from './get-my-profile.js';
import { VerifyStudentFromEmail } from './verify-student-from-email.js';

// ---- Fakes en memoria de los puertos ----

class InMemoryDomains implements InstitutionalDomainRepository {
  constructor(private readonly items: InstitutionalDomain[]) {}
  async findByDomain(domain: string) {
    return this.items.find((d) => d.domain === domain) ?? null;
  }
}

class InMemoryVerifications implements StudentVerificationRepository {
  readonly items = new Map<string, StudentVerification>();
  async findByUserId(userId: string) {
    return this.items.get(userId) ?? null;
  }
  async save(v: StudentVerification) {
    this.items.set(v.userId, v);
  }
}

class InMemoryAccounts implements UserAccountRepository {
  readonly items = new Map<string, UserAccount>();
  async findById(id: string) {
    return this.items.get(id) ?? null;
  }
  async findByEmail(email: Email) {
    return [...this.items.values()].find((a) => a.email.equals(email)) ?? null;
  }
  async save(account: UserAccount) {
    this.items.set(account.id, account);
  }
}

class InMemoryTeam implements TeamRepository {
  constructor(private readonly accounts: InMemoryAccounts) {}
  async listStaff() {
    return [];
  }
  async search() {
    return [];
  }
  async history() {
    return [];
  }
  async change(input: {
    targetId: string;
    actorId: string | null;
    role: 'user' | 'editor' | 'moderator' | 'admin';
  }) {
    const account = await this.accounts.findById(input.targetId);
    if (!account) throw new Error('Cuenta inexistente');
    const previousRole = account.role.value;
    account.assignRole(Role.parse(input.role));
    await this.accounts.save(account);
    return { id: account.id, role: input.role, previousRole };
  }
}

const fixedClock: Clock = { now: () => new Date('2026-11-28T10:00:00Z') };
const sequentialIds = (): IdGenerator => {
  let n = 0;
  return { next: () => `id-${++n}` };
};

const utec = InstitutionalDomain.restore('d-utec', {
  domain: 'utec.edu.pe',
  institutionName: 'UTEC',
  active: true,
});

// ---- Tests ----

describe('VerifyStudentFromEmail', () => {
  let verifications: InMemoryVerifications;
  let useCase: VerifyStudentFromEmail;

  beforeEach(() => {
    verifications = new InMemoryVerifications();
    useCase = new VerifyStudentFromEmail(
      new InMemoryDomains([utec]),
      verifications,
      sequentialIds(),
      fixedClock,
    );
  });

  it('marca como estudiante de UTEC a quien confirma un correo @utec.edu.pe', async () => {
    const result = await useCase.execute({
      userId: 'u1',
      email: 'Ana@UTEC.edu.pe',
    });
    expect(result).toEqual({ verified: true, institutionName: 'UTEC' });
    expect(verifications.items.get('u1')?.email.value).toBe('ana@utec.edu.pe');
  });

  it('no verifica correos de dominios no institucionales', async () => {
    const result = await useCase.execute({
      userId: 'u2',
      email: 'ana@gmail.com',
    });
    expect(result).toEqual({ verified: false });
    expect(verifications.items.size).toBe(0);
  });

  it('es idempotente: repetir no crea otra verificación', async () => {
    await useCase.execute({ userId: 'u1', email: 'ana@utec.edu.pe' });
    const first = verifications.items.get('u1');
    await useCase.execute({ userId: 'u1', email: 'ana@utec.edu.pe' });
    expect(verifications.items.get('u1')).toBe(first);
  });
});

describe('AssignRole', () => {
  const accounts = new InMemoryAccounts();
  const useCase = new AssignRole(accounts, new InMemoryTeam(accounts));

  beforeEach(() => {
    accounts.items.clear();
    accounts.items.set(
      'u1',
      UserAccount.restore('u1', {
        name: 'Ana',
        username: null,
        email: Email.create('ana@utec.edu.pe'),
        emailVerified: true,
        role: Role.USER,
      }),
    );
    accounts.items.set(
      'u2',
      UserAccount.restore('u2', {
        name: 'Luis',
        username: null,
        email: Email.create('luis@gmail.com'),
        emailVerified: false,
        role: Role.USER,
      }),
    );
  });

  it('asigna el rol a una cuenta confirmada', async () => {
    const result = await useCase.execute({
      email: 'ANA@utec.edu.pe',
      role: 'admin',
    });
    expect(result).toMatchObject({ previousRole: 'user', role: 'admin' });
    expect(accounts.items.get('u1')?.role.value).toBe('admin');
  });

  it('falla si la cuenta no existe', async () => {
    await expect(
      useCase.execute({ email: 'nadie@utec.edu.pe', role: 'admin' }),
    ).rejects.toThrow(UserAccountNotFoundError);
  });

  it('falla si la cuenta no confirmó su correo', async () => {
    await expect(
      useCase.execute({ email: 'luis@gmail.com', role: 'moderator' }),
    ).rejects.toThrow(UnverifiedAccountError);
  });
});

describe('GetMyProfile', () => {
  it('devuelve rol y verificación de estudiante', async () => {
    const accounts = new InMemoryAccounts();
    const verifications = new InMemoryVerifications();
    accounts.items.set(
      'u1',
      UserAccount.restore('u1', {
        name: 'Ana',
        username: Username.create('ana.perez'),
        email: Email.create('ana@utec.edu.pe'),
        emailVerified: true,
        role: Role.USER,
      }),
    );
    await new VerifyStudentFromEmail(
      new InMemoryDomains([utec]),
      verifications,
      sequentialIds(),
      fixedClock,
    ).execute({ userId: 'u1', email: 'ana@utec.edu.pe' });

    const profile = await new GetMyProfile(accounts, verifications).execute(
      'u1',
    );

    expect(profile).toEqual({
      id: 'u1',
      emailVerified: true,
      name: 'Ana',
      username: 'ana.perez',
      email: 'ana@utec.edu.pe',
      role: 'user',
      studentVerification: {
        institutionName: 'UTEC',
        email: 'ana@utec.edu.pe',
        verifiedAt: '2026-11-28T10:00:00.000Z',
      },
    });
  });
});
