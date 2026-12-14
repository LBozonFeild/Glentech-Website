function roundOneDecimal(value) {
  return Math.round((value + Number.EPSILON) * 10) / 10;
}

/**
 * Summarize entered assessment weights and estimate the average needed across
 * the remaining course weight to reach a chosen target. This is a what-if
 * calculation, not a prediction of future performance.
 */
export function summarizeGrades(subjects, grades, targetGrade = 80) {
  return subjects.map((subject) => {
    const subjectGrades = grades.filter((grade) => grade.subjectId === subject.id);
    const gradedWeight = roundOneDecimal(subjectGrades.reduce((total, grade) => total + grade.weight, 0));
    const weightedPoints = subjectGrades.reduce((total, grade) => total + grade.score * grade.weight, 0);
    const remainingWeight = roundOneDecimal(Math.max(0, 100 - gradedWeight));
    const currentGrade = gradedWeight > 0 ? roundOneDecimal(weightedPoints / gradedWeight) : null;
    const requiredAverage = remainingWeight > 0
      ? roundOneDecimal((targetGrade * 100 - weightedPoints) / remainingWeight)
      : null;

    return {
      subjectId: subject.id,
      subjectName: subject.name,
      assessmentCount: subjectGrades.length,
      currentGrade,
      gradedWeight,
      remainingWeight,
      targetGrade,
      requiredAverage,
    };
  });
}
