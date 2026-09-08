export function filterLibraryExercises(exercises, query, sport) {
  const normalizedQuery = query.trim().toLocaleLowerCase("ru-RU");

  return exercises.filter((exercise) => {
    const matchesSport = sport === "Все" || exercise.sport === sport;
    const haystack = `${exercise.name} ${exercise.description} ${exercise.sport}`.toLocaleLowerCase("ru-RU");
    return matchesSport && (!normalizedQuery || haystack.includes(normalizedQuery));
  });
}
