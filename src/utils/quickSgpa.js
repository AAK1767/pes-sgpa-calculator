// Vary one subject and hold every other selected grade fixed. The explored
// subject is included even if its grade was cleared in the quick calculator.
export function gradeOutcomes(rows, subject, scheme, target) {
  let credits = Number(subject.credits);
  if (!(credits > 0)) return { options: [], needed: null, credits: 0 };
  let otherPoints = 0;
  for (const row of rows) {
    if (row.id === subject.id || !row.grade) continue;
    credits += row.credits;
    otherPoints += row.gp * row.credits;
  }

  const options = scheme.map(grade => ({
    ...grade,
    sgpa: (otherPoints + grade.gp * Number(subject.credits)) / credits,
  })).sort((a, b) => a.gp - b.gp || a.min - b.min);
  const needed = options.find(option => option.gp > 0 && option.sgpa + 1e-10 >= target) ?? null;
  return { options, needed, credits };
}
