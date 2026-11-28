import { envSchema } from './env.js';

const base = { DATABASE_URL: 'postgresql://u:p@localhost:5432/db' };

describe('envSchema', () => {
  it('aplica valores por defecto', () => {
    const env = envSchema.parse(base);
    expect(env.NODE_ENV).toBe('development');
    expect(env.PORT).toBe(4000);
    expect(env.CORS_ORIGINS).toEqual(['http://localhost:3000']);
    expect(env.TRUST_PROXY_HOPS).toBe(0);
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
