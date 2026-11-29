-- AlterTable
ALTER TABLE "study_plan_entry" ADD COLUMN     "enrollment" INTEGER NOT NULL DEFAULT 1;


-- Los períodos pasan a ser "AAAA-E" (0 verano, 1 ciclo 1, 2 ciclo 2). Los de texto libre
-- guardados antes no se pueden interpretar: se vacían (el curso conserva su estado).
UPDATE "study_plan_entry" SET "period" = NULL WHERE "period" !~ '^(19|20)[0-9]{2}-[0-2]$';
DELETE FROM "study_plan_entry" WHERE "status" = 'pending' AND "period" IS NULL;
