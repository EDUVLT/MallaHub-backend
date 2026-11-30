-- Un enlace deja de ser un tipo de recurso: es cualquier tipo con autoría "external".
-- Los enlaces guardados antes no dicen qué son; quedan como "other".
UPDATE "resource" SET "kind" = 'other' WHERE "kind" = 'link';
