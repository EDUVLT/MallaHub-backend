import type { PrismaService } from '../../../../shared/infrastructure/prisma/prisma.service.js';
import { Email } from '../../domain/model/email.js';
import { StudentVerification } from '../../domain/model/student-verification.js';
import type { StudentVerificationRepository } from '../../domain/ports/repositories.js';

export class PrismaStudentVerificationRepository implements StudentVerificationRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByUserId(userId: string): Promise<StudentVerification | null> {
    const row = await this.prisma.studentVerification.findUnique({
      where: { userId },
      include: { domain: { select: { institutionName: true } } },
    });
    if (!row) return null;
    return StudentVerification.restore(row.id, {
      userId: row.userId,
      email: Email.create(row.email),
      institution: { domainId: row.domainId, name: row.domain.institutionName },
      method: 'institutional_email',
      verifiedAt: row.verifiedAt,
    });
  }

  async save(verification: StudentVerification): Promise<void> {
    const data = {
      email: verification.email.value,
      domainId: verification.institution.domainId,
      method: verification.method,
      verifiedAt: verification.verifiedAt,
    };
    await this.prisma.studentVerification.upsert({
      where: { userId: verification.userId },
      create: { id: verification.id, userId: verification.userId, ...data },
      update: data,
    });
  }
}
