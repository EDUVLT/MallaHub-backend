import { RoleChangeError, validateRoleChange } from './role-change.js';

const base = {
  actorId: 'a',
  actorRole: 'admin' as const,
  targetId: 'b',
  previousRole: 'editor' as const,
  role: 'moderator' as const,
  adminCount: 2,
};

describe('validateRoleChange', () => {
  it('solo permite a un admin cambiar roles por HTTP', () => {
    expect(() =>
      validateRoleChange({ ...base, actorRole: 'moderator' }),
    ).toThrow('Solo un admin');
  });
  it('impide cambiar el propio rol', () => {
    expect(() => validateRoleChange({ ...base, targetId: 'a' })).toThrow(
      'No puedes cambiar tu propio rol',
    );
  });
  it('impide quitar el último admin', () => {
    expect(() =>
      validateRoleChange({ ...base, previousRole: 'admin', adminCount: 1 }),
    ).toThrow('Debe quedar al menos un admin');
  });
  it('rechaza cambios repetidos', () => {
    expect(() => validateRoleChange({ ...base, role: 'editor' })).toThrow(
      RoleChangeError,
    );
  });
  it('permite el primer admin desde la consola', () => {
    expect(() =>
      validateRoleChange({
        ...base,
        actorId: null,
        actorRole: null,
        role: 'admin',
        adminCount: 0,
      }),
    ).not.toThrow();
  });
});
