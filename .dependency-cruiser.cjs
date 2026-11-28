/**
 * Reglas de arquitectura (hexagonal + DDD, monolito modular). `pnpm arch` las verifica y CI
 * falla si alguna se rompe.
 *
 *   modules/<contexto>/domain          → solo domain propio y shared/domain. Sin librerías.
 *   modules/<contexto>/application     → domain + shared/{domain,application}. Sin Nest, Prisma ni HTTP.
 *   modules/<contexto>/infrastructure  → adaptadores (puede usar librerías).
 *   modules/<contexto>/presentation    → controladores y CLI; no toca infraestructura directamente.
 *   Entre módulos                      → solo a través de modules/<otro>/index.ts.
 *   shared                             → no depende de ningún módulo.
 */
const LAYER = '^src/modules/([^/]+)/';

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      comment: 'Las dependencias circulares impiden razonar sobre las capas.',
      from: { path: '^src' },
      to: { circular: true },
    },
    {
      name: 'domain-is-pure',
      severity: 'error',
      comment:
        'El dominio solo usa su propio dominio y shared/domain: nada de librerías, Nest, Prisma ni otras capas.',
      from: { path: `${LAYER}domain/` },
      to: {
        pathNot: ['^src/modules/$1/domain/', '^src/shared/domain/'],
      },
    },
    {
      name: 'shared-domain-is-pure',
      severity: 'error',
      from: { path: '^src/shared/domain/' },
      to: { pathNot: '^src/shared/domain/' },
    },
    {
      name: 'application-depends-only-inward',
      severity: 'error',
      comment:
        'Los casos de uso dependen del dominio y de puertos, nunca de adaptadores ni frameworks.',
      from: { path: `${LAYER}application/` },
      to: {
        pathNot: [
          '^src/modules/$1/(domain|application)/',
          '^src/shared/(domain|application)/',
        ],
      },
    },
    {
      name: 'presentation-not-to-infrastructure',
      severity: 'error',
      comment:
        'Controladores y CLI llaman casos de uso; el cableado con adaptadores vive en el *.module.ts.',
      from: { path: `${LAYER}presentation/` },
      to: { path: '^src/modules/$1/infrastructure/' },
    },
    {
      name: 'modules-only-via-public-api',
      severity: 'error',
      comment:
        'Un módulo solo puede usar otro a través de su index.ts (o de eventos de dominio).',
      from: { path: '^src/modules/([^/]+)/' },
      to: {
        path: '^src/modules/([^/]+)/',
        pathNot: ['^src/modules/$1/', '^src/modules/[^/]+/index\\.ts$'],
      },
    },
    {
      name: 'shared-not-to-modules',
      severity: 'error',
      comment: 'El kernel compartido no conoce los módulos de dominio.',
      from: { path: '^src/shared/' },
      to: { path: '^src/modules/' },
    },
    {
      name: 'no-orphans',
      severity: 'warn',
      from: {
        orphan: true,
        pathNot: ['\\.d\\.ts$', '(^|/)\\.[^/]+\\.(c?js|ts)$', '\\.spec\\.ts$'],
      },
      to: {},
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: ['^src/generated/', '\\.spec\\.ts$'] },
    tsConfig: { fileName: 'tsconfig.json' },
    tsPreCompilationDeps: true,
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
      extensions: ['.ts', '.js', '.d.ts'],
    },
  },
};
