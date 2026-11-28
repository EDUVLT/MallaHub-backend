import { envSchema } from './env.js';

const base = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  BETTER_AUTH_SECRET: 'x'.repeat(32),
};

describe('envSchema', () => {
  it('aplica valores por defecto', () => {
    const env = envSchema.parse(base);
    expect(env.NODE_ENV).toBe('development');
    expect(env.PORT).toBe(4000);
    expect(env.CORS_ORIGINS).toEqual(['http://localhost:3000']);
    expect(env.TRUST_PROXY_HOPS).toBe(0);
    expect(env.BETTER_AUTH_URL).toBe('http://localhost:3000');
    expect(env.SMTP_HOST).toBeUndefined();
  });

  it('exige un BETTER_AUTH_SECRET de al menos 32 caracteres', () => {
    const { BETTER_AUTH_SECRET: _omit, ...withoutSecret } = base;
    expect(envSchema.safeParse(withoutSecret).success).toBe(false);
    expect(
      envSchema.safeParse({ ...base, BETTER_AUTH_SECRET: 'corto' }).success,
    ).toBe(false);
  });

  it('acepta URLs postgres:// y postgresql://', () => {
    expect(
      envSchema.safeParse({ ...base, DATABASE_URL: 'postgres://u:p@h/db' })
        .success,
    ).toBe(true);
  });

  it('separa CORS_ORIGINS por comas e ignora espacios y vacíos', () => {
    const env = envSchema.parse({
      ...base,
      CORS_ORIGINS: ' https://a.example , https://b.example ,',
    });
    expect(env.CORS_ORIGINS).toEqual([
      'https://a.example',
      'https://b.example',
    ]);
  });

  it('exige DATABASE_URL de PostgreSQL', () => {
    expect(envSchema.safeParse({}).success).toBe(false);
    expect(
      envSchema.safeParse({ DATABASE_URL: 'mysql://u:p@h/db' }).success,
    ).toBe(false);
  });

  it('no permite subidas que Cloudflare cortaría (>= 100 MB)', () => {
    expect(envSchema.safeParse({ ...base, UPLOAD_MAX_MB: '100' }).success).toBe(
      false,
    );
  });
});
