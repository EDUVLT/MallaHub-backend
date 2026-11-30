import { randomBytes } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { ImportCurriculum } from '../src/modules/academic/application/use-cases/import-curriculum.js';
import { PrismaService } from '../src/shared/infrastructure/prisma/prisma.service.js';
import {
  type CapturingMailSender,
  createTestApp,
} from './helpers/create-test-app.js';

const origin = 'http://localhost:3000';
const suffix = randomBytes(4).toString('hex');
const universityName = `Universidad electivos ${suffix}`;
const email = `electivos-${suffix}@example.com`;
const password = 'clave-de-prueba-123';

describe('Electivos y concentraciones (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let mail: CapturingMailSender;
  let cookie: string;
  let curriculumId: string;
  let slotId: string;
  let optionCourseId: string;
  let groupId: string;
  let optionId: string;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    ({ app, mail } = await createTestApp());
    prisma = app.get(PrismaService);
    const signup = await http()
      .post('/api/auth/sign-up/email')
      .set('Origin', origin)
      .send({ name: 'Editor', username: `editor_${suffix}`, email, password });
    expect(signup.status).toBe(200);
    await http()
      .post('/api/auth/email-otp/verify-email')
      .set('Origin', origin)
      .send({ email, otp: mail.lastCodeFor(email) })
      .expect(200);
    await prisma.user.update({ where: { email }, data: { role: 'editor' } });
    const signIn = await http()
      .post('/api/auth/sign-in/email')
      .set('Origin', origin)
      .send({ email, password })
      .expect(200);
    cookie = ((signIn.headers['set-cookie'] as unknown as string[]) ?? [])
      .map((c) => c.split(';')[0])
      .join('; ');
    const imported = await app.get(ImportCurriculum).execute({
      university: { name: universityName, countryCode: 'PE' },
      program: { name: 'Computación' },
      curriculum: { name: 'Malla 2026', publish: true },
      courses: [
        { name: 'Bases de datos', code: 'BD1', term: 1, credits: 4 },
        {
          label: 'Electivo de Carrera I',
          kind: 'elective',
          term: 2,
          credits: 4,
        },
      ],
    });
    curriculumId = imported.curriculumId;
    slotId = (
      await prisma.curriculumCourse.findFirstOrThrow({
        where: { curriculumId, kind: 'elective' },
      })
    ).id;
  });

  afterAll(async () => {
    if (prisma) {
      await prisma.university.deleteMany({ where: { name: universityName } });
      await prisma.user.deleteMany({ where: { email } });
    }
    if (app) await app.close();
  });

  it('gestiona grupos y opciones y los muestra en la vista pública', async () => {
    const group = await http()
      .post(`/api/admin/academic/curricula/${curriculumId}/elective-groups`)
      .set('Cookie', cookie)
      .send({ name: 'Electivo de Carrera', kind: 'restricted' })
      .expect(201);
    groupId = group.body.id as string;
    await http()
      .put(
        `/api/admin/academic/curricula/${curriculumId}/entries/${slotId}/elective-group`,
      )
      .set('Cookie', cookie)
      .send({ electiveGroupId: groupId })
      .expect(204);
    const option = await http()
      .post(
        `/api/admin/academic/curricula/${curriculumId}/elective-groups/${groupId}/options`,
      )
      .set('Cookie', cookie)
      .send({
        name: 'Seguridad de datos',
        code: 'SD1',
        credits: 4,
        requires: [],
      })
      .expect(201);
    optionCourseId = option.body.courseId as string;
    optionId = option.body.id as string;
    const view = await http()
      .get(
        `/api/academic/universities/universidad-electivos-${suffix}/programs/computacion/curricula/malla-2026`,
      )
      .expect(200);
    expect(
      view.body.entries.find((e: { id: string }) => e.id === slotId)
        .electiveGroupId,
    ).toBe(groupId);
    expect(view.body.electiveGroups[0].options[0]).toMatchObject({
      courseId: optionCourseId,
      name: 'Seguridad de datos',
      credits: 4,
    });
    const course = await http()
      .get(`/api/academic/courses/${optionCourseId}`)
      .expect(200);
    expect(course.body.appearances[0].curriculum.name).toContain(
      'Opción de Electivo de Carrera',
    );
    const concentration = await http()
      .post(`/api/admin/academic/curricula/${curriculumId}/concentrations`)
      .set('Cookie', cookie)
      .send({
        name: 'Seguridad',
        requiredCredits: 4,
        courseIds: [optionCourseId],
      })
      .expect(201);
    expect(concentration.body.id).toBeTruthy();
    const after = await http()
      .get(
        `/api/academic/universities/universidad-electivos-${suffix}/programs/computacion/curricula/malla-2026`,
      )
      .expect(200);
    expect(after.body.concentrations[0].courses[0].courseId).toBe(
      optionCourseId,
    );
  });

  it('valida la elección sincronizada contra el grupo', async () => {
    const allowed = await http()
      .put(`/api/planner/plans/${curriculumId}`)
      .set('Origin', origin)
      .set('Cookie', cookie)
      .send({
        baseRevision: null,
        entries: [
          {
            entryId: slotId,
            status: 'pending',
            period: null,
            enrollment: 1,
            chosenCourseId: optionCourseId,
          },
        ],
      })
      .expect(200);
    expect(allowed.body.entries[0].chosenCourseId).toBe(optionCourseId);
    await http()
      .put(`/api/planner/plans/${curriculumId}`)
      .set('Origin', origin)
      .set('Cookie', cookie)
      .send({
        baseRevision: allowed.body.revision,
        entries: [
          {
            entryId: slotId,
            status: 'pending',
            period: null,
            enrollment: 1,
            chosenCourseId: 'curso-ajeno',
          },
        ],
      })
      .expect(400);
  });

  it('edita y elimina opciones y desagrupa espacios al eliminar el grupo', async () => {
    await http()
      .patch(
        `/api/admin/academic/curricula/${curriculumId}/elective-groups/${groupId}/options/${optionId}`,
      )
      .set('Cookie', cookie)
      .send({ credits: 5, requires: [] })
      .expect(204);
    const admin = await http()
      .get(`/api/admin/academic/curricula/${curriculumId}`)
      .set('Cookie', cookie)
      .expect(200);
    expect(admin.body.electiveGroups[0].options[0].credits).toBe(5);
    await http()
      .delete(
        `/api/admin/academic/curricula/${curriculumId}/elective-groups/${groupId}/options/${optionId}`,
      )
      .set('Cookie', cookie)
      .expect(204);
    await http()
      .delete(
        `/api/admin/academic/curricula/${curriculumId}/elective-groups/${groupId}`,
      )
      .set('Cookie', cookie)
      .expect(204);
    const after = await http()
      .get(`/api/admin/academic/curricula/${curriculumId}`)
      .set('Cookie', cookie)
      .expect(200);
    expect(after.body.electiveGroups).toEqual([]);
    expect(
      after.body.entries.find((e: { id: string }) => e.id === slotId)
        .electiveGroupId,
    ).toBeNull();
  });
});
