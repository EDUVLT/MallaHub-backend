import type { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service.js';
import { InstitutionalDomain } from '../../domain/model/institutional-domain.js';
import type { InstitutionalDomainRepository } from '../../domain/ports/repositories.js';

export class PrismaInstitutionalDomainRepository implements InstitutionalDomainRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByDomain(domain: string): Promise<InstitutionalDomain | null> {
    const row = await this.prisma.institutionalDomain.findUnique({
      where: { domain: domain.toLowerCase() },
    });
    return row
      ? InstitutionalDomain.restore(row.id, {
          domain: row.domain,
          institutionName: row.institutionName,
          active: row.active,
        })
      : null;
  }
}
