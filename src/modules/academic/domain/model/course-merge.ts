/** Reglas de identidad para unir cursos de una misma universidad. */
export function courseMergeConflicts(
  sourceUniversityId: string,
  destinationUniversityId: string,
  sourceCurricula: { id: string; name: string }[],
  destinationCurricula: { id: string }[],
): string[] {
  if (sourceUniversityId !== destinationUniversityId)
    return ['Los cursos pertenecen a universidades distintas'];
  const destinationIds = new Set(destinationCurricula.map((item) => item.id));
  return sourceCurricula
    .filter((item) => destinationIds.has(item.id))
    .map((item) => item.name);
}
