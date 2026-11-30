import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { PrismaService } from '../src/shared/infrastructure/prisma/prisma.service.js';
import {
  type CapturingMailSender,
  createTestApp,
} from './helpers/create-test-app.js';

const ORIGIN = 'http://localhost:3000';
const PASSWORD = 'una-clave-segura-123';

describe('unión de cursos (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let mail: CapturingMailSender;
  let editorCookie: string;
  let editorId: string;
  let userCookie: string;
  const universityId = randomUUID();
  const sourceId = randomUUID();
  const destinationId = randomUUID();
  const curriculumId = randomUUID();
  /** Malla con electivos donde ninguno de los dos cursos es obligatorio. */
  const optionsCurriculumId = randomUUID();
  let optionsGroupId: string;
  let firstSlotId: string;
  const http = () => request(app.getHttpServer());

  async function account(role?: 'editor') {
    const email = `merge-${randomUUID()}@example.com`;
    const signup = await http()
      .post('/api/auth/sign-up/email')
      .set('Origin', ORIGIN)
      .send({
        name: 'Ana',
        username: `a_${randomUUID().slice(0, 8)}`,
        email,
        password: PASSWORD,
      });
    expect(signup.status).toBe(200);
    const verified = await http()
      .post('/api/auth/email-otp/verify-email')
      .set('Origin', ORIGIN)
      .send({ email, otp: mail.lastCodeFor(email) });
    if (!role)
      return (verified.headers['set-cookie'] as unknown as string[])
        .map((c) => c.split(';')[0])
        .join('; ');
    const editor = await prisma.user.update({
      where: { email },
      data: { role },
    });
    editorId = editor.id;
    const login = await http()
      .post('/api/auth/sign-in/email')
      .set('Origin', ORIGIN)
      .send({ email, password: PASSWORD });
    return (login.headers['set-cookie'] as unknown as string[])
      .map((c) => c.split(';')[0])
      .join('; ');
  }

  beforeAll(async () => {
    ({ app, mail } = await createTestApp());
    prisma = app.get(PrismaService);
    editorCookie = await account('editor');
    userCookie = await account();
    await prisma.university.create({
      data: {
        id: universityId,
        slug: `merge-${universityId}`,
        name: 'Universidad Merge Test',
        countryCode: 'PE',
      },
    });
    const programId = randomUUID();
    await prisma.program.create({
      data: { id: programId, universityId, slug: 'programa', name: 'Programa' },
    });
    await prisma.curriculum.create({
      data: {
        id: curriculumId,
        programId,
        slug: 'malla',
        name: 'Malla de prueba',
        status: 'published',
      },
    });
    await prisma.curriculum.create({
      data: {
        id: optionsCurriculumId,
        programId,
        slug: 'malla-electivos',
        name: 'Malla de electivos',
        status: 'published',
      },
    });
    await prisma.course.createMany({
      data: [
        { id: sourceId, universityId, code: 'OLD', name: 'Curso anterior' },
        { id: destinationId, universityId, code: 'NEW', name: 'Curso nuevo' },
      ],
    });
    await prisma.curriculumCourse.create({
      data: {
        id: randomUUID(),
        curriculumId,
        courseId: sourceId,
        kind: 'required',
        term: 1,
      },
    });
    const groupId = randomUUID();
    await prisma.electiveGroup.create({
      data: {
        id: groupId,
        curriculumId: optionsCurriculumId,
        name: 'Grupo',
        kind: 'restricted',
      },
    });
    await prisma.electiveOption.createMany({
      data: [
        { id: randomUUID(), groupId, courseId: sourceId },
        { id: randomUUID(), groupId, courseId: destinationId },
      ],
    });
    const concentrationId = randomUUID();
    await prisma.concentration.create({
      data: {
        id: concentrationId,
        curriculumId: optionsCurriculumId,
        name: 'Área',
        requiredCredits: 3,
      },
    });
    await prisma.concentrationCourse.createMany({
      data: [
        { concentrationId, courseId: sourceId },
        { concentrationId, courseId: destinationId },
      ],
    });
    const resourceId = randomUUID();
    await prisma.resource.create({
      data: {
        id: resourceId,
        courseId: sourceId,
        kind: 'notes',
        title: 'Notas',
        authorship: 'own',
        license: 'CC0',
        status: 'approved',
      },
    });
    await prisma.resourceVote.create({
      data: { id: randomUUID(), resourceId, userId: editorId, value: 'up' },
    });
    const threadId = randomUUID();
    await prisma.discussionThread.create({
      data: {
        id: threadId,
        courseId: sourceId,
        title: 'Tema',
        body: 'Mensaje',
        status: 'visible',
        lastActivityAt: new Date(),
      },
    });
    await prisma.discussionReply.create({
      data: {
        id: randomUUID(),
        threadId,
        body: 'Respuesta',
        status: 'visible',
      },
    });
    await prisma.electiveProposal.create({
      data: {
        id: randomUUID(),
        curriculumId: optionsCurriculumId,
        groupId,
        courseId: sourceId,
        courseName: 'Curso anterior',
        courseCode: 'OLD',
        status: 'pending',
      },
    });
    const slotId = randomUUID();
    await prisma.curriculumCourse.create({
      data: {
        id: slotId,
        curriculumId: optionsCurriculumId,
        label: 'Electivo',
        kind: 'elective',
        term: 2,
      },
    });
    const planId = randomUUID();
    await prisma.studyPlan.create({
      data: {
        id: planId,
        userId: editorId,
        curriculumId: optionsCurriculumId,
        revision: 1,
        updatedAt: new Date(),
      },
    });
    await prisma.studyPlanEntry.create({
      data: {
        planId,
        entryId: slotId,
        status: 'completed',
        chosenCourseId: sourceId,
      },
    });
    // El mismo plan ya eligió el destino en otro espacio: tras unir no puede repetirse.
    const secondSlotId = randomUUID();
    await prisma.curriculumCourse.create({
      data: {
        id: secondSlotId,
        curriculumId: optionsCurriculumId,
        label: 'Electivo 2',
        kind: 'elective',
        term: 3,
      },
    });
    await prisma.studyPlanEntry.create({
      data: {
        planId,
        entryId: secondSlotId,
        status: 'in_progress',
        chosenCourseId: destinationId,
      },
    });
    optionsGroupId = groupId;
    firstSlotId = slotId;
    await prisma.report.create({
      data: {
        id: randomUUID(),
        targetType: 'course',
        targetId: sourceId,
        targetLabel: 'Curso anterior',
        targetPath: `/cursos/${sourceId}`,
        reason: 'wrong_info',
        details: 'Código anterior',
        status: 'open',
      },
    });
  }, 60_000);

  afterAll(async () => {
    await prisma.university.deleteMany({ where: { id: universityId } });
    await app.close();
  });

  it('exige rol editor o admin', async () => {
    const res = await http()
      .post('/api/admin/academic/courses/merge/preview')
      .set('Cookie', userCookie)
      .send({ sourceId, destinationId });
    expect(res.status).toBe(403);
  });

  it('muestra y bloquea conflictos con nombre de malla', async () => {
    const duplicateId = randomUUID();
    await prisma.curriculumCourse.create({
      data: {
        id: duplicateId,
        curriculumId,
        courseId: destinationId,
        kind: 'required',
        term: 2,
      },
    });
    const preview = await http()
      .post('/api/admin/academic/courses/merge/preview')
      .set('Cookie', editorCookie)
      .send({ sourceId, destinationId });
    expect(preview.status).toBe(200);
    expect(preview.body.conflicts.join(' ')).toContain('Malla de prueba');
    const merge = await http()
      .post('/api/admin/academic/courses/merge')
      .set('Cookie', editorCookie)
      .send({ sourceId, destinationId });
    expect(merge.status).toBe(409);
    expect(
      await prisma.course.findUnique({ where: { id: sourceId } }),
    ).not.toBeNull();
    await prisma.curriculumCourse.delete({ where: { id: duplicateId } });
  });

  it('bloquea si uno es opción de electivo donde el otro es obligatorio', async () => {
    const requiredId = randomUUID();
    await prisma.curriculumCourse.create({
      data: {
        id: requiredId,
        curriculumId: optionsCurriculumId,
        courseId: destinationId,
        kind: 'required',
        term: 1,
      },
    });
    await prisma.electiveOption.deleteMany({
      where: { groupId: optionsGroupId, courseId: destinationId },
    });
    const preview = await http()
      .post('/api/admin/academic/courses/merge/preview')
      .set('Cookie', editorCookie)
      .send({ sourceId, destinationId });
    expect(preview.body.conflicts.join(' ')).toContain('es opción de «Grupo»');
    const merge = await http()
      .post('/api/admin/academic/courses/merge')
      .set('Cookie', editorCookie)
      .send({ sourceId, destinationId });
    expect(merge.status).toBe(409);
    await prisma.curriculumCourse.delete({ where: { id: requiredId } });
    await prisma.electiveOption.create({
      data: {
        id: randomUUID(),
        groupId: optionsGroupId,
        courseId: destinationId,
      },
    });
  });

  it('mueve referencias, borra origen y deja auditoría', async () => {
    const preview = await http()
      .post('/api/admin/academic/courses/merge/preview')
      .set('Cookie', editorCookie)
      .send({ sourceId, destinationId });
    expect(preview.body.threads).toBe(1);
    expect(preview.body.resources).toBe(1);
    expect(preview.body.resourceVotes).toBe(1);
    expect(preview.body.duplicateOptions).toBe(1);
    expect(preview.body.duplicateConcentrations).toBe(1);
    const merge = await http()
      .post('/api/admin/academic/courses/merge')
      .set('Cookie', editorCookie)
      .send({ sourceId, destinationId });
    expect(merge.status).toBe(200);
    expect(
      await prisma.course.findUnique({ where: { id: sourceId } }),
    ).toBeNull();
    expect(
      await prisma.curriculumCourse.count({
        where: { courseId: destinationId },
      }),
    ).toBe(1);
    expect(
      await prisma.discussionThread.count({
        where: { courseId: destinationId },
      }),
    ).toBe(1);
    expect(
      await prisma.courseMerge.count({ where: { sourceId, destinationId } }),
    ).toBe(1);
    expect(
      await prisma.electiveOption.count({ where: { courseId: destinationId } }),
    ).toBe(1);
    expect(
      await prisma.concentrationCourse.count({
        where: { courseId: destinationId },
      }),
    ).toBe(1);
    expect(
      await prisma.resource.count({ where: { courseId: destinationId } }),
    ).toBe(1);
    expect(
      await prisma.resourceVote.count({
        where: { resource: { courseId: destinationId } },
      }),
    ).toBe(1);
    expect(
      await prisma.discussionReply.count({
        where: { thread: { courseId: destinationId } },
      }),
    ).toBe(1);
    expect(
      await prisma.electiveProposal.count({
        where: { courseId: destinationId },
      }),
    ).toBe(1);
    expect(
      await prisma.studyPlanEntry.count({
        where: { chosenCourseId: destinationId },
      }),
    ).toBe(1);
    expect(
      await prisma.report.count({
        where: { targetType: 'course', targetId: destinationId },
      }),
    ).toBe(1);
    const first = await prisma.studyPlanEntry.findFirstOrThrow({
      where: { entryId: firstSlotId },
    });
    expect(first).toMatchObject({ status: 'completed', chosenCourseId: null });
  });
});
