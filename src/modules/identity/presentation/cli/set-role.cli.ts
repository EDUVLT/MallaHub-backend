/**
 * Asigna un rol de plataforma a una cuenta existente y confirmada.
 *
 *   pnpm user:role <correo> <user|editor|moderator|admin>
 *
 * En producción (servidor de despliegue):
 *   docker compose -f docker-compose.prod.yml run --rm api \
 *     node dist/modules/identity/presentation/cli/set-role.cli.js <correo> <rol>
 *
 * Es la única forma de crear el primer admin: ninguna ruta web permite darse permisos.
 */
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DomainError } from '../../../../shared/domain/domain-error.js';
import { SharedInfrastructureModule } from '../../../../shared/infrastructure/shared-infrastructure.module.js';
import { AssignRole } from '../../application/use-cases/assign-role.js';
import { IdentityCoreModule } from '../../identity-core.module.js';

@Module({ imports: [SharedInfrastructureModule, IdentityCoreModule] })
class SetRoleCliModule {}

async function main(): Promise<number> {
  const [email, role] = process.argv.slice(2);
  if (!email || !role) {
    console.error('Uso: user:role <correo> <user|editor|moderator|admin>');
    return 2;
  }

  const app = await NestFactory.createApplicationContext(SetRoleCliModule, {
    logger: ['error', 'warn'],
  });
  try {
    const result = await app.get(AssignRole).execute({ email, role });
    console.log(
      `✔ ${result.email}: ${result.previousRole} → ${result.role} (id ${result.userId})`,
    );
    return 0;
  } catch (error) {
    if (error instanceof DomainError) {
      console.error(`✖ ${error.message}`);
      return 1;
    }
    throw error;
  } finally {
    await app.close();
  }
}

process.exitCode = await main();
